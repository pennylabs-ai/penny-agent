import assert from "node:assert/strict";
import { test } from "node:test";
import type * as core from "../src/core.ts";
import {
  act, agent, ask, choices, type Chunk, Conversation, given, know, lookup, no, number, pick, type Request, Voice,
} from "../src/index.ts";
import { random } from "./random.ts";
import { FakeClock } from "./stage.ts";

/*
 * Random conversations that should go well: a competent model, a reader that is right, and somebody
 * who wants a table and answers what they are asked. Everything takes time, and now and then one thing
 * goes wrong: the voice drops out, they cough, a model call fails or comes to a halt. The other random
 * tests check that nothing happens that must not. This one checks that everything happens that should.
 *
 * The person goes by what they heard, and so do the checks. The model knows only what is in its prompt.
 *
 * SEED=7 node --test test/cooperative.test.ts       repeats one conversation and prints it
 * SEEDS=5000 FROM=1 node --test test/cooperative.test.ts   looks further
 */

const seeds = process.env["SEED"]
  ? [Number(process.env["SEED"])]
  : Array.from({ length: Number(process.env["SEEDS"] ?? 300) }, (_, i) => i + Number(process.env["FROM"] ?? 1));

const FILLERS = ["One moment.", "Let me see.", "Just a second."];
/** How long a lookup may take. */
const LIMIT = 10_000;
/** Milliseconds of speech per character. */
const SPEED = 50;

const SIGN = "Please sign the form on your screen.";
const DOGS = "Dogs are welcome in the garden. Inside they have to be on a leash.";
const soup = (n: string) => `Dish ${n} is a soup with beans. That one costs ${Number(n) + 100} dollars.`;
const priced = (n: string, dollars = Number(n) * 11) => `For ${n} people it would be ${dollars} dollars in all.`;
const unpriced = (n: string) => `I could not find out what it would be for ${n}.`;
const table = (guests = 0, time = "") => `A table for ${guests} at ${time} for ${guests * 11} dollars`;
/** The question before the booking, up to its last value. Many people answer before it is over. */
const questionIn = (text: string) => /^A table for .* dollars/.exec(text)?.[0] ?? "";
const timesFor = (guests: number) => (guests % 2 === 0 ? ["7 PM", "8:30 PM"] : ["6 PM", "7 PM"]);

const sentences = (text: string) => text.match(/[^.?!]+[.?!]/g)?.map((s) => s.trim()) ?? [];
/** All of it was said, perhaps without the last full stop. */
const has = (text: string, answer: string) => sentences(answer).every((s) => text.includes(s.slice(0, -1)));
/** What was said besides fillers. */
const answer = (text: string) => FILLERS.reduce((rest, filler) => rest.replaceAll(filler, ""), text)
  .replace(/([^.?!…]*)…/g, (all, begun: string) => (FILLERS.some((filler) => filler.startsWith(begun.trim())) ? "" : all)).trim();
const last = (text: string, what: RegExp) => [...text.matchAll(what)].at(-1);

