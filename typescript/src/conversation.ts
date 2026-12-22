import * as core from "./core.ts";
import { type Agent, No, valueOf, valuesOf } from "./define.ts";
import { type Model, noteTool } from "./model.ts";
import { plain, Sentences } from "./text.ts";

/** Where the words of the agent go. */
export interface Output {
  /** The next words of utterance `id`. Utterances follow each other; they never overlap. */
  say(id: number, text: string): void;
  /** Utterance `id` is complete. Call `heard(id)` once all of it has been played or shown. */
  close(id: number): void;
  /** Stop talking now, and call `cut` with what was heard of the utterance that was playing. */
  hush(): void;
  /** Connect a person. */
  handoff?(reason: string): void;
  /** The conversation has come to its end. */
  leave?(): void;
}

export interface Clock {
  now(): number;
  /** Calls back at `time`, and returns a function that prevents it. */
  at(time: number, call: () => void): () => void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  at(time, call) {
    const timer = setTimeout(call, Math.max(0, time - Date.now()));
    return () => clearTimeout(timer);
  },
};

export interface Entry {
  readonly time: number;
  readonly event: core.Event;
}

export interface ConversationOptions {
  readonly model: Model;
  /** Reads whether a reply is a yes. The same model, unless you name a smaller one. */
  readonly reader?: Pick<Model, "read">;
  readonly output: Output;
  /** Values for `given` facts. */
  readonly given?: Readonly<Record<string, unknown>>;
  readonly id?: string;
  readonly clock?: Clock;
  /** What the agent believes the date and time to be, in words. */
  readonly today?: string;
  /** Called after every step, for logs and live views. */
  readonly onStep?: (entry: Entry, state: core.State) => void;
  /** Called with errors from the model and from application code. The conversation goes on. */
  readonly onError?: (error: unknown, where: string) => void;
}

const start: core.State = core.makeState({});

/**
 * One conversation. All decisions are made by the core; this class only carries them out: it calls
 * the model, runs application code, keeps the time and passes words along.
 */
export class Conversation {
  readonly id: string;
  /** Everything that happened, in order. `replay` turns it back into the same state. */
  readonly log: Entry[] = [];

  readonly #agent: Agent;
  readonly #options: ConversationOptions;
  readonly #clock: Clock;
  readonly #tool;
  readonly #thoughts = new Map<number, AbortController>();
  readonly #closing = new AbortController();
  readonly #open = new Set<number>();
  readonly #queue: core.Event[] = [];
  #state = start;
  #time = 0;
  #busy = false;
  #ended = false;
  #cancelAlarm: (() => void) | undefined;

  constructor(agent: Agent, options: ConversationOptions) {
    this.id = options.id ?? crypto.randomUUID();
    this.#agent = agent;
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
    this.#tool = noteTool(agent);
  }

  get state(): core.State {
    return this.#state;
  }

