import * as core from "./core.ts";
import { type Agent, chatPace, isChoices, isNo, valueOf, valuesOf } from "./define.ts";
import { Declined, type Model } from "./model.ts";
import { oneLine, plain, Sentences } from "./text.ts";

/**
 * Where the words of the agent go. The output has to report back: `heard(id)` whenever everything
 * it was given for an utterance has been played or shown, and `cut(id, text)` if it was stopped
 * before that. Nothing that needs a yes, or that has to be heard, goes on without it. After a `cut`
 * nothing more follows for that utterance.
 */
export interface Output {
  /** The next words of utterance `id`. Play them after everything that came before. */
  say(id: number, text: string): void;
  /** No more words will follow for utterance `id`. */
  close?(id: number): void;
  /** Stop talking now. */
  hush(): void;
  /** Connect a person. */
  handoff?(reason: string): void;
  /** The conversation has come to its end. Hang up once everything has been played. */
  leave?(): void;
  /** What suits this output, such as `voicePace`. What the author of the agent said comes first. */
  readonly pace?: Partial<core.Pace>;
}

export interface Clock {
  now(): number;
  /** Calls back at `time`, and returns a function that prevents it. */
  at(time: number, call: () => void): () => void;
}

/** The longest that a timer can wait. A longer one would go off at once. */
const longest = 2 ** 31 - 1;

