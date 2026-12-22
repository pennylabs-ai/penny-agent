import * as core from "./core.ts";
import { type Kind, text as anything } from "./kinds.ts";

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

/** Any one of these will do. */
export interface Either {
  readonly ways: readonly Readonly<Record<string, Fact<any> | Condition<any>>>[];
}

export type Needs = Readonly<Record<string, Fact<any> | Condition<any> | Either>>;

/** What `do` receives: the value of every fact it needs, under the same name. */
export type Values<N extends Needs> = {
  readonly [K in keyof N]: N[K] extends Fact<infer T>
    ? T
    : N[K] extends Condition<infer T>
      ? T
      : true;
};

/** A clear no from application code, with a reason that the model can explain. */
export class No {
  readonly reason: string;
  constructor(reason: string) {
    this.reason = reason;
  }
}

/** `return no("that slot has just been taken")` */
export const no = (reason: string): No => new No(reason);

/** A list to pick from. */
export class Choices<T> {
  readonly items: readonly { readonly value: T; readonly text: string }[];
  constructor(items: readonly { readonly value: T; readonly text: string }[]) {
    this.items = items;
  }
}

/** A list for `pick` to pick from. `text` is what is said aloud and shown to the model. */
export const choices = <T>(items: readonly T[], text: (item: T) => string): Choices<T> =>
  new Choices(items.map((value) => ({ value, text: text(value) })));

/** What `do` receives besides the values. */
export interface Call {
  /** The same for every attempt at the same work. Pass it on, so that nothing is done twice. */
  readonly key: string;
  /** Aborted when the conversation is over. */
  readonly signal: AbortSignal;
}

interface Limits<N extends Needs> {
  /** What must be known first. */
  readonly needs?: N;
  /** How long it stays true, in milliseconds. */
  readonly lasts?: number;
  /** Tells the model that it is known, but not what it is. */
  readonly secret?: boolean;
}

interface Work<N extends Needs, T> extends Limits<N> {
  do(values: Values<N>, call: Call): May<T | No | null | undefined>;
  /** How the result is said aloud and shown to the model. */
  readonly text?: (value: T) => string;
  /** Said if we have to wait for it. */
  readonly wait?: string;
  /** After so many failures it is not tried again in this conversation. Three, unless you say. */
  readonly tries?: number;
}

type Made =
  | { readonly how: "ask"; readonly kind: Kind<any>; readonly guess: boolean }
  | { readonly how: "pick"; readonly list: string }
  | { readonly how: "run"; readonly act: boolean; readonly work: Work<any, any>; readonly done: string; readonly changes: readonly Fact<any>[] | undefined }
  | { readonly how: "say"; readonly line: string; readonly agree: boolean }
  | { readonly how: "know"; readonly text: string }
  | { readonly how: "given" };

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
): Fact<T>;
export function ask<N extends Needs = {}>(about: string, options: Limits<N>): Fact<string>;
export function ask(about: string, options: Limits<any> & { as?: Kind<unknown> } = {}): Fact<any> {
  return fact(about, { how: "ask", kind: options.as ?? anything, guess: false }, options);
}

/** The model works it out for itself, like a search query. It never counts as something the person
 * said, so work that needs it has to say `guessed(...)`. */
export function infer<T = string, N extends Needs = {}>(
  about: string,
  options: Limits<N> & { readonly as?: Kind<T> } = {},
): Fact<T> {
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

/** Application code finds it out. Runs by itself as soon as it is needed and possible. */
export function lookup<T, N extends Needs = {}>(about: string, work: Work<N, T>): Fact<T> {
  return fact(about, { how: "run", act: false, work, done: "", changes: undefined }, work);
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
    /** What is out of date afterwards. Everything that was looked up, unless you say. */
    readonly changes?: readonly Fact<any>[];
  },
): Fact<T> {
  const { confirm, button = false, done = "", changes, needs = {} } = work;
  const made: Made = { how: "run", act: true, work, done, changes };
  if (confirm === false) return fact(about, made, work);
  const agreed = fact<true>(`their yes to: ${about}`, { how: "say", line: confirm, agree: true }, { needs });
  return fact(about, made, { ...work, needs: { ...needs, [consent]: button ? verified(agreed) : agreed } });
}