/** One conversation: what was said, and what went wrong. */
async function play(seed: number): Promise<{ seed: number; failure: string; trace: string[] }> {
  const r = random(seed);
  const clock = new FakeClock(2);
  /** Speech takes time and can be interrupted. On a screen everything is there at once. */
  const speech = r.chance(0.75);
  const dogs = r.chance(0.8);
  /** Whenever this model gets another turn, it notes again what it has noted already. */
  const repeats = r.chance(0.4);
  /** This model asks back before it takes down a correction. */
  const doubts = r.chance(0.3);
  /** When this model gets another turn, it does not say by itself that its question is still open. */
  const forgets = r.chance(0.5);
  /** For a table they have to sign a form on their screen. The application says when they have. */
  const signs = r.chance(0.3);
  /** The number of free seats changes all the time. That there is room for them does not. */
  const ticks = r.chance(0.4);
  const slowReader = r.chance(0.5);
  const quiet = speech && r.chance(0.8) ? 9000 : 0;
  /** How long they put up with silence. */
  const patience = speech ? 20_000 : 30_000;

  const trace: string[] = [];
  let failure = "";
  const note = (text: string) => trace.push(`${((clock.now() - 1_000_000) / 1000).toFixed(1).padStart(6)} ${text}`);
  const fail = (why: string) => {
    failure ||= why;
    note(`FAILED: ${why}`);
  };

  // What happens outside of the engine.
  let heard = "";
  let latest = "";
  let playing: { readonly text: string; readonly since: number } | undefined;
  let talking = false;
  let left = false;
  let booked = false;
  let signed = false;
  /** How much is under way: calls of the model, of the reader and of application code. */
  let busy = 0;
  /** When something came to an end, and when there was a sound. */
  let ended = 0;
  let sound = 0;

  // The person: what they want, what they have said yes to, and what they are waiting for.
  const wish: { guests?: number; time?: string } = {};
  let wants = false;
  let yes = "";
  let debts: { readonly what: string; readonly paid: () => boolean }[] = [];
  /** How often they have heard a question. */
  const puts = new Map<string, number>();
  let count = 20;
  const speaks = () => ({ at: clock.now(), from: heard.length, trouble: false, times: new Map<string, number>() });
  /** What has happened since they last spoke. */
  let turn = speaks();

  /** Nothing may go on without end while they say nothing. What they say is read while they say it. */
  const counts = (what: string, limit = 2) => {
    const times = (turn.times.get(what) ?? 0) + 1;
    turn.times.set(what, times);
    if (times > limit) fail(`${what} again and again`);
  };
  /** One thing may go wrong each time that they speak. More than that is for the other tests. */
  const snag = (chance: number) => !turn.trouble && (turn.trouble = r.chance(chance));
  const takes = async (ms: number) => {
    busy++;
    await clock.sleep(ms);
    busy--;
    ended = clock.now();
  };
  /** Something outside. After the limit nobody waits for it any more. */
  const work = async <T>(what: string, ms: number, result: () => T): Promise<T> => {
    counts(what, what === "it reads" ? 3 : 2);
    await takes(Math.min(ms, LIMIT));
    return ms > LIMIT ? new Promise(() => {}) : result();
  };

  const starts = (text: string) => {
    if (talking) fail("it talks while the person is talking");
    counts("it talks", 20);
    playing = { text, since: clock.now() };
  };
  const hears = (text: string, length = text.length) => {
    const cut = length < text.length;
    latest = text.slice(0, length);
    playing = undefined;
    ended = sound = clock.now();
    heard += `${latest}${cut ? " … " : " "}`;
    note(`penny: ${latest}${cut ? `|${text.slice(length)}` : ""}`);
    const question = questionIn(latest);
    puts.set(question, (puts.get(question) ?? 0) + 1);
    // A question is put three times, for example if they do not say anything.
    if (!cut && !FILLERS.includes(text)) counts(`it says "${text}"`, question ? 3 : 2);
  };
  const speak = (text: string, signal: AbortSignal) => new Promise<string>((done) => {
    const since = clock.now();
    const until = snag(0.04) ? r.below(text.length) : text.length;
    const stop = (length: number) => {
      hears(text, length);
      done(text.slice(0, length));
    };
    starts(text);
    const cancel = clock.at(since + until * SPEED, () => stop(until));
    signal.addEventListener("abort", () => {
      cancel();
      const length = Math.floor((clock.now() - since) / SPEED);
      clock.at(clock.now() + r.below(300), () => stop(length));
    });
  });

  /** The model. It answers what is open, as far as its prompt says, and notes what is not on record yet. */
  async function* reply({ prompt: { messages, situation } }: Request, signal: AbortSignal): AsyncGenerator<Chunk> {
    counts("the model is called", 12);
    await takes(r.chance(0.1) ? 3000 : 100 + r.below(1200));
    // Not if the engine still remembers a failure, because after two of them they are asked to say it again.
    if (talk.state.lost === 0 && snag(0.05)) throw new Error("planned");

    const said = (who: core.Speaker, from = 0) =>
      messages.slice(from).flatMap((m) => (m.who === who ? m.text : [])).join(" ");
    const end = messages.findLastIndex((m) => m.who === "person");
    const newest = messages[end]?.text ?? "";
    const fresh = end >= 0 && answer(said("agent", end)) === "";

    const words: string[] = [];
    const say = (text: string, at: number) =>
      words.push(...sentences(text).filter((s) => !has(said("agent", at), s) && !words.includes(s)));
    const asked = (what: RegExp) => messages.flatMap(({ who, text }, at) =>
      (who === "person" ? [...text.matchAll(what)].map(([, n = ""]) => ({ n, at })) : []));
    for (const { n, at } of asked(/dish (\d+)/g)) say(soup(n), at);
    for (const { at } of asked(/dog/g)) say(/dogs may come: (.*)/.exec(situation)?.[1] ?? "", at);
    const suppose: unknown[] = [];
    for (const { n, at } of asked(/for (\d+)\?/g)) {
      const ours = said("agent", at);
      const told = has(ours, priced(n)) || has(ours, unpriced(n));
      const result = new RegExp(`price with ${n}: (\\d*)`).exec(situation);
      if (!told && result) say(result[1] ? priced(n, Number(result[1])) : unpriced(n), at);
      else if (!told && ours.includes(`For ${n} `)) fail(`the price for ${n} is gone, and they have not heard it`);
      if ((!told && !result) || (repeats && at === end)) {
        suppose.push({ fact: "price", given: [{ fact: "guests", value: n, quote: n }] });
      }
    }

    const facts: { fact: string; value: string; quote: string }[] = [];
    const learns = (fact: string, quote: string, value = quote) => {
      const known = new RegExp(`^- ${fact}: ${value}$`, "m").test(situation);
      if (!known || (repeats && newest.includes(quote))) facts.push({ fact, value, quote });
      return !known;
    };
    const guests = last(said("person"), /(\d+) people/g);
    const right = `${guests?.[1]} people, is that right`;
    const before = /^- guests: (.*)$/m.exec(situation)?.[1];
    const confirmed = messages.findLastIndex((m) => m.text === "Exactly.") > messages.findLastIndex((m) => m.text.includes(right))
      && said("agent").includes(right);
    const doubt = doubts && guests !== undefined && before !== undefined && before !== guests[1] && !confirmed;
    const moves = guests !== undefined && !doubt && learns("guests", guests[0], guests[1]); // Then the list will be another.
    const offered: string[] = situation.match(/(?<=tables, choices: .*)[\d:]+ PM/g) ?? [];
    const time = last(said("person"), /[\d:]+ PM/g)?.[0] ?? "";
    const picks = time !== "" && (moves || offered.length === 0 || offered.includes(time)) && learns("time", time);
    const request = messages.findLastIndex((m) => m.who === "person" && m.text.includes("book"));
    const open = request >= 0 && !said("agent", request).includes("A table for")
      && !/They want book(?!.*said no)/s.test(situation);

    const question = doubt ? `${right}?` : moves ? ""
      : /tables .*did not work out/.test(situation) ? "We have no table for that many. Could you be fewer?"
      : /still need guests/.test(situation) ? "How many people will you be?"
      : /still need time/.test(situation) && !picks ? `We have ${offered.join(" or ")}. Which time?` : "";
    if (!said("agent", end).includes(question)) words.push(question);
    const sign = question === "" && !moves && /They want book/.test(situation) && /^- signed: no/m.test(situation);
    if (sign && !said("agent", end).includes(SIGN)) words.push(SIGN);
    const bye = fresh && newest === "Bye.";
    if (bye || /Say goodbye/.test(situation)) words.push("Goodbye.");
    if (/Check in/.test(situation) && words.length === 0) words.push("Are you still there?");
    if (fresh && words.length === 0 && (facts.length === 0 || r.chance(0.5))) words.push("All right, let me see.");

    const text = words.join(" ");
    const half = r.below(text.length + 1);
    yield { kind: "text", text: text.slice(0, half) };
    await takes(r.chance(0.1) ? 6000 + r.below(2000) : r.below(500));
    yield { kind: "text", text: text.slice(half) };
    if (r.chance(0.8)) yield { kind: "spoken" };
    if (r.chance(0.6)) await takes(r.below(2000)); // It takes its notes.
    const input = {
      facts, suppose, bye,
      asked: sign ? ["signed"] : question === "" || (doubt && forgets && messages.at(-1)!.text.includes(question) && !/broke off/.test(situation)) ? []
        : [offered.length > 0 && !doubt ? "time" : "guests"],
      // What they turned down is wanted after all if they give something else for it.
      want: open || ((repeats || fresh) && newest.includes("book"))
        || ((moves || picks) && /They said no to|They were asked three times/.test(situation)) ? "book" : undefined,
    };
    if (!signal.aborted) note(`      ${JSON.stringify(input)}`);
    yield { kind: "note", input };
  }
  const read = ({ reply }: { readonly reply: string }) =>
    work("it reads", slowReader ? 300 + r.below(2500) : r.below(300), (): core.Reading => {
      if (/^No.*Please book/s.test(reply)) return "other"; // They want it after all.
      if (/^No, (?!thank you\.$)/.test(reply)) return r.one(["no", "other"]); // A no and a correction.
      return /^(Yes|Exactly)/.test(reply) ? "yes" : reply.startsWith("No") ? "no" : "other";
    });

  const guests = ask("how many people", { as: number });
  const tables = lookup("free tables", {
    needs: { guests }, wait: "Just a second.",
    do: ({ guests }) => work(`it looks for a table for ${guests}`, r.below(3000), () =>
      (guests > 8 ? no("too many") : choices(timesFor(guests), (t) => t))),
  });
  const time = pick("the time they chose", { tables });
  const price = lookup("the price", {
    needs: { guests }, limit: LIMIT, tries: 99,
    do: async ({ guests }) => {
      const fate = guests > 20 ? (guests * seed) % 12 : 2; // For some what-ifs it never answers, or breaks.
      await work(`it looks up the price for ${guests}`, fate === 0 ? Infinity : r.below(2500), () => true);
      if (fate === 1) throw new Error("planned");
      return `${guests * 11} dollars`;
    },
  });
  // What work changes in the application, which says so during that work or some time after it.
  const seats = given<number>("how many seats are free");
  const lines = given<number>("how many lines the log has");
  const tells = (fact: string, value: number) => void clock.at(clock.now() + r.below(3000), () => talk.tell(fact, value));
  let written = 0;
  const room = lookup("whether there is room for them", {
    needs: { guests, seats }, do: async ({ guests, seats }) => (await clock.sleep(r.below(500)), guests <= seats),
  });
  const tick = (free: number): void => void clock.at(clock.now() + 1000 + r.below(6000), () => {
    if (!over()) tick((talk.tell("seats", free), free === 50 ? 99 : free - 1));
  });
  const form = given<boolean>("that they have signed the form on their screen");
  const book = act("book a table", {
    needs: { guests, time, price, ...(ticks ? { room } : { seats }), ...(signs && { signed: form }) },
    confirm: "A table for {guests} at {time} for {price}. Shall I book it?",
    changes: [], // Or else the list would be out of date, and the text behind it locked again.
    do: ({ guests, time }) => {
      if (!ticks) tells("seats", 100 - guests);
      if (booked || yes !== table(guests, time)) fail(`it books ${guests} at ${time} without a yes to that`);
      if (signs && !signed) fail("it books, and they have not signed");
      booked = true;
      return work("it books", r.below(2000), () => true);
    },
    done: "Booked for {guests} at {time}.",
  });
  const log = act("log it", {
    needs: { tables, lines }, confirm: false, changes: [],
    do: () => (tells("lines", ++written), work("it logs", r.below(2000), () => true)),
  });
  const always = r.one([{ log }, { tables }, { log, tables }]);
  const spec = agent({
    role: "x", opening: "Hello there.", fillers: FILLERS, pace: { quiet }, can: { book }, always,
    ...(dogs && { knows: { dogs: know("whether dogs may come", DOGS, { needs: { tables } }) } }),
  });
  const voice = new Voice({ speak }, { leave: () => (left = true) });
  const say = (id: number, text: string) => {
    starts(text);
    hears(text);
    talk.heard(id);
  };
  const talk: Conversation = voice.attach(new Conversation(spec, {
    model: { reply, read }, output: speech ? voice : { say, hush() {}, leave: () => (left = true) },
    clock, id: "test", today: "today", given: { seats: 100, ...(signs && { signed }), ...("log" in always && { lines: 0 }) },
    onError: (error) => void (String(error).includes("planned") || fail(String((error as Error).stack))),
    onStep: ({ event }, state) => {
      if (seeds.length === 1 && event.kind !== "tick") note(`      ${JSON.stringify(event).slice(0, 150)}`);
      const ours = state.talk.filter((t) => t.who === "agent" && t.hearing === "heard");
      const lie = ours.flatMap((t) => sentences(t.text)).find((s) => !heard.includes(s));
      if (lie !== undefined) fail(`"${lie}" counts as heard, and was not played`);
    },
  }));

  /** Is anybody still taking care of what they are waiting for? */
  const watch = () => {
    debts = debts.filter((debt) => !debt.paid());
    if (waiting().length === 0 || talking || playing) return;
    const since = (time: number) => clock.now() - Math.max(time, turn.at);
    const why = left ? "it hangs up"
      : busy === 0 && since(ended) > 1500 ? "nothing goes on any more"
      : since(sound) > patience || since(0) > 3 * patience ? "it takes too long" : "";
    if (why) fail(`${why}, and they are waiting for ${waiting()[0]!.what}`);
  };
  /** What they could say yes to now. */
  const question = () => questionIn(playing ? playing.text.slice(0, (clock.now() - playing.since) / SPEED) : latest);
  /**
   * The text about dogs is locked until there is a table. If that is the last thing to be found out, the
   * booking is read back first. They answer that, and are told about the dog in the next turn.
   */
  const waiting = () =>
    debts.filter(({ what }) => what !== "the dog" || (question() === "" && !asked().includes("is that right")));
  /** What else they were asked since they last spoke. */
  const asked = () =>
    last(heard.slice(turn.from), /will you be\?|be fewer\?|is that right\?|sign the form|We have .* or .*Which time\?/g)?.[0] ?? "";
  /** The question was put three times. Then it is left alone until they ask again. */
  const worn = () => (puts.get(table(wish.guests, wish.time)) ?? 0) >= 3;

  /** What they are waiting for once they have said this. */
  const expects = (text: string) => {
    latest = "";
    const now = (turn = speaks());
    debts = debts.filter(({ what }) => !["an answer", "a question"].includes(what));
    const owe = (what: string, paid: (heard: string) => boolean) =>
      debts.push({ what, paid: () => paid(heard.slice(now.from)) });
    owe("an answer", (heard) => answer(heard) !== "");
    for (const [what, n = ""] of text.matchAll(/dish (\d+)/g)) owe(what, (heard) => has(heard, soup(n)));
    for (const [what, n = ""] of text.matchAll(/for (\d+)\?/g)) {
      owe(`the price ${what}`, (heard) => has(heard, priced(n)) || has(heard, unpriced(n)));
    }
    if (text.includes("dog")) owe("the dog", (heard) => has(heard, DOGS));
    if (wants) owe("a question", () => worn() || question() !== "" || asked() !== "");
    if (text === "Bye.") owe("the end", () => left);
    if (text.startsWith("Yes")) {
      yes = table(wish.guests, wish.time);
      const done = `Booked for ${wish.guests} at ${wish.time}`;
      // If they say something else before it is done, the yes may be gone, and the question comes again.
      owe("the booking", (heard) =>
        (booked ? heard.includes(done) : turn !== now && (worn() || question() !== "")));
    }
  };
  /** They say something, or cough if there is no text. */
  const says = async (text: string) => {
    talking = true;
    if (speech) {
      talk.speaking();
      await clock.pass(300 + (text ? r.below(900) : 0));
      if (text && r.chance(0.5)) talk.maybe(r.chance(0.3) ? text.slice(0, text.length / 2) : text);
      await clock.pass(text ? r.below(600) : 0);
    }
    talking = false;
    note(`them:  ${text || "(cough)"}`);
    if (text) expects(text);
    else turn.at = clock.now();
    talk.said(text);
  };

  /** Something else that they want to know. */
  const aside = () => {
    if (dogs && r.chance(0.3) && (wish.guests ?? 0) <= 8 && debts.every(({ what }) => what !== "the dog")) {
      return `${wish.guests ? "" : `We are ${(wish.guests = 2 + r.below(7))} people. `}May we bring a dog?`;
    }
    return r.chance(0.5) ? `what is dish ${++count}?` : `what would it be for ${++count}?`;
  };
  /** What they say when it is their turn. In the end (`done`) they only want to finish. */
  const next = (done: boolean) => {
    if (!booked) yes = "";
    const roll = done ? 0 : r.below(10);
    if (question() !== "") {
      const wished = table(wish.guests, wish.time);
      if (booked) fail("it asks again, and it is booked");
      if (question() !== wished) fail(`it asks for "${question()}", and they want "${wished}"`);
      wants = roll > 4;
      if (roll < 4) return r.chance(0.2) && !done ? `Yes, please. And ${aside()}` : "Yes, please.";
      if (roll < 5) return "No, thank you.";
      if (roll < 6) return `No, ${(wish.guests = 1 + (wish.guests! % 8))} people.`;
      if (roll < 7) return `No, make it ${(wish.time = timesFor(wish.guests!).find((t) => t !== wish.time)!)}.`;
    } else if (asked().includes("is that right")) {
      return "Exactly.";
    } else if (asked() !== "" && roll < 7) {
      const times = asked().match(/[\d:]+ PM/g);
      return times ? `${(wish.time = r.one(times))}.` : `${(wish.guests = 2 + r.below(7))} people.`;
    }
    if (worn()) wants = false;
    if (wants || booked || roll > 4) return done && booked ? "Bye." : aside();
    wants = true;
    // If they have heard nothing since they last spoke, it is all one message, and the question is the same.
    if (answer(heard.slice(turn.from))) puts.clear();
    if (wish.guests === undefined && r.chance(0.3)) return "I would like to book a table.";
    wish.guests = r.chance(0.2) ? 9 + r.below(4) : 2 + r.below(7);
    const at = r.chance(0.5) ? ` at ${(wish.time = r.one(timesFor(wish.guests)))}` : "";
    return `Please book a table for ${wish.guests} people${at}.`;
  };

  /** They sign, and say nothing. Then they wait for the question, or for whatever else is needed first. */
  const sign = () => {
    note("them:  (they sign)");
    signed = true;
    latest = "";
    // What they were asked behind that still stands.
    turn = { ...speaks(), from: heard.lastIndexOf(SIGN) + SIGN.length };
    debts = debts.filter(({ what }) => what !== "a question");
    debts.push({ what: "a question", paid: () => question() !== "" || asked() !== "" });
    talk.tell("signed", true);
  };

  const over = () => left || failure !== "";
  const turns = 3 + r.below(8);
  talk.begin();
  if (ticks) tick(99);
  for (let i = 0; !over(); i++) {
    if (i > 50) fail("they never get what they want");
    // Mostly they wait until they have heard everything. Sometimes they cough or talk over it.
    const early = speech && debts.every(({ what }) => what !== "the end") && r.chance(0.25);
    const end = early ? clock.now() + r.below(6000) : Infinity;
    const pause = r.chance(0.12) ? (quiet > 0 ? 17_000 : 40_000) : 200 + r.below(1500);
    let free = Infinity;
    while (!over() && clock.now() < (playing ? end : Math.min(end, free + pause))) {
      await clock.pass(100);
      watch();
      free = waiting().length > 0 ? Infinity : Math.min(free, clock.now());
    }
    if (over()) break;
    if (asked().includes("sign the form") && question() === "" && !signed) sign();
    else if (clock.now() < end || r.chance(0.5)) {
      const free = debts.length === 0 || question() !== "" || asked().includes("is that right");
      await says(free ? next(i >= turns) : aside());
    }
    else if (snag(1)) await says("");
  }
  return { seed, failure, trace };
}

test("whoever says what they want gets it, and nobody is left waiting", async () => {
  // They do not wait for each other, since each has its own clock.
  const played = await Promise.all(seeds.map(play));
  if (seeds.length === 1) console.log(played[0]!.trace.join("\n"));
  const failed = played.filter(({ failure }) => failure !== "");
  const all = failed.map(({ seed, failure }) => `SEED=${seed} ${failure}`).join("\n");
  const trace = failed[0]?.trace.slice(-30).join("\n");
  assert.ok(failed.length === 0, `${failed.length} of ${seeds.length} conversations went wrong:\n${all}\n\n${trace}`);
});
