// Generated from core/Penny by `lake exe render`. Do not edit by hand.
import { filterMap, findSome, mapSome, mod, same, toList, unreachable, withDefaults } from "./prelude.ts";
import type { Init } from "./prelude.ts";

/** Milliseconds. The host supplies the current time with every event; the core has no clock. */
export type Time = number;

/** One choice out of a list. No two choices of a list have the same text. */
export interface Item {
  /** What application code receives, as JSON text. Compared for equality, never interpreted. */
  readonly data: string;
  /** What is said aloud and shown to the model. */
  readonly text: string;
  /** Set when the value is a whole number, so that `atMost` and `atLeast` can compare it. */
  readonly number: number | null;
}

/** Builds Item, filling in the defaults of the core. */
export function makeItem(init: Init<Item, "number">): Item {
  return withDefaults<Item, "number">({ number: null }, init);
}

export interface Value {
  /** What application code receives, as JSON text. Compared for equality, never interpreted. */
  readonly data: string;
  /** What is said aloud and shown to the model. */
  readonly text: string;
  /** Set when the value is a whole number, so that `atMost` and `atLeast` can compare it. */
  readonly number: number | null;
  /** The choices, when the value is a list that a `pick` fact can choose from. */
  readonly items: readonly Item[];
}

/** Builds Value, filling in the defaults of the core. */
export function makeValue(init: Init<Value, "number" | "items">): Value {
  return withDefaults<Value, "number" | "items">({ number: null, items: [] }, init);
}

/** How a value is known. Nothing the model does can produce `verified`. */
export type Trust =
  /** The model's own judgement. */
  | "assumed"
  /** The person said it, and their words are on record. */
  | "heard"
  /** Application code said it, or the engine saw it happen. */
  | "verified";

export type Test =
  | { readonly kind: "known" }
  | { readonly kind: "is"; readonly data: string }
  | { readonly kind: "isNot"; readonly data: string }
  | { readonly kind: "atMost"; readonly limit: number }
  | { readonly kind: "atLeast"; readonly limit: number };

export interface Need {
  readonly fact: string;
  readonly trust: Trust;
  readonly test: Test;
}

/** Builds Need, filling in the defaults of the core. */
export function makeNeed(init: Init<Need, "trust" | "test">): Need {
  return withDefaults<Need, "trust" | "test">({ trust: "heard", test: { kind: "known" } }, init);
}

export type Piece =
  | { readonly kind: "words"; readonly text: string }
  /** The text of a fact, filled in when the line is spoken. */
  | { readonly kind: "value"; readonly fact: string };

/** Words the engine says itself, exactly as written. */ export type Line = readonly Piece[];

export type How =
  /** The person tells us, in words that can be quoted. */
  | { readonly kind: "ask" }
  /** The model works it out, for example a search query. */
  | { readonly kind: "infer" }
  /** The person picks one of the items that application code put in the fact `list`. */
  | { readonly kind: "pick"; readonly list: string }
  /**
   * Application code finds it out or does it. `act` marks work that changes something. After
   * `tries` failures it is not started again in this conversation. `changes` names the facts that are
   * out of date once the work is done; leave it out, and everything that was looked up is.
   */
  | { readonly kind: "run"; readonly act: boolean; readonly wait: Line; readonly done: Line; readonly tries: number; readonly changes: readonly string[] | null }
  /**
   * We tell the person `line`. The fact holds once they have heard all of it, and, if `agree` is
   * set, once they have said yes to it. With `once`, that yes is used up by the work it was for.
   */
  | { readonly kind: "say"; readonly line: Line; readonly agree: boolean; readonly once: boolean }
  /** Reference text. The model sees it only when the needs hold. */
  | { readonly kind: "know"; readonly text: string }
  /** The application supplies it, for example the signed-in customer. */
  | { readonly kind: "given" };

export interface Fact {
  readonly name: string;
  /** What the fact is, in a few words, for the model. */
  readonly about: string;
  readonly how: How;
  /** Every group must hold; a group holds when any one of its needs does. */
  readonly needs: readonly (readonly Need[])[];
  /** How long it stays true once learned. Identity checks should expire. */
  readonly lasts: Time | null;
  /** Never show the value to the model, only that it is known. */
  readonly secret: boolean;
}

/** Builds Fact, filling in the defaults of the core. */
export function makeFact(init: Init<Fact, "needs" | "lasts" | "secret">): Fact {
  return withDefaults<Fact, "needs" | "lasts" | "secret">({
    needs: [],
    lasts: null,
    secret: false
  }, init);
}

/** Timing. The defaults suit a phone call; a chat waits longer before it fills a silence. */
export interface Pace {
  /** The longest silence before the first word of a reply. */
  readonly first: Time;
  /** The longest silence while work continues after that. */
  readonly again: Time;
  /** How long application code may take before its outcome counts as unknown. */
  readonly limit: Time;
  /** How long the person may be quiet before we check in. Zero means for ever. */
  readonly quiet: Time;
  /** How often we check in before we say goodbye. The model finds the words. */
  readonly nudges: number;
}

/** Builds Pace, filling in the defaults of the core. */
export function makePace(init: Init<Pace, "first" | "again" | "limit" | "quiet" | "nudges">): Pace {
  return withDefaults<Pace, "first" | "again" | "limit" | "quiet" | "nudges">({
    first: 800,
    again: 6000,
    limit: 15000,
    quiet: 9000,
    nudges: 2
  }, init);
}

export interface Agent {
  /** Who the agent is, in the second person: "You are the AI receptionist at …". */
  readonly role: string;
  readonly facts: readonly Fact[];
  /** Facts the person can ask for. */
  readonly can: readonly string[];
  /**
   * Facts the engine keeps up to date without being asked, such as an opening line or a lookup
   * that should run as soon as it can.
   */
  readonly always: readonly string[];
  /** Advice for the model. It is followed most of the time; anything that must hold is a need. */
  readonly guidance: readonly string[];
  /** Whether the host can hand the conversation to a person. */
  readonly human: boolean;
  /** Leave out the built-in advice on how to hold a conversation. */
  readonly bare: boolean;
  readonly pace: Pace;
  /**
   * Said when a silence has to be broken before the model has found any words. They should be true
   * whatever happens next, like "One moment."
   */
  readonly fillers: readonly string[];
  /** Said when the model cannot be reached, like "Sorry, could you say that again?" */
  readonly fallback: string;
}

/** Builds Agent, filling in the defaults of the core. */
export function makeAgent(init: Init<Agent, "can" | "always" | "guidance" | "human" | "bare" | "pace" | "fillers" | "fallback">): Agent {
  return withDefaults<Agent, "can" | "always" | "guidance" | "human" | "bare" | "pace" | "fillers" | "fallback">({
    can: [],
    always: [],
    guidance: [],
    human: false,
    bare: false,
    pace: { first: 800, again: 6000, limit: 15000, quiet: 9000, nudges: 2 },
    fillers: [],
    fallback: ""
  }, init);
}

/** A value that something else was built from. */
export interface Input {
  readonly fact: string;
  readonly value: Value;
  readonly trust: Trust;
}

/** A fact we know, with everything it was built from. */
export interface Known {
  readonly fact: string;
  readonly value: Value;
  readonly trust: Trust;
  readonly inputs: readonly Input[];
  readonly since: Time;
}

/** Builds Known, filling in the defaults of the core. */
export function makeKnown(init: Init<Known, "inputs">): Known {
  return withDefaults<Known, "inputs">({ inputs: [] }, init);
}

/** Application code that is running. */
export interface Run {
  readonly id: number;
  readonly fact: string;
  readonly inputs: readonly Input[];
  readonly since: Time;
  /** The person has been told that we are waiting for this. */
  readonly told: boolean;
  /** It took too long. We no longer wait, but a late result still counts. */
  readonly late: boolean;
  /** A what-if: the result is told to the model, and changes nothing that we know. */
  readonly aside: boolean;
}

/** Builds Run, filling in the defaults of the core. */
export function makeRun(init: Init<Run, "told" | "late" | "aside">): Run {
  return withDefaults<Run, "told" | "late" | "aside">({
    told: false,
    late: false,
    aside: false
  }, init);
}

export interface Failure {
  /** The run that failed. */
  readonly id: number;
  readonly fact: string;
  readonly inputs: readonly Input[];
  readonly reason: string;
  /**
   * It broke or took too long, as opposed to an answer of "no". For work that changes something
   * this means that we cannot tell whether it happened.
   */
  readonly broke: boolean;
  /** The person insists on the same values, so they may be tried again. It still counts as a try. */
  readonly again: boolean;
}

/** Builds Failure, filling in the defaults of the core. */
export function makeFailure(init: Init<Failure, "broke" | "again">): Failure {
  return withDefaults<Failure, "broke" | "again">({ broke: false, again: false }, init);
}

/** Work that changed something, and that is done. */
export interface Deed {
  readonly fact: string;
  readonly inputs: readonly Input[];
  readonly value: Value;
  readonly since: Time;
}

export type Speaker = "person" | "agent";

export type Hearing =
  /** On its way to the person. */
  | "saying"
  | "heard"
  /** The person talked over it. `text` is only what they heard. */
  | "cut";

/** One thing that was said. */
export interface Turn {
  readonly id: number;
  readonly who: Speaker;
  readonly text: string;
  /** The person's words in lower case and without punctuation, so that quotes can be found. */
  readonly plain: string;
  readonly hearing: Hearing;
  /** The `say` fact whose exact words these are. */
  readonly line: string | null;
  readonly inputs: readonly Input[];
}

/** Builds Turn, filling in the defaults of the core. */
export function makeTurn(init: Init<Turn, "plain" | "hearing" | "line" | "inputs">): Turn {
  return withDefaults<Turn, "plain" | "hearing" | "line" | "inputs">({
    plain: "",
    hearing: "heard",
    line: null,
    inputs: []
  }, init);
}

/** A line that asks for a yes, together with the values in it. */
export interface Question {
  /** The turn in which it was put. */
  readonly turn: number;
  readonly fact: string;
  readonly inputs: readonly Input[];
  /** They have said something since. Whether that was a yes is for a model to read. */
  readonly replied: boolean;
}

/** Builds Question, filling in the defaults of the core. */
export function makeQuestion(init: Init<Question, "replied">): Question {
  return withDefaults<Question, "replied">({ replied: false }, init);
}

