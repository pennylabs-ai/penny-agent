// Generated from core/Penny by `lake exe render`. Do not edit by hand.
import { filterMap, findSome, has, mapSome, mod, same, split, takeWhile, toList, unreachable, withDefaults } from "./prelude.ts";
import type { Init } from "./prelude.ts";

/** Milliseconds. The host supplies the current time with every event; the core has no clock. */
export type Time = number;

/** One choice out of a list. No two choices of a list have the same text. */
export interface Item {
  /** What application code receives, as JSON text. Compared for equality, never interpreted. */
  readonly data: string;
  /** What is said aloud and shown to the model. */
  readonly text: string;
  /**
   * Set when the value is a number, in ten-thousandths, so that `atMost` and `atLeast` compare
   * exactly.
   */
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
  /**
   * Set when the value is a number, in ten-thousandths, so that `atMost` and `atLeast` compare
   * exactly.
   */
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
  /** It is known, and it is not "no": a check that comes out false opens nothing. */
  | { readonly kind: "holds" }
  /** It is known, whatever it is. */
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
  return withDefaults<Need, "trust" | "test">({ trust: "heard", test: { kind: "holds" } }, init);
}

/** These needs together are one way to meet a group. */ export type Way = readonly Need[];

export type Piece =
  | { readonly kind: "words"; readonly text: string }
  /**
   * The texts of those of these facts that are there, filled in when the line is spoken. More than
   * one only where any of several will do.
   */
  | { readonly kind: "value"; readonly facts: readonly string[] };

/** Words the engine says itself, exactly as written. */ export type Line = readonly Piece[];

/** Application code: what it is for, and how it is announced. */
export interface Work {
  /** It changes something, as opposed to finding something out. */
  readonly act: boolean;
  /** Said if we have to wait for it. */
  readonly wait: Line;
  /** Said when it is done. */
  readonly done: Line;
  /**
   * After so many attempts that came to nothing it is not started again in this conversation. Leave
   * it out, and only errors count, up to three.
   */
  readonly tries: number | null;
  /**
   * The facts that are out of date once it is done. Leave it out, and everything is that was
   * looked up and that the model can see.
   */
  readonly changes: readonly string[] | null;
  /** How long it may take before we stop waiting. */
  readonly limit: Time | null;
}

/** Builds Work, filling in the defaults of the core. */
export function makeWork(init: Init<Work, "act" | "wait" | "done" | "tries" | "changes" | "limit">): Work {
  return withDefaults<Work, "act" | "wait" | "done" | "tries" | "changes" | "limit">({
    act: false,
    wait: [],
    done: [],
    tries: null,
    changes: null,
    limit: null
  }, init);
}

export type How =
  /** The person tells us, in words that can be quoted. */
  | { readonly kind: "ask" }
  /** The model works it out, for example a search query. */
  | { readonly kind: "infer" }
  /** The person picks one of the items that application code put in the fact `list`. */
  | { readonly kind: "pick"; readonly list: string }
  /** Application code finds it out or does it. */
  | { readonly kind: "run"; readonly work: Work }
  /** We tell the person `line`. The fact holds once they have heard all of it. */
  | { readonly kind: "say"; readonly line: Line }
  /**
   * We ask `line`, and the fact holds once they have said yes to it. That yes is good for one
   * piece of work, started before they say anything else. With `button`, words are not enough.
   */
  | { readonly kind: "confirm"; readonly line: Line; readonly button: boolean }
  /** Reference text. The model sees it only when the needs hold. */
  | { readonly kind: "know"; readonly text: string }
  /** The application supplies it, for example the signed-in customer. */
  | { readonly kind: "given" };

export interface Fact {
  readonly name: string;
  /** What the fact is, in a few words, for the model. */
  readonly about: string;
  readonly how: How;
  /** Every group must hold; a group holds when any one of its ways does as a whole. */
  readonly needs: readonly (readonly Way[])[];
  /** How long it stays true once learned. */
  readonly lasts: Time | null;
  /** Never show the value to the model or say it, only that it is known. */
  readonly secret: boolean;
  /** The application supplies it, but the person chooses it there, like the bike that they have open. */
  readonly chosen: boolean;
}

/** Builds Fact, filling in the defaults of the core. */
export function makeFact(init: Init<Fact, "needs" | "lasts" | "secret" | "chosen">): Fact {
  return withDefaults<Fact, "needs" | "lasts" | "secret" | "chosen">({
    needs: [],
    lasts: null,
    secret: false,
    chosen: false
  }, init);
}

/**
 * Timing. The defaults suit a phone call. In a chat, where a silence means nothing, the host makes
 * `first` longer and sets `quiet` to zero.
 */
export interface Pace {
  /** The longest silence before the first word of a reply. */
  readonly first: Time;
  /** The longest silence while work continues after that. It grows each time we fill it. */
  readonly again: Time;
  /** How long application code and the model may take before we stop waiting. */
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
  /** Its first words. */
  readonly opening: string;
  readonly facts: readonly Fact[];
  /** Facts the person can ask for. */
  readonly can: readonly string[];
  /**
   * Facts the engine keeps up to date without being asked, such as a legal notice or a lookup that
   * should run as soon as it can.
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
export function makeAgent(init: Init<Agent, "opening" | "can" | "always" | "guidance" | "human" | "bare" | "pace" | "fillers" | "fallback">): Agent {
  return withDefaults<Agent, "opening" | "can" | "always" | "guidance" | "human" | "bare" | "pace" | "fillers" | "fallback">({
    opening: "",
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

/**
 * A line in the notebook: a fact, with everything it was built from. It counts only while all of
 * that still counts; see `look`.
 */
export interface Known {
  readonly fact: string;
  readonly value: Value;
  readonly trust: Trust;
  readonly inputs: readonly Input[];
  readonly since: Time;
  /**
   * Something that was done. Its `inputs` are what the person gave for it. It stays done when one of
   * them is forgotten, and no longer counts when one has become something else.
   */
  readonly firm: boolean;
  /** Work that changed something has put it out of date. It no longer counts. */
  readonly spent: boolean;
  /** What they say from this turn on, they say after it was noted, and it can correct it. */
  readonly turn: number;
}

/** Builds Known, filling in the defaults of the core. */
export function makeKnown(init: Init<Known, "inputs" | "firm" | "spent" | "turn">): Known {
  return withDefaults<Known, "inputs" | "firm" | "spent" | "turn">({
    inputs: [],
    firm: false,
    spent: false,
    turn: 0
  }, init);
}

/** Application code that is running. */
export interface Run {
  readonly id: number;
  readonly fact: string;
  readonly inputs: readonly Input[];
  /** What the person, the application or the model gave for it, however many lookups lie in between. */
  readonly roots: readonly Input[];
  readonly since: Time;
  /** The person has been told that we are waiting for this. */
  readonly told: boolean;
  /** It took too long. We no longer wait, but a late result still counts. */
  readonly late: boolean;
  /** A what-if: the result is told to the model, and changes nothing that we know. */
  readonly aside: boolean;
  /** While it was being done, they asked for it once more. */
  readonly again: boolean;
  /** While it was being done, they asked for something else, so what they say now is about that. */
  readonly past: boolean;
}

/** Builds Run, filling in the defaults of the core. */
export function makeRun(init: Init<Run, "roots" | "told" | "late" | "aside" | "again" | "past">): Run {
  return withDefaults<Run, "roots" | "told" | "late" | "aside" | "again" | "past">({
    roots: [],
    told: false,
    late: false,
    aside: false,
    again: false,
    past: false
  }, init);
}

export interface Failure {
  /** The run that failed. */
  readonly id: number;
  readonly fact: string;
  readonly inputs: readonly Input[];
  readonly roots: readonly Input[];
  readonly reason: string;
  /**
   * It broke or took too long, as opposed to an answer of "no". For work that changes something
   * this means that we cannot tell whether it happened.
   */
  readonly broke: boolean;
  /** The person insists on the same values, so they may be tried again. It still counts as a try. */
  readonly again: boolean;
  /** It was only a what-if. */
  readonly aside: boolean;
}

/** Builds Failure, filling in the defaults of the core. */
export function makeFailure(init: Init<Failure, "roots" | "broke" | "again" | "aside">): Failure {
  return withDefaults<Failure, "roots" | "broke" | "again" | "aside">({
    roots: [],
    broke: false,
    again: false,
    aside: false
  }, init);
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
  /** These are the model's own words. */
  readonly own: boolean;
  /** The fact whose exact words these are. */
  readonly line: string | null;
  readonly inputs: readonly Input[];
  /** What the person, the application and the model gave for it. */
  readonly roots: readonly Input[];
  /** The part that has to get through, if they talk over the rest. */
  readonly core: string;
  /** This is news of finished work. If it does not get through, it is said again. */
  readonly receipt: boolean;
  /** The last turn of ours that they had seen when they began to say this, if the host knows. */
  readonly seen: number | null;
}

/** Builds Turn, filling in the defaults of the core. */
export function makeTurn(init: Init<Turn, "id" | "who" | "plain" | "hearing" | "own" | "line" | "inputs" | "roots" | "core" | "receipt" | "seen">): Turn {
  return withDefaults<Turn, "id" | "who" | "plain" | "hearing" | "own" | "line" | "inputs" | "roots" | "core" | "receipt" | "seen">({
    id: 0,
    who: "agent",
    plain: "",
    hearing: "heard",
    own: false,
    line: null,
    inputs: [],
    roots: [],
    core: "",
    receipt: false,
    seen: null
  }, init);
}

/**
 * A line that asks for a yes, together with the values in it. New words answer it only while it is
 * the last thing we said, because a later "yes" may be meant for something else.
 */
export interface Question {
  /** The turn in which it was put. */
  readonly turn: number;
  /** What they heard of it. */
  readonly text: string;
  readonly fact: string;
  readonly inputs: readonly Input[];
  /** What the person, the application and the model gave for it. */
  readonly roots: readonly Input[];
}

/** Builds Question, filling in the defaults of the core. */
export function makeQuestion(init: Init<Question, "roots">): Question {
  return withDefaults<Question, "roots">({ roots: [] }, init);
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
  /** What they ask for. What they want most comes first. */
  readonly want: readonly string[];
  readonly drop: readonly string[];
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
    want: [],
    drop: [],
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
  /**
   * The person's words so far, if we started before they had certainly finished: plain, and as
   * they were written down.
   */
  readonly guess: string | null;
  readonly draft: string;
  /** We asked for a yes, and it is being read whether this was one. */
  readonly question: Question | null;
  readonly reading: Reading | null;
  /** Words that are being held back until both of these are clear. */
  readonly words: string;
  /**
   * What is still to come is not spoken: they said yes, and the engine goes ahead, or it broke off
   * and would have a hole in it.
   */
  readonly muted: boolean;
  /** What it was told is missing, and what it says it asked for. */
  readonly shown: readonly string[];
  readonly asked: readonly string[];
  /** What it was told they want. Noting that again is not a new wish. */
  readonly wants: readonly string[];
  /** The what-if results that it was given. */
  readonly asides: readonly string[];
  /** It was shown something that they have to hear before we may ask for a yes. */
  readonly due: boolean;
  /** It was asked whether they are really leaving. */
  readonly parting: boolean;
  /** It has handed in its notes. Anything it says after that is ignored. */
  readonly noted: boolean;
  /** Its notes, while they are held back too. */
  readonly notes: Notes | null;
  readonly finished: boolean;
}

/** Builds Thought, filling in the defaults of the core. */
export function makeThought(init: Init<Thought, "guess" | "draft" | "question" | "reading" | "words" | "muted" | "shown" | "asked" | "wants" | "asides" | "due" | "parting" | "noted" | "notes" | "finished">): Thought {
  return withDefaults<Thought, "guess" | "draft" | "question" | "reading" | "words" | "muted" | "shown" | "asked" | "wants" | "asides" | "due" | "parting" | "noted" | "notes" | "finished">({
    guess: null,
    draft: "",
    question: null,
    reading: null,
    words: "",
    muted: false,
    shown: [],
    asked: [],
    wants: [],
    asides: [],
    due: false,
    parting: false,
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
  /** Nothing more follows under this id. */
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

/** What a what-if lookup came to. */
export interface Aside {
  readonly fact: string;
  readonly inputs: readonly Input[];
  /** For the model. */
  readonly text: string;
  /** The turn in which the model has told them, though they may not have heard it yet. */
  readonly turn: number | null;
}

/** Builds Aside, filling in the defaults of the core. */
export function makeAside(init: Init<Aside, "turn">): Aside {
  return withDefaults<Aside, "turn">({ turn: null }, init);
}

export interface State {
  /** The notebook. Read it with `look`. */
  readonly known: readonly Known[];
  /**
   * What the person wants, most recent first. A side question goes on top, and what was under it
   * comes back when it is done.
   */
  readonly wants: readonly string[];
  /**
   * What they have told us or have been asked for, latest first. It tells which way they go where
   * there are several.
   */
  readonly leaning: readonly string[];
  readonly runs: readonly Run[];
  readonly failures: readonly Failure[];
  readonly deeds: readonly Deed[];
  /** Results of what-if lookups. */
  readonly asides: readonly Aside[];
  /** Everything said, oldest first. */
  readonly talk: readonly Turn[];
  /**
   * Turns of theirs that the model has declined to answer. They are not shown to it again, or else it
   * would decline for ever.
   */
  readonly hidden: readonly number[];
  /** News of finished work that the person has yet to be told. */
  readonly receipts: readonly Turn[];
  /** Heard, and waiting for a yes. */
  readonly question: Question | null;
  /** Questions they have heard so far, so as not to ask the same thing for ever. */
  readonly asked: readonly Question[];
  /** Questions the person said no to. */
  readonly declined: readonly Question[];
  readonly thought: Thought | null;
  /** Something happened that the model should respond to. */
  readonly news: boolean;
  /** The person said something that has not been understood yet. Nothing is done meanwhile. */
  readonly unread: boolean;
  /** The first turn of what they said last. What is noted from there on can correct what we know. */
  readonly latest: number;
  /**
   * There is something that the model has not been shown yet, and that they have to hear before we
   * may ask for a yes.
   */
  readonly due: boolean;
  /** What the model got wrong, for it to correct. */
  readonly refused: readonly string[];
  /** Extra model calls since the person last spoke, to put something right. */
  readonly extra: number;
  /**
   * All model calls since then. Each may lead to work, and that to the next call, so there has to be
   * an end to it.
   */
  readonly calls: number;
  /** Model calls that failed in a row. */
  readonly lost: number;
  /** The person is talking right now. */
  readonly person: boolean;
  /** The person is waiting for us, and must hear something by this time. */
  readonly owed: Time | null;
  /** They have said something, and have not had an answer since. A filler is none. */
  readonly unanswered: boolean;
  /** The question that they said yes to with what they said last. */
  readonly agreed: string | null;
  readonly fillers: number;
  /** How many have been said since the beginning. They take turns. */
  readonly filled: number;
  /** How often in a row we were not heard to the end, although nobody interrupted us. */
  readonly missed: number;
  /** Nobody is talking. Check in at this time. */
  readonly quiet: Time | null;
  /** They asked for a moment, so we leave them more time. */
  readonly patient: boolean;
  /**
   * What the model has asked them back about, as we know it. Until they answer, or it has become
   * something else, we ask for no yes, because their answer could be taken for one.
   */
  readonly recheck: readonly Input[];
  /**
   * What the model has asked them for with its last words. As long as that is missing, we put no question
   * of ours behind it.
   */
  readonly sought: readonly string[];
  /**
   * What they have just said for a choice before there was anything to choose from, as the model noted it. It
   * is reminded of that as soon as the choices are there. It ends when they say something else, because that may
   * have taken it back.
   */
  readonly hints: readonly Note[];
  /**
   * In how many turns of theirs in a row it has done so. A model that always lists something must not
   * keep us from ever asking.
   */
  readonly rechecks: number;
  /** What was lacking when the application last reported something that the model has not seen yet. */
  readonly lacked: readonly string[];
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
export function makeState(init: Init<State, "known" | "wants" | "leaning" | "runs" | "failures" | "deeds" | "asides" | "talk" | "hidden" | "receipts" | "question" | "asked" | "declined" | "thought" | "news" | "unread" | "latest" | "due" | "refused" | "extra" | "calls" | "lost" | "person" | "owed" | "unanswered" | "agreed" | "fillers" | "filled" | "missed" | "quiet" | "patient" | "recheck" | "sought" | "hints" | "rechecks" | "lacked" | "nudged" | "lull" | "leaving" | "over" | "nextId" | "out">): State {
  return withDefaults<State, "known" | "wants" | "leaning" | "runs" | "failures" | "deeds" | "asides" | "talk" | "hidden" | "receipts" | "question" | "asked" | "declined" | "thought" | "news" | "unread" | "latest" | "due" | "refused" | "extra" | "calls" | "lost" | "person" | "owed" | "unanswered" | "agreed" | "fillers" | "filled" | "missed" | "quiet" | "patient" | "recheck" | "sought" | "hints" | "rechecks" | "lacked" | "nudged" | "lull" | "leaving" | "over" | "nextId" | "out">({
    known: [],
    wants: [],
    leaning: [],
    runs: [],
    failures: [],
    deeds: [],
    asides: [],
    talk: [],
    hidden: [],
    receipts: [],
    question: null,
    asked: [],
    declined: [],
    thought: null,
    news: false,
    unread: false,
    latest: 0,
    due: false,
    refused: [],
    extra: 0,
    calls: 0,
    lost: 0,
    person: false,
    owed: null,
    unanswered: false,
    agreed: null,
    fillers: 0,
    filled: 0,
    missed: 0,
    quiet: null,
    patient: false,
    recheck: [],
    sought: [],
    hints: [],
    rechecks: 0,
    lacked: [],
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
  /** Only the application can supply it, perhaps once the person has done something. */
  | { readonly kind: "outside"; readonly fact: string }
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
  /** All that there is of this so far has been played or shown. */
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
  /** The model did not answer. It may have `declined` to: then it is no use asking the same again. */
  | { readonly kind: "lost"; readonly call: number; readonly declined: boolean }
  | { readonly kind: "ran"; readonly run: number; readonly outcome: Outcome }
  /** The application supplies a `given` fact, or takes it back. */
  | { readonly kind: "told"; readonly fact: string; readonly value: Value | null }
  /** The person is gone. Nothing is started any more; what is under way may finish. */
  | { readonly kind: "gone" }
  | { readonly kind: "tick" };

export type Move =
  | { readonly kind: "start"; readonly fact: string }
  | { readonly kind: "tell"; readonly fact: string }
  /** Report finished work. */
  | { readonly kind: "report"; readonly news: Turn }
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
    case "holds":
      return v.data !== "false";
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
export function factAllNeeds(f: Fact): readonly (readonly Way[])[] {
  if (f.how.kind === "pick") {
    const list = f.how.list;
    return [[[{ fact: list, trust: "heard", test: { kind: "holds" } }]], ...f.needs];
  }
  return f.needs;
}

/** The names of everything that it needs or may need. */
export function factNeeded(f: Fact): readonly string[] {
  return factAllNeeds(f).flatMap((group) => group.flatMap((way) => way.map((n) => n.fact)));
}

/** It is picked from this list. */
export function factPicksFrom(f: Fact, fact: string): boolean {
  if (f.how.kind === "pick") {
    const list = f.how.list;
    return list === fact;
  }
  return false;
}

/** The application code behind it, if there is any. */
export function factWork(f: Fact): Work | null {
  if (f.how.kind === "run") {
    const work = f.how.work;
    return work;
  }
  return null;
}

/** Work that changes something. */
export function factActs(f: Fact): boolean {
  if (f.how.kind === "run") {
    const work = f.how.work;
    return work.act;
  }
  return false;
}

/** A line that wants a yes. */
export function factConfirms(f: Fact): boolean {
  if (f.how.kind === "confirm") {
    return true;
  }
  return false;
}

/** A yes in words is not enough for it. */
export function factButton(f: Fact): boolean {
  if (f.how.kind === "confirm") {
    const button = f.how.button;
    return button;
  }
  return false;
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

/**
 * The model works it out. That may come out differently each time, without anyone wanting something
 * else.
 */
export function factGuessed(f: Fact): boolean {
  if (f.how.kind === "infer") {
    return true;
  }
  return false;
}

/** Only the application can supply it. */
export function factSupplied(f: Fact): boolean {
  if (f.how.kind === "given") {
    return true;
  }
  return false;
}

/** It becomes something else without anybody wanting something else, like a balance after a payment. */
export function factDrifts(f: Fact): boolean {
  return factSupplied(f) && !f.chosen;
}

export function agentIsAct(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), (f) => factActs(f)) ?? false;
}

export function agentIsConfirm(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), (f) => factConfirms(f)) ?? false;
}

export function agentIsOpen(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), (f) => factOpen(f)) ?? false;
}

/** The model works it out by itself. */
export function factInfers(f: Fact): boolean {
  if (f.how.kind === "infer") {
    return true;
  }
  return false;
}

/** It is a choice from a list. */
export function factIsPick(f: Fact): boolean {
  if (f.how.kind === "pick") {
    return true;
  }
  return false;
}

export function agentIsPick(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), (f) => factIsPick(f)) ?? false;
}

export function agentWantsButton(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), (f) => factButton(f)) ?? false;
}

