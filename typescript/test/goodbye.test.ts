import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, choices, given, lookup, pick, say, voicePace } from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage, type StageOptions } from "./stage.ts";

/* When they leave. Nobody is hung up on before they have heard the question that is still to come, and nobody is kept. */

const fact = (name: string, value: string, quote = value) => ({ fact: name, value, quote });
const quiet = Array.from({ length: 9 }, (): Line => ({ say: "" }));
const goodbye: Line = { say: "Goodbye!", note: { bye: true } };

const amount = ask("the amount");
const play = async (can: Parameters<typeof agent>[0]["can"] & {}, script: Line[], more: StageOptions = {}) =>
  new Stage(agent({ role: "x", can }), { read: ({ reply }) => (/^yes/i.test(reply) ? "yes" : "other"), script: [...script, ...quiet], ...more }).begin();
const pay = (needs = {}) => act("pay", { needs: { amount, ...needs }, confirm: "Pay {amount}?", do: () => {}, done: "Paid." });
const all: Line = { say: "500. Goodbye!", note: { want: "pay", facts: [fact("amount", "500")], bye: true } };

test("they still hear the question if something has to be looked up or said before it", async () => {
  const balance = lookup("the balance", { do: () => 900 });
  const notice = say("Payments are final.");
  for (const [needs, before] of [[{}, ""], [{ balance }, ""], [{ notice }, "Payments are final. "]] as const) {
    const stage = await play({ pay: pay(needs) }, [all]);
    await stage.says("Pay 500, thanks, bye", 3000);
    assert.equal(stage.reply, `500. Goodbye! ${before}Pay 500?`);
    assert.equal(stage.state.over, false);
    await stage.says("Yes", 3000);
    assert.match(stage.reply, /^Paid\./);
  }
});

test("they still hear the question if they say goodbye while it is being looked up", async () => {
  let found = (_: number): void => {};
  const balance = lookup("the balance", { do: () => new Promise<number>((done) => (found = done)) });
  const stage = await play({ pay: pay({ balance }) }, [{ say: "One moment.", note: { want: "pay", facts: [fact("amount", "500")] } }, goodbye]);
  await stage.says("Pay 500", 1000);
  await stage.says("Great, thanks, bye", 1000);
  assert.equal(stage.state.over, false);
  found(900);
  await stage.pass(1000);
  assert.match(stage.reply, /Pay 500\?$/);
});

test("they can leave while something that is ready lies under something that is not", async () => {
  const taxi = act("a taxi", { needs: { address: ask("the address") }, confirm: "To {address}?", do: () => {} });
  const stage = await play({ pay: pay(), taxi }, [
    { say: "Where to?", note: { want: ["taxi", "pay"], facts: [fact("amount", "500")], asked: ["address"] } },
    goodbye, { note: { bye: true } },
  ]);
  await stage.says("Pay 500, and get me a taxi", 1000);
  await stage.says("Oh, I have to run, bye", 3000);
  // It was asked once whether they mean it.
  assert.match(stage.model.requests[2]!.prompt.situation, /You note bye, but they still want something/);
  assert.equal(stage.reply, "Goodbye!");
  assert.equal(stage.state.over, true);
});

test("they can leave if what they want cannot be had, whatever else would be needed for it", async () => {
  const label = act("print a label", { confirm: "Shall I print a label?", do: () => {} });
  const allowed = given<boolean>("whether it can still be returned");
  const refund = act("a refund", { needs: { allowed, label }, confirm: "Send it back?", do: () => {} });
  const stage = await play({ refund }, [{ say: "Let me see.", note: { want: "refund" } }, { say: "That is no longer possible." }, goodbye, { note: { bye: true } }], { given: { allowed: false } });
  await stage.says("A refund, please", 1000);
  await stage.says("Too bad. Bye", 3000);
  assert.equal(stage.state.over, true);
});

test("whoever says goodbye over the question is not asked it again and again", async () => {
  const stage = await play({ pay: pay() }, [{ note: { want: "pay", facts: [fact("amount", "500")] } }, goodbye, { note: { bye: true } }], { speed: 50 });
  await stage.says("Pay 500", 200);
  stage.talk.speaking();
  await stage.says("Never mind, bye", 3000);
  assert.equal(stage.reply, "Goodbye!");
  assert.equal(stage.state.over, true);
});