/** Something the model noted down. */
export interface Note {
  readonly fact: string;
  readonly value: Value;
  /** The person's own words for it, in the same plain form as `Turn.plain`. */
  readonly quote: string;
}

/** Builds Note, filling in the defaults of the core. */
export function makeNote(init: Init<Note, "quote">): Note {
  return withDefaults<Note, "quote">({ quote: "" }, init);
}

/** What a reply to a question amounts to. */
export type Reading =
  /** A clear yes to exactly that. */
  | "yes"
  | "no"
  /** Anything else: a question, a condition, a correction, or something unrelated. */
  | "other";

/**
 * A question and the reply to it. It is read by itself, without the rest of the conversation, so
 * that nothing said earlier can colour the reading.
 */
export interface Exchange {
  readonly question: string;
  readonly reply: string;
}

/** A lookup with other values than the ones we have: "and what would it be for fifty?" */
export interface Suppose {
  readonly fact: string;
  readonly given: readonly Note[];
}

/** All that a model can hand to the engine besides words to say. */
export interface Notes {
  readonly facts: readonly Note[];
  readonly want: string | null;
  readonly drop: string | null;
  /** The facts it has just asked them for. */
  readonly asked: readonly string[];
  readonly suppose: readonly Suppose[];
  /** The person asked for a moment. */
  readonly wait: boolean;
  /** The person asked for a human. */
  readonly human: boolean;
  /** The person is done. */
  readonly bye: boolean;
  /** What the host could not make sense of, such as a date that is not one. */
  readonly faults: readonly string[];
}

/** Builds Notes, filling in the defaults of the core. */
export function makeNotes(init: Init<Notes, "facts" | "want" | "drop" | "asked" | "suppose" | "wait" | "human" | "bye" | "faults">): Notes {
  return withDefaults<Notes, "facts" | "want" | "drop" | "asked" | "suppose" | "wait" | "human" | "bye" | "faults">({
    facts: [],
    want: null,
    drop: null,
    asked: [],
    suppose: [],
    wait: false,
    human: false,
    bye: false,
    faults: []
  }, init);
}

/** A model call in progress. */
export interface Thought {
  readonly id: number;
  readonly since: Time;
  /** The person's words so far, if we started before they had certainly finished. */
  readonly guess: string | null;
  /** We asked for a yes, and it is being read whether this was one. */
  readonly question: Question | null;
  readonly reading: Reading | null;
  /** Words that are being held back until both of these are clear. */
  readonly words: string;
  /** What is still to come is not spoken: they said yes, and the engine goes ahead. */
  readonly muted: boolean;
  /** What it was told is missing, and what it says it asked for. */
  readonly shown: readonly string[];
  readonly asked: readonly string[];
  /** It has handed in its notes. Anything it says after that is ignored. */
  readonly noted: boolean;
  /** Its notes, while they are held back too. */
  readonly notes: Notes | null;
  readonly finished: boolean;
}

/** Builds Thought, filling in the defaults of the core. */
export function makeThought(init: Init<Thought, "guess" | "question" | "reading" | "words" | "muted" | "shown" | "asked" | "noted" | "notes" | "finished">): Thought {
  return withDefaults<Thought, "guess" | "question" | "reading" | "words" | "muted" | "shown" | "asked" | "noted" | "notes" | "finished">({
    guess: null,
    question: null,
    reading: null,
    words: "",
    muted: false,
    shown: [],
    asked: [],
    noted: false,
    notes: null,
    finished: false
  }, init);
}

/** What the model is shown. */
export interface Message {
  readonly who: Speaker;
  readonly text: string;
}

export interface Prompt {
  /** The same for the whole conversation, so providers can cache it. */
  readonly system: string;
  /** Only ever grows, for the same reason. */
  readonly messages: readonly Message[];
  /** Where things stand now. Goes last. */
  readonly situation: string;
}

/** What the host has to do. */
export type Effect =
  /**
   * Call the model, and stream back `spoke`, `noted` and `thought` with this id. If there is an
   * `exchange`, also have it read whether the reply is a yes, at the same time and by itself, and
   * report `read`.
   */
  | { readonly kind: "think"; readonly id: number; readonly prompt: Prompt; readonly exchange: Exchange | null }
  /** Abandon that model call. Nothing more follows under its id. */
  | { readonly kind: "forget"; readonly id: number }
  /** Say this next. More text may follow under the same id. */
  | { readonly kind: "say"; readonly id: number; readonly text: string }
  /** Nothing more follows under this id. Report `heard` once all of it has been played. */
  | { readonly kind: "close"; readonly id: number }
  /** Stop talking at once, and report `cut` for what was playing. */
  | { readonly kind: "hush" }
  /** Run application code for this fact, and report `ran`. */
  | { readonly kind: "run"; readonly id: number; readonly fact: string; readonly inputs: readonly Input[] }
  /** Send `tick` at this time. Replaces the previous alarm. */
  | { readonly kind: "wake"; readonly time: Time }
  /** Pass the conversation to a person. */
  | { readonly kind: "handoff"; readonly reason: string }
  /** End the conversation once everything has been played. */
  | { readonly kind: "leave" };

export interface State {
  readonly known: readonly Known[];
  /**
   * What the person wants, most recent first. A side question goes on top, and what was under it
   * comes back when it is done.
   */
  readonly wants: readonly string[];
  readonly runs: readonly Run[];
  readonly failures: readonly Failure[];
  readonly deeds: readonly Deed[];
  /** Results of what-if lookups, as text for the model. */
  readonly asides: readonly string[];
  /** Everything said, oldest first. */
  readonly talk: readonly Turn[];
  /** News of finished work that the person has yet to be told. */
  readonly receipts: readonly string[];
  /** Heard, and waiting for a yes. */
  readonly question: Question | null;
  /** Questions put to the person so far, so as not to ask the same thing for ever. */
  readonly asked: readonly Question[];
  /** Questions the person said no to. */
  readonly declined: readonly Question[];
  readonly thought: Thought | null;
  /** Something happened that the model should respond to. */
  readonly news: boolean;
  /** The person said something that has not been understood yet. Nothing is done meanwhile. */
  readonly unread: boolean;
  /** What the model got wrong, for it to correct. */
  readonly refused: readonly string[];
  /** Extra model calls since the person last spoke. */
  readonly extra: number;
  /** Model calls that failed in a row. */
  readonly lost: number;
  /** The person is talking right now. */
  readonly person: boolean;
  /** The person is waiting for us, and must hear something by this time. */
  readonly owed: Time | null;
  readonly fillers: number;
  /** Nobody is talking. Check in at this time. */
  readonly quiet: Time | null;
  /** They asked for a moment, so we leave them more time. */
  readonly patient: boolean;
  readonly nudged: number;
  /** They have been silent for so long that we should check in. */
  readonly lull: boolean;
  /** The conversation ends when the work in hand is done. */
  readonly leaving: boolean;
  readonly over: boolean;
  readonly nextId: number;
  /** Effects of the current step, in order. */
  readonly out: readonly Effect[];
}

/** Builds State, filling in the defaults of the core. */
export function makeState(init: Init<State, "known" | "wants" | "runs" | "failures" | "deeds" | "asides" | "talk" | "receipts" | "question" | "asked" | "declined" | "thought" | "news" | "unread" | "refused" | "extra" | "lost" | "person" | "owed" | "fillers" | "quiet" | "patient" | "nudged" | "lull" | "leaving" | "over" | "nextId" | "out">): State {
  return withDefaults<State, "known" | "wants" | "runs" | "failures" | "deeds" | "asides" | "talk" | "receipts" | "question" | "asked" | "declined" | "thought" | "news" | "unread" | "refused" | "extra" | "lost" | "person" | "owed" | "fillers" | "quiet" | "patient" | "nudged" | "lull" | "leaving" | "over" | "nextId" | "out">({
    known: [],
    wants: [],
    runs: [],
    failures: [],
    deeds: [],
    asides: [],
    talk: [],
    receipts: [],
    question: null,
    asked: [],
    declined: [],
    thought: null,
    news: false,
    unread: false,
    refused: [],
    extra: 0,
    lost: 0,
    person: false,
    owed: null,
    fillers: 0,
    quiet: null,
    patient: false,
    nudged: 0,
    lull: false,
    leaving: false,
    over: false,
    nextId: 1,
    out: []
  }, init);
}

export interface Split {
  readonly seen: Line;
  readonly kept: Line;
}

/** Builds Split, filling in the defaults of the core. */
export function makeSplit(init: Init<Split, "seen" | "kept">): Split {
  return withDefaults<Split, "seen" | "kept">({ seen: [], kept: [] }, init);
}

/** Something that has to happen next. */
export type Todo =
  /** Get this from the person, or work it out. A job for the model. */
  | { readonly kind: "ask"; readonly fact: string }
  /** Everything this work needs is there. */
  | { readonly kind: "start"; readonly fact: string }
  /** It is time to say this line. */
  | { readonly kind: "tell"; readonly fact: string }
  /** Under way. */
  | { readonly kind: "busy"; readonly fact: string }
  /** It did not work with these values, but it may with others. */
  | { readonly kind: "fix"; readonly fact: string; readonly reason: string }
  /** It will not happen in this conversation. */
  | { readonly kind: "stuck"; readonly fact: string; readonly reason: string };

/** How application code ended. */
export type Outcome =
  | { readonly kind: "ok"; readonly value: Value }
  /** A clear no: not found, not allowed, not available. */
  | { readonly kind: "no"; readonly reason: string }
  /** It threw, or never answered. */
  | { readonly kind: "broke"; readonly reason: string };

export type Event =
  | { readonly kind: "begin" }
  /** The person started to talk. */
  | { readonly kind: "speaking" }
  /** The person has probably finished. This is what they said so far. */
  | { readonly kind: "maybe"; readonly text: string; readonly plain: string }
  /**
   * The person has finished. `plain` is `text` in lower case and without punctuation; it is empty
   * if it was only noise. `seen` is the last turn they had seen when they began, if the host can
   * tell.
   */
  | { readonly kind: "said"; readonly text: string; readonly plain: string; readonly seen: number | null }
  /** They used a button to answer the question that was put in `turn`. */
  | { readonly kind: "pressed"; readonly yes: boolean; readonly turn: number }
  /** All of this has been played or shown. */
  | { readonly kind: "heard"; readonly id: number }
  /** It was interrupted, and this is what they heard of it. */
  | { readonly kind: "cut"; readonly id: number; readonly text: string }
  /** The next words of the model. */
  | { readonly kind: "spoke"; readonly call: number; readonly text: string }
  /** How the reply to the question of this call was read. */
  | { readonly kind: "read"; readonly call: number; readonly reading: Reading }
  | { readonly kind: "noted"; readonly call: number; readonly notes: Notes }
  /** The model call is over. */
  | { readonly kind: "thought"; readonly call: number }
  | { readonly kind: "lost"; readonly call: number }
  | { readonly kind: "ran"; readonly run: number; readonly outcome: Outcome }
  /** The application supplies a `given` fact, or takes it back. */
  | { readonly kind: "told"; readonly fact: string; readonly value: Value | null }
  | { readonly kind: "tick" };

