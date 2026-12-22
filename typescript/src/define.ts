import * as core from "./core.ts";
import { type Kind, text as anything } from "./kinds.ts";
import { oneLine } from "./text.ts";

/*
 * The configuration language. Everything an agent can know or do is a fact, made by one of the
 * functions below. `needs` says what must be known first, and its keys name the facts.
 */

type May<T> = T | Promise<T>;

declare const type: unique symbol;

/** Something the agent can know or do. `T` is what application code receives for it. */
export interface Fact<T> {
  readonly [type]?: T;
  readonly about: string;
}

/** A fact together with a test that it has to pass. */
export interface Condition<T> {
  readonly [type]?: T;
  readonly fact: Fact<T>;
  readonly test: core.Test;
}

/** A fact, a condition, or several conditions on the same fact that must all hold. */
export type Need = Fact<any> | Condition<any> | readonly Condition<any>[];

type Way = Readonly<Record<string, Need>>;

/** Any one of these will do. */
export interface Either<W extends readonly Way[] = readonly Way[]> {
  readonly ways: W;
}

export type Needs = Readonly<Record<string, Need | Either>>;

type ValueOf<N> = N extends Fact<infer T>
  ? T
  : N extends Condition<infer T>
    ? T
    : N extends readonly Condition<infer T>[]
      ? T
      : N extends Either<infer W>
        ? Some<W[number]>
        : never;

type KeysOf<W> = W extends unknown ? keyof W : never;
type At<W, K> = W extends unknown ? (K extends keyof W ? ValueOf<W[K]> : never) : never;
type Some<W> = { readonly [K in KeysOf<W>]?: At<W, K> };

/** What `do` receives: the value of every fact it needs, under the same name. For an `either`, it
 * is an object with the facts of every way that holds. */
export type Values<N extends Needs> = { readonly [K in keyof N]: ValueOf<N[K]> };

/** What is left of a value once it has been stored as JSON: a `Date` becomes a string. */
export type Plain<T> = 0 extends 1 & T
  ? T
  : T extends string | number | boolean | null | undefined
    ? T
    : T extends Choices<infer I>
      ? Choices<Plain<I>>
      : T extends { toJSON(): infer J }
        ? Plain<J>
        : T extends (...args: never[]) => unknown
          ? never
          : T extends object
            ? { readonly [K in keyof T]: Plain<T[K]> }
            : T;

/* An application can end up with two copies of this package. So these are not recognised by their
class, which each copy has for itself, but by a mark that all copies share. */
const mark: unique symbol = Symbol.for("penny-agent.mark");
const marked = (x: unknown, as: string): boolean =>
  typeof x === "object" && x !== null && mark in x && x[mark] === as;

/** @internal */
export const isNo = (x: unknown): x is No => marked(x, "no");
/** @internal */
export const isChoices = (x: unknown): x is Choices<unknown> => marked(x, "choices");

/** @internal */
export class No {
  readonly [mark] = "no";
  readonly reason: string;
  constructor(reason: string) {
    this.reason = reason;
  }
}

/** A clear no from application code, with a reason that the model can explain:
 * `find(phone) ?? no("no customer has that number")`. Anything else that is thrown counts as an
 * error, after which nobody knows what has happened. */
export const no = (reason: string): never => {
  throw new No(reason);
};

/** A list to pick from. */
export class Choices<T> {
  /** @internal */
  readonly [mark] = "choices";
  readonly items: readonly { readonly value: T; readonly text: string }[];
  constructor(items: readonly { readonly value: T; readonly text: string }[]) {
    this.items = items;
  }
}

/** A list for `pick` to pick from. `text` is what is said aloud and shown to the model. No two may
 * read the same: add what tells them apart, like the last digits of an account. */
export const choices = <T>(items: readonly T[], text: (item: T) => string): Choices<T> =>
  new Choices(items.map((value) => ({ value, text: oneLine(text(value)) })));

