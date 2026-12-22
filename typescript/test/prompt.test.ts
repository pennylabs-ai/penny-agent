import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, atMost, either, infer, lookup, no, number, pick, choices } from "../src/index.ts";
import * as core from "../src/core.ts";
import type { Line } from "../src/scripted.ts";
import { Stage } from "./stage.ts";

/* What the model is told. Every line of this was needed by a real model. */

const pin = ask("their PIN", { secret: true });
const who = lookup("who they are", { needs: { pin }, secret: true, do: () => 1 });
const seats = lookup("free seats", { needs: { who }, do: () => choices(["A1", "B2"], (s) => s) });
const seat = pick("the seat", { seats });
const bags = ask("how many bags", { as: number });
const topic = infer("the topic");

const systemOf = (can: Parameters<typeof agent>[0]["can"] & {}): string => core.agentSystem(agent({ role: "x", can }).spec);

test("the model is told what each wish takes from them, through all steps", () => {
  const book = act("book a seat", { needs: { seat }, confirm: "Seat {seat}?", do: () => {} });
  const search = lookup("an answer", { needs: { topic }, do: () => 1 });
  const hours = lookup("the hours", { do: () => 1 });
  const system = systemOf({ book, search, hours });
  assert.match(system, /- book: book a seat \(takes pin, seat\)\n/);
  assert.match(system, /- search: an answer \(takes topic\)\n/);
  assert.match(system, /- hours: the hours \(there is nothing to ask them for\)\n/);
});