export type Move =
  | { readonly kind: "start"; readonly fact: string }
  | { readonly kind: "tell"; readonly fact: string }
  /** Report finished work. */
  | { readonly kind: "report"; readonly text: string }
  /** They have what they wanted. */
  | { readonly kind: "close"; readonly want: string };

export function itemValue(i: Item): Value {
  return { data: i.data, text: i.text, number: i.number, items: [] };
}

export function trustCovers(got: Trust, need: Trust): boolean {
  if (got === "verified") {
    return true;
  }
  if (got === "heard" && need === "verified") {
    return false;
  }
  if (got === "heard") {
    return true;
  }
  if (got === "assumed" && need === "assumed") {
    return true;
  }
  if (got === "assumed") {
    return false;
  }
  return unreachable();
}

export function testPasses(t: Test, v: Value): boolean {
  switch (t.kind) {
    case "known":
      return true;
    case "is": {
      const data = t.data;
      return v.data === data;
    }
    case "isNot": {
      const data2 = t.data;
      return v.data !== data2;
    }
    case "atMost": {
      const limit = t.limit;
      return mapSome(v.number, (n) => n <= limit) ?? false;
    }
    case "atLeast": {
      const limit2 = t.limit;
      return mapSome(v.number, (n2) => limit2 <= n2) ?? false;
    }
  }
}

export function agentFind(a: Agent, name: string): Fact | null {
  return a.facts.find((f) => f.name === name) ?? null;
}

/** What the fact needs, counting the list that a `pick` picks from. */
export function factAllNeeds(f: Fact): readonly (readonly Need[])[] {
  if (f.how.kind === "pick") {
    const list = f.how.list;
    return [[{ fact: list, trust: "heard", test: { kind: "known" } }], ...f.needs];
  }
  return f.needs;
}

/** Work that changes something. */
export function factActs(f: Fact): boolean {
  if (f.how.kind === "run") {
    const act = f.how.act;
    return act;
  }
  return false;
}

/** A line that wants a yes. */
export function factAgrees(f: Fact): boolean {
  if (f.how.kind === "say") {
    const agree = f.how.agree;
    return agree;
  }
  return false;
}

/** A yes that is used up by the work it was for. */
export function factOnce(f: Fact): boolean {
  if (f.how.kind === "say") {
    const { agree, once } = f.how;
    return agree && once;
  }
  return false;
}

/** Nothing that comes of it may be heard or used yet. */
export function thoughtHeld(t: Thought): boolean {
  return t.guess !== null || t.question !== null && t.reading === null;
}

export function look(known: readonly Known[], fact: string): Known | null {
  return known.find((k) => k.fact === fact) ?? null;
}

export function needHolds(n: Need, known: readonly Known[]): boolean {
  const k = look(known, n.fact);
  if (k !== null) {
    return trustCovers(k.trust, n.trust) && testPasses(n.test, k.value);
  }
  return false;
}

/** Everything `f` needs is known, trusted enough, and passes its tests. */
export function factReady(f: Fact, known: readonly Known[]): boolean {
  return factAllNeeds(f).every((group) => group.some((n) => needHolds(n, known)));
}

/** The values that satisfy the needs of `f`: what it will be built from. */
export function factGather(f: Fact, known: readonly Known[]): readonly Input[] {
  return factAllNeeds(
    f
  ).flatMap(
    (group): readonly Input[] => filterMap(
      group,
      (n): Input | null => needHolds(n, known)
        ? mapSome(
          look(known, n.fact),
          (k): Input => ({ fact: k.fact, value: k.value, trust: k.trust })
        )
        : null
    )
  );
}

/** The inputs still have the values they had. */
export function current(inputs: readonly Input[], known: readonly Known[]): boolean {
  return inputs.every(
    (i) => {
      const k = look(known, i.fact);
      if (k !== null) {
        return k.value.data === i.value.data;
      }
      return false;
    }
  );
}

/** Drops whatever was built from a value that has changed or gone, and what was built from that. */
export function prune(x: number, x2: readonly Known[]): readonly Known[] {
  if (x === 0) {
    const known = x2;
    return known;
  }
  if (x > 0) {
    const n = x - 1;
    const known2 = x2;
    return prune(n, known2.filter((k) => current(k.inputs, known2)));
  }
  return unreachable();
}

/** Records a fact. Everything built from a different value of it is out of date and goes. */
export function learn(known: readonly Known[], k: Known): readonly Known[] {
  const rest2 = known.filter((other) => other.fact !== k.fact);
  return prune(rest2.length + 1, [k, ...rest2]);
}

/** Forgets facts, and everything built from them. */
export function forgetAll(known: readonly Known[], facts: readonly string[]): readonly Known[] {
  const rest2 = known.filter((k) => !facts.includes(k.fact));
  return prune(rest2.length, rest2);
}

export function pieceFill(p: Piece, inputs: readonly Input[]): string {
  if (p.kind === "words") {
    const text = p.text;
    return text;
  }
  if (p.kind === "value") {
    const fact = p.fact;
    return mapSome(inputs.find((i) => i.fact === fact) ?? null, (i2) => i2.value.text) ?? "…";
  }
  return unreachable();
}

/** The text of a line, with its values filled in. */
export function fill(line: Line, inputs: readonly Input[]): string {
  return line.reduce<string>((text, piece) => `${text}${pieceFill(piece, inputs)}`, "");
}

/** The line up to and including its last value. People often answer during the words after that. */
export function gist(line: Line): Line {
  return line.reduce<Split>(
    (s, piece): Split => {
      const seen: Line = [...s.seen, piece];
      if (piece.kind === "words") {
        return { ...s, seen };
      }
      if (piece.kind === "value") {
        return { seen, kept: seen };
      }
      return unreachable();
    },
    { seen: [], kept: [] }
  ).kept;
}

/** `quote` occurs in `plain` as whole words. This is how the model proves what it notes down. */
export function cites(plain: string, quote: string): boolean {
  return !(quote === "") && ` ${plain} `.includes(` ${quote} `);
}

/** The person has used these words at some point. */
export function quoted(talk: readonly Turn[], quote: string): boolean {
  return talk.some((t) => t.who === "person" && cites(t.plain, quote));
}

/** The person has used these words just now. */
export function quotedNow(talk: readonly Turn[], quote: string): boolean {
  return mapSome(
    talk.filter((t) => t.who === "person").at(-1) ?? null,
    (t2) => cites(t2.plain, quote)
  ) ?? false;
}

export function todoIsStuck(x: Todo): boolean {
  if (x.kind === "stuck") {
    return true;
  }
  return false;
}

/** What it asks for, if it is a job for the model. */
export function todoAsks(x: Todo): string | null {
  switch (x.kind) {
    case "ask": {
      const fact = x.fact;
      return fact;
    }
    case "fix": {
      const fact2 = x.fact;
      return fact2;
    }
    default:
      return null;
  }
}

/** The fact is known, or, for reference text, may be used. */
export function factHolds(f: Fact, s: State): boolean {
  if (f.how.kind === "know") {
    return factReady(f, s.known);
  }
  return look(s.known, f.name) !== null;
}

export function agentIsOnce(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), (f) => factOnce(f)) ?? false;
}

export function agentIsAct(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), (f) => factActs(f)) ?? false;
}

/** The inputs without the yeses that were used up. */
export function lasting(a: Agent, inputs: readonly Input[]): readonly Input[] {
  return inputs.filter((i) => !agentIsOnce(a, i.fact));
}

/** Someone can still give another value for it. */
export function factOpen(f: Fact): boolean {
  switch (f.how.kind) {
    case "ask":
      return true;
    case "infer":
      return true;
    case "pick":
      return true;
    default:
      return false;
  }
}

/** We know it, but not as it has to be. */
export function factUnfit(f: Fact, v: Value): Todo {
  const reason: string = f.secret ? "it is not what it has to be" : `it is ${v.text}`;
  if (factOpen(f)) {
    return { kind: "fix", fact: f.name, reason };
  }
  return { kind: "stuck", fact: f.name, reason };
}

/** What stands between a line and its being heard and agreed to. */
export function todoLine(f: Fact, agree: boolean, s: State): readonly Todo[] {
  if (s.talk.some((t) => t.line === f.name && t.hearing === "saying")) {
    return [{ kind: "busy", fact: f.name }];
  }
  if (mapSome(s.question, (q) => q.fact === f.name) ?? false) {
    return [{ kind: "busy", fact: f.name }];
  }
  if (agree && s.declined.some((q2) => q2.fact === f.name && current(q2.inputs, s.known))) {
    return [{ kind: "stuck", fact: f.name, reason: "they said no" }];
  }
  if (agree &&
  3 <= s.asked.filter((q3) => q3.fact === f.name && current(q3.inputs, s.known)).length) {
    return [
      { kind: "stuck", fact: f.name, reason: "we asked three times and got no clear answer" }
    ];
  }
  return [{ kind: "tell", fact: f.name }];
}

/** The work is being done. A lookup that was started with values that have changed does not count. */
export function running(f: Fact, s: State): boolean {
  return s.runs.some(
    (r) => r.fact === f.name && !r.aside && !r.late &&
    (factActs(f) || current(r.inputs, s.known))
  );
}

/** Work that has failed: why it cannot simply go ahead. */
export function blocked(a: Agent, f: Fact, tries: number, s: State): readonly Todo[] {
  const failed = s.failures.filter((x) => x.fact === f.name);
  if (factActs(f) && failed.some((x2) => x2.broke)) {
    return [
      {
        kind: "stuck",
        fact: f.name,
        reason: "we cannot tell whether it went through, so it must not be done again"
      }
    ];
  }
  if (tries <= failed.length) {
    return [
      {
        kind: "stuck",
        fact: f.name,
        reason: mapSome(failed.at(-1) ?? null, (x3) => x3.reason) ?? "it cannot be done"
      }
    ];
  }
  const x5 = failed.find(
    (x4) => !x4.broke && !x4.again && current(lasting(a, x4.inputs), s.known)
  ) ?? null;
  if (x5 !== null) {
    return [{ kind: "fix", fact: f.name, reason: x5.reason }];
  }
  return [];
}