/** What `do` receives besides the values. */
export interface Call {
  /** Different for every piece of work. Pass it on to whatever does the work, so that a retry of
   * yours does not do it twice. */
  readonly key: string;
  /** Aborted when the conversation ends, but only for lookups: an act may finish. */
  readonly signal: AbortSignal;
}

interface Limits<N extends Needs> {
  /** What must be known first. */
  readonly needs?: N;
  /** How long it stays true, in milliseconds. After that they have to say it again. */
  readonly lasts?: number;
  /** Tells the model that it is known, but not what it is. */
  readonly secret?: boolean;
}

interface Work<N extends Needs, T> {
  /** What must be known first. */
  readonly needs?: N;
  /** Tells the model that it is known, but not what it is. */
  readonly secret?: boolean;
  /** Your code. It can be async: the conversation goes on while it works. Call `no("…")` if the answer is no. */
  do(values: Values<N>, call: Call): May<T | void | null | undefined>;
  /** How the result is said aloud and shown to the model. */
  readonly text?: (value: NoInfer<T>) => string;
  /** For a lookup, said if it takes a while. For an act that they are waiting for, said as soon as it
   * starts. */
  readonly wait?: string;
  /** How long it may take, in milliseconds. */
  readonly limit?: number;
  /** After so many attempts that came to nothing it is not tried again in this conversation. Set it
   * wherever someone could guess, such as a PIN. Unless you do, only errors count, up to three. */
  readonly tries?: number;
}

type Made =
  | { readonly how: "ask"; readonly kind: Kind<any>; readonly guess: boolean }
  | { readonly how: "pick"; readonly list: string }
  | { readonly how: "run"; readonly act: boolean; readonly work: Work<any, any>; readonly done: string; readonly changes: readonly Fact<any>[] | undefined }
  | { readonly how: "say"; readonly line: string }
  | { readonly how: "confirm"; readonly line: string; readonly button: boolean }
  | { readonly how: "know"; readonly text: string }
  | { readonly how: "given"; readonly chosen: boolean };

interface Maker extends Fact<any> {
  readonly made: Made;
  readonly needs: Needs;
  readonly lasts?: number | undefined;
  readonly secret?: boolean | undefined;
}

const fact = <T>(about: string, made: Made, limits: Limits<any> = {}): Fact<T> => {
  const { needs = {}, lasts, secret } = limits;
  const maker: Maker = { about, made, needs, lasts, secret };
  return maker;
};

/** The person tells us. The model has to quote the words in which they did. */
export function ask(about: string): Fact<string>;
export function ask<T, N extends Needs = {}>(
  about: string,
  options: Limits<N> & { readonly as: Kind<T> },
): Fact<Plain<T>>;
export function ask<N extends Needs = {}>(about: string, options: Limits<N>): Fact<string>;
export function ask(about: string, options: Limits<any> & { as?: Kind<unknown> } = {}): Fact<any> {
  return fact(about, { how: "ask", kind: options.as ?? anything, guess: false }, options);
}

/** The model works it out for itself, like a search query or a summary. Needing it means that you
 * accept the model's judgement. */
export function infer(about: string): Fact<string>;
export function infer<T, N extends Needs = {}>(
  about: string,
  options: Limits<N> & { readonly as: Kind<T> },
): Fact<Plain<T>>;
export function infer<N extends Needs = {}>(about: string, options: Limits<N>): Fact<string>;
export function infer(about: string, options: Limits<any> & { as?: Kind<unknown> } = {}): Fact<any> {
  return fact(about, { how: "ask", kind: options.as ?? anything, guess: true }, options);
}

/** The person picks one of the choices that application code offered: `pick("which visit", { visits })`. */
export function pick<T, N extends Needs = {}>(
  about: string,
  from: Readonly<Record<string, Fact<Choices<T>>>>,
  options: Limits<N> = {},
): Fact<T> {
  const [list, ...more] = Object.keys(from);
  if (list === undefined || more.length > 0) {
    throw new Error(`penny: pick("${about}") takes exactly one list, like pick("…", { visits })`);
  }
  return fact(about, { how: "pick", list }, { ...options, needs: { ...options.needs, ...from } });
}