/** `name` needs `fact`, directly or through others. `fuel` bounds the depth. */
export function agentLeads(a: Agent, x: number, x2: string, x3: string): boolean {
  if (x === 0) {
    return false;
  }
  if (x > 0) {
    const fuel = x - 1;
    const name = x2;
    const fact = x3;
    return name === fact ||
    (mapSome(
      agentFind(a, name),
      (f) => factNeeded(f)
    ) ?? []).some((n) => agentLeads(a, fuel, n, fact));
  }
  return unreachable();
}

/** Deep enough for everything, because `needs` has no cycles. */
export function agentDepth(a: Agent): number {
  return a.facts.length + 1;
}

/** This way has to do with `fact`, directly or through what it needs. */
export function agentCovers(a: Agent, fact: string, way: Way): boolean {
  return way.some((n) => agentLeads(a, agentDepth(a), n.fact, fact));
}

/** What work changes, unless the author says: whatever was looked up and can be seen. */
export function agentVisible(a: Agent): readonly string[] {
  return a.facts.filter(
    (f) => factWork(f) !== null && !factActs(f) && !f.secret
  ).map((f2) => f2.name);
}

/** What is out of date once this work is done. */
export function workOutdates(w: Work, a: Agent): readonly string[] {
  return w.changes ?? agentVisible(a);
}

/** It concerns the person: they can ask for it, or it is something that the model is to know. */
export function factShows(f: Fact, a: Agent): boolean {
  if (f.how.kind === "know") {
    return !(f.needs.length === 0);
  }
  return a.can.includes(f.name) || a.always.includes(f.name) && !factActs(f);
}

/** Only acts that go on quietly in the background have a use for it. */
export function agentQuiet(a: Agent, fact: string): boolean {
  return a.always.some((w) => agentIsAct(a, w) && agentLeads(a, agentDepth(a), w, fact)) &&
  !a.facts.some((f) => factShows(f, a) && agentLeads(a, agentDepth(a), f.name, fact));
}

/** Unless we know better, it is a secret. */
export function agentIsSecret(a: Agent, fact: string): boolean {
  return mapSome(agentFind(a, fact), (f) => f.secret) ?? true;
}

/**
 * Words of theirs that may answer what we said in turn `turn`: they came after it, and had not
 * crossed with it. A button is not words.
 */
export function turnAnswers(t: Turn, turn: number): boolean {
  return t.who === "person" && !(t.plain === "") && turn < t.id && turn <= (t.seen ?? turn);
}

/** These are the model's own words, from this call. */
export function turnIsOf(t: Turn, call: number): boolean {
  return t.id === call && t.own;
}

/** It was put with a value for `fact`, or with something that was made from one. */
export function questionIsAbout(q: Question, fact: string): boolean {
  return [...q.inputs, ...q.roots].some((i) => i.fact === fact);
}

/** Nothing that comes of it may be heard or used yet. */
export function thoughtHeld(t: Thought): boolean {
  return t.guess !== null || t.question !== null && t.reading === null;
}

/** They have said something since it was put. Whether that was a yes is for a model to read. */
export function questionReplied(q: Question, s: State): boolean {
  return s.talk.some((t) => turnAnswers(t, q.turn));
}

/** The turn that tells them this is still being played. */
export function asideTelling(x: Aside, s: State): boolean {
  return mapSome(
    x.turn,
    (id) => s.talk.some(
      (t) => t.id === id && t.hearing === "saying"
    )
  ) ?? false;
}

/** They have heard it, or the model saw no need to tell them. */
export function asideTold(x: Aside, s: State): boolean {
  return x.turn !== null && !asideTelling(x, s);
}

/**
 * Finds an entry and makes sure that it still counts: everything it was built from has to count
 * too, and has to have the same value as then. `fuel` bounds the depth.
 */
export function alive(x: number, x2: readonly Known[], x3: string): Known | null {
  if (x === 0) {
    return null;
  }
  if (x > 0) {
    const fuel = x - 1;
    const known = x2;
    const fact = x3;
    const k2 = known.find((k) => k.fact === fact) ?? null;
    if (k2 === null) {
      return null;
    }
    if (!k2.spent &&
    k2.inputs.every(
      (i) => {
        const x6 = alive(fuel, known, i.fact);
        if (x6 !== null) {
          return x6.value.data === i.value.data;
        }
        return k2.firm;
      }
    )) {
      return k2;
    }
    return null;
  }
  return unreachable();
}

/**
 * What we know about `fact` now. Nothing can outlive a value it was built from, and what was built
 * from a value counts again when that value comes back.
 */
export function look(known: readonly Known[], fact: string): Known | null {
  return alive(known.length + 1, known, fact);
}

/** Writes down a fact in place of what we knew about it. */
export function learn(known: readonly Known[], k: Known): readonly Known[] {
  return [k, ...known.filter((other) => other.fact !== k.fact)];
}

export function forget(known: readonly Known[], facts: readonly string[]): readonly Known[] {
  return known.filter((k) => !facts.includes(k.fact));
}