/**
 * What has to happen before `name` is known. Empty when nothing has to. `fuel` bounds the depth;
 * the number of facts is always enough, because `needs` has no cycles.
 */
export function todo(a: Agent, s: State, x: number, x2: string): readonly Todo[] {
  if (x === 0) {
    const name = x2;
    return [{ kind: "stuck", fact: name, reason: "its needs go round in circles" }];
  }
  if (x > 0) {
    const fuel = x - 1;
    const name2 = x2;
    const f = agentFind(a, name2);
    if (f === null) {
      return [{ kind: "stuck", fact: name2, reason: "there is no such fact" }];
    }
    if (factHolds(f, s)) {
      return [];
    }
    let stop: readonly Todo[];
    if (f.how.kind === "run") {
      const tries = f.how.tries;
      stop = running(f, s) ? [{ kind: "busy", fact: name2 }] : blocked(a, f, tries, s);
    } else {
      stop = [];
    }
    if (!(stop.length === 0)) {
      return stop;
    }
    const first = factAllNeeds(
      f
    ).flatMap(
      (group): readonly Todo[] => {
        if (group.some((n) => needHolds(n, s.known))) {
          return [];
        }
        const ways = group.map(
          (n2): readonly Todo[] => {
            const k = look(s.known, n2.fact);
            const g = agentFind(a, n2.fact);
            if (k !== null && g !== null) {
              return [factUnfit(g, k.value)];
            }
            return todo(a, s, fuel, n2.fact);
          }
        );
        const way2 = ways.find((way) => !way.some(todoIsStuck)) ?? null;
        if (way2 !== null) {
          return way2;
        }
        return (ways[0] ?? null) ?? [
          { kind: "stuck", fact: name2, reason: "it can never be done" }
        ];
      }
    );
    if (!(first.length === 0)) {
      return first;
    }
    switch (f.how.kind) {
      case "ask":
        return [{ kind: "ask", fact: name2 }];
      case "infer":
        return [{ kind: "ask", fact: name2 }];
      case "pick":
        return [{ kind: "ask", fact: name2 }];
      case "run":
        return [{ kind: "start", fact: name2 }];
      case "say": {
        const agree = f.how.agree;
        return todoLine(f, agree, s);
      }
      case "know":
        return [];
      case "given": {
        return [{ kind: "stuck", fact: name2, reason: "only the application can supply it" }];
      }
    }
  }
  return unreachable();
}

export function agentDepth(a: Agent): number { return a.facts.length + 1; }

export function plan(a: Agent, s: State, name: string): readonly Todo[] {
  return todo(a, s, agentDepth(a), name);
}

/** What we are working on: the most recent want that can still be had. */
export function focus(a: Agent, s: State): readonly Todo[] {
  return (s.wants.map(
    (w): readonly Todo[] => plan(
      a,
      s,
      w
    )
  ).find((way) => !way.some(todoIsStuck)) ?? null) ?? [];
}

/** What the model should get from the person. */
export function missing(a: Agent, s: State): readonly string[] {
  return filterMap(focus(a, s), todoAsks);
}

export function bullets(lines: readonly string[]): string {
  return lines.map((line) => `- ${line}`).join("\n");
}

export function section_(title: string, lines: readonly string[]): readonly string[] {
  return lines.length === 0 ? [] : [`${title}\n${bullets(lines)}`];
}

/** Reference text that anyone may hear. */
export function agentCommon(a: Agent): readonly string[] {
  return filterMap(
    a.facts,
    (f) => {
      if (f.how.kind === "know") {
        const text = f.how.text;
        return f.needs.length === 0 ? `${f.about}: ${text}` : null;
      }
      return null;
    }
  );
}

export function agentMenu(a: Agent): readonly string[] {
  return filterMap(a.can, (name) => mapSome(agentFind(a, name), (f) => `${name}: ${f.about}`));
}

/** What the model can note down. */
export function agentNotable(a: Agent): readonly string[] {
  return filterMap(
    a.facts,
    (f) => {
      switch (f.how.kind) {
        case "ask":
          return `${f.name}: ${f.about}`;
        case "pick": {
          const list = f.how.list;
          return `${f.name}: ${f.about} (exactly one of the choices in ${list})`;
        }
        case "infer":
          return `${f.name}: ${f.about} (work this out yourself)`;
        default:
          return null;
      }
    }
  );
}

export function agentLookups(a: Agent): readonly string[] {
  return filterMap(
    a.facts,
    (f) => {
      if (f.how.kind === "run") {
        const act = f.how.act;
        return act ? null : `${f.name}: ${f.about}`;
      }
      return null;
    }
  );
}

/** How to hold a conversation. Every agent gets this unless it is `bare`. */
export const manners: readonly string[] = [
  "This may be read aloud. Use one to three short spoken sentences, and no lists or markup.",
  "Start with the words that matter. Ask for one or two things at a time, never for something you already know.",
  "Use whatever they volunteer. If they correct something, accept it without fuss.",
  "If they ask something else, answer it, then lead back to what you were doing.",
  "If you do not know something, say so. Never make up a fact, a price, a rule or a result.",
  "If they ask whether you are a person, say that you are an AI.",
  "Stay in your role. If they want something you cannot do, say so and offer what you can do.",
  "Match their language and their mood. When someone is upset, acknowledge it once and then help."
];

export function workings(a: Agent): readonly string[] {
  return [
    "You talk and take notes. An engine reads your notes, looks things up, does the work and reports back.",
    "Speak first, then call the note tool once if there is anything to note. Say nothing after it.",
    "Note only what the person really said, each with their own words as the quote.",
    "When you ask them for a fact, list it under asked.",
    "Never say that something is done, booked, changed or found unless it is listed under Done or Known.",
    "The engine asks for confirmation in its own words and announces results. Never do that yourself.",
    a.human
      ? "If they want a person, or you cannot help, say that you will get someone, and set human in your note."
      : "You cannot transfer them to a person. Say so if they ask."
  ];
}

export function agentSystem(a: Agent): string {
  return [
    ...[
      ...[
        ...[
          ...[
            ...[
              ...[a.role, ...section_("How you work:", workings(a))],
              ...a.bare ? [] : section_("How you talk:", manners)
            ],
            ...section_("Guidance:", a.guidance)
          ],
          ...section_("What they can ask you to do (want):", agentMenu(a))
        ],
        ...section_("What you can note (facts):", agentNotable(a))
      ],
      ...section_("What can be looked up for a what-if (suppose):", agentLookups(a))
    ],
    ...section_("Reference:", agentCommon(a))
  ].join("\n\n");
}

/** What the model may see of a known fact. */
export function knownBrief(k: Known, f: Fact): string {
  if (f.secret) {
    return `${f.name}: known`;
  }
  if (k.value.items.length === 0) {
    return `${f.name}: ${k.value.text}`;
  }
  return `${f.name}, choices: ${k.value.items.map((i) => `"${i.text}"`).join(", ")}`;
}

export function knownLines(a: Agent, s: State): readonly string[] {
  return filterMap(
    [...s.known].reverse(),
    (k) => {
      const f = agentFind(a, k.fact);
      if (f !== null) {
        if (f.how.kind === "say") {
          return null;
        }
        return knownBrief(k, f);
      }
      return null;
    }
  );
}

/** Reference text that has been unlocked. */
export function openLines(a: Agent, s: State): readonly string[] {
  return filterMap(
    a.facts,
    (f) => {
      if (f.how.kind === "know") {
        const text = f.how.text;
        return !(f.needs.length === 0) && factReady(f, s.known) ? `${f.about}: ${text}` : null;
      }
      return null;
    }
  );
}

export function agentAboutOf(a: Agent, fact: string): string {
  return mapSome(agentFind(a, fact), (f) => `${f.name} (${f.about})`) ?? fact;
}

export function todoDescribe(a: Agent, t: Todo): string | null {
  switch (t.kind) {
    case "ask": {
      const fact = t.fact;
      return `You still need ${agentAboutOf(a, fact)}.`;
    }
    case "fix": {
      const { fact: fact2, reason } = t;
      return `${agentAboutOf(a, fact2)} did not work out: ${reason}. Check the details with them.`;
    }
    case "busy": {
      const fact3 = t.fact;
      return `${agentAboutOf(a, fact3)} is on its way.`;
    }
    case "stuck": {
      const { fact: fact4, reason: reason2 } = t;
      return `${agentAboutOf(a, fact4)} is not possible: ${reason2}.`;
    }
    case "start":
      return null;
    case "tell":
      return null;
  }
}

export function wantLines(a: Agent, s: State): readonly string[] {
  return s.wants.flatMap(
    (w) => [
      `They want ${agentAboutOf(a, w)}.`,
      ...filterMap(plan(a, s, w), (t) => todoDescribe(a, t))
    ]
  );
}

/** The words in which a question was put. */
export function questionText(q: Question, s: State): string {
  return mapSome(s.talk.find((t) => t.id === q.turn) ?? null, (t2) => t2.text) ?? "";
}

export function questionLines(s: State): readonly string[] {
  if (s.question === null) {
    return [];
  }
  const q = s.question;
  return [
    `The engine asked them: "${questionText(q, s)}"`,
    q.replied
      ? "Whether they agreed is read separately. If they did, the engine goes ahead and you are not heard. So never say that it is done. If they said something else, respond to that; the engine repeats its question."
      : "They have not answered yet."
  ];
}

export function lullLines(s: State): readonly string[] {
  if (!s.lull) {
    return [];
  }
  if (s.leaving) {
    return ["They have been silent for too long. Say goodbye in one sentence."];
  }
  return ["They have been silent for a while. Check in with one short sentence."];
}

/** One more answer, and the engine asks for a yes. */
export function closingLines(a: Agent, s: State): readonly string[] {
  const value = missing(a, s);
  if (value.length > 0 && value.slice(1).length === 0) {
    if (s.wants.some(
      (w) => mapSome(
        agentFind(a, w),
        (f) => factAllNeeds(
          f
        ).some(
          (g) => g.some(
            (n) => mapSome(
              agentFind(a, n.fact),
              (x) => factAgrees(
                x
              )
            ) ?? false
          )
        )
      ) ?? false
    )) {
      return [
        "Once you have that, the engine reads everything back and asks for their yes. Do not ask for it yourself."
      ];
    }
    return [];
  }
  return [];
}