/** Application code finds it out. Runs by itself as soon as it is needed and possible, and again
 * when anything it was made from changes. */
export function lookup<T, N extends Needs = {}>(
  about: string,
  work: Work<N, T> & {
    /** How long the result is good for, in milliseconds, before it is looked up again. */
    readonly refresh?: number;
  },
): Fact<Plain<T>> {
  const { needs = {}, secret, refresh } = work;
  const made: Made = { how: "run", act: false, work, done: "", changes: undefined };
  return fact(about, made, { needs, ...(secret && { secret }), ...(refresh !== undefined && { lasts: refresh }) });
}

/** Application code does something that matters, once, and only with everything it needs. */
export function act<T = true, N extends Needs = {}>(
  about: string,
  work: Work<N, T> & {
    /** Read out before it is done, with the values in it: `"Move {visit} to {time}?"`. It is done
     * only after a yes to exactly that. `false` does it without asking. */
    readonly confirm: string | false;
    /** Accept only a button or a key press as a yes, never spoken or written words. */
    readonly button?: boolean;
    /** Said when it is done. It can use the result: `{reschedule}`. */
    readonly done?: string;
    /** What is out of date afterwards. Unless you say, everything that was looked up and that is
     * not secret. */
    readonly changes?: readonly Fact<any>[];
  },
): Fact<Plain<T>> {
  const { confirm, button = false, done = "", changes, needs = {}, secret } = work;
  const made: Made = { how: "run", act: true, work, done, changes };
  const limits = secret ? { secret } : {};
  if (confirm === false) return fact(about, made, { ...limits, needs });
  const agreed = fact<true>(about, { how: "confirm", line: confirm, button }, { needs });
  return fact(about, made, { ...limits, needs: { ...needs, [consent]: agreed } });
}

/** Exact words that the person has to hear in full, such as a legal notice. */
export function say<N extends Needs = {}>(line: string, options: Omit<Limits<N>, "secret"> = {}): Fact<true> {
  return fact(line, { how: "say", line }, options);
}

/** Reference text. With `needs`, the model does not see it until they are met. */
export function know<N extends Needs = {}>(
  about: string,
  text: string,
  options: Pick<Limits<N>, "needs"> = {},
): Fact<any> {
  return fact(about, { how: "know", text }, options);
}

/** Your application supplies it, like the customer who is signed in. */
export function given<T>(
  about: string,
  options: Pick<Limits<{}>, "lasts" | "secret"> & {
    /** They choose it in your application, like the bike that they have open. What was done for one
     * is not done for another. Unless you say so, a new value is no reason to do anything again: it
     * may have come of the work itself, like a balance after a payment. */
    readonly chosen?: boolean;
  } = {},
): Fact<Plain<T>> {
  const { chosen = false, ...limits } = options;
  return fact(about, { how: "given", chosen }, limits);
}

/*
 * Conditions. Needing a fact by itself means that it is known and is not `false`. There is no "not
 * known": a missing value never opens anything.
 */

const when = <T>(fact: Fact<T>, test: core.Test): Condition<T> => ({ fact, test });

/** It is known, whatever it is, even `false`. */
export const answered = <T>(fact: Fact<T>): Condition<T> => when(fact, { kind: "known" });
export const is = <T>(fact: Fact<T>, value: NoInfer<T>): Condition<T> =>
  when(fact, { kind: "is", data: encode(value) });
export const isNot = <T>(fact: Fact<T>, value: NoInfer<T>): Condition<T> =>
  when(fact, { kind: "isNot", data: encode(value) });
export const atMost = (fact: Fact<number>, limit: number): Condition<number> =>
  when(fact, { kind: "atMost", limit: limitOf(limit) });
export const atLeast = (fact: Fact<number>, limit: number): Condition<number> =>
  when(fact, { kind: "atLeast", limit: limitOf(limit) });