/** The time of this computer. It never goes back, even if somebody sets the clock. */
export const systemClock: Clock = {
  now: () => performance.timeOrigin + performance.now(),
  at(time, call) {
    // Going off too early does no harm: the core then asks to be woken again.
    const timer = setTimeout(call, Math.min(Math.max(0, time - this.now()), longest));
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
  /** Called with errors from the model, the output and application code. The conversation goes on. */
  readonly onError?: (error: unknown, where: string) => void;
}

const start: core.State = core.makeState({});

interface Utterance {
  /** What the output has taken of it. */
  given: string;
  /** How much of that has surely been heard. */
  heard: string;
  /** The output has failed to take the rest. */
  torn: boolean;
  closed: boolean;
}

/**
 * One conversation. All decisions are made by the core; this class only carries them out: it calls
 * the model, runs application code, keeps the time and passes words along.
 */
export class Conversation {
  readonly id: string;
  /** The configuration that the core works with: the agent, at the pace of this output. */
  readonly spec: core.Agent;
  /** Everything that happened, in order. `replay` turns it back into the same state. */
  readonly log: Entry[] = [];

  readonly #agent: Agent;
  readonly #options: ConversationOptions;
  readonly #clock: Clock;
  /** The facts whose values are said aloud. */
  readonly #aloud: ReadonlySet<string>;
  readonly #thoughts = new Map<number, AbortController>();
  readonly #closing = new AbortController();
  /** The utterances that may still go on, and those of which we have yet to learn what was heard. */
  readonly #utterances = new Map<number, Utterance>();
  readonly #queue: core.Event[] = [];
  #state = start;
  #time = 0;
  #busy = false;
  #cancelAlarm: (() => void) | undefined;
  /** An answer that was given while the question was still being read out. */
  #early: { readonly yes: boolean; readonly id: number } | undefined;

  constructor(agent: Agent, options: ConversationOptions) {
    this.id = options.id ?? crypto.randomUUID();
    this.#agent = agent;
    this.#options = options;
    this.#clock = options.clock ?? systemClock;
    this.#aloud = new Set(agent.spec.facts.flatMap(({ how }) => linesOf(how)).flatMap((p) => (p.kind === "value" ? p.facts : [])));
    this.spec = { ...agent.spec, pace: { ...chatPace, ...options.output.pace, ...agent.pace } };
    const problems = core.agentProblems(this.spec);
    if (problems.length > 0) throw new Error(`penny: this output cannot be used:\n- ${problems.join("\n- ")}`);
    if (agent.spec.human && !options.output.handoff) {
      throw new Error("penny: this agent can hand over to a person, so the output needs a `handoff`");
    }
  }

  get state(): core.State {
    return this.#state;
  }

  /** What is known now, with where it came from. */
  get known(): readonly core.Known[] {
    const { known } = this.#state;
    return known.filter((k) => core.look(known, k.fact) !== null);
  }

  /** Starts the conversation. The opening line is spoken at once. */
  begin(): void {
    this.tell("today", this.#options.today ?? now());
    for (const [name, value] of Object.entries(this.#options.given ?? {})) this.tell(name, value);
    this.#take({ kind: "begin" });
  }

  /** The person started to talk. */
  speaking(): void {
    this.#early = undefined; // What they say now counts, and not the key they pressed before.
    this.#take({ kind: "speaking" });
  }

  /** The person has probably finished; this is what they said. An answer is prepared in silence. */
  maybe(text: string): void {
    this.#early = undefined;
    this.#take({ kind: "maybe", text, plain: plain(text) });
  }

  /** The person has finished. `seen` is the last utterance they had seen when they began to write. */
  said(text: string, seen?: number): void {
    this.#early = undefined;
    this.#take({ kind: "said", text, plain: plain(text), seen: seen ?? null });
  }

  /** The utterance with the question that a button or a key would answer now, or null. It may still
   * be on its way to them. */
  get asking(): number | null {
    const { question, talk } = this.#state;
    if (question !== null) return question.turn;
    const line = talk.findLast((t) => t.hearing === "saying" && t.line !== null);
    return line !== undefined && core.agentIsConfirm(this.spec, line.line!) ? line.id : null;
  }

  /** They used a button or a key. A button belongs to the question in utterance `id`; a key on a
   * phone answers whatever is being asked. If the question is still being read out, that stops, and
   * the answer counts if they had heard all the values in it. Otherwise it is asked again. */
  press(yes: boolean, id: number | null = this.asking): void {
    if (id === null) return;
    if (!this.#state.talk.some((t) => t.id === id && t.hearing === "saying")) {
      return this.#take({ kind: "pressed", yes, turn: id });
    }
    this.#early = { yes, id };
    this.#take({ kind: "speaking" });
  }

  /** Now it is certain how much of the question they had heard when they pressed. */
  #settle(event: core.Event): void {
    if (this.#early === undefined || (event.kind !== "heard" && event.kind !== "cut")) return;
    const { yes, id } = this.#early;
    if (event.id !== id) return;
    this.#early = undefined;
    if (this.#state.question?.turn === id) this.press(yes, id);
    else this.said("");
  }

  /** All that there is of utterance `id` so far has been played or shown. */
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

  /** The person is gone. Nothing new is started, and an act that is under way may finish. */
  end(): void {
    this.#take({ kind: "gone" });
  }

  #take(event: core.Event): void {
    this.#queue.push(event);
    if (this.#busy) return;
    this.#busy = true;
    try {
      for (let next = this.#queue.shift(); next !== undefined; next = this.#queue.shift()) {
        this.#step(next);
        this.#settle(next);
      }
    } finally {
      this.#busy = false;
    }
  }

  #step(happened: core.Event): void {
    if (this.#state.over && happened.kind !== "ran") return;
    const event = this.#report(happened);
    this.#time = Math.max(this.#time, Math.round(this.#clock.now()));
    const entry = { time: this.#time, event };
    this.log.push(entry);
    this.#state = core.step(this.spec, entry.time, event, this.#state);
    this.#try("reporting a step", () => this.#options.onStep?.(entry, this.#state));
    for (const effect of this.#state.out) {
      const done = this.#try("using the output", () => this.#do(effect));
      if (!done && effect.kind === "say") this.#tear(effect.id);
    }
    if (event.kind === "cut") {
      this.#try("using the output", () => this.#close(event.id));
      this.#utterances.delete(event.id);
    }
    if (this.#state.over) {
      this.#cancelAlarm?.();
      this.#closing.abort();
    }
  }

  /** Keeps track of what has been heard. All that was taken of an utterance is not all of it if the
   * output has failed to take the rest. */
  #report(event: core.Event): core.Event {
    const utterance = event.kind === "heard" ? this.#utterances.get(event.id) : undefined;
    if (event.kind !== "heard" || utterance === undefined) return event;
    utterance.heard = utterance.given;
    if (utterance.closed) this.#utterances.delete(event.id);
    return utterance.torn ? { kind: "cut", id: event.id, text: utterance.heard } : event;
  }

  /** The output has failed to take more of an utterance. If it is still busy with what it took before,
   * it will report that, and until then it can be told to stop. */
  #tear(id: number): void {
    const utterance = this.#utterances.get(id)!;
    utterance.torn = true;
    if (utterance.heard === utterance.given) this.cut(id, utterance.heard);
  }

  #close(id: number): void {
    const utterance = this.#utterances.get(id);
    if (utterance === undefined || utterance.closed) return;
    utterance.closed = true;
    if (utterance.heard === utterance.given) this.#utterances.delete(id);
    this.#options.output.close?.(id);
  }

  /** Code that is not ours must not stop the rest of a step. */
  #try(where: string, call: () => void): boolean {
    try {
      call();
      return true;
    } catch (error) {
      this.#fail(error, where);
      return false;
    }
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
        this.#close(effect.id);
        return;
      case "say": {
        const utterance = this.#utterances.get(effect.id) ?? { given: "", heard: "", torn: false, closed: false };
        this.#utterances.set(effect.id, utterance);
        if (utterance.torn) return;
        output.say(effect.id, effect.text);
        utterance.given += effect.text;
        return;
      }
      case "close":
        this.#close(effect.id);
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
      for await (const chunk of model.reply({ prompt }, signal)) {
        if (signal.aborted) return;
        if (chunk.kind === "text") {
          say(sentences.push(chunk.text));
          continue;
        }
        say(sentences.end());
        if (chunk.kind === "note") {
          this.#take({ kind: "noted", call: id, notes: notesOf(this.#agent, chunk.input, chunk.stray, this.#state.known) });
        }
      }
      if (signal.aborted) return;
      say(sentences.end());
      this.#take({ kind: "thought", call: id });
    } catch (error) {
      if (signal.aborted) return;
      this.#fail(error, "calling the model");
      this.#take({ kind: "lost", call: id, declined: error instanceof Declined });
    } finally {
      this.#thoughts.delete(id);
    }
  }

  async #run({ id, fact, inputs }: core.Effect & { kind: "run" }): Promise<void> {
    this.#take({ kind: "ran", run: id, outcome: await this.#work(id, fact, inputs) });
  }

  async #work(id: number, fact: string, inputs: readonly core.Input[]): Promise<core.Outcome> {
    const maker = this.#agent.makers.get(fact)!;
    try {
      if (maker.made.how !== "run") throw new Error(`${fact} is not work`);
      const { work, act } = maker.made;
      const signal = act ? new AbortController().signal : this.#closing.signal;
      const result: unknown = await work.do(valuesOf(maker.needs, inputs), { key: `${this.id}-${id}`, signal });
      if (act && result === undefined) return { kind: "ok", value: valueOf(true) };
      if (act && (result === null || result === false)) return { kind: "no", reason: "it did not work" };
      if (result === undefined || result === null) return { kind: "no", reason: "nothing was found" };
      if (typeof result === "object" && !isChoices(result) && !work.text && this.#aloud.has(fact)) {
        this.#fail(new Error(`${fact} is said aloud, so it needs a \`text\``), `running ${fact}`);
      }
      return { kind: "ok", value: valueOf(result, work.text) };
    } catch (error) {
      if (isNo(error)) return { kind: "no", reason: error.reason };
      if (this.#act(fact) || !this.#closing.signal.aborted) this.#fail(error, `running ${fact}`);
      return { kind: "broke", reason: "something went wrong" };
    }
  }

  #act(fact: string): boolean {
    return core.agentIsAct(this.spec, fact);
  }

  #fail(error: unknown, where: string): void {
    const { onError } = this.#options;
    try {
      if (onError) return onError(error, where);
    } catch (another) {
      console.error("penny: error in onError:", another);
    }
    console.error(`penny: error while ${where}:`, error);
  }
}