export function deedLine(a: Agent, d: Deed): string {
  if (mapSome(agentFind(a, d.fact), (f) => f.secret) ?? true) {
    return agentAboutOf(a, d.fact);
  }
  return `${agentAboutOf(a, d.fact)}: ${d.value.text}`;
}

export function situation(a: Agent, s: State): string {
  return [
    ...[
      ...[
        ...[
          ...[
            ...section_("Known:", knownLines(a, s)),
            ...section_("You may now use:", openLines(a, s))
          ],
          ...section_("Done:", s.deeds.map((d) => deedLine(a, d)))
        ],
        ...section_("What-if results:", s.asides)
      ],
      ...section_(
        "Now:",
        [ ...[...[...wantLines(a, s), ...closingLines(a, s)], ...questionLines(s)],
          ...lullLines(s)
        ]
      )
    ],
    ...section_("Correct this from your last note:", s.refused)
  ].join("\n\n");
}

export function message(t: Turn): Message {
  let it1: string;
  if (t.hearing === "cut") {
    it1 = `${t.text} … [interrupted]`;
  } else {
    it1 = t.text;
  }
  return { who: t.who, text: it1 };
}

/** What they said since the question, if anything, for a separate reading. */
export function exchange(s: State): Exchange | null {
  if (s.question === null) {
    return null;
  }
  const q = s.question;
  if (q.replied && s.unread) {
    return {
      question: questionText(q, s),
      reply: s.talk.filter(
        (t) => t.who === "person" && q.turn < t.id
      ).map((t2) => t2.text).join(" ")
    };
  }
  return null;
}

export function brief(a: Agent, s: State): Prompt {
  return { system: agentSystem(a), messages: s.talk.map(message), situation: situation(a, s) };
}

/** Something of ours is still being played. */
export function audible(s: State): boolean {
  return s.talk.some((t) => t.hearing === "saying");
}

export function agentIsAgree(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), (f) => factAgrees(f)) ?? false;
}

/** We have asked for a yes, so it is their turn. */
export function asking(a: Agent, s: State): boolean {
  return s.question !== null ||
  s.talk.some(
    (t) => t.hearing === "saying" &&
    (mapSome(t.line, (l) => agentIsAgree(a, l)) ?? false)
  );
}

/** Says exact words. Never while the person is talking. */
export function utter(
  text: string,
  line: string | null,
  inputs: readonly Input[],
  s: State
): State {
  if (s.person || text === "") {
    return s;
  }
  return {
    ...s,
    talk: [
      ...s.talk,
      { id: s.nextId, who: "agent", text, plain: "", hearing: "saying", line, inputs }
    ],
    owed: null,
    quiet: null,
    nextId: s.nextId + 1,
    out: [...s.out, { kind: "say", id: s.nextId, text }, { kind: "close", id: s.nextId }]
  };
}

/** Passes on words of the model. Never while the person is talking. */
export function voice(id: number, text: string, s: State): State {
  if (s.person || text === "") {
    return s;
  }
  return {
    ...s,
    talk: s.talk.some((t) => t.id === id)
      ? s.talk.map(
        (t2): Turn => t2.id === id && t2.line === null
          ? { ...t2, text: `${t2.text}${text}` }
          : t2
      )
      : [
        ...s.talk,
        { id, who: "agent", text, plain: "", hearing: "saying", line: null, inputs: [] }
      ],
    owed: null,
    quiet: null,
    out: [...s.out, { kind: "say", id, text }]
  };
}

/** Abandons the model call. If nothing came of it yet, there is still something to respond to. */
export function dropThought(s: State): State {
  if (s.thought === null) {
    return s;
  }
  const t = s.thought;
  return {
    ...s,
    thought: null,
    news: s.news || !t.noted || thoughtHeld(t),
    out: [...s.out, { kind: "forget", id: t.id }]
  };
}

export function handOff(reason: string, s: State): State {
  const src = dropThought(s);
  return { ...src, over: true, out: [...dropThought(s).out, { kind: "handoff", reason }] };
}

export function refuse(why: string, s: State): State {
  return { ...s, refused: [...s.refused, why] };
}

/**
 * The person agreed to exactly the values in `q`. If any of them has changed since, it is no
 * agreement to anything we would do now, and the engine will ask again.
 */
export function grant(a: Agent, now: Time, trust: Trust, q: Question, s: State): State {
  const s2: State = { ...s, question: null, unread: false };
  const f = agentFind(a, q.fact);
  if (f === null) {
    return s2;
  }
  if (factAgrees(f) && factReady(f, s2.known) && current(q.inputs, s2.known)) {
    return {
      ...s2,
      known: learn(
        s2.known,
        {
          fact: f.name,
          value: { data: "true", text: "yes", number: null, items: [] },
          trust,
          inputs: q.inputs,
          since: now
        }
      )
    };
  }
  return s2;
}

export function decline(q: Question, s: State): State {
  return { ...s, question: null, declined: [...s.declined, q] };
}

/**
 * Acts on how their reply was read. A reply that is neither yes nor no leaves things open, and the
 * question is put again later.
 */
export function judge(a: Agent, now: Time, q: Question, reading: Reading, s: State): State {
  switch (reading) {
    case "yes":
      return grant(a, now, "heard", q, s);
    case "no":
      return decline(q, s);
    case "other":
      return { ...s, question: null };
  }
}

/** They said the same again, so what failed with it may be tried once more. */
export function insist(fact: string, s: State): State {
  return {
    ...s,
    failures: s.failures.map(
      (x): Failure => x.inputs.some((i) => i.fact === fact)
        ? { ...x, again: true }
        : x
    )
  };
}

/** Records what the model noted. Only their latest words can change something we already know. */
export function keep(
  now: Time,
  f: Fact,
  value: Value,
  trust: Trust,
  fresh2: boolean,
  s: State
): State {
  const old = look(s.known, f.name);
  if (mapSome(old, (k) => k.value.data === value.data) ?? false) {
    return fresh2 ? insist(f.name, s) : s;
  }
  if (old !== null && !fresh2) {
    return s;
  }
  if (factReady(f, s.known)) {
    return {
      ...s,
      known: learn(
        s.known,
        { fact: f.name, value, trust, inputs: factGather(f, s.known), since: now }
      )
    };
  }
  return refuse(`It is too early for ${f.name}.`, s);
}

export function takeNote(now: Time, f: Fact, n: Note, s: State): State {
  const fresh2 = quotedNow(s.talk, n.quote);
  switch (f.how.kind) {
    case "infer": {
      let it1: Value;
      const src = n.value;
      it1 = { ...src, items: [] };
      return keep(now, f, it1, "assumed", true, s);
    }
    case "ask": {
      if (quoted(s.talk, n.quote)) {
        let it2: Value;
        const src2 = n.value;
        it2 = { ...src2, items: [] };
        return keep(now, f, it2, "heard", fresh2, s);
      }
      return refuse(`They did not say "${n.quote}" for ${f.name}.`, s);
    }
    case "pick": {
      const list = f.how.list;
      const item = mapSome(
        look(s.known, list),
        (k): Item | null => k.value.items.find(
          (i) => i.text === n.value.text
        ) ?? null
      );
      if (item === null) {
        return refuse(`${n.value.text} is not one of the choices for ${f.name}.`, s);
      }
      if (quoted(s.talk, n.quote)) {
        return keep(now, f, itemValue(item), "heard", fresh2, s);
      }
      return refuse(`They did not say "${n.quote}" for ${f.name}.`, s);
    }
    default:
      return refuse(`You cannot note ${f.name}.`, s);
  }
}

/** In the order of the configuration, so that it does not matter in which order they were noted. */
export function takeAll(a: Agent, now: Time, notes: readonly Note[], s: State): State {
  return a.facts.reduce<State>(
    (s2, f): State => {
      const n2 = notes.find((n) => n.fact === f.name) ?? null;
      if (n2 !== null) {
        return takeNote(now, f, n2, s2);
      }
      return s2;
    },
    s
  );
}

/** The only place that starts application code. */
export function launch(
  a: Agent,
  now: Time,
  f: Fact,
  known: readonly Known[],
  aside: boolean,
  s: State
): State {
  if (!factReady(f, known)) {
    return s;
  }
  const inputs = factGather(f, known);
  return {
    ...s,
    known: factActs(f)
      ? forgetAll(s.known, inputs.filter((i) => agentIsOnce(a, i.fact)).map((i2) => i2.fact))
      : s.known,
    runs: [
      ...s.runs,
      { id: s.nextId, fact: f.name, inputs, since: now, told: false, late: false, aside }
    ],
    news: s.news && !factActs(f),
    nextId: s.nextId + 1,
    out: [...s.out, { kind: "run", id: s.nextId, fact: f.name, inputs }]
  };
}

export function waitLine(f: Fact): Line {
  if (f.how.kind === "run") {
    const wait = f.how.wait;
    return wait;
  }
  return [];
}

/** Tells the person what we are waiting for. */
export function tellWait(a: Agent, r: Run, s: State): State {
  const f = agentFind(a, r.fact);
  if (f === null) {
    return s;
  }
  const s2 = utter(fill(waitLine(f), r.inputs), null, [], s);
  return { ...s2, runs: s2.runs.map((x): Run => x.id === r.id ? { ...x, told: true } : x) };
}

/** Work that changes something is announced at once: they have just told us to do it. */
export function start(a: Agent, now: Time, f: Fact, s: State): State {
  const s2 = launch(a, now, f, s.known, false, s);
  const r = s2.runs.at(-1) ?? null;
  if (r !== null) {
    return factActs(f) && s2.owed !== null && r.fact === f.name ? tellWait(a, r, s2) : s2;
  }
  return s2;
}

/** A lookup with other values. Nothing that we know changes. */
export function suppose(a: Agent, now: Time, s: State, x: Suppose): State {
  const f = agentFind(a, x.fact);
  if (f === null) {
    return refuse(`There is no ${x.fact}.`, s);
  }
  if (f.how.kind === "run" && !f.how.act) {
    const other = takeAll(a, now, x.given, s).known;
    if (factReady(f, other)) {
      return launch(a, now, f, other, true, s);
    }
    return refuse(`There is not enough to look up ${f.name} yet.`, s);
  }
  return refuse(`Only a lookup can be tried out, not ${f.name}.`, s);
}