/** These facts no longer count, but it is still on record what they belonged to. */
export function retire(known: readonly Known[], facts: readonly string[]): readonly Known[] {
  return known.map((k): Known => facts.includes(k.fact) ? { ...k, spent: true } : k);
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

/** None of the inputs has another value now, though some may have been forgotten. */
export function undisturbed(inputs: readonly Input[], known: readonly Known[]): boolean {
  return inputs.every(
    (i) => {
      const k = look(known, i.fact);
      if (k !== null) {
        return k.value.data === i.value.data;
      }
      return true;
    }
  );
}

/**
 * What was known belongs to something that has changed since, so an answer has to be given again.
 * The list of a `pick` does not count: when it is looked up again, what they said may still be on it.
 */
export function factLapsed(f: Fact, known: readonly Known[]): boolean {
  const k2 = known.find((k) => k.fact === f.name) ?? null;
  if (k2 === null) {
    return false;
  }
  return !current(k2.inputs.filter((i) => !factPicksFrom(f, i.fact)), known);
}

/**
 * Something has been done with this value already, or it is out of date because of something that was
 * done. If they asked for two things at once, the other one is still good.
 */
export function factUsed(f: Fact, value: Value, s: State): boolean {
  return s.deeds.some(
    (d) => d.inputs.some(
      (i) => i.fact === f.name && i.value.data === value.data
    )
  ) ||
  s.known.some((k) => k.fact === f.name && k.spent && k.value.data === value.data);
}

/**
 * Not only their last words may tell what they want for `fact`. If something has been done with an answer
 * already, older words may have been about that, and if it no longer counts, they would not be taken.
 */
export function recalls(a: Agent, s: State, fact: string): boolean {
  return (mapSome(
    agentFind(a, fact),
    (f) => f.lasts === null && !factLapsed(f, s.known)
  ) ?? false) &&
  !s.deeds.some((d) => agentLeads(a, agentDepth(a), d.fact, fact)) &&
  !s.known.some((k) => k.fact === fact && k.spent);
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
  return factAllNeeds(
    f
  ).every((group) => group.some((way) => way.every((n) => needHolds(n, known))));
}

/** Every fact once. */
export function distinct(inputs: readonly Input[]): readonly Input[] {
  return inputs.reduce<readonly Input[]>(
    (all, i): readonly Input[] => all.some((x) => x.fact === i.fact) ? all : [...all, i],
    []
  );
}

/**
 * The values that satisfy the needs of `f`: what it will be built from. A way that does not hold as
 * a whole has no part in it.
 */
export function factGather(f: Fact, known: readonly Known[]): readonly Input[] {
  return distinct(
    factAllNeeds(
      f
    ).flatMap(
      (group): readonly Input[] => group.filter(
        (way) => way.every(
          (n) => needHolds(
            n,
            known
          )
        )
      ).flatMap(
        (way2): readonly Input[] => filterMap(
          way2,
          (n2): Input | null => mapSome(
            look(known, n2.fact),
            (k): Input => ({
              fact: k.fact,
              value: k.value,
              trust: k.trust
            })
          )
        )
      )
    )
  );
}

/** `inputs` alone are enough to meet the need. */
export function needMetBy(n: Need, inputs: readonly Input[]): boolean {
  return inputs.some(
    (i) => i.fact === n.fact && trustCovers(i.trust, n.trust) &&
    testPasses(n.test, i.value)
  );
}

/** `inputs` alone are enough for everything that `f` needs. */
export function factMetBy(f: Fact, inputs: readonly Input[]): boolean {
  return factAllNeeds(
    f
  ).every((group) => group.some((way) => way.every((n) => needMetBy(n, inputs))));
}

/**
 * Leaves out what they have not said yes to, if there is a yes among the inputs: another way to meet
 * a need may have turned up since we asked.
 */
export function agreed(
  a: Agent,
  known: readonly Known[],
  inputs: readonly Input[]
): readonly Input[] {
  const yeses = inputs.filter((i) => agentIsConfirm(a, i.fact));
  return inputs.filter(
    (i2) => yeses.every(
      (yes) => yes.fact === i2.fact ||
      (mapSome(
        look(known, yes.fact),
        (k): readonly Input[] => k.inputs
      ) ?? []).some((x) => x.fact === i2.fact)
    )
  );
}

/**
 * Follows `inputs` back to what the person, the application or the model gave. `fuel` bounds the
 * depth.
 */
export function rootsOf(
  a: Agent,
  known: readonly Known[],
  x: number,
  x2: readonly Input[]
): readonly Input[] {
  if (x === 0) {
    return [];
  }
  if (x > 0) {
    const fuel = x - 1;
    const inputs = x2;
    return distinct(
      inputs.flatMap(
        (i): readonly Input[] => [
          ...mapSome(agentFind(a, i.fact), (f) => factOpen(f) || factSupplied(f)) ?? false
            ? [i]
            : [],
          ...rootsOf(
            a,
            known,
            fuel,
            mapSome(
              look(known, i.fact),
              (k): readonly Input[] => k.inputs
            ) ?? []
          )
        ]
      )
    );
  }
  return unreachable();
}

export function pieceFill(p: Piece, inputs: readonly Input[]): string {
  if (p.kind === "words") {
    const text = p.text;
    return text;
  }
  if (p.kind === "value") {
    const facts = p.facts;
    const texts = filterMap(
      facts,
      (fact) => mapSome(
        inputs.find((i) => i.fact === fact) ?? null,
        (i2) => i2.value.text
      )
    );
    return texts.length === 0 ? "…" : texts.join(", ");
  }
  return unreachable();
}

/** The text of a line, with its values filled in. */
export function fill(line: Line, inputs: readonly Input[]): string {
  return line.reduce<string>((text, piece) => `${text}${pieceFill(piece, inputs)}`, "");
}

/**
 * The line up to and including its last value, or all of it if there is none. People often answer
 * during the words after that.
 */
export function gist(line: Line): Line {
  const split_ = line.reduce<Split>(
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
  );
  return split_.kept.length === 0 ? line : split_.kept;
}

/**
 * The person has used these words, in this order, since turn `first`, even if they paused in
 * between. This is how the model proves what it notes down.
 */
export function quoted(talk: readonly Turn[], first: number, quote: string): boolean {
  const theirs = talk.filter((t) => t.who === "person" && first <= t.id && !(t.plain === ""));
  return !(quote === "") && has(` ${theirs.map((t2) => t2.plain).join(" ")} `, ` ${quote} `);
}

export function todoIsStuck(x: Todo): boolean {
  if (x.kind === "stuck") {
    return true;
  }
  return false;
}

export function todoIsStart(x: Todo): boolean {
  if (x.kind === "start") {
    return true;
  }
  return false;
}

/** It did not work out. */
export function todoIsFix(x: Todo): boolean {
  if (x.kind === "fix") {
    return true;
  }
  return false;
}

/** Something that is known has to change first, or it depends on more than this conversation. */
export function todoIsDetour(x: Todo): boolean {
  switch (x.kind) {
    case "fix":
      return true;
    case "outside":
      return true;
    default:
      return false;
  }
}

/** What it asks for, if it is a job for the model. */
export function todoAsks(x: Todo): string | null {
  switch (x.kind) {
    case "ask": {
      const fact = x.fact;
      return fact;
    }
    case "outside": {
      const fact2 = x.fact;
      return fact2;
    }
    case "fix": {
      const fact3 = x.fact;
      return fact3;
    }
    default:
      return null;
  }
}

/** What is not there, and cannot be found or done by us alone. */
export function todoLacks(x: Todo): string | null {
  switch (x.kind) {
    case "ask": {
      const fact = x.fact;
      return fact;
    }
    case "outside": {
      const fact2 = x.fact;
      return fact2;
    }
    case "fix": {
      const fact3 = x.fact;
      return fact3;
    }
    case "stuck": {
      const fact4 = x.fact;
      return fact4;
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

/**
 * What was given for something, without what becomes something else by itself: that is no reason to do
 * it, or to ask for it, again.
 */
export function lasting(a: Agent, roots: readonly Input[]): readonly Input[] {
  return roots.filter((i) => !(mapSome(agentFind(a, i.fact), (f) => factDrifts(f)) ?? false));
}

/**
 * A lookup may come out differently as soon as anything that it uses is different. But work that changes
 * something is not tried again because a lookup or the application says something else now.
 */
export function failureStands(x: Failure, a: Agent, w: Work, known: readonly Known[]): boolean {
  return !x.broke && !x.again && current(w.act ? lasting(a, x.roots) : x.inputs, known);
}

/** We know it, but not as it has to be. */
export function factUnfit(f: Fact, v: Value): Todo {
  if (factOpen(f)) {
    return {
      kind: "fix",
      fact: f.name,
      reason: f.secret ? "that will not do" : `it cannot be ${v.text}`
    };
  }
  return {
    kind: "stuck",
    fact: f.name,
    reason: f.secret ? "it is not what it has to be" : `it is ${v.text}`
  };
}

/**
 * They said no to this. It is no other question because a lookup or the application says something else
 * now.
 */
export function refusedLine(a: Agent, f: Fact, s: State): boolean {
  return s.declined.some((q) => q.fact === f.name && current(lasting(a, q.roots), s.known));
}

/** We have asked for this three times. */
export function wornLine(a: Agent, f: Fact, s: State): boolean {
  return 3 <=
  s.asked.filter((q) => q.fact === f.name && current(lasting(a, q.roots), s.known)).length;
}

/** What stands between a line and its being heard and, if it is a question, agreed to. */
export function todoLine(a: Agent, f: Fact, s: State): readonly Todo[] {
  if (s.talk.some((t) => t.line === f.name && t.hearing === "saying")) {
    return [{ kind: "busy", fact: f.name }];
  }
  if (mapSome(s.question, (q) => q.fact === f.name) ?? false) {
    return [{ kind: "busy", fact: f.name }];
  }
  if (factConfirms(f) && refusedLine(a, f, s)) {
    return [{ kind: "stuck", fact: f.name, reason: "they said no" }];
  }
  if (factConfirms(f) && wornLine(a, f, s)) {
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

/**
 * The attempts that count against the limit. If the author gave one, a "no" counts too, and so
 * does work that is still on its way, or else several at once could get around it. If not, what-ifs that
 * came to nothing count only against another what-if (`aside`).
 */
export function attempts(f: Fact, w: Work, aside: boolean, s: State): number {
  const failed = s.failures.filter((x) => x.fact === f.name);
  if (w.tries !== null) {
    return failed.length + s.runs.filter((r) => r.fact === f.name && !r.late).length;
  }
  return failed.filter((x2) => x2.broke && (aside || !x2.aside)).length;
}

export function workLimitOfTries(w: Work): number { return w.tries ?? 3; }

/** Work that has failed: why it cannot simply go ahead. */
export function blocked(a: Agent, f: Fact, w: Work, s: State): readonly Todo[] {
  const failed = s.failures.filter((x) => x.fact === f.name);
  if (w.act && failed.some((x2) => x2.broke)) {
    return [
      {
        kind: "stuck",
        fact: f.name,
        reason: "something went wrong while it was being done, and nobody can tell whether it was done or not. Say exactly that. It must not be done again"
      }
    ];
  }
  if (workLimitOfTries(w) <= attempts(f, w, false, s)) {
    if (failed.length < workLimitOfTries(w)) {
      return [{ kind: "busy", fact: f.name }];
    }
    return [
      {
        kind: "stuck",
        fact: f.name,
        reason: mapSome(failed.at(-1) ?? null, (x3) => x3.reason) ?? "it cannot be done"
      }
    ];
  }
  const x5 = failed.find((x4) => failureStands(x4, a, w, s.known)) ?? null;
  if (x5 !== null) {
    return [{ kind: "fix", fact: f.name, reason: x5.reason }];
  }
  return [];
}

/** Why nothing needs to be planned for work: it is being done, or it cannot be done. */
export function settledWork(a: Agent, f: Fact, s: State): readonly Todo[] {
  if (f.how.kind === "run") {
    const w = f.how.work;
    return running(f, s) ? [{ kind: "busy", fact: f.name }] : blocked(a, f, w, s);
  }
  return [];
}

/** The last thing to do for `f`, once everything it needs is there. */
export function finalStep(a: Agent, f: Fact, s: State): readonly Todo[] {
  switch (f.how.kind) {
    case "ask":
      return [{ kind: "ask", fact: f.name }];
    case "infer":
      return [{ kind: "ask", fact: f.name }];
    case "pick":
      return [{ kind: "ask", fact: f.name }];
    case "run":
      return [{ kind: "start", fact: f.name }];
    case "say":
      return todoLine(a, f, s);
    case "confirm":
      return todoLine(a, f, s);
    case "know":
      return [];
    case "given":
      return [{ kind: "outside", fact: f.name }];
  }
}

/**
 * The first way to `name` that is open, or else the first that is not hopeless, or else the
 * first. Nobody is asked to change what they said while another way will do.
 */
export function bestWay(name: string, ways: readonly (readonly Todo[])[]): readonly Todo[] {
  const way2 = ways.find((way) => !way.some((t) => todoIsStuck(t) || todoIsDetour(t))) ?? null;
  if (way2 !== null) {
    return way2;
  }
  const way4 = ways.find((way3) => !way3.some(todoIsStuck)) ?? null;
  if (way4 !== null) {
    return way4;
  }
  return (ways[0] ?? null) ?? [{ kind: "stuck", fact: name, reason: "it can never be done" }];
}

/**
 * In all that `f` needs there is only one way that has to do with `fact`. The question for a yes does not
 * count: everything is in it.
 */
export function factTelling(f: Fact, a: Agent, fact: string): boolean {
  return factAllNeeds(
    f
  ).flatMap(
    (group): readonly Way[] => group
  ).filter(
    (way) => agentCovers(a, fact, way) &&
    !way.some((n) => agentIsConfirm(a, n.fact))
  ).length ===
  1;
}

/**
 * The ways of a group, the one that they are on first: what they told us last, or were asked for, is
 * good for no other.
 */
export function sorted(a: Agent, f: Fact, s: State, group: readonly Way[]): readonly Way[] {
  if (group.length < 2) {
    return group;
  }
  const fact2 = s.leaning.find(
    (fact) => group.some((way) => agentCovers(a, fact, way)) &&
    factTelling(f, a, fact)
  ) ?? null;
  if (fact2 === null) {
    return group;
  }
  return [
    ...group.filter((way2) => agentCovers(a, fact2, way2)),
    ...group.filter((way3) => !agentCovers(a, fact2, way3))
  ];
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
    const stop = settledWork(a, f, s);
    if (!(stop.length === 0)) {
      return stop;
    }
    const first = factAllNeeds(
      f
    ).flatMap(
      (group): readonly Todo[] => group.some((way) => way.every((n) => needHolds(n, s.known)))
        ? []
        : bestWay(
          name2,
          sorted(
            a,
            f,
            s,
            group
          ).map(
            (way2): readonly Todo[] => way2.flatMap(
              (n2): readonly Todo[] => {
                if (needHolds(n2, s.known)) {
                  return [];
                }
                const k = look(s.known, n2.fact);
                const g = agentFind(a, n2.fact);
                if (k !== null && g !== null) {
                  return [factUnfit(g, k.value)];
                }
                return todo(a, s, fuel, n2.fact);
              }
            )
          )
        )
    );
    return !(first.length === 0) ? first : finalStep(a, f, s);
  }
  return unreachable();
}

/** Everything that has to happen next for `name`, each thing once. */
export function plan(a: Agent, s: State, name: string): readonly Todo[] {
  return todo(
    a,
    s,
    agentDepth(a),
    name
  ).reduce<readonly Todo[]>(
    (all, t): readonly Todo[] => all.some((x) => same(x, t)) ? all : [...all, t],
    []
  );
}

/**
 * What is not there of all that their wants need, but for a yes: that is theirs to give, whatever the
 * application reports.
 */
export function lacking(a: Agent, s: State): readonly string[] {
  return s.wants.flatMap(
    (w) => filterMap(
      plan(a, s, w),
      todoLacks
    )
  ).filter((x) => !agentIsConfirm(a, x));
}

/** It was lacking, and since the application reported something it is not. */
export function arrived(a: Agent, s: State): readonly string[] {
  const left = lacking(a, s);
  return s.lacked.filter((x) => !left.includes(x));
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

/** What we are waiting for in order to go on with something they want. */
export function awaited(a: Agent, s: State, fact: string): boolean {
  return s.wants.some((w) => plan(a, s, w).some((x) => same(x, { kind: "busy", fact })));
}

/**
 * They will not say yes to it, for now. That does not have to wait until everything else is there, which
 * may be out of date by now.
 */
export function refused(a: Agent, s: State, want2: string): readonly string[] {
  const own = filterMap(
    mapSome(agentFind(a, want2), (f) => factNeeded(f)) ?? [],
    (name): Fact | null => agentFind(a, name)
  );
  return filterMap(
    [ ...own.filter((f2) => factConfirms(f2)).flatMap((f3): readonly Todo[] => todoLine(a, f3, s)),
      ...plan(a, s, want2)
    ],
    (t) => {
      if (t.kind === "stuck") {
        const fact = t.fact;
        return agentIsConfirm(a, fact) ? fact : null;
      }
      return null;
    }
  );
}

export function bullets(lines: readonly string[]): string {
  return lines.map((line) => `- ${line}`).join("\n");
}

/** Where the words of the model end and its note begins. What comes after it is never said. */
export const mark: string = "<penny-note>";

/**
 * A text that the model may read out. If the mark were in it, a faithful reader would end its answer
 * there, and what follows would pass for its note.
 */
export function unmarked(text: string): string {
  return split(text, mark).join("(penny-note)");
}

/** One item of a list. Its further lines are indented, so that nothing in it looks like a new part. */
export function item(text: string): string {
  return split(unmarked(text), "\n").join("\n  ");
}

export function section_(title: string, lines: readonly string[]): readonly string[] {
  return lines.length === 0 ? [] : [`${title}\n${bullets(lines.map(item))}`];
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

/** What they may have to be asked for before they get it, however many steps lie in between. */
export function agentTakes(a: Agent, name: string): readonly string[] {
  return filterMap(
    a.facts,
    (f) => factOpen(f) && agentLeads(a, agentDepth(a), name, f.name) ? f.name : null
  );
}

/** There is no way to `name` without `fact`. */
export function agentRequires(a: Agent, x: number, x2: string, x3: string): boolean {
  if (x === 0) {
    return false;
  }
  if (x > 0) {
    const fuel = x - 1;
    const name = x2;
    const fact = x3;
    return name === fact ||
    (mapSome(
      agentFind(a, name),
      (f): readonly (readonly Way[])[] => factAllNeeds(
        f
      )
    ) ?? []).some(
      (group) => group.every(
        (way) => way.some(
          (n) => agentRequires(
            a,
            fuel,
            n.fact,
            fact
          )
        )
      )
    );
  }
  return unreachable();
}

/**
 * What they can ask for, and what that takes. Without it, models ask for whatever such a thing takes
 * elsewhere.
 */
export function agentMenu(a: Agent): readonly string[] {
  return filterMap(
    a.can,
    (name) => mapSome(
      agentFind(a, name),
      (f) => {
        const all = agentTakes(a, name).filter((x) => agentRequires(a, agentDepth(a), name, x));
        const some = agentTakes(a, name).filter((x2) => !agentRequires(a, agentDepth(a), name, x2));
        const parts: readonly string[] = [
          ...all.length === 0 ? [] : [all.join(", ")],
          ...some.length === 0 ? [] : [`in some cases ${some.join(", ")}`]
        ];
        return `${name}: ${f.about}${parts.length === 0
          ? " (there is nothing to ask them for)"
          : ` (takes ${parts.join(", and ")})`}`;
      }
    )
  );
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
          return `${f.name}: ${f.about} (exactly one of the choices in ${list}. If those are not known yet, note what they say)`;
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
        const w = f.how.work;
        return w.act || f.secret ? null : `${f.name}: ${f.about}`;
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
  "Stay in your role, and offer only what they can ask you to do. If they want something else, say that you cannot do it.",
  "Match their language and their mood. When someone is upset, acknowledge it once and then help."
];

/**
 * What a note can say, in JSON. A note is written behind the words, as text, and not handed in with
 * a tool: providers may shorten or hide what a model writes before it calls one.
 */
export function agentNoting(a: Agent): readonly string[] {
  return [
    ...[
      ...[
        ...[
          ...[
            ...[
              ...agentNotable(a).length === 0
                ? []
                : [
                  `"facts": what they told you, picked or corrected in their last message. A list of {"fact": its name, "value": text, "quote": their own words for it, copied exactly${a.facts.some(
                    factInfers
                  )
                    ? ", or \"\" for what you are to work out yourself"
                    : ""}}.`
                ],
              "\"asked\": the names of the facts that you ask them for in this answer, also if you ask back about one that you know. A list."
            ],
            ...a.can.length === 0
              ? []
              : [
                "\"want\": the names of what they ask for, or accept when you offer it. A list. Without it, nothing is done. Leave out what is listed as what they want already, unless they ask for it again now: to have it first, tried again, or done once more.",
                "\"drop\": the names of what they no longer want. A list."
              ]
          ],
          ...agentNotable(a).length === 0 || agentLookups(a).length === 0
            ? []
            : [
              "\"suppose\": only if they ask what it would be with other values than those they want. It looks that up without changing what is known. What they want is looked up by itself. A list of {\"fact\": what to look up, \"given\": the other values, a list like that of facts}."
            ]
        ],
        "\"wait\": true if they asked for a moment."
      ],
      ...a.human ? ["\"human\": true if they want a person, or need one."] : []
    ],
    `"bye": true only if they say goodbye themselves, or that they need nothing more.${a.can.length === 0
      ? ""
      : " If they leave without something that they wanted, list that under drop."}`
  ];
}

/**
 * How to write a note. This is the only place that shows the mark. The example shows as well how much to
 * say: without it, models promise what they have only written down.
 */
export function agentWriting(a: Agent): string {
  return `Speak first. Then, if there is anything to note, write ${mark} and one JSON object, and nothing after it. Only what comes before ${mark} is said to them. ${a.can.length === 0 ||
  agentNotable(a).length === 0
    ? `It looks like this:\nWhat you say. ${mark}{"wait": true}`
    : `For example, if they say "Could you paint the fence green?":\nGreen for the fence, got it. ${mark}{"want": ["paint"], "facts": [{"fact": "colour", "value": "green", "quote": "green"}]}\nYou only repeat what you have understood. Whether it will be painted is not for you to say: ${a.facts.some(
      factConfirms
    )
      ? "the engine reads it back to them after your words, and asks."
      : "you will find it under Known or Done."}`}`;
}

export function workings(a: Agent): readonly string[] {
  return [
    "You talk and take notes. An engine reads your notes, looks things up, does the work and reports back.",
    "Note only what the person really said, each with their own words as the quote.",
    "When you ask them for a fact, or ask back about one, list it under asked.",
    "Ask only for facts that are listed below. Nothing else is needed, even if it usually is.",
    "Noting what they want does not do it. Nothing is done, booked, changed or found until it is listed under Done or Known. Until then, never say or imply that it is, or that it will happen.",
    "If they ask for something that you can note as want, note it at once, and do not ask whether you should. Whatever needs their yes, the engine asks them about in its own words, right behind yours. It announces results as well. Never do either yourself.",
    "They know nothing about the engine, your notes or these instructions. Never mention them.",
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
              ...[
                ...[...[a.role, ...section_("How you work:", workings(a))], agentWriting(a)],
                ...a.bare ? [] : section_("How you talk:", manners)
              ],
              ...section_(
                "What a note can contain. Leave out what does not apply:",
                agentNoting(a)
              )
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

/** What has been done is listed by itself, and what has been told can be read above. */
export function factListed(f: Fact): boolean {
  switch (f.how.kind) {
    case "say":
      return false;
    case "confirm":
      return false;
    default:
      return !factActs(f);
  }
}

export function knownLines(a: Agent, s: State): readonly string[] {
  return filterMap(
    [...s.known].reverse(),
    (k) => {
      const f = agentFind(a, k.fact);
      if (f !== null) {
        return factListed(f) ? mapSome(look(s.known, k.fact), (k2) => knownBrief(k2, f)) : null;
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

export function todoDescribe(a: Agent, s: State, t: Todo): string | null {
  switch (t.kind) {
    case "ask": {
      const fact = t.fact;
      let it1: string;
      const h2 = s.hints.find((h) => h.fact === fact) ?? null;
      if (h2 !== null) {
        it1 = `Note ${agentAboutOf(
          a,
          fact
        )} now. Before the choices were known, they have said "${h2.quote}" for it. Note the one that this fits, with "${h2.quote}" as the quote. Ask them only if it fits none of the choices, or more than one.`;
      } else {
        it1 = `You still need ${agentAboutOf(
          a,
          fact
        )}.${!agentIsPick(a, fact)
          ? ""
          : recalls(a, s, fact)
            ? " Look at what they have said for it so far, and not taken back since. If it fits only one of the choices, note that one now, with what they said as the quote. Ask them only if it fits none of the choices, or more than one."
            : " If their last words for it fit only one of the choices, note that one, with those words as the quote, and do not ask."}`;
      }
      return it1;
    }
    case "outside": {
      const fact2 = t.fact;
      return `You still need ${agentAboutOf(
        a,
        fact2
      )}. You cannot note it: the application supplies it. If that takes something from them, ask them to do it.`;
    }
    case "fix": {
      const { fact: fact3, reason } = t;
      if (agentIsOpen(a, fact3)) {
        return `${agentAboutOf(
          a,
          fact3
        )} will not do: ${reason}. Say so, and why if you know it. If it is for them to choose, ask what they want instead. If it is simply the truth, leave it at that.`;
      }
      return `${agentAboutOf(
        a,
        fact3
      )} did not work out: ${reason}. Check the details with them, or note want again if they ask to have it tried once more.`;
    }
    case "busy": {
      const fact4 = t.fact;
      return agentIsConfirm(a, fact4) ? null : `${agentAboutOf(a, fact4)} is on its way.`;
    }
    case "stuck": {
      const { fact: fact5, reason: reason2 } = t;
      return `${agentAboutOf(a, fact5)} cannot go ahead: ${reason2}.`;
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
      ...filterMap(plan(a, s, w), (t) => todoDescribe(a, s, t))
    ]
  );
}

/** The words in which a question was put. */
export function questionLines(a: Agent, s: State): readonly string[] {
  if (s.question === null) {
    return [];
  }
  const q = s.question;
  const last = mapSome(agentFind(a, q.fact), (f) => wornLine(a, f, s)) ?? false;
  const next: string = last
    ? "This was the third time, so the engine will not ask again by itself. If they still want it, note want, and it does."
    : "The engine repeats its question, right behind your words. So do not ask it yourself.";
  return [
    `The engine asked them: "${q.text}"`,
    !questionReplied(q, s)
      ? "They have not answered yet."
      : agentWantsButton(a, q.fact)
        ? `Only the button or key for it counts as a yes. If they agreed in words, ask them to use it. ${next}`
        : `It is not done yet. Whether they agreed is read separately. If they did, the engine goes ahead and you are not heard. So never say that it is done. If they said something else, respond only to that. ${next}`
  ];
}

/** What we have stopped asking about. */
export function shelvedLines(a: Agent, s: State): readonly string[] {
  return filterMap(
    a.facts,
    (f) => !factConfirms(f)
      ? null
      : refusedLine(a, f, s)
        ? `They said no to: ${f.about}. Leave it, and note want only if they ask for it after all, or give something else for it.`
        : wornLine(a, f, s)
          ? `They were asked three times and gave no clear answer: ${f.about}. Leave it, and note want if they do want it, or give something else for it.`
          : null
  );
}

/** What it has asked back about, and they have not answered. */
export function recheckLines(s: State): readonly string[] {
  if (s.unread || s.recheck.length === 0) {
    return [];
  }
  return [
    `You have asked them back about ${s.recheck.map(
      (i) => i.fact
    ).join(
      ", "
    )}, and they have not answered yet. As long as that is open, list it under asked again.`
  ];
}

/** Why the model gets a turn although they have not said anything new. */
export function turnLines(s: State): readonly string[] {
  if (s.lull) {
    if (s.leaving) {
      return ["They have been silent for too long. Say goodbye in one sentence."];
    }
    return ["They have been silent for a while. Check in with one short sentence."];
  }
  const t = s.talk.at(-1) ?? null;
  if (t === null) {
    return [];
  }
  if (t.who === "person") {
    return [];
  }
  if (t.hearing === "cut") {
    return [
      "A noise interrupted you, and they have not said anything. Finish what you were saying."
    ];
  }
  if (s.unread) {
    if (takeWhile([...s.talk].reverse(), (x) => x.who === "agent").some((x2) => x2.own)) {
      return [
        "Your answer broke off. Go on from there, without repeating what they have heard. Note what they told you, and list under asked what you have asked them."
      ];
    }
    return [];
  }
  return [
    "They have not said anything since you last spoke. If there is something here that they have not heard yet and want to know, tell them. If not, say nothing, and write only the note. If you have already asked for what is missing, do not ask again, but list it under asked. If they told you something that is not noted yet, note it now."
  ];
}

/** As soon as the last answer is there, the engine asks for a yes. That may be the next thing they say. */
export function closingLines(a: Agent, s: State): readonly string[] {
  const next = mapSome(
    s.wants.find((w) => !plan(a, s, w).some(todoIsStuck)) ?? null,
    (w2): Fact | null => agentFind(a, w2)
  );
  const needs = mapSome(next, (f) => factNeeded(f)) ?? [];
  if (!needs.some((fact) => agentIsConfirm(a, fact)) || focus(a, s).some(todoIsFix)) {
    return [];
  }
  if (missing(a, s).some((a2) => needs.includes(a2))) {
    return [
      "Ask for what is still missing. If they have just told you all of it, only acknowledge that: the engine then reads it back, right behind your words, and asks for their yes. Do not ask for the yes yourself, and do not say that it will happen."
    ];
  }
  if (s.question === null &&
  needs.some(
    (fact2) => agentIsConfirm(a, fact2) &&
    focus(a, s).some((t) => same(t, { kind: "tell", fact: fact2 }))
  )) {
    return [
      "Nothing is missing any more. Right behind your words, the engine reads it all back and asks for their yes. Do neither yourself, and do not say that it will happen."
    ];
  }
  return [];
}

export function deedLine(a: Agent, d: Deed): string {
  if (agentIsSecret(a, d.fact)) {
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
            ...[
              ...section_("Known:", knownLines(a, s)),
              ...section_("You may now use:", openLines(a, s))
            ],
            ...section_("Done:", s.deeds.map((d) => deedLine(a, d)))
          ],
          ...section_(
            "What-if results:",
            s.asides.filter(
              (x) => !asideTold(
                x,
                s
              )
            ).map((x2) => x2.text)
          )
        ],
        ...section_(
          "Now:",
          [ ...[
              ...[
                ...[...[...wantLines(a, s), ...shelvedLines(a, s)], ...closingLines(a, s)],
                ...questionLines(a, s)
              ],
              ...recheckLines(s)
            ],
            ...turnLines(s)
          ]
        )
      ],
      ...section_("Correct this from your last note:", s.refused)
    ],
    `Write what you say. If there is anything to note, end with ${mark} and the JSON.`
  ].join("\n\n");
}

export function message(hidden: readonly number[], t: Turn): Message {
  let it1: string;
  if (hidden.includes(t.id)) {
    it1 = "[left out]";
  } else {
    if (t.hearing === "cut") {
      it1 = `${unmarked(t.text)} … [interrupted]`;
    } else {
      it1 = unmarked(t.text);
    }
  }
  return { who: t.who, text: it1 };
}

/** The question that their latest words may answer, if they did not have to press a button. */
export function answered(a: Agent, s: State): Question | null {
  return mapSome(
    s.question,
    (q): Question | null => questionReplied(q, s) && s.unread && !agentWantsButton(a, q.fact)
      ? q
      : null
  );
}

/** The question and what they said since, for a separate reading. */
export function questionExchange(q: Question, s: State): Exchange {
  return {
    question: q.text,
    reply: s.talk.filter((t) => turnAnswers(t, q.turn)).map((t2) => t2.text).join(" ")
  };
}

export function brief(a: Agent, s: State): Prompt {
  return {
    system: agentSystem(a),
    messages: s.talk.map((t): Message => message(s.hidden, t)),
    situation: situation(a, s)
  };
}

/** Something of ours is still being played. */
export function audible(s: State): boolean {
  return s.talk.some((t) => t.hearing === "saying");
}

/** We have asked for a yes, so it is their turn. */
export function asking(a: Agent, s: State): boolean {
  return s.question !== null ||
  s.talk.some(
    (t) => t.hearing === "saying" &&
    (mapSome(t.line, (fact) => agentIsConfirm(a, fact)) ?? false)
  );
}

/**
 * Says exact words. Never while the person is talking. What we asked before is no longer open: a
 * "yes" could now be meant for this.
 */
export function utter(t: Turn, s: State): State {
  if (s.person || t.text === "") {
    return s;
  }
  return {
    ...s,
    talk: [...s.talk, { ...t, id: s.nextId, who: "agent", hearing: "saying" }],
    question: null,
    owed: null,
    unanswered: false,
    quiet: null,
    nextId: s.nextId + 1,
    out: [...s.out, { kind: "say", id: s.nextId, text: t.text }, { kind: "close", id: s.nextId }]
  };
}

/**
 * Passes on words of the model. Never while the person is talking. If we have said something else
 * since its last words, such as a filler, its turn moves behind that: `talk` is in the order in which
 * things are played.
 */
export function voice(id: number, text: string, s: State): State {
  if (s.person || text === "") {
    return s;
  }
  const before = mapSome(s.talk.find((t) => turnIsOf(t, id)) ?? null, (t2) => t2.text) ?? "";
  return {
    ...s,
    talk: [
      ...s.talk.filter((t3) => !turnIsOf(t3, id)),
      {
        id,
        who: "agent",
        text: `${before}${text}`,
        plain: "",
        hearing: "saying",
        own: true,
        line: null,
        inputs: [],
        roots: [],
        core: "",
        receipt: false,
        seen: null
      }
    ],
    question: null,
    owed: null,
    unanswered: false,
    quiet: null,
    out: [...s.out, { kind: "say", id, text }]
  };
}

/** Abandons the model call. If nothing came of it yet, there is still something to respond to. */
export function abandon(s: State): State {
  if (s.thought === null) {
    return s;
  }
  const t = s.thought;
  return {
    ...s,
    thought: null,
    news: s.news || !t.noted || thoughtHeld(t) || t.due,
    due: s.due || t.due,
    out: [...s.out, { kind: "forget", id: t.id }]
  };
}

/** A reply that is still being read belongs to its question, even if we have said something since. */
export function reopen(s: State): State {
  const q = mapSome(s.thought, (t): Question | null => t.question);
  if (q === null) {
    return s;
  }
  return { ...s, question: q };
}

/** Told to a model that says goodbye too early. */
export const tooEarly: string = "You note bye, but they still want something that is not done. If they are leaving without it, say nothing at all, and note bye once more. Only if they take it for done, or are waiting for it, go on with it and leave out bye.";

/**
 * Goes back to before the model call: whatever they have said still wants an answer, and whatever
 * they were asked is still open. If it was asked whether they are really leaving, the next one is.
 */
export function dropThought(s: State): State {
  const left = mapSome(s.thought, (t) => t.parting && (!t.noted || thoughtHeld(t))) ?? false;
  const s2 = abandon(reopen(s));
  return left ? { ...s2, refused: [...s2.refused, tooEarly] } : s2;
}

export function handOff(reason: string, s: State): State {
  const s2 = abandon(s);
  return { ...s2, over: true, out: [...s2.out, { kind: "handoff", reason }] };
}

export function refuse(why: string, s: State): State {
  return { ...s, refused: [...s.refused, why] };
}

/**
 * The person agreed to exactly the values in `q`. If any of them has changed since, it is no
 * agreement to anything we would do now, and the engine will ask again. One that is merely out of date
 * is looked up again first, and the yes counts if it comes back the same.
 */
export function grant(a: Agent, now: Time, trust: Trust, q: Question, s: State): State {
  const s2: State = {
    ...s,
    question: null,
    asked: s.asked.filter((x) => x.fact !== q.fact),
    agreed: q.fact
  };
  const f = agentFind(a, q.fact);
  if (f === null) {
    return s2;
  }
  if (factConfirms(f) && undisturbed(q.inputs, s2.known)) {
    return {
      ...s2,
      known: learn(
        s2.known,
        {
          fact: f.name,
          value: { data: "true", text: "yes", number: null, items: [] },
          trust,
          inputs: q.inputs,
          since: now,
          firm: false,
          spent: false,
          turn: 0
        }
      )
    };
  }
  return s2;
}

/** Leaves what they will not say yes to. It is taken up again when they ask for it. */
export function shelve(a: Agent, s: State): State {
  return { ...s, wants: s.wants.filter((w) => refused(a, s, w).length === 0) };
}

/**
 * As long as we have not understood what they said, it is too early for that: the yes may be on its
 * way, or other values, for which the question is a new one.
 */
export function giveUp(a: Agent, s: State): State {
  return s.unread ? s : shelve(a, s);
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

/**
 * They said the same again after it had failed, so it may be tried once more. That the model notes
 * the same again is no reason: it would go round in circles.
 */
export function insist(fact: string, s: State): State {
  return {
    ...s,
    failures: s.failures.map(
      (x): Failure => x.id < s.latest && x.inputs.some((i) => i.fact === fact)
        ? { ...x, again: true }
        : x
    )
  };
}

/**
 * They have given another value, so how they answered questions about the last one is history. They
 * may come back to it, and then they mean it.
 */
export function reconsider(fact: string, s: State): State {
  return {
    ...s,
    asked: s.asked.filter((q) => !questionIsAbout(q, fact)),
    declined: s.declined.filter((q2) => !questionIsAbout(q2, fact))
  };
}

/**
 * They have named something else just now, and it is too early to take it down. What they said before
 * must not count again, even if everything that it belonged to comes back the same.
 */
export function supplant(f: Fact, text: string, s: State): State {
  if (s.known.some((k) => k.fact === f.name && k.value.text !== text)) {
    return { ...s, known: retire(s.known, [f.name]) };
  }
  return s;
}

/** They want it tried once more, just as it was. */
export function retry(a: Agent, want2: string, s: State): State {
  const stopped = filterMap(
    plan(a, s, want2),
    (t) => {
      if (t.kind === "fix") {
        const fact = t.fact;
        return fact;
      }
      return null;
    }
  );
  return {
    ...s,
    failures: s.failures.map(
      (x2): Failure => x2.id < s.latest && stopped.includes(x2.fact)
        ? { ...x2, again: true }
        : x2
    )
  };
}

/** Records what the model noted. Only `fresh` words can change something we already know. */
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
    return refuse(
      `That is too old to change ${f.name}. Quote what they have said since, or ask them.`,
      s
    );
  }
  if (factReady(f, s.known)) {
    const s2: State = {
      ...s,
      known: learn(
        s.known,
        {
          fact: f.name,
          value,
          trust,
          inputs: factGather(f, s.known),
          since: now,
          firm: false,
          spent: false,
          turn: s.nextId
        }
      )
    };
    return fresh2 ? reconsider(f.name, s2) : s2;
  }
  return refuse(`It is too early for ${f.name}.`, fresh2 ? supplant(f, value.text, s) : s);
}

/**
 * From which turn on their words are good for `value`: from their latest, or, if it is to replace
 * something, from the first that they said after that had been noted. People are often asked back before
 * a correction is taken down.
 */
export function freshFrom(f: Fact, value: Value, s: State): number {
  const k = look(s.known, f.name);
  if (k !== null) {
    return k.value.data === value.data ? s.latest : Math.min(s.latest, k.turn);
  }
  return s.latest;
}

/**
 * What the person said has to be quoted. Unless `old` words will do, it has to be quoted from what
 * they said last. A wrong quote for what we know already does no harm.
 */
export function keepSaid(
  now: Time,
  f: Fact,
  value: Value,
  quote: string,
  old: boolean,
  s: State
): State {
  const fresh2 = quoted(s.talk, freshFrom(f, value, s), quote);
  if (fresh2 || old && quoted(s.talk, 0, quote)) {
    return keep(now, f, value, "heard", fresh2, s);
  }
  if (mapSome(look(s.known, f.name), (k) => k.value.data === value.data) ?? false) {
    return s;
  }
  if (quoted(s.talk, 0, quote)) {
    return refuse(`"${quote}" is too old for ${f.name}. They have to say it again.`, s);
  }
  if (quote === "") {
    return refuse(`The quote for ${f.name} is missing. Copy what they said for it.`, s);
  }
  return refuse(`They did not say "${quote}" for ${f.name}.`, s);
}

/**
 * Old words are good for `value`. They must not bring back what does not last, nor what has been used,
 * nor an answer that belonged to something else: another problem needs another solution.
 */
export function oldWillDo(f: Fact, value: Value, s: State): boolean {
  return f.lasts === null && !factLapsed(f, s.known) && !factUsed(f, value, s);
}

export function takeNote(now: Time, f: Fact, n: Note, s: State): State {
  switch (f.how.kind) {
    case "infer": {
      let it1: Value;
      const src = n.value;
      it1 = { ...src, items: [] };
      return keep(now, f, it1, "assumed", true, s);
    }
    case "ask": {
      let it2: Value;
      const src2 = n.value;
      it2 = { ...src2, items: [] };
      return keepSaid(now, f, it2, n.quote, oldWillDo(f, n.value, s), s);
    }
    case "pick": {
      const list = f.how.list;
      const k3 = look(s.known, list);
      if (k3 === null) {
        const first = mapSome(
          s.known.find((k) => k.fact === f.name) ?? null,
          (k2) => Math.min(s.latest, k2.turn)
        ) ?? s.latest;
        return quoted(s.talk, first, n.quote) ? supplant(f, n.value.text, s) : s;
      }
      const item2 = k3.value.items.find((i) => i.text === n.value.text) ?? null;
      if (item2 === null) {
        return refuse(
          `${n.value.text} is not one of the choices for ${f.name}. Copy one as it is listed.`,
          s
        );
      }
      return keepSaid(now, f, itemValue(item2), n.quote, oldWillDo(f, itemValue(item2), s), s);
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

/** The only place that starts application code. What it is handed has to meet every need by itself. */
export function launch(
  a: Agent,
  now: Time,
  f: Fact,
  known: readonly Known[],
  aside: boolean,
  s: State
): State {
  const inputs = agreed(a, known, factGather(f, known));
  if (!factMetBy(f, inputs)) {
    return s;
  }
  return {
    ...s,
    known: factActs(f)
      ? forget(s.known, inputs.filter((i) => agentIsConfirm(a, i.fact)).map((i2) => i2.fact))
      : s.known,
    runs: [
      ...s.runs,
      {
        id: s.nextId,
        fact: f.name,
        inputs,
        roots: rootsOf(a, known, agentDepth(a), inputs),
        since: now,
        told: false,
        late: false,
        aside,
        again: false,
        past: false
      }
    ],
    news: s.news && (!factActs(f) || a.always.includes(f.name)),
    nextId: s.nextId + 1,
    out: [...s.out, { kind: "run", id: s.nextId, fact: f.name, inputs }]
  };
}

/** Tells the person what we are waiting for. */
export function tellWait(a: Agent, r: Run, s: State): State {
  const w = mapSome(agentFind(a, r.fact), (f): Work | null => factWork(f));
  if (w === null) {
    return s;
  }
  const s2 = utter(
    {
      id: 0,
      who: "agent",
      text: fill(w.wait, r.inputs),
      plain: "",
      hearing: "heard",
      own: false,
      line: null,
      inputs: [],
      roots: [],
      core: "",
      receipt: false,
      seen: null
    },
    s
  );
  return { ...s2, runs: s2.runs.map((x): Run => x.id === r.id ? { ...x, told: true } : x) };
}

/** Nothing has been said since they spoke. */
export function silent(s: State): boolean {
  return mapSome(s.talk.at(-1) ?? null, (t) => t.who === "person") ?? false;
}

/** Work that changes something is announced at once: they have just told us to do it. */
export function start(a: Agent, now: Time, f: Fact, s: State): State {
  const s2 = launch(a, now, f, s.known, false, s);
  const r = s2.runs.at(-1) ?? null;
  if (r !== null) {
    return factActs(f) && silent(s2) && r.fact === f.name ? tellWait(a, r, s2) : s2;
  }
  return s2;
}

/** The same has been tried since they last spoke, or is being tried. */
export function tried(f: Fact, inputs: readonly Input[], s: State): boolean {
  return s.asides.some((x) => x.fact === f.name && same(x.inputs, inputs)) ||
  s.runs.some((r) => r.aside && !r.late && r.fact === f.name && same(r.inputs, inputs));
}

/**
 * A lookup with other values. Nothing that we know changes, so whatever they have said will do, and
 * not only their latest words. A secret one cannot be tried out: that it works at all would give away too
 * much.
 */
export function suppose(a: Agent, now: Time, s: State, x: Suppose): State {
  const f = agentFind(a, x.fact);
  if (f === null) {
    return refuse(`There is no ${x.fact}.`, s);
  }
  const w = factWork(f);
  if (w === null) {
    return refuse(`Only a lookup can be tried out, not ${f.name}.`, s);
  }
  if (w.act || f.secret) {
    return refuse(`${f.name} cannot be tried out.`, s);
  }
  if (workLimitOfTries(w) <= attempts(f, w, true, s)) {
    return refuse(`${f.name} has been tried too often.`, s);
  }
  const supposed = takeAll(a, now, x.given, { ...s, latest: 0, refused: [] });
  const other = supposed.known;
  if (!(supposed.refused.length === 0)) {
    return { ...s, refused: [...s.refused, ...supposed.refused] };
  }
  if (tried(f, agreed(a, other, factGather(f, other)), s)) {
    return s;
  }
  if (factReady(f, other)) {
    return launch(a, now, f, other, true, s);
  }
  return refuse(`There is not enough to look up ${f.name} yet.`, s);
}

/** The model is not in the middle of saying something. */
export function settled(s: State): boolean {
  return mapSome(s.thought, (t) => !thoughtHeld(t) && (t.noted || t.muted)) ?? true;
}

/**
 * Whatever keeps us from being heard, saying it yet again does not help. We wait until they say
 * something.
 */
export function unheard(s: State): boolean {
  return 3 <= s.missed;
}

/** We may put in a word. */
export function free(a: Agent, s: State): boolean {
  return !s.person && !asking(a, s) && settled(s) && !unheard(s);
}

/**
 * Now is not the time to ask for a yes: they are waiting for an answer, or want a moment, or are
 * about to leave, or have just been asked back about something that is still the same, or for something
 * that is still missing. Two questions in one breath get one answer.
 */
export function untimely(s: State): boolean {
  return s.due || (mapSome(s.thought, (t) => t.due) ?? false) || s.patient || s.leaving ||
  s.recheck.some((i) => current([i], s.known)) ||
  s.sought.some((x) => look(s.known, x) === null) ||
  s.runs.some((r) => r.aside && !r.late);
}

/**
 * Something is being done for them that will put out of date what this question is about, so it has to
 * wait. Work that may take longer than usual is not waited for.
 */
export function unsettled(a: Agent, fact: string, s: State): boolean {
  return s.runs.some(
    (r) => !r.late && !a.always.includes(r.fact) &&
    (mapSome(
      mapSome(agentFind(a, r.fact), (f): Work | null => factWork(f)),
      (w) => w.act && (w.limit ?? a.pace.limit) <= a.pace.limit &&
      workOutdates(
        w,
        a
      ).some((x) => agentLeads(a, agentDepth(a), fact, x))
    ) ?? false)
  );
}

/** They have agreed to it with their latest words: a yes does not outlive what they say next. */
export function agreedTo(a: Agent, fact: string, s: State): boolean {
  return mapSome(
    agentFind(a, fact),
    (f) => factGather(
      f,
      s.known
    ).some((i) => agentIsConfirm(a, i.fact))
  ) ?? false;
}

/**
 * Turns the next thing to do into a move, if now is the time for it. While there are words of the
 * person that we have not understood, no yes is asked for, and nothing is changed but what they have
 * just agreed to.
 */
export function todoMove(a: Agent, s: State, t: Todo): Move | null {
  switch (t.kind) {
    case "start": {
      const fact = t.fact;
      if (!agentIsAct(a, fact) || free(a, s) && (!s.unread || agreedTo(a, fact, s))) {
        return { kind: "start", fact };
      }
      return null;
    }
    case "tell": {
      const fact2 = t.fact;
      if (free(a, s) &&
      !(agentIsConfirm(a, fact2) && (s.unread || untimely(s) || unsettled(a, fact2, s)))) {
        return { kind: "tell", fact: fact2 };
      }
      return null;
    }
    default:
      return null;
  }
}

/**
 * Everything the engine should work on: standing orders first, then what the person wants most,
 * then whatever is ready to be done for their other wants.
 */
export function agenda(a: Agent, s: State): readonly Todo[] {
  return [
    ...[...a.always.flatMap((w): readonly Todo[] => plan(a, s, w)), ...focus(a, s)],
    ...s.wants.flatMap(
      (w2): readonly Todo[] => plan(
        a,
        s,
        w2
      )
    ).filter(todoIsStart)
  ];
}

export function nextMove(a: Agent, s: State): Move | null {
  const w2 = s.wants.find((w) => mapSome(agentFind(a, w), (f) => factHolds(f, s)) ?? true) ?? null;
  if (w2 !== null) {
    return { kind: "close", want: w2 };
  }
  const news: Turn | null = free(a, s) ? s.receipts[0] ?? null : null;
  if (news !== null) {
    return { kind: "report", news };
  }
  return findSome(agenda(a, s), (t): Move | null => todoMove(a, s, t));
}

/** Says a line of the configuration. */
export function tell(a: Agent, f: Fact, line: Line, s: State): State {
  if (!factReady(f, s.known)) {
    return s;
  }
  const inputs = factGather(f, s.known);
  const s2 = utter(
    {
      id: 0,
      who: "agent",
      text: fill(line, inputs),
      plain: "",
      hearing: "heard",
      own: false,
      line: f.name,
      inputs,
      roots: rootsOf(a, s.known, agentDepth(a), inputs),
      core: fill(gist(line), inputs),
      receipt: false,
      seen: null
    },
    s
  );
  return factConfirms(f) ? { ...s2, news: false } : s2;
}

export function perform(a: Agent, now: Time, m: Move, s: State): State {
  switch (m.kind) {
    case "start": {
      const fact = m.fact;
      return mapSome(agentFind(a, fact), (f): State => start(a, now, f, s)) ?? s;
    }
    case "tell": {
      const fact2 = m.fact;
      const f2 = agentFind(a, fact2);
      if (f2 === null) {
        return s;
      }
      switch (f2.how.kind) {
        case "say": {
          const line = f2.how.line;
          return tell(a, f2, line, s);
        }
        case "confirm": {
          const line2 = f2.how.line;
          return tell(a, f2, line2, s);
        }
        default:
          return s;
      }
    }
    case "report": {
      const news = m.news;
      const src = utter(
        {
          ...news,
          id: 0,
          who: "agent",
          plain: "",
          hearing: "heard",
          own: false,
          line: null,
          inputs: [],
          roots: [],
          receipt: true,
          seen: null
        },
        s
      );
      return { ...src, receipts: s.receipts.slice(1) };
    }
    case "close": {
      const want2 = m.want;
      return { ...s, wants: s.wants.filter((w) => w !== want2), news: true, due: true };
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
 * They ask again for something that is still on the list: to have it done first, or tried again, or
 * asked again. If it is being done just now, they want it once more, and we ask for another yes when it is
 * done. What needs no yes is not repeated on the word of a model.
 */
export function urge(a: Agent, f: Fact, s: State): State {
  if (factActs(f) && running(f, s)) {
    if (factNeeded(f).some((fact) => agentIsConfirm(a, fact))) {
      return { ...s, runs: s.runs.map((r): Run => r.fact === f.name ? { ...r, again: true } : r) };
    }
    return refuse(`${f.name} is being done already.`, s);
  }
  const left = refused(a, s, f.name);
  return retry(
    a,
    f.name,
    {
      ...s,
      wants: [f.name, ...s.wants.filter((x) => x !== f.name)],
      asked: s.asked.filter((q) => !left.includes(q.fact))
    }
  );
}

/** It was done last with the very values that we have now. */
export function factRepeats(f: Fact, s: State): boolean {
  const d2 = [...s.deeds].reverse().find((d) => d.fact === f.name) ?? null;
  if (d2 !== null) {
    return undisturbed(d2.inputs, s.known);
  }
  return true;
}

/**
 * They ask for something. If we had given up on it, we take it up again; if it has been done, they
 * want it once more. If they have said nothing `new`, that is only the word of the model, and what it knew
 * that they want (`shown`) means nothing at all.
 */
export function want(
  a: Agent,
  shown: readonly string[],
  new_: boolean,
  w: string,
  s: State
): State {
  const f: Fact | null = a.can.includes(w) ? agentFind(a, w) : null;
  if (f === null) {
    return refuse(`They cannot ask for ${w}.`, s);
  }
  if (shown.includes(w) && !new_) {
    return s;
  }
  if (shown.includes(w) && s.wants.includes(w)) {
    return urge(a, f, s);
  }
  if (factHolds(f, s) && !factActs(f)) {
    return s;
  }
  if (!new_ && !(refused(a, s, w).length === 0)) {
    return s;
  }
  if (!new_ && (mapSome(look(s.known, w), (k) => current(k.inputs, s.known)) ?? false)) {
    return refuse(
      `${w} is done already. Leave it, or ask them first if they want it once more.`,
      s
    );
  }
  if (factHolds(f, s) && !factNeeded(f).some((fact) => agentIsConfirm(a, fact)) &&
  factRepeats(f, s)) {
    return refuse(`${w} is done already, with the same values.`, s);
  }
  const s2: State = {
    ...s,
    known: forget(s.known, [w]),
    wants: [w, ...s.wants.filter((x) => x !== w)]
  };
  const left: readonly string[] = [...refused(a, s2, w), ...factNeeded(f)];
  return retry(
    a,
    w,
    {
      ...s2,
      asked: s2.asked.filter((q) => !left.includes(q.fact)),
      declined: s2.declined.filter((q2) => !left.includes(q2.fact))
    }
  );
}

/** What they have just agreed to is still done before somebody else takes over. */
export function honour(a: Agent, now: Time, s: State): State {
  return findSome(
    agenda(a, s),
    (t): State | null => {
      if (t.kind === "start") {
        const fact = t.fact;
        return agreedTo(a, fact, s) ? perform(a, now, { kind: "start", fact }, s) : null;
      }
      return null;
    }
  ) ?? s;
}

/** They have heard words of the model since they spoke. */
export function spoke(s: State): boolean {
  return takeWhile([...s.talk].reverse(), (x) => x.who === "agent").some((x2) => x2.own);
}

/**
 * What the model asks back about, as it was before its note. They have to have heard words of its own.
 * What only the application can supply is no matter of yes or no.
 */
export function askedBack(
  a: Agent,
  before: readonly Known[],
  notes: Notes,
  s: State
): readonly Input[] {
  if (!spoke(s)) {
    return [];
  }
  return filterMap(
    notes.asked,
    (fact): Input | null => mapSome(agentFind(a, fact), (f) => factSupplied(f)) ?? true
      ? null
      : mapSome(
        look(before, fact),
        (k): Input => ({
          fact,
          value: k.value,
          trust: k.trust
        })
      )
  );
}

/**
 * Takes note of what it asks back about. It can put off our question like that three times in a row, and
 * as long as they say nothing `new`, that is still the same time.
 */
export function hold(new_: boolean, back: readonly Input[], s: State): State {
  if (back.length === 0) {
    return { ...s, rechecks: new_ ? 0 : s.rechecks };
  }
  if (!new_ && !(s.recheck.length === 0)) {
    return { ...s, recheck: back };
  }
  return s.rechecks < 3 ? { ...s, recheck: back, rechecks: s.rechecks + 1 } : s;
}

/**
 * Takes note of what it asks for that is not there yet. This needs no limit: without it we get no further
 * in any case.
 */
export function seek(a: Agent, notes: Notes, s: State): State {
  if (spoke(s)) {
    return { ...s, sought: missing(a, s).filter((x) => notes.asked.includes(x)) };
  }
  return s;
}

/** It is picked from a list that is not there yet. */
export function early(a: Agent, s: State, fact: string): boolean {
  const f = agentFind(a, fact);
  if (f === null) {
    return false;
  }
  if (f.how.kind === "pick") {
    const list = f.how.list;
    return look(s.known, list) === null && !f.secret;
  }
  return false;
}

/** The hints that we have now. What they have picked needs none any more. */
export function hinted(a: Agent, notes: readonly Note[], s: State): readonly Note[] {
  const new_ = notes.filter((n) => early(a, s, n.fact) && quoted(s.talk, s.latest, n.quote));
  return [
    ...s.hints.filter(
      (h) => look(s.known, h.fact) === null && !new_.some((n2) => n2.fact === h.fact)
    ),
    ...new_
  ];
}

/**
 * They have just said yes to a question about this want, which the model knew of. If something about it
 * did not work out, then noting it means more than that yes.
 */
export function consented(a: Agent, shown: readonly string[], s: State, w: string): boolean {
  return shown.includes(w) &&
  (mapSome(s.agreed, (q) => agentLeads(a, agentDepth(a), w, q)) ?? false) &&
  !plan(a, s, w).some((t) => todoIsFix(t));
}

/** They ask for something else while work is being done, so what they say now is about that. */
export function passOn(wants: readonly string[], s: State): State {
  if (wants.length === 0) {
    return s;
  }
  return { ...s, runs: s.runs.map((r): Run => wants.includes(r.fact) ? r : { ...r, past: true }) };
}

/**
 * What a note tells about the way that they are on, the clearest first. The model asks for what it was
 * told is missing in any case. If it asks for something else, then because of what they have just said.
 */
export function notesNamed(notes: Notes, t: Thought): readonly string[] {
  return [
    ...[...notes.asked.filter((x) => !t.shown.includes(x)), ...notes.facts.map((n) => n.fact)],
    ...notes.asked.filter((x2) => t.shown.includes(x2))
  ];
}

/** This line has been put to them with the values that we have now, even if they talked over it. */
export function wasPut(a: Agent, s: State, fact: string): boolean {
  return s.asked.some((q) => q.fact === fact && current(lasting(a, q.roots), s.known)) ||
  s.talk.some(
    (t) => t.line === fact && t.hearing === "cut" &&
    current(lasting(a, t.roots), s.known)
  );
}

/**
 * For what we are working on, their yes is still missing. We are on our way to asking for it, and have not
 * yet, and need nothing else from them.
 */
export function ahead(a: Agent, s: State): boolean {
  const way = focus(a, s);
  const next = mapSome(
    s.wants.find((w) => !plan(a, s, w).some(todoIsStuck)) ?? null,
    (w2): Fact | null => agentFind(a, w2)
  );
  return (mapSome(next, (f) => factNeeded(f).some((fact) => agentIsConfirm(a, fact))) ?? false) &&
  !way.some(
    (t) => {
      switch (t.kind) {
        case "ask":
          return true;
        case "outside":
          return true;
        case "fix":
          return true;
        default:
          return false;
      }
    }
  ) &&
  way.some(
    (t2) => {
      switch (t2.kind) {
        case "tell": {
          const fact5 = t2.fact;
          return !wasPut(a, s, fact5);
        }
        case "start": {
          const fact6 = t2.fact;
          return !agentIsAct(a, fact6);
        }
        case "busy": {
          const fact7 = t2.fact;
          return !agentIsAct(a, fact7) && !agentIsConfirm(a, fact7);
        }
        default:
          return false;
      }
    }
  );
}

/** It waits for them, or for something that they may have to do. */
export function waits(a: Agent, s: State, w: string): boolean {
  return plan(
    a,
    s,
    w
  ).some(
    (t) => {
      switch (t.kind) {
        case "ask":
          return true;
        case "outside":
          return true;
        case "fix":
          return true;
        case "tell": {
          const fact4 = t.fact;
          return agentIsConfirm(a, fact4);
        }
        case "busy": {
          const fact5 = t.fact;
          return agentIsConfirm(a, fact5);
        }
        default:
          return false;
      }
    }
  );
}

/**
 * The model says that they are leaving. That can only come of something they said: `new` words, or those
 * that it was `asked` about once more. It may also have taken for done what was not. So we do not hang up while
 * we are on our way to a question that they have never heard. If they have heard it, or if anything else is
 * missing, the model is asked once whether they really mean to go.
 */
export function part(a: Agent, notes: Notes, new_: boolean, asked: boolean, s: State): State {
  if (!notes.bye || !(new_ || asked) || ahead(a, s)) {
    return s;
  }
  if (new_ && s.wants.some((w) => waits(a, s, w))) {
    return refuse(tooEarly, s);
  }
  return { ...s, leaving: true };
}

export function takeNotes(a: Agent, now: Time, t: Thought, notes: Notes, s: State): State {
  const new_ = s.unread;
  const before = s.known;
  const named = notesNamed(notes, t);
  const s2: State = {
    ...s,
    leaning: [...named, ...s.leaning.filter((x) => !named.includes(x))],
    unread: false,
    refused: [...s.refused, ...notes.faults],
    lacked: arrived(a, s)
  };
  const agreed2 = notes.want.filter((w) => consented(a, t.wants, s2, w));
  const s3: State = s2.agreed === null ? s2 : honour(a, now, s2);
  const s4 = takeAll(a, now, notes.facts, s3);
  const s6 = [...notes.want.filter(
    (w2) => !agreed2.includes(
      w2
    )
  )].reverse().reduce<State>((s5, w3): State => want(a, t.wants, new_, w3, s5), s4);
  const s7 = passOn(notes.want, s6);
  const s9 = notes.suppose.reduce<State>((s8, x2): State => suppose(a, now, s8, x2), s7);
  const s10 = hold(new_, askedBack(a, before, notes, s9), s9);
  const s11 = seek(a, notes, s10);
  const s12: State = {
    ...s11,
    wants: s11.wants.filter((w4) => !notes.drop.includes(w4)),
    patient: s11.patient || notes.wait,
    hints: hinted(a, notes.facts, s11)
  };
  const s13 = part(a, notes, new_, t.parting, s12);
  if (notes.human && a.human) {
    return handOff("they need a person", s13);
  }
  if (!(s13.refused.length === 0) && s13.extra < 2) {
    return { ...s13, news: true, due: true, extra: s13.extra + 1 };
  }
  return s13;
}

/**
 * Its words are complete, and what the person said has been dealt with. It may only settle what it
 * was shown and what no other turn is telling them just now, and nothing if it was not spoken to the end.
 */
export function endThought(t: Thought, s: State): State {
  return {
    ...s,
    asides: s.asides.map(
      (x): Aside => !t.muted && t.asides.includes(x.text) && !asideTelling(x, s)
        ? { ...x, turn: t.id }
        : x
    ),
    thought: null,
    news: s.news || t.muted && t.due,
    unread: false,
    due: s.due || t.muted && t.due,
    lost: 0,
    out: s.talk.some((x2) => x2.id === t.id) ? [...s.out, { kind: "close", id: t.id }] : s.out
  };
}

/**
 * The model call is over. It gets another turn if there is something to ask for and it did not:
 * because it could not know, or because it answered them without a note. The same if they want something
 * new that cannot be had, because until now it could not know that either.
 */
export function wrapUp(a: Agent, t: Thought, s: State): State {
  const forgetful = s.unread && !t.noted;
  const s2 = endThought(t, s);
  const gaps = missing(a, s2);
  const hanging = !(gaps.length === 0) && !s2.patient && !s2.leaving && !t.muted &&
  !gaps.some((x) => t.asked.includes(x)) &&
  (forgetful || !gaps.some((x2) => t.shown.includes(x2)));
  const vain = s2.wants.some((w) => !t.wants.includes(w) && plan(a, s2, w).some(todoIsStuck));
  if ((hanging || vain) && !s2.news && s2.extra < 2) {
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
  const next: Thought = { ...t, question: null, words: "", muted: t.muted || t.reading === "yes" };
  const s3: State = { ...s2, thought: next };
  const s4: State = next.muted ? s3 : voice(next.id, t.words, s3);
  const s5 = mapSome(t.notes, (notes): State => takeNotes(a, now, next, notes, s4)) ?? s4;
  const s6: State = {
    ...s5,
    thought: mapSome(s5.thought, (t2): Thought => ({ ...t2, notes: null }))
  };
  return next.finished && s6.thought !== null ? wrapUp(a, next, s6) : s6;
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
  return voice(t.id, text, s);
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

/**
 * Asks the model. If their words may answer a question of ours, that is read by itself. What they
 * have said no to is not shown as something they want, so that it can be noted if they do after all. If
 * the application has brought what was lacking, that may be what they needed a moment for, or were asked
 * about, so it is for this call to say whether that is still open.
 */
export function think(a: Agent, now: Time, guess: string | null, draft: string, s: State): State {
  const question = answered(a, s);
  const shown = shelve(a, s);
  const come = arrived(a, s);
  return {
    ...s,
    thought: {
      id: s.nextId,
      since: now,
      guess,
      draft,
      question,
      reading: null,
      words: "",
      muted: false,
      shown: missing(a, shown),
      asked: [],
      wants: shown.wants,
      asides: s.asides.filter((x) => !asideTold(x, s)).map((x2) => x2.text),
      due: s.due,
      parting: s.refused.includes(tooEarly),
      noted: false,
      notes: null,
      finished: false
    },
    news: false,
    due: false,
    refused: [],
    calls: come.length === 0 ? s.calls + 1 : 1,
    patient: s.patient && come.length === 0,
    recheck: s.recheck.filter(
      (i) => !s.wants.some(
        (w) => agentLeads(a, agentDepth(a), w, i.fact) &&
        come.some((a2) => agentLeads(a, agentDepth(a), w, a2))
      )
    ),
    lacked: [],
    lull: false,
    nextId: s.nextId + 1,
    out: [
      ...s.out,
      {
        kind: "think",
        id: s.nextId,
        prompt: brief(a, shown),
        exchange: mapSome(question, (q): Exchange => questionExchange(q, s))
      }
    ]
  };
}

/** Nothing of ours came after this turn. */
export function isLast(turn: number, s: State): boolean {
  return mapSome(
    s.talk.filter((x) => x.who === "agent").at(-1) ?? null,
    (x2) => x2.id === turn
  ) ?? false;
}

/**
 * Adds the person's words to the conversation. If they had not seen our question when they began,
 * or have heard something else since, these words are not an answer to it.
 */
export function hear(text: string, plain: string, seen: number | null, s: State): State {
  return {
    ...s,
    talk: [
      ...s.talk,
      {
        id: s.nextId,
        who: "person",
        text,
        plain,
        hearing: "heard",
        own: false,
        line: null,
        inputs: [],
        roots: [],
        core: "",
        receipt: false,
        seen
      }
    ],
    question: mapSome(
      s.question,
      (q): Question | null => q.turn <= (seen ?? q.turn) && isLast(q.turn, s)
        ? q
        : null
    ),
    unread: true,
    latest: s.unread ? s.latest : s.nextId,
    hints: [],
    nextId: s.nextId + 1
  };
}

/**
 * A new turn for the person starts the count of everything afresh. A yes that has not been used
 * until now is no longer good.
 */
export function fresh(a: Agent, now: Time, s: State): State {
  return {
    ...s,
    known: s.known.filter((k) => !agentIsConfirm(a, k.fact)),
    asides: s.asides.filter((x) => !asideTold(x, s)),
    refused: [],
    extra: 0,
    calls: 0,
    person: false,
    owed: now + a.pace.first,
    unanswered: true,
    agreed: null,
    fillers: 0,
    missed: 0,
    quiet: null,
    patient: false,
    recheck: [],
    sought: [],
    lacked: [],
    nudged: 0,
    lull: false,
    leaving: false
  };
}

/**
 * What these turns were to tell them has not been heard. A model call that is at work was shown it as
 * if it were being told, so that it does not mention it does not mean that there is no need to.
 */
export function untold(turns: readonly number[], s: State): State {
  const lost = s.asides.filter((x) => turns.some((id) => x.turn === id));
  return {
    ...s,
    asides: s.asides.map(
      (x2): Aside => turns.some((id2) => x2.turn === id2)
        ? { ...x2, turn: null }
        : x2
    ),
    thought: mapSome(
      s.thought,
      (r): Thought => ({
        ...r,
        asides: r.asides.filter((text) => !lost.some((x3) => x3.text === text))
      })
    )
  };
}

/**
 * Takes back whatever is still waiting to be said, and what a model call would add to that. It comes
 * again by itself. That it was not heard is noted at once and not when the voice says so, or else the
 * model would think that it was.
 */
export function withdraw(s: State): State {
  const left = s.talk.filter((t) => t.hearing === "saying");
  return untold(
    left.map((t2) => t2.id),
    {
      ...s,
      talk: s.talk.filter((t3) => t3.hearing !== "saying"),
      receipts: [...s.receipts, ...left.filter((t4) => t4.receipt)],
      thought: mapSome(
        s.thought,
        (r): Thought => ({
          ...r,
          muted: r.muted || left.some((t5) => turnIsOf(t5, r.id))
        })
      ),
      out: [...s.out, { kind: "hush" }]
    }
  );
}

/**
 * We were cut off in turn `t`, and it turns out that they did not want to say anything. The model
 * goes on from there. If these were its own words, no yes is asked for before that, and whatever is
 * waiting to be said after them is taken back.
 */
export function resume(a: Agent, now: Time, t: Turn | null, s: State): State {
  const own = mapSome(t, (t2) => t2.own) ?? false;
  if (t !== null && (s.news || s.extra < 2)) {
    const s2: State = own && audible(s) ? withdraw(s) : s;
    return {
      ...s2,
      news: true,
      due: s2.due || own,
      extra: s2.news ? s2.extra : s2.extra + 1,
      owed: now + a.pace.first
    };
  }
  return s.news ? { ...s, owed: now + a.pace.first } : s;
}

/** It was only noise. */
export function onNoise(a: Agent, now: Time, s: State): State {
  const guessed = mapSome(s.thought, (t) => t.guess !== null) ?? false;
  const s2: State = guessed ? dropThought(s) : s;
  const last = mapSome(
    s2.talk.at(-1) ?? null,
    (t2): Turn | null => t2.who === "agent" && t2.hearing === "cut"
      ? t2
      : null
  );
  return resume(a, now, last, { ...s2, person: false });
}

/**
 * What was prepared for a guess is good for what they said in the end. If it is about a yes, not
 * even a comma may be different.
 */
export function thoughtFits(
  t: Thought,
  text: string,
  plain: string,
  question: Question | null
): boolean {
  return t.guess === plain &&
  mapSome(t.question, (q) => q.turn) === mapSome(question, (q2) => q2.turn) &&
  (t.question === null || t.draft === text);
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
    return onNoise(a, now, s);
  }
  const next = hear(text, plain, seen, fresh(a, now, s));
  if (s.thought !== null) {
    const t = s.thought;
    if (thoughtFits(t, text, plain, answered(a, next)) && !s.news) {
      return proceed(a, now, { ...next, thought: { ...t, guess: null } });
    }
    const src = abandon(next);
    return { ...src, news: true };
  }
  return { ...next, news: true };
}

/**
 * Starts on an answer before it is certain that they have finished. Nothing comes of it until it
 * is: its words and its notes are kept back.
 */
export function onMaybe(a: Agent, now: Time, text: string, plain: string, s: State): State {
  const s2: State = { ...s, person: true };
  const heard = hear(text, plain, null, s2);
  if (plain === "" ||
  (mapSome(s2.thought, (t) => thoughtFits(t, text, plain, answered(a, heard))) ?? false)) {
    return s2;
  }
  const s3 = dropThought(s2);
  const next = think(a, now, plain, text, hear(text, plain, null, s3));
  return {
    ...next,
    talk: s3.talk,
    question: s3.question,
    unread: s3.unread,
    latest: s3.latest,
    hints: s3.hints
  };
}

/** A button leaves nothing to read. */
export function onPressed(a: Agent, now: Time, yes: boolean, turn: number, s: State): State {
  const q2 = mapSome(s.question, (q): Question | null => q.turn === turn ? q : null);
  if (q2 === null) {
    return s;
  }
  const s2 = abandon(hear(yes ? "[yes]" : "[no]", "", null, fresh(a, now, s)));
  if (yes) {
    const src = grant(a, now, "verified", q2, s2);
    return { ...src, news: s2.due, unread: false };
  }
  const src2 = shelve(a, decline(q2, s2));
  return { ...src2, news: true };
}

/**
 * A question has got through. If they have answered it already, over our last words, that answer
 * is read now.
 */
export function ask(t: Turn, f: Fact, s: State): State {
  const q: Question = { turn: t.id, text: t.text, fact: f.name, inputs: t.inputs, roots: t.roots };
  const s2: State = { ...s, asked: [...s.asked, q] };
  if (!isLast(t.id, s2)) {
    return s2;
  }
  if (questionReplied(q, s2)) {
    const src = abandon(s2);
    return { ...src, question: q, news: true, unread: true };
  }
  return { ...s2, question: q };
}

/**
 * They have heard all of a line, or, if `all` is not set, the part that matters. The text of `t` is
 * what they heard.
 */
export function reached(a: Agent, now: Time, t: Turn, all: boolean, s: State): State {
  const f = mapSome(t.line, (name): Fact | null => agentFind(a, name));
  if (f === null) {
    return s;
  }
  switch (f.how.kind) {
    case "confirm":
      return ask(t, f, s);
    case "say": {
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
              since: now,
              firm: false,
              spent: false,
              turn: 0
            }
          )
        };
      }
      return s;
    }
    default:
      return s;
  }
}

/** What we say never overlaps, so what came before it is over as well. */
export function onHeard(a: Agent, now: Time, id: number, s: State): State {
  const t2 = s.talk.find((t) => t.id === id && t.hearing === "saying") ?? null;
  if (t2 === null) {
    return s;
  }
  const before = takeWhile(s.talk, (x) => x.id !== id);
  return reached(
    a,
    now,
    t2,
    true,
    {
      ...s,
      talk: s.talk.map(
        (x2): Turn => x2.hearing === "saying" &&
        (x2.id === id || before.some((y) => y.id === x2.id))
          ? { ...x2, hearing: "heard" }
          : x2
      ),
      missed: 0
    }
  );
}

/**
 * We were interrupted, by them or by something else. If nobody spoke, then we could not be heard,
 * and that is counted, or else we might say the same thing for ever. What was still to come of a reply
 * that broke off is not said, because there would be a hole in it.
 */
export function onCut(a: Agent, now: Time, id: number, text: string, s: State): State {
  const t2 = s.talk.find((t) => t.id === id && t.hearing === "saying") ?? null;
  if (t2 === null) {
    return s;
  }
  const through = has(text, t2.core);
  const theirs = takeWhile(
    [...s.talk].reverse(),
    (x) => x.id !== id
  ).some((x2) => x2.who === "person");
  const s2: State = {
    ...s,
    talk: text === ""
      ? s.talk.filter((x3) => !(x3.id === id && x3.hearing === "saying"))
      : s.talk.map(
        (x4): Turn => x4.id === id && x4.hearing === "saying"
          ? { ...x4, text, hearing: "cut" }
          : x4
      ),
    receipts: t2.receipt && !through ? [...s.receipts, t2] : s.receipts,
    unanswered: s.unanswered || text === ""
  };
  const s3 = untold([id], through ? reached(a, now, { ...t2, text }, false, s2) : s2);
  if (s3.person) {
    return t2.own && text === "" ? { ...s3, news: true, due: true } : s3;
  }
  const broke = mapSome(s3.thought, (r) => turnIsOf(t2, r.id)) ?? false;
  const s4: State = {
    ...s3,
    thought: mapSome(s3.thought, (r2): Thought => broke ? { ...r2, muted: true } : r2),
    missed: s3.missed + 1
  };
  if (theirs) {
    return s4;
  }
  if (s4.unread && !broke) {
    if (t2.own) {
      const src = dropThought(s4);
      return { ...src, news: true, due: true };
    }
    return s4;
  }
  return resume(a, now, t2, s4);
}

/**
 * Work that changed something is done. It stays done until the person gives or chooses other values for
 * it. That a lookup or the application now says something else is no reason to do it again: that may have
 * come of the work itself. They still want it only if they asked for it once more while it was being done,
 * or gave other values that were not for something else. What it was chosen from is out of date, and so is the choice, unless they have
 * chosen something else by now.
 */
export function finish(
  a: Agent,
  now: Time,
  f: Fact,
  w: Work,
  r: Run,
  value: Value,
  s: State
): State {
  const theirs = lasting(
    a,
    r.roots
  ).filter((i) => !(mapSome(agentFind(a, i.fact), (g) => factGuessed(g)) ?? false));
  const same_ = undisturbed(theirs, s.known) && !r.again;
  const over = same_ || r.past && !r.again;
  const known: readonly Known[] = same_
    ? learn(
      s.known,
      {
        fact: f.name,
        value,
        trust: "verified",
        inputs: theirs,
        since: now,
        firm: true,
        spent: false,
        turn: 0
      }
    )
    : s.known;
  const old = workOutdates(w, a);
  const chosen = a.facts.filter(
    (g2) => old.some((fact) => factPicksFrom(g2, fact)) &&
    r.inputs.some(
      (i2) => i2.fact === g2.name &&
      s.known.some(
        (k) => k.fact === g2.name &&
        k.value.data === i2.value.data
      )
    )
  ).map((g3) => g3.name);
  const all: readonly Input[] = [...r.inputs, { fact: f.name, value, trust: "verified" }];
  const stale = old.filter((x) => !(mapSome(agentFind(a, x), (g4) => factSupplied(g4)) ?? false));
  return {
    ...s,
    known: retire(known, [...stale, ...chosen]),
    wants: over ? s.wants.filter((w2) => w2 !== f.name) : s.wants,
    runs: s.runs.filter((x2) => x2.aside || agentIsAct(a, x2.fact) || !old.includes(x2.fact)),
    deeds: [...s.deeds, { fact: f.name, inputs: r.inputs, value, since: now }],
    receipts: w.done.length === 0
      ? s.receipts
      : [
        ...s.receipts,
        {
          id: 0,
          who: "agent",
          text: fill(w.done, all),
          plain: "",
          hearing: "heard",
          own: false,
          line: null,
          inputs: [],
          roots: [],
          core: fill(gist(w.done), all),
          receipt: true,
          seen: null
        }
      ]
  };
}

/** What a what-if came to, for the model. */
export function asideLine(a: Agent, r: Run, result: string): string {
  return `${r.fact} with ${r.inputs.filter(
    (i) => !agentIsSecret(
      a,
      i.fact
    )
  ).map((i2) => i2.value.text).join(", ")}: ${result}`;
}

/**
 * A lookup that is about something they said, and that is not only there for an act that goes on
 * quietly in the background.
 */
export function runAbout(r: Run, a: Agent): boolean {
  return !agentIsAct(a, r.fact) && !agentQuiet(a, r.fact) &&
  r.inputs.some((i) => i.trust === "heard");
}

/**
 * The conversation was waiting for this, or they should be told of it. Quiet work in the background
 * wakes nobody.
 */
export function matters(a: Agent, s: State, r: Run): boolean {
  return r.aside || awaited(a, s, r.fact) || runAbout(r, a) ||
  agentIsAct(a, r.fact) && !a.always.includes(r.fact);
}

export function runFailed(r: Run, reason: string, broke: boolean): Failure {
  return {
    id: r.id,
    fact: r.fact,
    inputs: r.inputs,
    roots: r.roots,
    reason,
    broke,
    again: false,
    aside: r.aside
  };
}

/** Keeps the result of a what-if until they have heard it. */
export function setAside(a: Agent, r: Run, result: string, s: State): State {
  return {
    ...s,
    asides: [
      ...s.asides.filter((x) => !(x.fact === r.fact && same(x.inputs, r.inputs))),
      { fact: r.fact, inputs: r.inputs, text: asideLine(a, r, result), turn: null }
    ],
    due: true
  };
}

export function onRan(a: Agent, now: Time, id: number, outcome: Outcome, s: State): State {
  const r2 = s.runs.find((r) => r.id === id) ?? null;
  if (r2 === null) {
    return s;
  }
  let s2: State;
  let it1: readonly Failure[];
  switch (outcome.kind) {
    case "ok": {
      it1 = [];
      break;
    }
    case "no": {
      const reason = outcome.reason;
      it1 = [runFailed(r2, reason, false)];
      break;
    }
    case "broke": {
      const reason2 = outcome.reason;
      it1 = [runFailed(r2, reason2, true)];
      break;
    }
  }
  s2 = {
    ...s,
    runs: s.runs.filter((x) => x.id !== id),
    failures: [...s.failures.filter((x2) => x2.id !== id), ...it1],
    news: s.news || matters(a, s, r2)
  };
  const f = agentFind(a, r2.fact);
  if (f !== null && outcome.kind === "ok") {
    const value3 = outcome.value;
    if (r2.aside) {
      return setAside(a, r2, f.secret ? "known" : value3.text, s2);
    }
    const w = factWork(f);
    if (w === null) {
      return s2;
    }
    if (w.act) {
      return finish(a, now, f, w, r2, value3, s2);
    }
    if (current(r2.inputs, s2.known)) {
      return {
        ...s2,
        known: learn(
          s2.known,
          {
            fact: f.name,
            value: value3,
            trust: "verified",
            inputs: r2.inputs,
            since: now,
            firm: false,
            spent: false,
            turn: 0
          }
        )
      };
    }
    return s2;
  }
  if (outcome.kind === "no") {
    const reason3 = outcome.reason;
    return r2.aside ? setAside(a, r2, reason3, s2) : s2;
  }
  return r2.aside ? setAside(a, r2, "it could not be looked up", s2) : s2;
}

/** How often in a row the model has declined to answer what they said. */
export function declines(s: State): number {
  return takeWhile(
    [...s.talk].reverse().filter((t) => t.who === "person"),
    (t2) => s.hidden.includes(t2.id)
  ).length;
}

/** Application code that the conversation is waiting for. */
export function pending(a: Agent, s: State): boolean {
  return s.runs.some(
    (r) => !r.late &&
    (r.aside || awaited(a, s, r.fact) || s.leaving && agentIsAct(a, r.fact))
  );
}

/** They want nothing more, and the last that they heard was that their work is done. */
export function content(s: State): boolean {
  return !s.unread && !s.news && !s.due && s.wants.length === 0 &&
  (mapSome(s.talk.at(-1) ?? null, (t) => t.receipt) ?? false);
}

/**
 * There is no answer to come from the model. Then we say so, and nothing is changed until they have
 * been understood. But if they said yes, the engine has gone ahead, and they need not say that again. What
 * else they said may still be missing if it failed, and what came of the work if it declined to tell them,
 * so it is asked again.
 */
export function excuse(a: Agent, final: boolean, s: State): State {
  const first = s.unread;
  const s2: State = { ...s, unread: s.unread && s.agreed === null };
  if (final && first && s2.agreed !== null) {
    return { ...s2, news: s2.news || s2.due };
  }
  if (s2.agreed !== null && pending(a, s2)) {
    return s2;
  }
  if (s2.agreed !== null && s2.extra < 2 && final !== content(s2)) {
    return { ...s2, news: true, extra: s2.extra + 1 };
  }
  if (content(s2)) {
    return s2;
  }
  let s3: State;
  const src = utter(
    {
      id: 0,
      who: "agent",
      text: a.fallback,
      plain: "",
      hearing: "heard",
      own: false,
      line: null,
      inputs: [],
      roots: [],
      core: "",
      receipt: false,
      seen: null
    },
    s2
  );
  s3 = { ...src, news: false };
  if (a.human && (4 <= s3.lost || 4 <= declines(s3))) {
    return handOff("the model does not answer", s3);
  }
  return s3;
}

/**
 * The model did not answer. It is asked once more, unless it declined to. In that case it is not shown
 * again what they said last.
 */
export function onLost(a: Agent, call: number, declined: boolean, s: State): State {
  if (s.thought === null) {
    return s;
  }
  const t = s.thought;
  if (t.id !== call) {
    return s;
  }
  const final = declined && t.guess === null;
  const news = s.news;
  const s2 = dropThought(s);
  const s3: State = {
    ...s2,
    hidden: !final
      ? s2.hidden
      : [
        ...s2.hidden,
        ...s2.talk.filter(
          (x) => x.who === "person" && s2.latest <= x.id
        ).map((x2) => x2.id)
      ],
    lost: declined ? s2.lost : s2.lost + 1,
    hints: final ? [] : s2.hints
  };
  if (!final && s3.lost < 2 || s3.person) {
    return { ...s3, news: true };
  }
  return excuse(a, final, { ...s3, news });
}

/**
 * What follows if the application has another value for `f` now, or none. If it is about something that
 * they want, the model hears of it.
 */
export function onMoved(a: Agent, f: Fact, same_: boolean, s: State, next: State): State {
  if (same_ || !s.wants.some((w) => agentLeads(a, agentDepth(a), w, f.name))) {
    return next;
  }
  return {
    ...next,
    news: true,
    lacked: [...s.lacked, ...lacking(a, s).filter((x) => !s.lacked.includes(x))]
  };
}

/** The application supplies something, or takes it back. */
export function onTold(a: Agent, now: Time, fact: string, value: Value | null, s: State): State {
  const f = agentFind(a, fact);
  if (f === null) {
    return s;
  }
  if (f.how.kind === "given" && value !== null) {
    const v = value;
    return onMoved(
      a,
      f,
      mapSome(look(s.known, f.name), (k) => k.value.data === v.data) ?? false,
      s,
      {
        ...s,
        known: learn(
          s.known,
          {
            fact: f.name,
            value: v,
            trust: "verified",
            inputs: [],
            since: now,
            firm: false,
            spent: false,
            turn: 0
          }
        )
      }
    );
  }
  if (f.how.kind === "given" && value === null) {
    return onMoved(
      a,
      f,
      look(s.known, f.name) === null,
      s,
      { ...s, known: forget(s.known, [f.name]) }
    );
  }
  return s;
}

export function absorb(a: Agent, now: Time, e: Event, s: State): State {
  switch (e.kind) {
    case "begin": {
      return utter(
        {
          id: 0,
          who: "agent",
          text: a.opening,
          plain: "",
          hearing: "heard",
          own: false,
          line: null,
          inputs: [],
          roots: [],
          core: "",
          receipt: false,
          seen: null
        },
        s
      );
    }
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
      const { call: call5, declined } = e;
      return onLost(a, call5, declined, s);
    }
    case "ran": {
      const { run: id3, outcome } = e;
      return onRan(a, now, id3, outcome, s);
    }
    case "told": {
      const { fact, value } = e;
      return onTold(a, now, fact, value, s);
    }
    case "gone": {
      const src = abandon(s);
      return { ...src, over: true };
    }
    case "tick":
      return s;
  }
}

/** Lets go of what is out of date. */
export function expire(a: Agent, now: Time, s: State): State {
  return {
    ...s,
    known: s.known.filter(
      (k) => mapSome(
        mapSome(agentFind(a, k.fact), (f): Time | null => f.lasts),
        (d) => now <= k.since + d
      ) ?? true
    )
  };
}

/** When we stop waiting for it. */
export function runDue(r: Run, a: Agent): Time {
  return r.since +
  (mapSome(
    mapSome(agentFind(a, r.fact), (f): Work | null => factWork(f)),
    (w): Time | null => w.limit
  ) ?? a.pace.limit);
}

/** Stops waiting for what takes too long. */
export function overdue(a: Agent, now: Time, s: State): State {
  const late = s.runs.filter((r) => !r.late && runDue(r, a) <= now);
  const s2: State = late.length === 0
    ? s
    : {
      ...s,
      runs: s.runs.map((r2): Run => runDue(r2, a) <= now ? { ...r2, late: true } : r2),
      failures: [
        ...s.failures,
        ...late.map((r3): Failure => runFailed(r3, "it took too long", true))
      ],
      news: s.news || late.some((r4) => matters(a, s, r4))
    };
  const s4 = late.filter(
    (r5) => r5.aside
  ).reduce<State>((s3, r6): State => setAside(a, r6, "it took too long", s3), s2);
  if (s4.thought !== null) {
    const t = s4.thought;
    return t.since + a.pace.limit <= now ? onLost(a, t.id, false, s4) : s4;
  }
  return s4;
}

/** There is more to come about what they said, so it is too early to answer. */
export function coming(a: Agent, s: State): boolean {
  return pending(a, s) || s.runs.some((r) => !r.late && runAbout(r, a));
}

/** It is time to break the silence. That is no answer, so one is still owed. */
export function filler(a: Agent, s: State): State {
  const s2: State = { ...s, owed: null };
  const untold2 = s2.runs.find(
    (r) => !r.told && !r.late && !r.aside && awaited(a, s2, r.fact) &&
    !(fill(
      mapSome(
        mapSome(agentFind(a, r.fact), (f): Work | null => factWork(f)),
        (w): Line => w.wait
      ) ?? [],
      r.inputs
    ) === "")
  ) ?? null;
  let next: State;
  if (untold2 !== null) {
    const r2 = untold2;
    next = tellWait(a, r2, s2);
  } else {
    const text = (a.fillers.slice(mod(s2.filled, a.fillers.length))[0] ?? null) ?? "";
    const src = utter(
      {
        id: 0,
        who: "agent",
        text,
        plain: "",
        hearing: "heard",
        own: false,
        line: null,
        inputs: [],
        roots: [],
        core: "",
        receipt: false,
        seen: null
      },
      s2
    );
    next = { ...src, fillers: s2.fillers + 1, filled: s2.filled + 1 };
  }
  return { ...next, unanswered: s2.unanswered };
}

/** Nobody has said anything for a while: the model checks in, or says goodbye. */
export function nudge(a: Agent, now: Time, s: State): State {
  return think(
    a,
    now,
    null,
    "",
    { ...s, quiet: null, nudged: s.nudged + 1, lull: true, leaving: a.pace.nudges <= s.nudged }
  );
}

/** Nobody is talking and there is nothing to do. */
export function idle(a: Agent, now: Time, s: State): State {
  if (s.leaving) {
    return { ...s, over: true, out: [...s.out, { kind: "leave" }] };
  }
  if (s.unanswered && !unheard(s)) {
    const src = utter(
      {
        id: 0,
        who: "agent",
        text: a.fallback,
        plain: "",
        hearing: "heard",
        own: false,
        line: null,
        inputs: [],
        roots: [],
        core: "",
        receipt: false,
        seen: null
      },
      s
    );
    return { ...src, unanswered: false };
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

/**
 * Watches the silence. While it is their turn to say yes or no, we owe them nothing, even if the
 * model has yet to hang up.
 */
export function watch(a: Agent, now: Time, s: State): State {
  if (s.person || audible(s) || s.thought !== null && asking(a, s) && settled(s)) {
    return s;
  }
  if (s.thought !== null || !asking(a, s) && (pending(a, s) || s.unanswered && coming(a, s))) {
    if (s.owed === null) {
      return { ...s, owed: now + a.pace.again * Math.max(1, s.fillers) };
    }
    const due = s.owed;
    return due <= now ? filler(a, s) : s;
  }
  return idle(a, now, { ...s, owed: null });
}

/**
 * The next moment at which something has to happen. What is due already has been dealt with, or
 * waits for something else than time.
 */
export function alarm(a: Agent, now: Time, s: State): Time | null {
  return [
    ...[
      ...[...toList(s.owed), ...toList(s.quiet)],
      ...s.runs.filter((r) => !r.late).map(
        (r2): Time => runDue(r2, a)
      )
    ],
    ...toList(
      s.thought
    ).map(
      (t): Time => t.since +
      a.pace.limit
    )
  ].filter(
    (t2) => now <
    t2
  ).reduce<Time | null>((soonest, t3): Time | null => Math.min(t3, soonest ?? t3), null);
}

/**
 * It is time to ask the model. It is not asked while lookups are still coming in, unless the
 * person has said something meanwhile. And not without end: whatever it notes may lead to more news.
 */
export function curious(a: Agent, s: State): boolean {
  return s.news && s.thought === null && !s.person &&
  (s.calls < 8 || !(arrived(a, s).length === 0)) &&
  (s.unread || !asking(a, s) && !coming(a, s));
}

/** They are waiting for an answer, and none is coming. */
export function forgotten(a: Agent, s: State): boolean {
  return s.unanswered && !s.news && s.thought === null && !s.person && !audible(s) &&
  !asking(a, s) &&
  !coming(a, s) &&
  !s.leaving &&
  s.extra < 2;
}

export function rest(a: Agent, now: Time, s: State): State {
  const s2: State = forgotten(a, s) ? { ...s, news: true, extra: s.extra + 1 } : s;
  const s3: State = curious(a, s2) ? think(a, now, null, "", s2) : s2;
  const s4 = watch(a, now, s3);
  if (s4.over) {
    return s4;
  }
  return mapSome(
    alarm(a, now, s4),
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
  const s4 = giveUp(a, s3);
  return rest(
    a,
    now,
    drive(a, now, 2 * a.facts.length + s4.receipts.length + s4.wants.length + 4, s4)
  );
}

export function lineFacts(line: Line): readonly string[] {
  return line.flatMap(
    (p) => {
      if (p.kind === "value") {
        const facts = p.facts;
        return facts;
      }
      if (p.kind === "words") {
        return [];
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
      (f) => factNeeded(
        f
      ).some((fact) => circular(a, fuel, [name, ...path], fact))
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

export function needProblems(a: Agent, f: Fact): readonly string[] {
  return factAllNeeds(
    f
  ).flatMap(
    (group) => group.length === 0
      ? [`${f.name} has a need with no way to meet it`]
      : group.some((way) => way.length === 0)
        ? [`${f.name} has a need that asks for nothing`]
        : group.flatMap(
          (way2) => filterMap(
            way2,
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
        )
  );
}

/** How a line can name a fact that is only one way to meet a need. */
export function eitherHint(a: Agent, f: Fact, fact: string): string {
  const groups = factAllNeeds(
    f
  ).filter((group) => 1 < group.length && group.some((way) => way.some((n) => n.fact === fact)));
  if (groups.length === 0) {
    return "";
  }
  if (groups.some(
    (group2) => group2.some(
      (way2) => way2.some(
        (n2) => agentIsSecret(
          a,
          n2.fact
        )
      )
    )
  )) {
    return ". Its either has a secret in it, so no line can name that. Put it behind a lookup that is not secret, and name the lookup";
  }
  return ". Use the name of its either in the line";
}

/** A line may only use values that are certain to be there when it is spoken, and no secrets. */
export function lineProblems(
  a: Agent,
  f: Fact,
  what: string,
  line: Line,
  more: readonly string[]
): readonly string[] {
  return line.flatMap(
    (p) => {
      if (p.kind === "words") {
        return [];
      }
      if (p.kind === "value") {
        const facts = p.facts;
        const sure = facts.some((x) => more.includes(x)) ||
        factAllNeeds(
          f
        ).some(
          (group) => !(group.length === 0) &&
          group.every((way) => way.some((n) => facts.includes(n.fact)))
        );
        const label = `{${facts.join(" or ")}}`;
        const why: string = facts.some((x2) => factNeeded(f).includes(x2))
          ? `, which it may have to do without${facts.reduce<string>(
            (hint, x3) => hint === "" ? eitherHint(a, f, x3) : hint,
            ""
          )}`
          : ", which it does not need";
        return [
          ...sure ? [] : [`the ${what} of ${f.name} uses ${label}${why}`],
          ...filterMap(
            facts,
            (fact) => {
              const g = agentFind(a, fact);
              if (g !== null) {
                return g.secret ? `the ${what} of ${f.name} says {${fact}}, which is secret` : null;
              }
              return sure ? `the ${what} of ${f.name} says {${fact}}, which does not exist` : null;
            }
          )
        ];
      }
      return unreachable();
    }
  );
}

/**
 * What a yes covers has to be said: whatever the person told us or picked, or the model worked out,
 * and the work uses.
 */
export function consentProblems(a: Agent, f: Fact, line: Line): readonly string[] {
  return filterMap(
    factNeeded(f),
    (fact) => {
      const g = agentFind(a, fact);
      if (g === null) {
        return null;
      }
      if (!factOpen(g) || g.secret || lineFacts(line).includes(fact)) {
        return null;
      }
      return `${f.name} asks for a yes without mentioning {${fact}}${eitherHint(a, f, fact)}`;
    }
  );
}

/** The yes has to be about everything that the work is done with. */
export function coverProblems(a: Agent, f: Fact): readonly string[] {
  return filterMap(
    factNeeded(f),
    (name): Fact | null => agentFind(
      a,
      name
    )
  ).flatMap(
    (c) => !factConfirms(c)
      ? []
      : filterMap(
        factNeeded(f),
        (fact) => fact === c.name || factNeeded(c).includes(fact)
          ? null
          : `${f.name} needs ${fact}, which ${c.name} is not about`
      )
  );
}

export function workProblems(a: Agent, f: Fact, w: Work): readonly string[] {
  return [
    ...[
      ...[
        ...[
          ...[
            ...[
              ...lineProblems(a, f, "wait line", w.wait, []),
              ...lineProblems(a, f, "done line", w.done, [f.name])
            ],
            ...w.tries === 0 ? [`${f.name} may never be tried`] : []
          ],
          ...w.limit === 0 ? [`${f.name} has no time to finish`] : []
        ],
        ...w.act || w.done.length === 0
          ? []
          : [`${f.name} only looks something up, so it has no done line`]
      ],
      ...coverProblems(a, f)
    ],
    ...filterMap(
      w.changes ?? [],
      (x) => agentFind(a, x) !== null
        ? null
        : `${f.name} changes ${x}, which does not exist`
    )
  ];
}

export function emptyLine(f: Fact, line: Line): readonly string[] {
  return line.length === 0 ? [`${f.name} has nothing to say`] : [];
}

export function howProblems(a: Agent, f: Fact): readonly string[] {
  switch (f.how.kind) {
    case "run": {
      const w = f.how.work;
      return workProblems(a, f, w);
    }
    case "say": {
      const line = f.how.line;
      return [...lineProblems(a, f, "line", line, []), ...emptyLine(f, line)];
    }
    case "confirm": {
      const line2 = f.how.line;
      return [
        ...[...lineProblems(a, f, "confirm line", line2, []), ...emptyLine(f, line2)],
        ...consentProblems(a, f, line2)
      ];
    }
    case "pick": {
      const list = f.how.list;
      const g = agentFind(a, list);
      if (g === null) {
        return [];
      }
      let it1: readonly string[];
      switch (g.how.kind) {
        case "run": {
          it1 = [];
          break;
        }
        case "given": {
          it1 = [];
          break;
        }
        default: {
          it1 = [`${f.name} picks from ${list}, which is not something the application supplies`];
          break;
        }
      }
      return [...g.secret ? [`${f.name} picks from ${list}, which is secret`] : [], ...it1];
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
