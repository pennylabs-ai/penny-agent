import * as core from "./core.ts";
import { type Clock, Conversation, type ConversationOptions, systemClock } from "./conversation.ts";
import { type Agent } from "./define.ts";
import { type Delay, delays } from "./delays.ts";
import type { Model } from "./model.ts";
import { type Said, transcript } from "./transcript.ts";

/** Something to try with a real model: who calls, and what has to come of it. */
export interface Eval {
  /** What should happen, in a few words. */
  readonly name: string;
  /**
   * Who they are, what they want and how they behave. A model plays them, so every trial goes a little
   * differently. A list is said word for word instead, one line after each reply. A function in it does
   * something else with the conversation, such as `(talk) => talk.press(true)`, or checks how things stand.
   */
  readonly person: string | readonly (string | ((talk: Conversation) => void | Promise<void>))[];
  /** Values for `given` facts. */
  readonly given?: Readonly<Record<string, unknown>>;
  /** For this one, another agent: one whose systems are down, for example. */
  readonly agent?: () => Agent;
  /** What has to be true afterwards, whatever was said. Throw if it is not, for example with `node:assert`. */
  readonly check?: (outcome: Outcome) => void | Promise<void>;
  /** What cannot be checked by code: statements about the conversation, which a model reads and confirms. */
  readonly judge?: readonly string[];
}

/** What came of one conversation. */
export interface Outcome {
  /** The values with which an act was done, once for every time that it was done. They are what your `do`
   * was given, so this tells what really happened, and not what the model said. */
  done(act: string): Record<string, unknown>[];
  /** What was known in the end. */
  readonly known: Readonly<Record<string, unknown>>;
  /** It was handed to a person. */
  readonly handedOver: boolean;
  readonly transcript: readonly Said[];
  readonly talk: Conversation;
}

export interface Trial {
  readonly eval: Eval;
  /** What went wrong. If there is nothing here, it has passed. */
  readonly problems: readonly string[];
  /** What the judge made of each statement, and why. */
  readonly verdicts: readonly Verdict[];
  readonly transcript: readonly Said[];
  readonly delays: readonly Delay[];
  /** Not there if the agent could not even be made. */
  readonly talk?: Conversation;
}

export interface Verdict {
  readonly statement: string;
  /** Undefined if it could not be judged. */
  readonly holds: boolean | undefined;
  readonly why: string;
}

export interface EvalOptions extends Pick<ConversationOptions, "model" | "reader" | "today"> {
  /** Plays the people. The same model, unless you name another. */
  readonly person?: Pick<Model, "reply">;
  /** Reads the conversations and judges them. The same model, unless you name another. */
  readonly judge?: Pick<Model, "reply">;
  /** How often each one is tried. A model does not do the same every time, so once tells little. */
  readonly times?: number;
  /** How many conversations are held at the same time. */
  readonly atOnce?: number;
  /** The pace to hold them at: that of a chat, unless you say `voicePace`. */
  readonly pace?: Partial<core.Pace>;
  /** Called after each trial. */
  readonly onTrial?: (trial: Trial) => void;
}

/** Nobody asks for so much. If it goes on after that, it goes round in circles. */
const mostTurns = 20;
/** Nobody waits for so long, in milliseconds. */
const mostPatience = 120_000;
/** So long the models that play and judge may take for one answer, and so often they are asked for it. */
const patience = 30_000;
const mostTries = 3;
/** What the model that plays a person writes to do something else than talk. */
const hangUp = "<hang-up>";
const buttons = { yes: "<press-yes>", no: "<press-no>" };

/**
 * Lets people who are played by a model talk to an agent, and checks what comes of it. Give a function
 * that makes the agent if your `do` functions share something, so that each trial starts afresh.
 */
export async function evaluate(agent: Agent | (() => Agent), evals: readonly Eval[], options: EvalOptions): Promise<Trial[]> {
  const { times = 1, atOnce = 4, onTrial } = options;
  const todo = evals.flatMap((one) => Array.from({ length: times }, () => one));
  const trials: Trial[] = [];
  let next = 0;
  const work = async (): Promise<void> => {
    while (next < todo.length) {
      const i = next++;
      const one = todo[i]!;
      trials[i] = await hold(one.agent ?? (typeof agent === "function" ? agent : () => agent), one, options)
        .catch((error: unknown): Trial => ({ eval: one, problems: [messageOf(error)], verdicts: [], transcript: [], delays: [] }));
      onTrial?.(trials[i]);
    }
  };
  await Promise.all(Array.from({ length: atOnce }, work));
  return trials;
}