/** Exact words that the person has to hear in full, such as a legal notice. */
export function say<N extends Needs = {}>(line: string, options: Limits<N> = {}): Fact<true> {
  return fact(line, { how: "say", line, agree: false }, options);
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
export const given = <T>(about: string, options: Pick<Limits<{}>, "lasts" | "secret"> = {}): Fact<T> =>
  fact(about, { how: "given" }, options);

/* Conditions. There is no "not known": a missing value never opens anything. */

const when = <T>(fact: Fact<T>, test: core.Test): Condition<T> => ({ fact, test });

export const is = <T>(fact: Fact<T>, value: T): Condition<T> =>
  when(fact, { kind: "is", data: encode(value) });
export const isNot = <T>(fact: Fact<T>, value: T): Condition<T> =>
  when(fact, { kind: "isNot", data: encode(value) });
export const atMost = (fact: Fact<number>, limit: number): Condition<number> =>
  when(fact, { kind: "atMost", limit });
export const atLeast = (fact: Fact<number>, limit: number): Condition<number> =>
  when(fact, { kind: "atLeast", limit });

/** `either({ discount: atMost(discount, 10) }, { approval })` */
export const either = (...ways: Either["ways"]): Either => ({ ways });

/** Accept the model's own judgement for this one. */
export const guessed = <T>(fact: Fact<T>): Condition<T> & { readonly trust: "assumed" } => ({
  ...when(fact, { kind: "known" }),
  trust: "assumed",
});

/** Accept it only from application code, never because the person says so. */
export const verified = <T>(fact: Fact<T>): Condition<T> & { readonly trust: "verified" } => ({
  ...when(fact, { kind: "known" }),
  trust: "verified",
});

export interface AgentOptions {
  /** Who it is, in the second person: "You are Penny, the AI receptionist at Elm Dental." */
  readonly role: string;
  /** Its first words. Say here that it is an AI. */
  readonly opening?: string;
  /** What people can ask it for. */
  readonly can?: Readonly<Record<string, Fact<any>>>;
  /** Reference text. */
  readonly knows?: Readonly<Record<string, Fact<any> | string>>;
  /** Facts to note, look up or tell without being asked, as soon as that is possible. */
  readonly always?: Readonly<Record<string, Fact<any>>>;
  /** Advice. It is followed most of the time. What must always hold belongs in `needs`. */
  readonly guidance?: readonly string[];
  /** Whether the conversation can be handed to a person. */
  readonly human?: boolean;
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
}

const consent = Symbol("consent") as unknown as string;
const consentOf = (name: string): string => `${name}Agreed`;

/** Checks the configuration and makes an agent of it. Throws with everything that is wrong. */
export function agent(options: AgentOptions): Agent {
  const makers = new Map<string, Maker>();
  const names = new Map<Maker, string>();
  const facts: (() => core.Fact)[] = [];
  const problems: string[] = [];

  const needOf = (name: string, need: Fact<any> | Condition<any>): core.Need => {
    const condition = "test" in need ? (need as Condition<any> & { trust?: core.Trust }) : undefined;
    add(name, (condition?.fact ?? need) as Maker);
    return {
      fact: name,
      trust: condition?.trust ?? "heard",
      test: condition?.test ?? { kind: "known" },
    };
  };

  /** Adds a fact after everything it needs, so that the list is in a useful order. */
  const add = (name: string, maker: Maker): void => {
    const known = names.get(maker);
    if (known !== undefined) {
      if (known !== name) problems.push(`"${maker.about}" is called both ${known} and ${name}; use one name`);
      return;
    }
    if (makers.has(name)) {
      problems.push(`${name} is the name of two different facts`);
      return;
    }
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name)) problems.push(`"${name}" cannot be used as a name`);
    names.set(maker, name);
    makers.set(name, maker);
    const needs: core.Need[][] = [];
    for (const key of Reflect.ownKeys(maker.needs) as string[]) {
      const need = maker.needs[key]!;
      const label = key === consent ? consentOf(name) : key;
      if ("ways" in need) {
        needs.push(need.ways.flatMap((way) => Object.entries(way).map(([n, x]) => needOf(n, x))));
      } else if (maker.made.how === "pick" && key === maker.made.list) {
        needOf(label, need); // The core adds the list to the needs of a `pick` itself.
      } else {
        needs.push([needOf(label, need)]);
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
    }));
  };

  const howOf = (name: string, { made }: Maker): core.How => {
    switch (made.how) {
      case "ask":
        return { kind: made.guess ? "infer" : "ask" };
      case "pick":
        return { kind: "pick", list: made.list };
      case "say":
        return { kind: "say", line: lineOf(made.line), agree: made.agree, once: made.agree };
      case "know":
        return { kind: "know", text: made.text };
      case "given":
        return { kind: "given" };
      case "run":
        return {
          kind: "run",
          act: made.act,
          wait: lineOf(made.work.wait ?? ""),
          done: lineOf(made.done),
          tries: made.work.tries ?? 3,
          changes: made.changes === undefined ? null : made.changes.map((f) => nameOf(name, f)),
        };
    }
  };

  const nameOf = (by: string, f: Fact<any>): string => {
    const name = names.get(f as Maker);
    if (name === undefined) problems.push(`${by} changes "${f.about}", which nothing uses`);
    return name ?? "";
  };

  const always: string[] = [];
  const standing = (name: string, f: Fact<any>): void => {
    add(name, f as Maker);
    always.push(name);
  };
  if (options.opening !== undefined) standing("opening", say(options.opening));
  add("today", given<string>("the current date and time") as Maker);
  for (const [name, f] of Object.entries(options.always ?? {})) standing(name, f);
  for (const [name, f] of Object.entries(options.can ?? {})) add(name, f as Maker);
  for (const [name, f] of Object.entries(options.knows ?? {})) {
    add(name, (typeof f === "string" ? know(name, f) : f) as Maker);
  }

  const { first = 800, again = 6000, limit = 15000, quiet = 9000, nudges = 2 } = options.pace ?? {};
  const spec: core.Agent = {
    role: options.role,
    facts: facts.map((make) => make()),
    can: Object.keys(options.can ?? {}),
    always,
    guidance: options.guidance ?? [],
    human: options.human ?? false,
    bare: options.bare ?? false,
    pace: { first, again, limit, quiet, nudges },
    fillers: options.fillers ?? ["One moment.", "Let me see.", "Just a second."],
    fallback: options.fallback ?? "Sorry, I missed that. Could you say it again?",
  };
  const all = [...new Set([...problems, ...core.agentProblems(spec)])];
  if (all.length > 0) throw new Error(`penny: this agent cannot start:\n- ${all.join("\n- ")}`);
  return { spec, makers };
}