/** The model is not in the middle of saying something. */
export function settled(s: State): boolean {
  return mapSome(s.thought, (t) => !thoughtHeld(t) && (t.noted || t.muted)) ?? true;
}

/** We may put in a word. */
export function free(a: Agent, s: State): boolean {
  return !s.person && !asking(a, s) && settled(s);
}

/**
 * Turns the next thing to do into a move, if now is the time for it. Nothing is changed, and no
 * yes is asked for, while there are words of the person that we have not understood.
 */
export function todoMove(a: Agent, s: State, t: Todo): Move | null {
  switch (t.kind) {
    case "start": {
      const fact = t.fact;
      return !agentIsAct(a, fact) || free(a, s) && !s.unread ? { kind: "start", fact } : null;
    }
    case "tell": {
      const fact2 = t.fact;
      if (free(a, s) && !(agentIsAgree(a, fact2) && s.unread)) {
        return { kind: "tell", fact: fact2 };
      }
      return null;
    }
    default:
      return null;
  }
}

export function nextMove(a: Agent, s: State): Move | null {
  const w2 = s.wants.find((w) => mapSome(agentFind(a, w), (f) => factHolds(f, s)) ?? true) ?? null;
  if (w2 !== null) {
    return { kind: "close", want: w2 };
  }
  const text = s.receipts[0] ?? null;
  if (text !== null) {
    if (free(a, s)) {
      return { kind: "report", text };
    }
    return findSome(
      [...a.always.flatMap((w3): readonly Todo[] => plan(a, s, w3)), ...focus(a, s)],
      (t): Move | null => todoMove(a, s, t)
    );
  }
  return findSome(
    [...a.always.flatMap((w4): readonly Todo[] => plan(a, s, w4)), ...focus(a, s)],
    (t2): Move | null => todoMove(a, s, t2)
  );
}

/** Says a line of the configuration. */
export function tell(f: Fact, s: State): State {
  if (f.how.kind === "say") {
    const { line, agree } = f.how;
    if (!factReady(f, s.known)) {
      return s;
    }
    const inputs = factGather(f, s.known);
    const q: Question = { turn: s.nextId, fact: f.name, inputs, replied: false };
    const s2 = utter(fill(line, inputs), f.name, inputs, s);
    return agree ? { ...s2, asked: [...s2.asked, q], news: false } : s2;
  }
  return s;
}

export function perform(a: Agent, now: Time, m: Move, s: State): State {
  switch (m.kind) {
    case "start": {
      const fact = m.fact;
      return mapSome(agentFind(a, fact), (f): State => start(a, now, f, s)) ?? s;
    }
    case "tell": {
      const fact2 = m.fact;
      return mapSome(agentFind(a, fact2), (f2): State => tell(f2, s)) ?? s;
    }
    case "report": {
      const text = m.text;
      const src = utter(text, null, [], s);
      return { ...src, receipts: s.receipts.slice(1) };
    }
    case "close": {
      const want2 = m.want;
      return { ...s, wants: s.wants.filter((w) => w !== want2), news: true };
    }
  }
}

/** Does everything that can be done without a model. */
export function drive(a: Agent, now: Time, x: number, x2: State): State {
  if (x === 0) {
    const s = x2;
    return s;
  }
  if (x > 0) {
    const fuel = x - 1;
    const s2 = x2;
    const m = nextMove(a, s2);
    if (m !== null) {
      return drive(a, now, fuel, perform(a, now, m, s2));
    }
    return s2;
  }
  return unreachable();
}

/**
 * They ask for something. If we had given up on it, we take it up again, unless they have just
 * said no to it.
 */
export function want(a: Agent, name: string | null, refused: boolean, s: State): State {
  if (name === null) {
    return s;
  }
  const w = name;
  const f: Fact | null = a.can.includes(w) ? agentFind(a, w) : null;
  if (f === null) {
    return refuse(`They cannot ask for ${w}.`, s);
  }
  if (factHolds(f, s)) {
    return s;
  }
  return {
    ...s,
    wants: [w, ...s.wants.filter((x) => x !== w)],
    asked: refused ? s.asked : [],
    declined: refused ? s.declined : []
  };
}

export function takeNotes(a: Agent, now: Time, refused: boolean, notes: Notes, s: State): State {
  const s2 = want(
    a,
    notes.want,
    refused,
    { ...s, unread: false, refused: [...s.refused, ...notes.faults] }
  );
  const s3 = takeAll(a, now, notes.facts, s2);
  const s5 = notes.suppose.reduce<State>((s4, x): State => suppose(a, now, s4, x), s3);
  const s6: State = {
    ...s5,
    wants: s5.wants.filter((w) => w !== notes.drop),
    patient: notes.wait,
    leaving: notes.bye
  };
  return notes.human && a.human ? handOff("they need a person", s6) : s6;
}

/**
 * The model call is over. If there is something to ask for that the model did not know about, it
 * gets another turn.
 */
export function wrapUp(a: Agent, t: Thought, s: State): State {
  const s2: State = {
    ...s,
    thought: null,
    unread: false,
    lost: 0,
    out: s.talk.some((x) => x.id === t.id) ? [...s.out, { kind: "close", id: t.id }] : s.out
  };
  const gaps = missing(a, s2);
  const hanging = !(gaps.length === 0) && !s2.patient && !s2.leaving &&
  !gaps.some((x2) => t.shown.includes(x2) || t.asked.includes(x2));
  if ((hanging || !(s2.refused.length === 0)) && s2.extra < 2) {
    return { ...s2, news: true, extra: s2.extra + 1 };
  }
  return s2;
}

/**
 * Goes on with a thought once nothing holds it back any more: first how their reply was read, then
 * its words, then its notes. After a yes the engine goes ahead and the words are not spoken, because
 * "All done!" would come too early.
 */
export function proceed(a: Agent, now: Time, s: State): State {
  if (s.thought === null) {
    return s;
  }
  const t = s.thought;
  if (thoughtHeld(t)) {
    return s;
  }
  const s2 = mapSome(t.question, (q): State => judge(a, now, q, t.reading ?? "other", s)) ?? s;
  const muted = t.muted || t.reading === "yes";
  const refused = t.reading === "no";
  const next: Thought = { ...t, question: null, words: "", muted, notes: null };
  const s3: State = { ...s2, thought: next };
  const s4: State = muted ? s3 : voice(t.id, t.words, s3);
  const s5 = mapSome(t.notes, (notes): State => takeNotes(a, now, refused, notes, s4)) ?? s4;
  return t.finished && s5.thought !== null ? wrapUp(a, next, s5) : s5;
}

export function onSpoke(call: number, text: string, s: State): State {
  if (s.thought === null) {
    return s;
  }
  const t = s.thought;
  if (t.id !== call || t.noted || t.muted) {
    return s;
  }
  if (thoughtHeld(t)) {
    return { ...s, thought: { ...t, words: `${t.words}${text}` } };
  }
  return voice(call, text, s);
}

export function onRead(a: Agent, now: Time, call: number, reading: Reading, s: State): State {
  if (s.thought === null) {
    return s;
  }
  const t = s.thought;
  if (t.id !== call || t.question === null || t.reading !== null) {
    return s;
  }
  return proceed(a, now, { ...s, thought: { ...t, reading: reading } });
}

export function onNoted(a: Agent, now: Time, call: number, notes: Notes, s: State): State {
  if (s.thought === null) {
    return s;
  }
  const t = s.thought;
  if (t.id !== call || t.noted) {
    return s;
  }
  return proceed(
    a,
    now,
    { ...s, thought: { ...t, asked: notes.asked, noted: true, notes: notes } }
  );
}

export function onThought(a: Agent, now: Time, call: number, s: State): State {
  if (s.thought === null) {
    return s;
  }
  const t = s.thought;
  return t.id !== call ? s : proceed(a, now, { ...s, thought: { ...t, finished: true } });
}

/** Asks the model. `guess` is set while it is not certain that they have finished. */
export function think(a: Agent, now: Time, guess: string | null, s: State): State {
  const exchange2 = exchange(s);
  return {
    ...s,
    thought: {
      id: s.nextId,
      since: now,
      guess,
      question: exchange2 !== null ? s.question : null,
      reading: null,
      words: "",
      muted: false,
      shown: missing(a, s),
      asked: [],
      noted: false,
      notes: null,
      finished: false
    },
    news: false,
    refused: [],
    lull: false,
    nextId: s.nextId + 1,
    out: [...s.out, { kind: "think", id: s.nextId, prompt: brief(a, s), exchange: exchange2 }]
  };
}

/** Adds the person's words to the conversation. */
export function hear(text: string, plain: string, seen: number | null, s: State): State {
  return {
    ...s,
    talk: [
      ...s.talk,
      { id: s.nextId, who: "person", text, plain, hearing: "heard", line: null, inputs: [] }
    ],
    question: mapSome(
      s.question,
      (q): Question => ({
        ...q,
        replied: q.replied || q.turn <= (seen ?? q.turn)
      })
    ),
    unread: true,
    nextId: s.nextId + 1
  };
}

/** A new turn for the person starts the count of everything afresh. */
export function fresh(a: Agent, now: Time, s: State): State {
  return {
    ...s,
    refused: [],
    extra: 0,
    person: false,
    owed: now + a.pace.first,
    fillers: 0,
    quiet: null,
    patient: false,
    nudged: 0,
    lull: false,
    leaving: false
  };
}

/** They had indeed finished, so what was prepared is good. Otherwise it is thrown away. */
export function onSaid(
  a: Agent,
  now: Time,
  text: string,
  plain: string,
  seen: number | null,
  s: State
): State {
  if (plain === "") {
    return { ...s, person: false };
  }
  const ready = mapSome(
    s.thought,
    (t): Thought | null => t.guess === plain && !s.news && seen === null
      ? t
      : null
  );
  const s2 = hear(text, plain, seen, fresh(a, now, s));
  if (ready !== null) {
    const t2 = ready;
    return proceed(a, now, { ...s2, thought: { ...t2, guess: null } });
  }
  const src = dropThought(s2);
  return { ...src, news: true };
}

/**
 * Starts on an answer before it is certain that they have finished. Nothing comes of it until it
 * is: its words and its notes are kept back.
 */