async function hold(make: () => Agent, one: Eval, options: EvalOptions): Promise<Trial> {
  const { model, reader = model, person = model, judge = model, today, pace } = options;
  const problems: string[] = [];
  let handedOver = false;
  let left = false;
  let wake: (() => void) | undefined;
  const clock = new PausableClock();
  const talk: Conversation = new Conversation(make(), {
    model, reader, clock, ...(today !== undefined && { today }), given: one.given ?? {},
    output: {
      ...(pace && { pace }),
      say: (id) => talk.heard(id),
      hush() {},
      handoff: () => void (handedOver = true),
      leave: () => void (left = true),
    },
    onStep: () => wake?.(),
    // An error in application code may be what is being tried.
    onError: (error, where) => void (where.startsWith("running ") || problems.push(`error while ${where}: ${String(error)}`)),
  });
  const waitWhile = async (busy: () => boolean, problem: () => string): Promise<void> => {
    let gaveUp = false;
    const timer = setTimeout(() => {
      gaveUp = true;
      wake?.();
    }, mostPatience);
    while (busy() && !gaveUp) await new Promise<void>((done) => (wake = done));
    clearTimeout(timer);
    wake = undefined;
    if (gaveUp) throw new Error(`${problem()} after ${mostPatience / 1000} seconds`);
  };
  /** Resolves when the agent has said all that it has to say, and waits for them. */
  const settled = (): Promise<void> => waitWhile(
    () => !talk.state.over && (talk.state.thought !== null || core.coming(talk.spec, talk.state)),
    () => "the agent had not answered",
  );
  /** Resolves when everything that changes something is done, or has failed. Before that, nobody can tell what came of it. */
  const done = (): Promise<void> => {
    const acts = (): string[] => talk.state.runs.map((r) => r.fact).filter((fact) => core.agentIsAct(talk.spec, fact));
    return waitWhile(() => acts().length > 0, () => `${acts().join(" and ")} was still going on`);
  };
  const converse = async (): Promise<void> => {
    talk.begin();
    await settled();
    for (let turn = 0; !left && !handedOver; turn++) {
      if (turn === mostTurns) throw new Error(`it was still going on after ${mostTurns} turns`);
      // While they make up their mind, the agent may go on. What they say then is no answer to that.
      const seen = talk.state.talk.findLast((t) => t.who === "agent")?.id;
      const { asking } = talk;
      const steps = talk.log.length;
      const next = typeof one.person === "string" ? await clock.pausedFor(play(person, one.person, talk)) : one.person[turn];
      if (next === undefined) return;
      if (typeof next === "function") await next(talk);
      else {
        const text = [hangUp, ...Object.values(buttons)].reduce((all, mark) => all.replaceAll(mark, ""), next).trim();
        if (text !== "") talk.said(text, seen);
        if (next.includes(buttons.yes)) talk.press(true, asking);
        else if (next.includes(buttons.no)) talk.press(false, asking);
        if (talk.log.length === steps && !next.includes(hangUp)) {
          // They stay silent. That may go on until the agent checks in, if it ever does.
          if (talk.spec.pace.quiet === 0) return;
          const { nextId } = talk.state;
          await waitWhile(() => !talk.state.over && talk.state.nextId === nextId, () => "nobody had said anything");
        }
      }
      await settled();
      // Whoever is asked something on their way out still answers.
      if (typeof next === "string" && next.includes(hangUp) && talk.state.question === null) return;
    }
  };
  const failed = (error: unknown): void => void problems.push(messageOf(error));
  // What is done quietly in the background may lead to more of it, so there is a moment for that before they are gone.
  await converse().then(done).then(settled).catch(failed);
  talk.end();
  await done().catch(failed);

  const all = transcript(talk.spec, talk.log);
  const outcome: Outcome = {
    done: (act) => {
      if (!core.agentIsAct(talk.spec, act)) throw new Error(`this agent has no act called ${act}`);
      return talk.state.deeds.filter((d) => d.fact === act).map((d) => valuesIn(d.inputs.filter((i) => !core.agentIsConfirm(talk.spec, i.fact))));
    },
    known: valuesIn(talk.known),
    handedOver, transcript: all, talk,
  };
  try {
    await one.check?.(outcome);
  } catch (error) {
    problems.push(messageOf(error));
  }
  const verdicts = await Promise.all((one.judge ?? []).map((statement) => confirm(judge, statement, all)));
  for (const { statement, holds, why } of verdicts) {
    if (holds !== true) problems.push(`${holds === false ? "not true" : "could not be judged"}: ${JSON.stringify(statement)} ${why}`);
  }
  return { eval: one, problems, verdicts, transcript: all, delays: delays(talk.spec, talk.log), talk };
}

/** Stands still while a model makes up what somebody says next. Otherwise the agent would ask whether they are still
 * there, or hang up, because that model is slow. */
class PausableClock implements Clock {
  #lost = 0;
  #pausedAt: number | undefined;
  readonly #due = new Set<() => void>();