/** What the model is told about the amount or the work after they have asked for it. */
const told = async (needs: Parameters<typeof act>[1]["needs"] & {}, run: () => unknown): Promise<string> => {
  const pay = act("pay", { needs, confirm: "Pay {bags}?", do: run as () => void });
  const stage = new Stage(agent({ role: "x", can: { pay } }), {
    read: () => "yes",
    script: [{ note: { want: "pay", facts: [{ fact: "bags", value: "9", quote: "9" }] } }, { say: "" }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says("9");
  if (stage.reply !== "") await stage.says("yes");
  return stage.model.requests.at(-1)!.prompt.situation;
};

test("a value that is out of bounds, work that was refused and work that broke off are told apart", async () => {
  assert.match(await told({ bags: atMost(bags, 5) }, () => 1), /bags \(how many bags, .*\) will not do: it cannot be 9\. Say so/);
  assert.match(await told({ bags }, () => no("the hold is full")), /pay \(pay\) did not work out: the hold is full\./);
  assert.match(await told({ bags }, () => { throw new Error("x"); }), /pay \(pay\) cannot go ahead: .*nobody can tell whether it was done or not/);
});

test("of an either, the model is told all that it may take", () => {
  const guardian = ask("the guardian");
  const rent = act("rent", { needs: { allowed: either({ bags: atMost(bags, 5) }, { guardian }) }, confirm: "{allowed}?", do: () => {} });
  assert.match(systemOf({ rent }), /- rent: rent \(takes in some cases bags, guardian\)\n/);
  const buy = act("buy", { needs: { bags, allowed: either({ bags: atMost(bags, 5) }, { guardian }) }, confirm: "{bags}, {allowed}?", do: () => {} });
  assert.match(systemOf({ buy }), /- buy: buy \(takes bags, and in some cases guardian\)\n/);
});

const bike = pick("the bike", { bikes: lookup("free bikes", { do: () => choices(["e-bike, $35", "city bike, $15"], (b) => b) }) });
const rentBike = act("rent a bike", { needs: { bike }, confirm: "Rent the {bike}?", do: () => {} });

test("what they said for a choice is kept until there is something to choose from", async () => {
  const stage = new Stage(agent({ role: "x", can: { rentBike } }), {
    script: [
      { say: "An e-bike, got it.", note: { want: ["rentBike"], facts: [{ fact: "bike", value: "electric", quote: "an e-bike" }] } },
      { note: { facts: [{ fact: "bike", value: "e-bike, $35", quote: "" }] } },
      { note: { facts: [{ fact: "bike", value: "e-bike, $35", quote: "an e-bike" }] } },
      { say: "" },
    ],
  });
  await stage.begin();
  await stage.says("I would like an e-bike");
  const [, second, third] = stage.model.requests.map((r) => r.prompt.situation);
  assert.match(second!, /Note bike \(the bike\) now\. Before the choices were known, they have said "an e bike" for it\. .* with "an e bike" as the quote\. Ask them only if/);
  assert.match(third!, /The quote for bike is missing\. Copy what they said for it\./);
  assert.match(stage.reply, /Rent the e-bike, \$35\?$/);
});

test("what they never said for a choice is not kept", async () => {
  const stage = new Stage(agent({ role: "x", can: { rentBike } }), {
    script: [
      { say: "Sure.", note: { want: ["rentBike"], facts: [{ fact: "bike", value: "e-bike", quote: "an e-bike" }] } },
      { say: "Which one?", note: { asked: ["bike"] } },
    ],
  });
  await stage.begin();
  await stage.says("I would like a bike");
  assert.doesNotMatch(stage.model.requests[1]!.prompt.situation, /before the choices were known/i);
  assert.match(stage.model.requests[1]!.prompt.situation, /Look at what they have said for it so far, and not taken back since\. If it fits only one of the choices, note that one now/);
});

test("when nothing is missing, the model leaves the question to the engine", async () => {
  const pack = act("pack", { needs: { bags }, confirm: "Pack {bags}?", do: () => {} });
  const stage = new Stage(agent({ role: "x", can: { pack, look: lookup("the weather", { do: () => "rain" }) } }), {
    script: [{ note: { want: ["look", "pack"], facts: [{ fact: "bags", value: "2", quote: "2" }] } }, { say: "It rains." }],
  });
  await stage.begin();
  await stage.says("How is the weather? And pack 2");
  assert.match(stage.model.requests[1]!.prompt.situation, /Nothing is missing any more\. Right behind your words, the engine reads it all back and asks for their yes\./);
});

test("a quote may only be left out where the model works something out", () => {
  assert.doesNotMatch(systemOf({ rentBike }), /work out yourself/);
  assert.match(systemOf({ search: lookup("an answer", { needs: { topic }, do: () => 1 }) }), /or "" for what you are to work out yourself/);
});

/** A shop whose list of bikes takes a while. `lists` says what it finds, one time after another. */
const rental = (stage: () => Stage, lists: readonly (readonly string[])[], secret = false): ReturnType<typeof agent> => {
  let asked = 0;
  const day = ask("which day");
  const bikes = lookup("free bikes", { needs: { day }, do: async () => {
    await stage().clock.sleep(1000);
    return choices(lists[Math.min(asked++, lists.length - 1)]!, (b) => b);
  } });
  const bike = pick("the bike", { bikes }, { secret });
  return agent({ role: "x", can: { rent: act("rent a bike", { needs: { bike }, confirm: secret ? "Rent it?" : "Rent the {bike}?", do: () => {} }) } });
};
const monday = { fact: "day", value: "Monday", quote: "Monday" };
const wish = (value: string, quote: string) => ({ fact: "bike", value, quote });
const hint = /Before the choices were known, they have said "([^"]*)" for it/;

test("of two things said for a choice, the later one counts", async () => {
  const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35", "city bike, $15"]]), {
    script: [
      { say: "Monday, got it.", note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } },
      { say: "The city bike then.", note: { facts: [wish("city bike", "the city bike")] } },
      { say: "" },
    ],
  });
  await stage.begin();
  await stage.says("On Monday, an e-bike");
  await stage.says("No, the city bike", 2000);
  assert.equal(hint.exec(stage.model.requests[2]!.prompt.situation)?.[1], "the city bike");
});