/** `either({ approval }, { discount: atMost(discount, 10) })`. Everything inside one way must hold.
 * If none of them holds yet, the engine goes for the way that they are on, or else for the first that is
 * still open. A way on which they would have to take something back, or that waits for your application,
 * comes after those. */
export const either = <W extends readonly Way[]>(...ways: W): Either<W> => ({ ways });

export interface AgentOptions {
  /** Who it is, in the second person: "You are Penny, the AI receptionist at Elm Dental." */
  readonly role: string;
  /** Its first words. Say here that it is an AI. */
  readonly opening?: string;
  /** What people can ask it for. */
  readonly can?: Readonly<Record<string, Fact<any>>>;
  /** Reference text: a string, or `know(…)` if it should stay hidden until something is met. */
  readonly knows?: Readonly<Record<string, Fact<any> | string>>;
  /** Facts to note, look up or tell without being asked, as soon as that is possible. */
  readonly always?: Readonly<Record<string, Fact<any>>>;
  /** Advice. It is followed most of the time. What must always hold belongs in `needs`. */
  readonly guidance?: readonly string[];
  /** Whether the conversation can be handed to a person. Then your output needs a `handoff`. */
  readonly human?: boolean;
  /** How long a silence may last. The defaults differ between chat and voice. */
  readonly pace?: Partial<core.Pace>;
  /** Said if a silence has to be broken before the model has found words. */
  readonly fillers?: readonly string[];
  /** Said if the model cannot be reached. */
  readonly fallback?: string;
  /** Leave out the built-in advice on how to hold a conversation. */
  readonly bare?: boolean;
}

/** An agent that has been checked and is ready to talk. */
export interface Agent {
  /** The whole configuration as plain data. */
  readonly spec: core.Agent;
  /** @internal */
  readonly makers: ReadonlyMap<string, Maker>;
  /** @internal What the author said about the pace. */
  readonly pace: Partial<core.Pace>;
}

const consent = Symbol("consent") as unknown as string;

/** The pace of a chat, where a silence means nothing. A voice brings its own. */
export const chatPace: core.Pace = { first: 4000, again: 10_000, limit: 30_000, quiet: 0, nudges: 2 };