  /** Starts the conversation. The opening line is spoken at once. */
  begin(): this {
    this.tell("today", this.#options.today ?? now());
    for (const [name, value] of Object.entries(this.#options.given ?? {})) this.tell(name, value);
    this.#take({ kind: "begin" });
    return this;
  }

  /** The person started to talk. */
  speaking(): void {
    this.#take({ kind: "speaking" });
  }

  /** The person has probably finished; this is what they said. An answer is prepared in silence. */
  maybe(text: string): void {
    this.#take({ kind: "maybe", text, plain: plain(text) });
  }

  /** The person has finished. `seen` is the last utterance they had seen when they began to write. */
  said(text: string, seen?: number): void {
    this.#take({ kind: "said", text, plain: plain(text), seen: seen ?? null });
  }

  /** They used a button to answer the question that was put in utterance `id`. */
  press(yes: boolean, id: number): void {
    this.#take({ kind: "pressed", yes, turn: id });
  }

  /** All of utterance `id` has been played or shown. */
  heard(id: number): void {
    this.#take({ kind: "heard", id });
  }

  /** Utterance `id` was interrupted, and this is the part that was heard. */
  cut(id: number, text: string): void {
    this.#take({ kind: "cut", id, text });
  }

  /** Supplies a `given` fact, or takes it back with `undefined`. */
  tell(name: string, value: unknown): void {
    if (this.#agent.makers.get(name)?.made.how !== "given") {
      throw new Error(`penny: ${name} is not a given fact of this agent`);
    }
    this.#take({ kind: "told", fact: name, value: value === undefined ? null : valueOf(value) });
  }

  /** The person is gone. Work that changes something is allowed to finish. */
  end(): void {
    this.#ended = true;
    this.#cancelAlarm?.();
    this.#closing.abort();
    for (const thought of this.#thoughts.values()) thought.abort();
  }

  #take(event: core.Event): void {
    this.#queue.push(event);
    if (this.#busy) return;
    this.#busy = true;
    try {
      for (let next = this.#queue.shift(); next !== undefined; next = this.#queue.shift()) this.#step(next);
    } finally {
      this.#busy = false;
    }
  }

  #step(event: core.Event): void {
    if (this.#ended && event.kind !== "ran") return;
    this.#time = Math.max(this.#time, Math.round(this.#clock.now()));
    const entry = { time: this.#time, event };
    this.log.push(entry);
    this.#state = core.step(this.#agent.spec, entry.time, event, this.#state);
    this.#options.onStep?.(entry, this.#state);
    for (const effect of this.#state.out) this.#do(effect);
  }

  #do(effect: core.Effect): void {
    const { output } = this.#options;
    switch (effect.kind) {
      case "think":
        void this.#think(effect);
        return;
      case "forget":
        this.#thoughts.get(effect.id)?.abort();
        this.#thoughts.delete(effect.id);
        if (this.#open.delete(effect.id)) output.close(effect.id);
        return;
      case "say":
        this.#open.add(effect.id);
        output.say(effect.id, effect.text);
        return;
      case "close":
        this.#open.delete(effect.id);
        output.close(effect.id);
        return;
      case "hush":
        output.hush();
        return;
      case "run":
        void this.#run(effect);
        return;
      case "wake":
        this.#cancelAlarm?.();
        this.#cancelAlarm = this.#clock.at(effect.time, () => this.#take({ kind: "tick" }));
        return;
      case "handoff":
        output.handoff?.(effect.reason);
        return;
      case "leave":
        output.leave?.();
        return;
    }
  }

  async #think({ id, prompt, exchange }: core.Effect & { kind: "think" }): Promise<void> {
    const { model, reader = model } = this.#options;
    const abort = new AbortController();
    const { signal } = abort;
    this.#thoughts.set(id, abort);
    if (exchange !== null) {
      const read = async () => reader.read(exchange, signal);
      void read()
        .catch((error: unknown): core.Reading => {
          if (!signal.aborted) this.#fail(error, "reading a reply");
          return "other";
        })
        .then((reading) => {
          if (!signal.aborted) this.#take({ kind: "read", call: id, reading });
        });
    }
    const say = (sentences: string[]) => {
      for (const text of sentences) this.#take({ kind: "spoke", call: id, text });
    };
    try {
      const sentences = new Sentences();
      for await (const chunk of model.reply({ prompt, tool: this.#tool }, signal)) {
        if (signal.aborted) return;
        if (chunk.kind === "text") {
          say(sentences.push(chunk.text));
        } else {
          say(sentences.end());
          this.#take({ kind: "noted", call: id, notes: notesOf(this.#agent, chunk.input) });
        }
      }
      if (signal.aborted) return;
      say(sentences.end());
      this.#take({ kind: "thought", call: id });
    } catch (error) {
      if (signal.aborted) return;
      this.#fail(error, "calling the model");
      this.#take({ kind: "lost", call: id });
    } finally {
      this.#thoughts.delete(id);
    }
  }

  async #run({ id, fact, inputs }: core.Effect & { kind: "run" }): Promise<void> {
    let outcome: core.Outcome;
    try {
      const maker = this.#agent.makers.get(fact)!;
      if (maker.made.how !== "run") throw new Error(`${fact} is not work`);
      const { work, act } = maker.made;
      const signal = act ? new AbortController().signal : this.#closing.signal;
      const key = await keyOf([this.id, fact, inputs.map((i) => [i.fact, i.value.data])]);
      const result = await work.do(valuesOf(maker.needs, inputs), { key, signal });
      if (result instanceof No) outcome = { kind: "no", reason: result.reason };
      else if (result === undefined || result === null) {
        outcome = act ? { kind: "ok", value: valueOf(true) } : { kind: "no", reason: "nothing was found" };
      } else outcome = { kind: "ok", value: valueOf(result, work.text) };
    } catch (error) {
      this.#fail(error, `running ${fact}`);
      outcome = { kind: "broke", reason: "something went wrong" };
    }
    this.#take({ kind: "ran", run: id, outcome });
  }

  #fail(error: unknown, where: string): void {
    const { onError } = this.#options;
    if (onError) onError(error, where);
    else console.error(`penny: error while ${where}:`, error);
  }
}

/** Goes through a log again. The core is a pure function, so this gives the very same state. */
export function replay(agent: Agent, log: readonly Entry[]): core.State {
  return log.reduce((state, { time, event }) => core.step(agent.spec, time, event, state), start);
}

const now = (): string =>
  new Date().toLocaleString("en-US", { dateStyle: "full", timeStyle: "short" });

/** The same work with the same values always has the same key. */
async function keyOf(work: unknown): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(work)));
  return Array.from(new Uint8Array(hash).subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/* What the model writes is checked here, field by field. What makes no sense is reported back. */

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const listOf = (x: unknown): readonly unknown[] => (Array.isArray(x) ? x : []);
const textOf = (x: unknown): string =>
  typeof x === "string" ? x : typeof x === "number" || typeof x === "boolean" ? String(x) : "";
const nameOf = (x: unknown): string | null => (typeof x === "string" && x !== "" ? x : null);

/** @internal */
export function notesOf(agent: Agent, input: unknown): core.Notes {
  const faults: string[] = [];
  const factsOf = (x: unknown): core.Note[] =>
    listOf(x).flatMap((note): core.Note[] => {
      if (!isRecord(note)) return [];
      const fact = textOf(note["fact"]);
      const written = textOf(note["value"]);
      const quote = plain(textOf(note["quote"]));
      const made = agent.makers.get(fact)?.made;
      if (made?.how !== "ask") {
        return [{ fact, value: core.makeValue({ data: "", text: written.trim() }), quote }];
      }
      const read = made.kind.read(written);
      if (read !== undefined) {
        return [{ fact, value: { ...valueOf(read.value), text: read.text }, quote }];
      }
      faults.push(`"${written}" does not work for ${fact}${made.kind.hint === "" ? "" : `; write ${made.kind.hint}`}.`);
      return [];
    });
  const record = isRecord(input) ? input : {};
  return {
    facts: factsOf(record["facts"]),
    want: nameOf(record["want"]),
    drop: nameOf(record["drop"]),
    asked: listOf(record["asked"]).map(textOf),
    suppose: listOf(record["suppose"]).flatMap((x) =>
      isRecord(x) ? [{ fact: textOf(x["fact"]), given: factsOf(x["given"]) }] : [],
    ),
    wait: record["wait"] === true,
    human: record["human"] === true,
    bye: record["bye"] === true,
    faults,
  };
}