test("what they said for a choice ends with their next words, which may have taken it back", async () => {
  const situations = async (says: readonly string[], script: readonly Line[]): Promise<string[]> => {
    const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35", "city bike, $15"]]), { script: [...script, { say: "" }, { say: "" }] });
    await stage.begin();
    for (const words of says) await stage.says(words, 2000);
    assert.deepEqual(stage.state.hints, []);
    return stage.model.requests.map((r) => r.prompt.situation);
  };
  const first: Line = { say: "An e-bike. Which day?", note: { want: ["rent"], facts: [wish("e-bike", "an e-bike")], asked: ["day"] } };
  const day: Line = { say: "Monday, got it.", note: { want: ["rent"], facts: [monday] } };
  for (const [says, script] of [
    [["I'd like an e-bike", "No e-bike after all. On Monday. What do you have?"], [first, day]],
    [["I'd like an e-bike", "Oh, forget it", "Something for my mother then, on Monday"], [first, { say: "All right.", note: { drop: ["rent"] } }, day]],
    [["I'd like an e-bike", "Hm, no, the city bike", "Exactly, on Monday"], [first, { say: "The city bike, is that right?", note: { asked: ["bike"] } }, day]],
  ] as const) {
    const all = await situations(says, script);
    const last = all.findLast((s) => /You still need bike/.test(s))!;
    assert.match(last, /Look at what they have said for it so far, and not taken back since\. If it fits only one of the choices, note that one now/);
    for (const situation of all) assert.doesNotMatch(situation, hint);
  }
});

test("the model is never told to take old words that would be refused", async () => {
  const recalls = /and not taken back since/;
  const last = /If their last words for it fit only one of the choices, note that one, with those words as the quote/;
  // What does not last has to be said again.
  const day = ask("which day");
  const bikes = lookup("free bikes", { needs: { day }, do: () => choices(["e-bike, $35"], (b) => b) });
  const brief = pick("the bike", { bikes }, { lasts: 600_000 });
  const stage = new Stage(agent({ role: "x", can: { rent: act("rent a bike", { needs: { brief }, confirm: "Rent the {brief}?", do: () => {} }) } }), {
    script: [{ say: "Which day?", note: { want: ["rent"], facts: [{ ...wish("e-bike", "an e-bike"), fact: "brief" }], asked: ["day"] } }, { say: "Monday.", note: { facts: [monday] } }, { say: "Which bike?" }],
  });
  await stage.begin();
  await stage.says("An e-bike");
  await stage.says("On Monday");
  const { situation } = stage.model.requests.at(-1)!.prompt;
  assert.match(situation, /You still need brief \(the bike\)\./);
  assert.match(situation, last);
  assert.doesNotMatch(situation, recalls);
  // Neither does what belonged to something that has changed.
  const riders = ask("how many riders", { as: number });
  const fitting = pick("the bike", { bikes: lookup("free bikes", { do: () => choices(["e-bike, $35"], (b) => b) }) }, { needs: { riders } });
  const other = new Stage(agent({ role: "x", can: { rent: act("rent a bike", { needs: { fitting }, confirm: "Rent the {fitting}?", do: () => {} }) } }), {
    script: [
      { say: "One rider.", note: { want: ["rent"], facts: [{ fact: "riders", value: "1", quote: "one of us" }] } },
      { note: { facts: [{ ...wish("e-bike, $35", "an e-bike"), fact: "fitting" }] } },
      { say: "Two then.", note: { facts: [{ fact: "riders", value: "2", quote: "two" }] } }, { say: "Which bike for two?" },
    ],
  });
  await other.begin();
  await other.says("An e-bike, for one of us");
  await other.says("No, there are two");
  const changed = other.model.requests.at(-1)!.prompt.situation;
  assert.match(changed, /You still need fitting \(the bike\)\./);
  assert.match(changed, last);
  assert.doesNotMatch(changed, recalls);
  // Nor does what is out of date because of something else that was done.
  const fresh = pick("the bike", { bikes: lookup("free bikes", { do: () => choices(["e-bike, $35", "city bike, $15"], (b) => b) }) });
  const clear = act("start all over", { confirm: false, changes: [fresh], do: () => {} });
  const over = new Stage(agent({ role: "x", can: { clear, rent: act("rent a bike", { needs: { fresh }, confirm: "Rent the {fresh}?", do: () => {} }) } }), {
    script: [
      { note: { want: ["rent"] } }, { note: { facts: [{ ...wish("e-bike, $35", "an e-bike"), fact: "fresh" }] } },
      { say: "All right.", note: { want: ["clear"] } }, { say: "Which bike?" }, { say: "" },
    ],
  });
  await over.begin();
  await over.says("An e-bike");
  await over.says("Let me start all over");
  const cleared = over.model.requests.at(-1)!.prompt.situation;
  assert.match(cleared, last);
  assert.doesNotMatch(cleared, recalls);
  // Something has been done with a choice already, and those words may have been about that.
  const again: Stage = new Stage(rental(() => again, [["e-bike, $35", "city bike, $15"]]), {
    read: () => "yes",
    script: [
      { say: "Monday, got it.", note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } },
      { note: { facts: [wish("e-bike, $35", "an e-bike")] } }, { say: "" }, { say: "Anything else?" },
      { say: "For your son.", note: { want: ["rent"], facts: [{ ...monday, value: "Tuesday", quote: "Tuesday" }] } }, { say: "Which bike?" },
    ],
  });
  await again.begin();
  await again.says("On Monday, an e-bike", 2000);
  await again.says("Yes", 2000);
  assert.equal(again.state.deeds.length, 1);
  await again.says("One for my son, on Tuesday", 2000);
  const later = again.model.requests.at(-1)!.prompt.situation;
  assert.match(later, /You still need bike \(the bike\)\./);
  assert.match(later, last);
  assert.doesNotMatch(later, recalls);
  assert.doesNotMatch(later, hint);
});