/** Goes through a log again. The core is a pure function, so this gives the very same state. */
export function replay(spec: core.Agent, log: readonly Entry[]): core.State {
  return log.reduce((state, { time, event }) => core.step(spec, time, event, state), start);
}

const linesOf = (how: core.How): core.Line => {
  if (how.kind === "run") return [...how.work.wait, ...how.work.done];
  return how.kind === "say" || how.kind === "confirm" ? how.line : [];
};

const now = (): string =>
  new Date().toLocaleString("en-US", { dateStyle: "full", timeStyle: "short" });

/* What the model writes is checked here, field by field. What makes no sense is reported back. */

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const textOf = (x: unknown): string =>
  typeof x === "string" ? x : typeof x === "number" || typeof x === "boolean" ? String(x) : "";
const isText = (x: unknown): boolean => ["string", "number", "boolean"].includes(typeof x);

/** The text of the choice that the model has written down. It may have shortened it, as long as that fits only one. */
function choiceIn(items: readonly core.Item[], written: string): string {
  const padded = (text: string): string => ` ${plain(text)} `;
  if (written === "" || items.some((i) => i.text === written)) return written;
  const fitting = items.filter((i) => padded(i.text).includes(padded(written)));
  return fitting.length === 1 ? fitting[0]!.text : written;
}