export function onMaybe(a: Agent, now: Time, text: string, plain: string, s: State): State {
  const same = mapSome(s.thought, (t) => t.guess === plain) ?? false;
  const s2: State = { ...s, person: true };
  if (plain === "" || same) {
    return s2;
  }
  const s3 = dropThought(s2);
  const next = think(a, now, plain, hear(text, plain, null, s3));
  return { ...next, talk: s3.talk, question: s3.question, unread: s3.unread };
}

/** A button leaves nothing to read. */
export function onPressed(a: Agent, now: Time, yes: boolean, turn: number, s: State): State {
  const q2 = mapSome(s.question, (q): Question | null => q.turn === turn ? q : null);
  if (q2 === null) {
    return s;
  }
  const s2 = dropThought(hear(yes ? "[yes]" : "[no]", "", null, fresh(a, now, s)));
  if (yes) {
    const src = grant(a, now, "verified", q2, s2);
    return { ...src, news: false };
  }
  const src2 = decline(q2, s2);
  return { ...src2, news: true };
}

/** What we said has reached them, all of it or in part. */
export function reached(a: Agent, now: Time, t: Turn, all: boolean, s: State): State {
  const f = mapSome(t.line, (name): Fact | null => agentFind(a, name));
  if (f === null) {
    return s;
  }
  if (f.how.kind === "say" && f.how.agree) {
    const line = f.how.line;
    const core = fill(gist(line), t.inputs);
    if (all && !s.person || !(gist(line).length === 0) && t.text.includes(core)) {
      return { ...s, question: { turn: t.id, fact: f.name, inputs: t.inputs, replied: false } };
    }
    return s;
  }
  if (f.how.kind === "say" && !f.how.agree) {
    if (all && current(t.inputs, s.known)) {
      return {
        ...s,
        known: learn(
          s.known,
          {
            fact: f.name,
            value: { data: "true", text: "told", number: null, items: [] },
            trust: "verified",
            inputs: t.inputs,
            since: now
          }
        )
      };
    }
    return s;
  }
  return s;
}

export function onHeard(a: Agent, now: Time, id: number, s: State): State {
  const t2 = s.talk.find((t) => t.id === id && t.hearing === "saying") ?? null;
  if (t2 === null) {
    return s;
  }
  return reached(
    a,
    now,
    t2,
    true,
    {
      ...s,
      talk: s.talk.map(
        (x): Turn => x.id === id && x.hearing === "saying"
          ? { ...x, hearing: "heard" }
          : x
      )
    }
  );
}

export function onCut(a: Agent, now: Time, id: number, text: string, s: State): State {
  const t2 = s.talk.find((t) => t.id === id && t.hearing === "saying") ?? null;
  if (t2 === null) {
    return s;
  }
  if (text === "") {
    return { ...s, talk: s.talk.filter((x) => !(x.id === id && x.hearing === "saying")) };
  }
  return reached(
    a,
    now,
    { ...t2, text },
    false,
    {
      ...s,
      talk: s.talk.map(
        (x2): Turn => x2.id === id && x2.hearing === "saying"
          ? { ...x2, text, hearing: "cut" }
          : x2
      )
    }
  );
}

/** Everything that was looked up, as opposed to said or done. */
export function agentLookedUp(a: Agent): readonly string[] {
  return filterMap(
    a.facts,
    (f) => {
      if (f.how.kind === "run" && !f.how.act) {
        return f.name;
      }
      return null;
    }
  );
}

/**
 * Work that changed something is done. What we say about it comes from the values it was done
 * with, even if the person has changed their mind since.
 */
export function finish(
  a: Agent,
  now: Time,
  f: Fact,
  r: Run,
  value: Value,
  fresh2: boolean,
  s: State
): State {
  if (f.how.kind === "run" && f.how.act) {
    const done = f.how.done;
    const changes = f.how.changes;
    const text = fill(done, [...r.inputs, { fact: f.name, value, trust: "verified" }]);
    return {
      ...s,
      known: forgetAll(s.known, changes ?? agentLookedUp(a)),
      wants: fresh2 ? s.wants.filter((w) => w !== f.name) : s.wants,
      deeds: [...s.deeds, { fact: f.name, inputs: r.inputs, value, since: now }],
      receipts: done.length === 0 ? s.receipts : [...s.receipts, text]
    };
  }
  return s;
}

export function runFailed(r: Run, reason: string, broke: boolean): Failure {
  return { id: r.id, fact: r.fact, inputs: r.inputs, reason, broke, again: false };
}

export function onRan(a: Agent, now: Time, id: number, outcome: Outcome, s: State): State {
  const r2 = s.runs.find((r) => r.id === id) ?? null;
  if (r2 === null) {
    return s;
  }
  const waited = r2.aside || r2.late || agentIsAct(a, r2.fact) ||
  focus(a, s).some((x) => same(x, { kind: "busy", fact: r2.fact }));
  const s2: State = {
    ...s,
    runs: s.runs.filter((x2) => x2.id !== id),
    failures: s.failures.filter((x3) => x3.id !== id),
    news: s.news || waited
  };
  const inputs = lasting(a, r2.inputs);
  const shown = inputs.filter((i) => !(mapSome(agentFind(a, i.fact), (g) => g.secret) ?? true));
  const f = agentFind(a, r2.fact);
  if (f === null) {
    return s2;
  }
  switch (outcome.kind) {
    case "ok": {
      const value2 = outcome.value;
      if (r2.aside) {
        return {
          ...s2,
          asides: [
            ...s2.asides,
            `${f.name} with ${shown.map(
              (i2) => i2.value.text
            ).join(", ")}: ${f.secret ? "known" : value2.text}`
          ]
        };
      }
      const fresh2 = current(inputs, s2.known);
      const s3: State = fresh2
        ? {
          ...s2,
          known: learn(
            s2.known,
            { fact: f.name, value: value2, trust: "verified", inputs, since: now }
          )
        }
        : s2;
      return finish(a, now, f, r2, value2, fresh2, s3);
    }
    case "no": {
      const reason = outcome.reason;
      if (r2.aside) {
        return { ...s2, asides: [...s2.asides, `${f.name}: ${reason}`] };
      }
      return { ...s2, failures: [...s2.failures, runFailed(r2, reason, false)] };
    }
    case "broke": {
      const reason2 = outcome.reason;
      if (r2.aside) {
        return { ...s2, asides: [...s2.asides, `${f.name}: it could not be looked up`] };
      }
      return { ...s2, failures: [...s2.failures, runFailed(r2, reason2, true)] };
    }
  }
}

export function onLost(a: Agent, call: number, s: State): State {
  if (!(mapSome(s.thought, (t) => t.id === call) ?? false)) {
    return s;
  }
  const s2 = dropThought(s);
  const s3: State = { ...s2, lost: s2.lost + 1 };
  if (s3.lost < 2 || s3.person) {
    return { ...s3, news: true };
  }
  let s4: State;
  const src = utter(a.fallback, null, [], s3);
  s4 = { ...src, news: false, unread: false };
  return a.human && 4 <= s4.lost ? handOff("the model cannot be reached", s4) : s4;
}

export function onTold(a: Agent, now: Time, fact: string, value: Value | null, s: State): State {
  const f = agentFind(a, fact);
  if (f === null) {
    return s;
  }
  if (f.how.kind === "given" && value !== null) {
    const v = value;
    return {
      ...s,
      known: learn(s.known, { fact: f.name, value: v, trust: "verified", inputs: [], since: now }),
      news: s.news || !(s.wants.length === 0)
    };
  }
  if (f.how.kind === "given" && value === null) {
    return { ...s, known: forgetAll(s.known, [f.name]) };
  }
  return s;
}

export function absorb(a: Agent, now: Time, e: Event, s: State): State {
  switch (e.kind) {
    case "begin":
      return s;
    case "speaking": {
      const s2 = dropThought(s);
      return {
        ...s2,
        person: true,
        owed: null,
        quiet: null,
        out: audible(s2) ? [...s2.out, { kind: "hush" }] : s2.out
      };
    }
    case "maybe": {
      const { text, plain } = e;
      return onMaybe(a, now, text, plain, s);
    }
    case "said": {
      const { text: text2, plain: plain2, seen } = e;
      return onSaid(a, now, text2, plain2, seen, s);
    }
    case "pressed": {
      const { yes, turn } = e;
      return onPressed(a, now, yes, turn, s);
    }
    case "heard": {
      const id = e.id;
      return onHeard(a, now, id, s);
    }
    case "cut": {
      const { id: id2, text: text3 } = e;
      return onCut(a, now, id2, text3, s);
    }
    case "spoke": {
      const { call, text: text4 } = e;
      return onSpoke(call, text4, s);
    }
    case "read": {
      const { call: call2, reading } = e;
      return onRead(a, now, call2, reading, s);
    }
    case "noted": {
      const { call: call3, notes } = e;
      return onNoted(a, now, call3, notes, s);
    }
    case "thought": {
      const call4 = e.call;
      return onThought(a, now, call4, s);
    }
    case "lost": {
      const call5 = e.call;
      return onLost(a, call5, s);
    }
    case "ran": {
      const { run: id3, outcome } = e;
      return onRan(a, now, id3, outcome, s);
    }
    case "told": {
      const { fact, value } = e;
      return onTold(a, now, fact, value, s);
    }
    case "tick":
      return s;
  }
}

/** Lets go of what is out of date. */
export function expire(a: Agent, now: Time, s: State): State {
  const old = s.known.filter(
    (k) => mapSome(
      mapSome(agentFind(a, k.fact), (f): Time | null => f.lasts),
      (d) => k.since + d < now
    ) ?? false
  );
  if (old.length === 0) {
    return s;
  }
  return { ...s, known: forgetAll(s.known, old.map((k2) => k2.fact)) };
}

/** Stops waiting for what takes too long. */
export function overdue(a: Agent, now: Time, s: State): State {
  const late = s.runs.filter((r) => !r.late && r.since + a.pace.limit <= now);
  const s2: State = late.length === 0
    ? s
    : {
      ...s,
      runs: s.runs.map((r2): Run => r2.since + a.pace.limit <= now ? { ...r2, late: true } : r2),
      failures: [
        ...s.failures,
        ...late.filter(
          (r3) => !r3.aside
        ).map((r4): Failure => runFailed(r4, "it took too long", true))
      ],
      news: true
    };
  if (s2.thought !== null) {
    const t = s2.thought;
    return t.since + a.pace.limit <= now ? onLost(a, t.id, s2) : s2;
  }
  return s2;
}