test("what they have just said for a choice counts, whatever was done or has changed before", async () => {
  const last = /You still need \w+ \([^)]*\)\. If their last words for it fit only one of the choices, note that one, with those words as the quote, and do not ask\./;
  // The list is looked up again after the act, and with it goes the choice that came along with the yes.
  let left = ["cleaning", "check-up", "X-ray"];
  const visit = pick("which visit they mean", { visits: lookup("their visits", { do: () => choices(left, (v) => v) }) });
  const cancel = act("cancel a visit", { needs: { visit }, confirm: "Cancel the {visit}?", do: async ({ visit: gone }) => {
    await stage.clock.sleep(800);
    left = left.filter((v) => v !== gone);
  } });
  const means = (value: string): Line => ({ note: { want: ["cancel"], facts: [{ fact: "visit", value, quote: value }] } });
  const stage: Stage = new Stage(agent({ role: "x", can: { cancel } }), {
    read: () => "yes", script: [{ note: { want: ["cancel"] } }, means("cleaning"), means("check-up"), means("check-up"), { say: "" }],
  });
  await stage.begin();
  await stage.says("Cancel my cleaning", 100);
  await stage.says("Yes, and the check-up as well", 2000);
  assert.match(stage.model.requests[3]!.prompt.situation, last);
  assert.match(stage.reply, /Cancel the check-up\?$/);
  // The same after an act that used the choice only through a lookup, and for a choice that is secret and does not last.
  const offer = lookup("the offer", { needs: { visit }, do: () => "ten percent off" });
  const take = act("take the offer", { needs: { offer }, confirm: "Take {offer}?", do: () => void (left = ["check-up", "X-ray"]) });
  const second: Stage = new Stage(agent({ role: "x", can: { take } }), {
    read: () => "yes",
    script: [{ note: { want: ["take"] } }, { note: { facts: [{ fact: "visit", value: "X-ray", quote: "the X-ray" }] } }, { say: "" }, { say: "" }, { note: { want: ["take"] } }, { say: "Which one?" }],
  });
  left = ["cleaning", "X-ray"];
  await second.begin();
  await second.says("The offer for the X-ray");
  await second.says("Yes", 1000);
  assert.equal(second.state.deeds.length, 1);
  await second.says("And another one, please", 1000);
  assert.match(second.model.requests.at(-1)!.prompt.situation, last);
  const brief: Stage = new Stage(rental(() => brief, [["e-bike, $35"]], true), { script: [{ note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } }, { say: "" }] });
  await brief.begin();
  await brief.says("On Monday, an e-bike", 2000);
  assert.match(brief.model.requests.at(-1)!.prompt.situation, /Look at what they have said for it so far, and not taken back since/);
});