/** Checks the configuration and makes an agent of it. Throws with everything that is wrong. */
export function agent(options: AgentOptions): Agent {
  const makers = new Map<string, Maker>();
  const names = new Map<Maker, string>();
  const facts: (() => core.Fact)[] = [];
  const problems: string[] = [];
  const agreements = new Map<string, string>();

  /** What has to hold for `need`: all of these. */
  const needsOf = (name: string, need: Need): core.Need[] => {
    const conditions = conditionsOf(need);
    if (conditions.length === 0) problems.push(`${name} has an empty list of conditions`);
    for (const x of conditions) add(name, makerOf(x));
    return coreNeeds(name, need);
  };

  /** Adds a fact after everything it needs, so that the list is in a useful order. */
  const add = (name: string, maker: Maker): void => {
    const known = names.get(maker);
    if (known !== undefined) {
      if (known !== name) problems.push(`"${maker.about}" is called both ${known} and ${name}; use one name`);
      return;
    }
    if (makers.has(name)) {
      problems.push(name === "today"
        ? "today is always there: it is the current date and time, so call your fact something else"
        : `${name} is the name of two different facts`);
      return;
    }
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name)) problems.push(`"${name}" cannot be used as a name`);
    names.set(maker, name);
    makers.set(name, maker);
    const needs: core.Way[][] = [];
    for (const key of Reflect.ownKeys(maker.needs) as string[]) {
      const need = maker.needs[key]!;
      if (key === consent) {
        agreements.set(`${name}Agreed`, name);
        needs.push([needsOf(`${name}Agreed`, need as Fact<true>)]);
      } else if ("ways" in need) {
        needs.push(need.ways.map((way) => Object.entries(way).flatMap(([n, x]) => needsOf(n, x))));
      } else if (maker.made.how === "pick" && key === maker.made.list) {
        needsOf(key, need); // The core adds the list to the needs of a `pick` itself.
      } else {
        needs.push([needsOf(key, need)]);
      }
    }
    facts.push(() => ({
      name,
      about: maker.made.how === "ask" && maker.made.kind.hint !== ""
        ? `${maker.about}, as ${maker.made.kind.hint}`
        : maker.about,
      how: howOf(name, maker),
      needs,
      lasts: maker.lasts ?? null,
      secret: maker.secret ?? false,
      chosen: maker.made.how === "given" && maker.made.chosen,
    }));
  };

  const howOf = (name: string, { made, needs }: Maker): core.How => {
    const line = (template: string) => lineOf(template, needs);
    switch (made.how) {
      case "ask":
        return { kind: made.guess ? "infer" : "ask" };
      case "pick":
        return { kind: "pick", list: made.list };
      case "say":
        return { kind: "say", line: line(made.line) };
      case "confirm":
        return { kind: "confirm", line: line(made.line), button: made.button };
      case "know":
        return { kind: "know", text: made.text };
      case "given":
        return { kind: "given" };
      case "run":
        return {
          kind: "run",
          work: {
            act: made.act,
            wait: line(made.work.wait ?? ""),
            done: line(made.done),
            tries: made.work.tries ?? null,
            changes: made.changes === undefined ? null : made.changes.map((f) => nameOf(name, f)),
            limit: made.work.limit ?? null,
          },
        };
    }
  };

  const nameOf = (by: string, f: Fact<any>): string => {
    const name = names.get(f as Maker);
    if (name === undefined) problems.push(`${by} changes "${f.about}", which nothing uses`);
    return name ?? "";
  };

  add("today", given<string>("the current date and time") as Maker);
  for (const [name, f] of Object.entries(options.always ?? {})) add(name, f as Maker);
  for (const [name, f] of Object.entries(options.can ?? {})) add(name, f as Maker);
  for (const [name, f] of Object.entries(options.knows ?? {})) {
    const maker = (typeof f === "string" ? know(name, f) : f) as Maker;
    if (maker.made.how !== "know") problems.push(`${name} is not reference text; what the agent looks up or asks for belongs in needs, can or always`);
    add(name, maker);
  }

  const spec: core.Agent = {
    role: options.role,
    opening: options.opening ?? "",
    facts: facts.map((make) => make()),
    can: Object.keys(options.can ?? {}),
    always: Object.keys(options.always ?? {}),
    guidance: options.guidance ?? [],
    human: options.human ?? false,
    bare: options.bare ?? false,
    pace: { ...chatPace, ...options.pace },
    fillers: options.fillers ?? ["One moment.", "Let me see.", "Just a second."],
    fallback: options.fallback ?? "Sorry, I missed that. Could you say it again?",
  };
  // The author has never heard of `payAgreed`; it stands for the confirm line of `pay`.
  const found = () => core.agentProblems(spec).map((problem) =>
    problem.replaceAll(/[\p{L}\p{N}_]+/gu, (word) => agreements.get(word) ?? word),
  );
  // With the names wrong, anything else there is to say would be about the wrong facts.
  const all = [...new Set(problems.length > 0 ? problems : found())];
  if (all.length > 0) throw new Error(`penny: this agent cannot start:\n- ${all.join("\n- ")}`);
  return { spec, makers, pace: options.pace ?? {} };
}

/** What is needed as a matter of course: the model's judgement where it was asked for that, and
 * otherwise at least the person's own words. */
const trustOf = (made: Made): core.Trust => {
  if (made.how === "ask" && made.guess) return "assumed";
  return made.how === "confirm" && made.button ? "verified" : "heard";
};