/** @internal */
export function notesOf(agent: Agent, input: unknown, stray = false, known: readonly core.Known[] = []): core.Notes {
  const faults: string[] = [];
  const record = isRecord(input) ? input : {};
  if (!isRecord(input)) faults.push("The note was not a JSON object.");
  if (stray) faults.push("They did not hear what you wrote behind the note. Words come before it.");
  const rest = new Set(Object.keys(record));

  /** A list in the note. One thing by itself will do as well. */
  const listOf = (from: Record<string, unknown>, name: string, fits: (x: unknown) => boolean, what: string): unknown[] => {
    rest.delete(name);
    const value = from[name];
    const all = value === undefined || value === null || value === "" ? [] : Array.isArray(value) ? value : [value];
    if (!all.every(fits)) faults.push(`"${name}" has to be a list of ${what}.`);
    return all.filter(fits);
  };
  const namesOf = (name: string): string[] => listOf(record, name, isText, "names").map(textOf).filter((x) => x !== "");
  const flag = (name: string): boolean => {
    rest.delete(name);
    const value = record[name] ?? false;
    if (![true, false, "true", "false"].includes(value as boolean)) faults.push(`"${name}" has to be true or left out.`);
    return value === true || value === "true";
  };
  const isNote = (x: unknown): boolean => isRecord(x) && isText(x["fact"]) && isText(x["value"]);

  const factsOf = (from: Record<string, unknown>, name: string): core.Note[] =>
    (listOf(from, name, isNote, 'objects with "fact", "value" and "quote"') as Record<string, unknown>[]).flatMap((note): core.Note[] => {
      const fact = textOf(note["fact"]);
      const written = textOf(note["value"]);
      const quote = plain(textOf(note["quote"]));
      const made = agent.makers.get(fact)?.made;
      if (made === undefined) {
        faults.push(`There is nothing called "${fact}" to note.`);
        return [];
      }
      if (made.how !== "ask") {
        const items = made.how === "pick" ? known.find((k) => k.fact === made.list)?.value.items : undefined;
        return [{ fact, value: core.makeValue({ data: "", text: choiceIn(items ?? [], oneLine(written)) }), quote }];
      }
      const read = made.kind.read(written);
      if (read !== undefined) {
        return [{ fact, value: { ...valueOf(read.value), text: read.text }, quote }];
      }
      faults.push(`"${written}" does not work for ${fact}${made.kind.hint === "" ? "" : `; write ${made.kind.hint}`}.`);
      return [];
    });
  const notes = {
    facts: factsOf(record, "facts"),
    want: namesOf("want"),
    drop: namesOf("drop"),
    asked: namesOf("asked"),
    suppose: (listOf(record, "suppose", isRecord, 'objects with "fact" and "given"') as Record<string, unknown>[])
      .map((x) => ({ fact: textOf(x["fact"]), given: factsOf(x, "given") })),
    wait: flag("wait"),
    human: flag("human"),
    bye: flag("bye"),
    faults,
  };
  for (const name of rest) faults.push(`A note has no "${name}".`);
  return notes;
}