test("that they are leaving is not forgotten if a call is lost, or if there is a noise", async () => {
  for (const trouble of ["failure", "noise"] as const) {
    const stage = await play({ pay: pay() }, [
      { note: { want: "pay", facts: [fact("amount", "500")] } }, goodbye,
      trouble === "failure" ? { fail: true } : { after: 500, note: { bye: true } },
      { note: { bye: true } },
    ]);
    await stage.says("Pay 500", 1000);
    await stage.says("No, I have to go, bye", 200);
    if (trouble === "noise") {
      stage.talk.speaking();
      stage.talk.said("");
    }
    await stage.pass(3000);
    assert.ok(!stage.reply.includes("Pay 500?"), trouble);
    assert.equal(stage.state.over, true, trouble);
  }
});

test("if something is missing that only the application can supply, or a value will not do, the model is asked once", async () => {
  const form = given<string>("the signed form");
  const stage = await play({ pay: pay({ form }) }, [
    { say: "Please sign the form.", note: { want: "pay", facts: [fact("amount", "500")] } }, { say: "" }, goodbye, { say: "", note: { bye: true } },
  ]);
  await stage.says("Pay 500", 1000);
  await stage.says("I'll do that at home, bye", 3000);
  assert.equal(stage.state.over, true);
  assert.ok(stage.model.requests.some(({ prompt }) => /You note bye/.test(prompt.situation)));
});

/* Two questions in one breath get one answer. */

test("no yes is asked for right behind a question of the model for something else", async () => {
  const bikes = lookup("the bikes", { do: () => choices(["city bike", "e-bike"], (b) => b) });
  const bike = pick("the bike", { bikes });
  const deposit = act("the deposit", { needs: { bike }, confirm: "There is a deposit for the {bike}. All right?", changes: [], do: () => {} });
  const rent = act("rent a bike", { needs: { deposit, bike, day: ask("the day") }, confirm: "The {bike} on {day}?", do: () => {} });
  for (const pace of [{}, voicePace]) {
    const stage = await new Stage(agent({ role: "x", can: { rent }, pace }), {
      read: ({ reply }) => (/^yes/i.test(reply) ? "yes" : "other"),
      script: [
        { say: "Which one?", note: { want: "rent", asked: ["bike"] } },
        { say: "", note: { asked: ["bike"] } },
        { say: "Which day?", note: { facts: [fact("bike", "city bike", "city")], asked: ["day"] } },
        { say: "Friday, got it.", note: { facts: [fact("day", "Friday")] } }, ...quiet,
      ],
    }).begin();
    await stage.says("A bike", 1000);
    await stage.says("The city one", 1000);
    assert.equal(stage.reply, "Which day?");
    await stage.says("Friday", 1000);
    assert.equal(stage.reply, "Friday, got it. There is a deposit for the city bike. All right?");
    await stage.says("Yes", 1000);
    assert.match(stage.reply, /The city bike on Friday\?$/);
  }
});

test("a choice may be noted in short, if that fits only one", async () => {
  const bikes = lookup("the bikes", { do: () => choices(["city bike, $15 a day", "e-bike, $35 a day", "e-bike with a trailer, $50 a day", "tandem, $15 an hour"], (b) => b) });
  const rent = act("rent a bike", { needs: { bike: pick("the bike", { bikes }) }, confirm: "The {bike}?", do: () => {} });
  for (const [value, question] of [
    ["city bike", "The city bike, $15 a day?"], ["City Bike", "The city bike, $15 a day?"], ["e-bike, $35 a day", "The e-bike, $35 a day?"],
    ["with a trailer", "The e-bike with a trailer, $50 a day?"], ["e-bike", ""], ["ike", ""], ["tan", ""], ["15", ""], ["", ""], ["rowing boat", ""],
  ] as const) {
    const stage = await play({ rent }, [
      { say: "Which one?", note: { want: "rent" } }, { say: "" }, { say: "", note: { facts: [fact("bike", value, "that one")] } }, { say: "Which one, please?" },
    ]);
    await stage.says("A bike", 1000);
    await stage.says("I take that one");
    assert.equal(stage.reply, question === "" ? "Which one, please?" : question, value);
    if (question === "" && value !== "") assert.match(stage.model.requests[3]!.prompt.situation, /is not one of the choices for bike\. Copy one as it is listed\./);
  }
});