/** `"Move {visit}?"` as words and values. The name of an `either` stands for all of its facts. */
function lineOf(template: string, needs: Needs): core.Line {
  return template
    .split(/(\{[^{}]*\})/)
    .filter((part) => part !== "")
    .map((part): core.Piece => {
      if (!part.startsWith("{")) return { kind: "words", text: part };
      const name = part.slice(1, -1).trim();
      const need = needs[name];
      const facts = need !== undefined && "ways" in need ? need.ways.flatMap((way) => Object.keys(way)) : [name];
      return { kind: "value", facts: [...new Set(facts)] };
    });
}

/* Turning application values into core values and back. */

export const encode = (value: unknown): string => {
  if (typeof value === "number" && !Number.isFinite(value)) throw new Error(`${value} is not a number that can be kept`);
  return JSON.stringify(value) ?? "null";
};

/** Numbers are compared to four decimals, so that 0.1 + 0.2 is no surprise. What is too large for
 * that meets no limit. */
const fixed = (value: unknown): number | null => {
  if (typeof value !== "number") return null;
  const scaled = Math.round(value * 10_000);
  return Number.isSafeInteger(scaled) ? scaled : null;
};

const limitOf = (limit: number): number => {
  const scaled = fixed(limit);
  if (scaled === null || scaled / 10_000 !== limit) throw new Error(`penny: ${limit} cannot be a limit; use at most four decimals`);
  return scaled;
};

const spoken = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (value === true) return "yes";
  if (value === false) return "no";
  return encode(value);
};

/** Marks a stored list of choices, so that an empty one is still a list of choices. */
const listed = "penny:choices";

/** @internal */
export function valueOf(value: unknown, text?: (value: any) => string): core.Value {
  if (isChoices(value)) {
    const items = value.items.map((i) => ({ data: encode(i.value), text: i.text, number: fixed(i.value) }));
    if (items.some((i) => i.text === "")) throw new Error("a choice has no text, so nobody could pick it");
    const twice = items.find((x, i) => items.findIndex((y) => y.text === x.text) < i);
    if (twice) throw new Error(`two choices read "${twice.text}", so nobody could tell them apart; add what does`);
    const all = items.length === 0 ? "none" : items.map((i) => i.text).join(", ");
    return { data: encode({ [listed]: value.items }), text: text ? text(value) : all, number: null, items };
  }
  return { data: encode(value), text: (text ?? spoken)(value), number: fixed(value), items: [] };
}

const decode = (data: string): unknown => {
  const value: unknown = JSON.parse(data);
  return typeof value === "object" && value !== null && listed in value ? new Choices(value[listed] as []) : value;
};

const conditionsOf = (need: Need): readonly (Fact<any> | Condition<any>)[] =>
  Array.isArray(need) ? (need as Condition<any>[]) : [need as Fact<any> | Condition<any>];

const makerOf = (x: Fact<any> | Condition<any>): Maker => ("test" in x ? x.fact : x) as Maker;

/** What the core has to check for one need. */
const coreNeeds = (name: string, need: Need): core.Need[] =>
  conditionsOf(need).map((x) => ({
    fact: name,
    trust: trustOf(makerOf(x).made),
    test: "test" in x ? x.test : { kind: "holds" },
  }));

/** @internal The arguments of `do`, from the values that the core says it may use. */
export function valuesOf(needs: Needs, inputs: readonly core.Input[]): Record<string, unknown> {
  const known = new Map(inputs.map((i) => [i.fact, i.value.data]));
  const pickOut = (names: readonly string[]): Record<string, unknown> =>
    Object.fromEntries(names.flatMap((n) => (known.has(n) ? [[n, decode(known.get(n)!)]] : [])));
  const holds = (way: Way): boolean =>
    Object.entries(way).every(([name, x]) => coreNeeds(name, x).every((n) => core.needMetBy(n, inputs)));
  const labels = Object.entries(needs).flatMap(([name, need]) =>
    "ways" in need ? [[name, pickOut(need.ways.filter(holds).flatMap((way) => Object.keys(way)))]] : [],
  );
  return { ...pickOut(Object.keys(needs)), ...Object.fromEntries(labels) };
}

/** @internal */
export type { Maker, Work };