test("an answer that is prepared before they have finished takes nothing away", async () => {
  const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35", "city bike, $15"]]), {
    script: [{ say: "Monday, got it.", note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } }, { say: "Hm." }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says("On Monday, an e-bike", 300);
  stage.talk.maybe("With a");
  await stage.pass(100);
  assert.deepEqual(stage.state.hints.map((h) => h.quote), ["an e bike"]);
});

test("words that the model has declined to answer are not put to it again as a choice", async () => {
  const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35", "city bike, $15"]]), {
    script: [
      { say: "Monday.", note: { want: ["rent"], facts: [monday, wish("the awful one", "the awful one")] } },
      { decline: true }, { say: "Are you still there?" },
    ],
  });
  await stage.begin();
  await stage.says("On Monday, the awful one", 3000);
  // They have not said anything else, and the model is called because it is quiet.
  await stage.pass(9000);
  assert.equal(stage.model.requests.length, 3);
  assert.match(stage.model.requests[1]!.prompt.situation, hint);
  const { prompt } = stage.model.requests[2]!;
  assert.doesNotMatch(JSON.stringify(prompt), /awful/);
});

test("once they have chosen, what they said before that is forgotten", async () => {
  const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35"], ["city bike, $15"]]), {
    script: [
      { say: "Monday, got it.", note: { want: ["rent"], facts: [monday, wish("e-bike", "an e-bike")] } },
      { note: { facts: [wish("e-bike, $35", "an e-bike")] } },
      { say: "Tuesday, got it.", note: { facts: [{ fact: "day", value: "Tuesday", quote: "Tuesday" }] } },
      { say: "Only the city bike is left." },
    ],
  });
  await stage.begin();
  await stage.says("On Monday, an e-bike", 2000);
  assert.match(stage.reply, /Rent the e-bike, \$35\?$/);
  await stage.says("Tuesday, please", 2000);
  const { situation } = stage.model.requests.at(-1)!.prompt;
  assert.match(situation, /You still need bike/);
  assert.doesNotMatch(situation, hint);
});

test("something else that was noted too early is not taken for a choice", async () => {
  const helmet = ask("the size of the helmet", { needs: { bike } });
  const stage = new Stage(agent({ role: "x", can: { rent: act("rent a bike", { needs: { bike, helmet }, confirm: "{bike}, {helmet}?", do: () => {} }) } }), {
    script: [
      { say: "Large, got it.", note: { want: ["rent"], facts: [{ fact: "helmet", value: "large", quote: "large" }] } },
      { say: "", note: { facts: [{ fact: "bike", value: "e-bike, $35", quote: "e-bike" }] } },
      { say: "" },
    ],
  });
  await stage.begin();
  await stage.says("The e-bike, and a large helmet");
  const { situation } = stage.model.requests[2]!.prompt;
  assert.match(situation, /You still need helmet \(the size of the helmet\)\.\n/);
  assert.doesNotMatch(situation, hint);
});

test("only a choice is kept like that, and never a secret one", async () => {
  const seen = async (secret: boolean, fact: string): Promise<string> => {
    const stage: Stage = new Stage(rental(() => stage, [["e-bike, $35"]], secret), {
      script: [{ say: "Monday, got it.", note: { want: ["rent"], facts: [monday, { ...wish("e-bike", "an e-bike"), fact }] } }, { say: "" }],
    });
    await stage.begin();
    await stage.says("On Monday, an e-bike", 2000);
    return stage.model.requests.at(-1)!.prompt.situation;
  };
  assert.match(await seen(false, "bike"), hint);
  assert.doesNotMatch(await seen(true, "bike"), hint);
});
