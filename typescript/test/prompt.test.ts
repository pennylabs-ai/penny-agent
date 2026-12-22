import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, atMost, either, infer, lookup, no, number, pick, choices } from "../src/index.ts";
import * as core from "../src/core.ts";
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
  assert.match(second!, /You still need bike \(the bike\)\. They have said "an e bike" for it before the choices were known\..* with "an e bike" as the quote, and do not ask\./);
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
  assert.doesNotMatch(stage.model.requests[1]!.prompt.situation, /before the choices were known/);
  assert.match(stage.model.requests[1]!.prompt.situation, /If something that they have said fits only one of the choices/);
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
const hint = /They have said "([^"]*)" for it before the choices were known/;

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
  assert.match(situation, /You still need helmet \(the size of the helmet\)\./);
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