/** Application code that the conversation is waiting for. */
export function pending(a: Agent, s: State): boolean {
  const way = focus(a, s);
  return s.runs.some(
    (r) => !r.late &&
    (r.aside || agentIsAct(a, r.fact) ||
    way.some((x) => same(x, { kind: "busy", fact: r.fact })))
  );
}

/** It is time to break the silence. */
export function filler(a: Agent, s: State): State {
  const s2: State = { ...s, owed: null };
  const untold = s2.runs.find(
    (r) => !r.told && !r.late && !r.aside &&
    (mapSome(
      agentFind(a, r.fact),
      (f) => !(fill(
        waitLine(f),
        r.inputs
      ) === "")
    ) ?? false)
  ) ?? null;
  if (untold !== null) {
    const r2 = untold;
    return tellWait(a, r2, s2);
  }
  const text = (a.fillers.slice(mod(s2.fillers, a.fillers.length))[0] ?? null) ?? "";
  const src = utter(text, null, [], s2);
  return { ...src, fillers: s2.fillers + 1 };
}

/** Nobody has said anything for a while: the model checks in, or says goodbye. */
export function nudge(a: Agent, now: Time, s: State): State {
  return think(
    a,
    now,
    null,
    { ...s, quiet: null, nudged: s.nudged + 1, lull: true, leaving: a.pace.nudges <= s.nudged }
  );
}

/** Nobody is talking and there is nothing to do. */
export function idle(a: Agent, now: Time, s: State): State {
  if (s.leaving) {
    return { ...s, over: true, out: [...s.out, { kind: "leave" }] };
  }
  if (s.owed !== null) {
    const src = utter(a.fallback, null, [], s);
    return { ...src, unread: false, owed: null };
  }
  if (a.pace.quiet === 0) {
    return s;
  }
  if (s.quiet === null) {
    return { ...s, quiet: now + (s.patient ? 4 * a.pace.quiet : a.pace.quiet) };
  }
  const due = s.quiet;
  return due <= now ? nudge(a, now, s) : s;
}

/** Watches the silence. */
export function watch(a: Agent, now: Time, s: State): State {
  if (s.person || audible(s)) {
    return s;
  }
  if (s.thought !== null || pending(a, s)) {
    if (s.owed === null) {
      return { ...s, owed: now + a.pace.again };
    }
    const due = s.owed;
    return due <= now ? filler(a, s) : s;
  }
  return asking(a, s) ? idle(a, now, { ...s, owed: null }) : idle(a, now, s);
}

/** The earliest moment at which something has to happen. */
export function alarm(a: Agent, s: State): Time | null {
  return [
    ...[
      ...[...toList(s.owed), ...toList(s.quiet)],
      ...s.runs.filter(
        (r) => !r.late
      ).map((r2): Time => r2.since + a.pace.limit)
    ],
    ...toList(
      s.thought
    ).map(
      (t): Time => t.since +
      a.pace.limit
    )
  ].reduce<Time | null>((soonest, t2): Time | null => Math.min(t2, soonest ?? t2), null);
}

/**
 * It is time to ask the model. It is not asked while lookups are still coming in, unless the
 * person has said something meanwhile.
 */
export function curious(a: Agent, s: State): boolean {
  return s.news && s.thought === null && !s.person && (s.unread || !asking(a, s) && !pending(a, s));
}

/** They are owed an answer, and none is coming. */
export function forgotten(a: Agent, s: State): boolean {
  return s.owed !== null && !s.news && s.thought === null && !s.person && !audible(s) &&
  !asking(a, s) &&
  !pending(a, s) &&
  !s.leaving &&
  s.extra < 2;
}

export function rest(a: Agent, now: Time, s: State): State {
  const s2: State = forgotten(a, s) ? { ...s, news: true, extra: s.extra + 1 } : s;
  const s3: State = curious(a, s2) ? think(a, now, null, s2) : s2;
  const s4 = watch(a, now, s3);
  if (s4.over) {
    return s4;
  }
  return mapSome(
    alarm(a, s4),
    (t): State => ({ ...s4, out: [...s4.out, { kind: "wake", time: t }] })
  ) ?? s4;
}

export function step(a: Agent, now: Time, e: Event, s: State): State {
  const s2: State = { ...s, out: [] };
  if (s2.over) {
    if (e.kind === "ran") {
      const { run: id, outcome } = e;
      return onRan(a, now, id, outcome, s2);
    }
    return s2;
  }
  const s3 = overdue(a, now, absorb(a, now, e, expire(a, now, s2)));
  if (s3.over) {
    return s3;
  }
  return rest(
    a,
    now,
    drive(a, now, 2 * a.facts.length + s3.receipts.length + s3.wants.length + 4, s3)
  );
}

export function lineFacts(line: Line): readonly string[] {
  return filterMap(
    line,
    (p) => {
      if (p.kind === "value") {
        const fact = p.fact;
        return fact;
      }
      if (p.kind === "words") {
        return null;
      }
      return unreachable();
    }
  );
}

/** `fact` can be reached from its own needs. */
export function circular(a: Agent, x: number, x2: readonly string[], x3: string): boolean {
  if (x === 0) {
    return true;
  }
  if (x > 0) {
    const fuel = x - 1;
    const path = x2;
    const name = x3;
    return path.includes(name) ||
    (mapSome(
      agentFind(a, name),
      (f) => factAllNeeds(
        f
      ).some(
        (group) => group.some(
          (n) => circular(
            a,
            fuel,
            [name, ...path],
            n.fact
          )
        )
      )
    ) ?? false);
  }
  return unreachable();
}

/** The highest trust the fact can ever have. */
export function factBest(f: Fact): Trust {
  switch (f.how.kind) {
    case "infer":
      return "assumed";
    case "ask":
      return "heard";
    case "pick":
      return "heard";
    default:
      return "verified";
  }
}

export function factNeeded(f: Fact): readonly string[] {
  return factAllNeeds(f).flatMap((group) => group.map((n) => n.fact));
}

export function needProblems(a: Agent, f: Fact): readonly string[] {
  return factAllNeeds(
    f
  ).flatMap(
    (group) => group.length === 0
      ? [`${f.name} has a need with no way to meet it`]
      : filterMap(
        group,
        (n) => {
          const g = agentFind(a, n.fact);
          if (g === null) {
            return `${f.name} needs ${n.fact}, which does not exist`;
          }
          if (g.how.kind === "know") {
            return `${f.name} needs ${n.fact}, but reference text is not something to know first`;
          }
          if (trustCovers(factBest(g), n.trust)) {
            return null;
          }
          return `${f.name} needs ${n.fact} to be more certain than it can ever be`;
        }
      )
  );
}

/** A line may only use values that are certain to be there when it is spoken. */
export function lineProblems(
  f: Fact,
  what: string,
  line: Line,
  more: readonly string[]
): readonly string[] {
  const sure: readonly string[] = [
    ...more,
    ...filterMap(
      factAllNeeds(f),
      (group) => {
        if (group.length > 0 && group.slice(1).length === 0) {
          const n = group[0]!;
          return n.fact;
        }
        return null;
      }
    )
  ];
  return filterMap(
    lineFacts(line),
    (fact) => sure.includes(fact)
      ? null
      : `the ${what} of ${f.name} uses {${fact}}, which it does not need`
  );
}

export function agentHowOf(a: Agent, fact: string): How | null {
  return mapSome(agentFind(a, fact), (f): How => f.how);
}

/** What a yes covers has to be said: whatever the person told us or picked, and the work uses. */
export function consentProblems(a: Agent, f: Fact, line: Line): readonly string[] {
  return filterMap(
    factNeeded(f),
    (fact) => {
      const value = agentHowOf(a, fact);
      if (value !== null && value.kind === "ask") {
        if (lineFacts(line).includes(fact)) {
          return null;
        }
        return `${f.name} asks for a yes without mentioning {${fact}}`;
      }
      if (value !== null && value.kind === "pick") {
        if (lineFacts(line).includes(fact)) {
          return null;
        }
        return `${f.name} asks for a yes without mentioning {${fact}}`;
      }
      return null;
    }
  );
}

export function howProblems(a: Agent, f: Fact): readonly string[] {
  switch (f.how.kind) {
    case "run": {
      const { act, wait, done, tries, changes } = f.how;
      return [
        ...[
          ...[
            ...[
              ...lineProblems(f, "wait line", wait, []),
              ...lineProblems(f, "done line", done, [f.name])
            ],
            ...tries === 0 ? [`${f.name} may never be tried`] : []
          ],
          ...act || done.length === 0
            ? []
            : [`${f.name} only looks something up, so it has no done line`]
        ],
        ...filterMap(
          changes ?? [],
          (x) => agentFind(a, x) !== null
            ? null
            : `${f.name} changes ${x}, which does not exist`
        )
      ];
    }
    case "say": {
      const { line, agree } = f.how;
      return [
        ...[
          ...lineProblems(f, "line", line, []),
          ...line.length === 0 ? [`${f.name} has nothing to say`] : []
        ],
        ...agree ? consentProblems(a, f, line) : []
      ];
    }
    case "pick": {
      const list = f.how.list;
      const value = agentHowOf(a, list);
      if (value !== null && value.kind === "run") {
        return [];
      }
      if (value !== null && value.kind === "given") {
        return [];
      }
      return [`${f.name} picks from ${list}, which is not something the application supplies`];
    }
    case "given": {
      if (f.needs.length === 0) {
        return [];
      }
      return [`${f.name} comes from the application, so it cannot need anything`];
    }
    default:
      return [];
  }
}

export function twice(names: readonly string[]): readonly string[] {
  return names.filter((n) => 1 < names.filter((m) => m === n).length);
}

export function agentProblems(a: Agent): readonly string[] {
  const names = a.facts.map((f) => f.name);
  return [
    ...[
      ...[
        ...[
          ...[
            ...twice(names).map((n) => `${n} is defined more than once`),
            ...filterMap(
              [...a.can, ...a.always],
              (n2) => names.includes(n2) ? null : `${n2} does not exist`
            )
          ],
          ...twice(names).length === 0
            ? filterMap(
              a.facts,
              (f2) => circular(a, agentDepth(a), [], f2.name)
                ? `${f2.name} needs itself`
                : null
            )
            : []
        ],
        ...a.facts.flatMap((f3) => needProblems(a, f3))
      ],
      ...a.facts.flatMap((f4) => howProblems(a, f4))
    ],
    ...a.pace.limit === 0 ? ["the time limit must be more than zero"] : []
  ];
}