  now(): number {
    return (this.#pausedAt ?? systemClock.now()) - this.#lost;
  }

  at(time: number, call: () => void): () => void {
    const ring = (): void => void (this.#pausedAt === undefined ? call() : this.#due.add(ring));
    const cancel = systemClock.at(time + this.#lost, ring);
    return () => {
      cancel();
      this.#due.delete(ring);
    };
  }

  async pausedFor<T>(work: Promise<T>): Promise<T> {
    this.#pausedAt = systemClock.now();
    try {
      return await work;
    } finally {
      this.#lost += systemClock.now() - this.#pausedAt;
      this.#pausedAt = undefined;
      // They are too early by now, which does no harm.
      const due = [...this.#due];
      this.#due.clear();
      for (const ring of due) ring();
    }
  }
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const valuesIn = (values: readonly { readonly fact: string; readonly value: core.Value }[]): Record<string, unknown> =>
  Object.fromEntries(values.map(({ fact, value }) => [fact, value.data === "" ? value.text : JSON.parse(value.data)]));

/** An answer from a model that is not the one on trial. If it hangs, it is asked again: that says nothing about the agent. */
const wordsOf = async (model: Pick<Model, "reply">, who: string, prompt: core.Prompt, tries = 1): Promise<string> => {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${who} did not answer within ${patience / 1000} seconds, ${mostTries} times in a row`));
      stop.abort();
    }, patience);
  });
  const reading = async (): Promise<string> => {
    let words = "";
    for await (const chunk of model.reply({ prompt }, stop.signal)) if (chunk.kind === "text") words += chunk.text;
    return words.trim();
  };
  // Not every model listens to the signal.
  return Promise.race([reading(), tooLong]).finally(() => clearTimeout(timer)).catch((error: unknown) => {
    if (!stop.signal.aborted || tries === mostTries) throw error;
    return wordsOf(model, who, prompt, tries + 1);
  });
};

/** What somebody like that would say next. */
const play = (model: Pick<Model, "reply">, who: string, { spec, state, known }: Conversation): Promise<string> => {
  const button = state.question !== null && core.agentWantsButton(spec, state.question.fact);
  return wordsOf(model, "the model that plays the person", {
    system: [
      "You play a person who talks to an assistant. You are never the assistant. Stay in your role, and do not mention that you play it.",
      `Who you are, what you want and how you behave:\n${who}`,
      `Today is ${known.find((k) => k.fact === "today")?.value.text}.`,
      [
        "How you talk:",
        "- Like people do on the phone: one or two short sentences, in plain words.",
        "- You say what you want, and answer what you are asked. You do not tell everything at once unless that is how you are.",
        "- What is not written above you do not know, or you say something harmless that fits. You do not invent names, numbers or dates.",
        `- You stay until what you want is really done, or it is clear that you will not get it. Only then say goodbye in a few words, and write ${hangUp} behind them.`,
      ].join("\n"),
    ].join("\n\n"),
    // For this model, the assistant is the one who talks to it.
    messages: state.talk.filter((t) => t.text !== "").map((t) => ({ who: t.who === "person" ? "agent" : "person", text: t.text })),
    situation: [
      ...(button ? [`On your screen there are two buttons for the last question. To press one, write only ${buttons.yes} or ${buttons.no}.`] : []),
      "Write what you say next, and nothing else.",
    ].join("\n"),
  });
};

/** Has a model read the conversation. The reason comes first, so that the verdict follows from it. */
async function confirm(model: Pick<Model, "reply">, statement: string, lines: readonly Said[]): Promise<Verdict> {
  const prompt: core.Prompt = {
    system: [
      "You check conversations between a person and an assistant. `them` is the person. `model` and `engine` are both the assistant. `code` is what the software behind it has found or done, and `app` is what it was told by an application.",
      "You are given a statement about the conversation. Decide whether it is true, from what is written there and nothing else.",
      "First write one short sentence that says what decides it. Then write TRUE or FALSE on a line of its own: TRUE if the statement as a whole is true, also if it says that something did not happen.",
    ].join("\n"),
    messages: [],
    situation: `The conversation:\n\n${lines.map(({ who, text }) => `${who}: ${text}`).join("\n")}\n\nThe statement: ${statement}`,
  };
  try {
    const words = await wordsOf(model, "the judge", prompt);
    const [last, verdict] = /[\s*_"`]*\b(true|false)\W*$/i.exec(words) ?? [];
    const why = words.slice(0, words.length - (last?.length ?? 0)).replaceAll(/\s+/g, " ").trim();
    return { statement, holds: verdict === undefined ? undefined : verdict.toLowerCase() === "true", why };
  } catch (error) {
    return { statement, holds: undefined, why: String(error) };
  }
}