/** `"Move {visit}?"` as words and values. */
export function lineOf(template: string): core.Line {
  return template
    .split(/(\{[^{}]*\})/)
    .filter((part) => part !== "")
    .map((part): core.Piece =>
      part.startsWith("{") ? { kind: "value", fact: part.slice(1, -1).trim() } : { kind: "words", text: part },
    );
}

/* Turning application values into core values and back. */

export const encode = (value: unknown): string => JSON.stringify(value) ?? "null";

const whole = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) ? value : null;

const spoken = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (value === true) return "yes";
  if (value === false) return "no";
  return encode(value);
};

/** @internal */
export function valueOf(value: unknown, text?: (value: any) => string): core.Value {
  if (value instanceof Choices) {
    const items = value.items.map((i) => ({ data: encode(i.value), text: i.text, number: whole(i.value) }));
    const texts = new Set(items.map((i) => i.text));
    if (texts.size < items.length) throw new Error("two choices read the same, so nobody could tell them apart");
    const text = items.length === 0 ? "none" : items.map((i) => i.text).join(", ");
    return { data: encode(items.map((i) => i.data)), text, number: null, items };
  }
  return { data: encode(value), text: (text ?? spoken)(value), number: whole(value), items: [] };
}

/** @internal The arguments of `do`, from the values that the core says it may use. */
export function valuesOf(needs: Needs, inputs: readonly core.Input[]): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [name, need] of Object.entries(needs)) {
    if ("ways" in need) {
      values[name] = true;
      continue;
    }
    const input = inputs.find((i) => i.fact === name);
    if (input === undefined) continue;
    values[name] = input.value.items.length > 0
      ? new Choices(input.value.items.map((i) => ({ value: JSON.parse(i.data), text: i.text })))
      : JSON.parse(input.value.data);
  }
  return values;
}

/** @internal */
export type { Maker, Work };
