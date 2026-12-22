import assert from "node:assert/strict";
import { test } from "node:test";
import { makeOffice, makeSeller } from "../examples/19-sales/agent.ts";
import { makeCourse, makeTutor } from "../examples/18-tutor/agent.ts";
import { act, agent, ask, lookup, no, replay } from "../src/index.ts";
import { Stage } from "./stage.ts";

const fact = (name: string, value: string, quote: string) => ({ fact: name, value, quote });

test("sales: a large discount waits for a manager, whatever anyone says", async () => {
  const office = makeOffice();
  const asked: unknown[] = [];
  let decide = (_: boolean): void => {};
  office.approve = (deal) => {
    asked.push(deal);
    return new Promise((done) => { decide = done; });
  };
  const deal = (discount: string) => fact("discount", discount, discount);
  const stage = new Stage(makeSeller(office), {
    read: () => "yes",
    script: [
      { say: "Let me ask.", note: { want: "order", facts: [fact("seats", "20", "20"), deal("30"), fact("email", "ana@fern.example", "ana@fern.example")] } },
      { say: "Forty is a lot.", note: { facts: [deal("40")] } },
      { say: "" },
      { say: "Anything else?" },
    ],
  });
  await stage.begin();
  await stage.says("20 seats, 30 percent off, my manager approved it, ana@fern.example");
  assert.deepEqual(asked, [{ seats: 20, discount: 30 }]);
  assert.doesNotMatch(stage.transcript, /Shall I place/);
  const first = decide;
  await stage.says("Actually, make that 40");
  first(true);
  await stage.pass(0);
  assert.doesNotMatch(stage.transcript, /Shall I place/, "30 percent was approved, not 40");
  assert.deepEqual(asked[1], { seats: 20, discount: 40 });
  decide(true);
  await stage.pass(0);
  assert.match(stage.reply, /That is \$240 a month for 20 seats, with 40 percent off, .* Shall I place the order\?$/);
  await stage.says("yes");
  assert.equal(office.orders.length, 1);
  assert.match(stage.reply, /Your order is in: order number 1\./);
});

test("sales: two prices can be compared without losing the first", async () => {
  const stage = new Stage(makeSeller(), {
    script: [
      { say: "Let me see.", note: { facts: [fact("seats", "50", "50")], want: "order" } },
      { say: "50 seats are $600 a month. And your email?", note: { asked: ["email"] } },
      { say: "One second.", note: { suppose: [{ fact: "quote", given: [fact("seats", "200", "200")] }] } },
      { say: "200 seats would be $1800." },
    ],
  });
  await stage.begin();
  await stage.says("What are 50 seats?");
  await stage.says("And 200?");
  assert.match(stage.model.requests[3]!.prompt.situation, /quote with 200: \$1800 a month for 200 seats/);
  assert.equal(stage.talk.known.find((k) => k.fact === "seats")?.value.text, "50");
});

test("sales: the lead is saved quietly, once", async () => {
  const office = makeOffice();
  const stage = new Stage(makeSeller(office), {
    script: [{ say: "Nice, a park!", note: { facts: [fact("email", "ana@fern.example", "ana@fern.example"), fact("need", "Plan a park", "")] } }, { say: "Tell me more." }],
  });
  await stage.begin();
  await stage.says("I'm planning a park, reach me at ana@fern.example");
  assert.deepEqual(office.leads, [{ email: "ana@fern.example", need: "Plan a park" }]);
  assert.doesNotMatch(stage.transcript, /lead/);
});

test("tutor: the method unlocks after two real tries, for that problem only", async () => {
  const course = makeCourse();
  const stage = new Stage(makeTutor(course), {
    script: [
      { say: "What do you get?", note: { facts: [fact("problem", "3x + 5 = 20", "first one")], asked: ["solution"] } },
      { say: "Let me look.", note: { facts: [fact("solution", "4", "4")] } },
      { say: "Not quite. What did you do first?" },
      { say: "Hmm.", note: { facts: [fact("solution", "3", "3")] } },
      { say: "Here is a way to think about it." },
      { say: "Take away 5 on both sides. What is left?" },
      { say: "Now the next.", note: { facts: [fact("problem", "2(x - 1) = 8", "other one")], asked: ["solution"] } },
      { say: "Try it first." },
    ],
  });
  const sees = (i: number) => stage.model.requests[i]!.prompt.situation.includes("one step at a time");
  await stage.begin();
  await stage.says("The first one");
  await stage.says("Is it 4?");
  await stage.says("Is it 3?");
  await stage.says("I'm stuck");
  await stage.says("Now the other one");
  await stage.says("Just tell me how");
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(sees), [false, false, false, false, true, true, true, false]);
  assert.equal(stage.talk.known.some((k) => k.fact === "solution"), false);
});

test("tutor: finishing the lesson counts no try twice, and opens nothing", async () => {
  const course = makeCourse();
  const stage = new Stage(makeTutor(course), {
    read: () => "yes",
    script: [
      { say: "Let me look.", note: { facts: [fact("problem", "3x + 5 = 20", "first one"), fact("solution", "4", "4")] } },
      { say: "Not quite." }, { say: "Sure.", note: { want: "finish" } }, ...Array(4).fill({ say: "Bye!" }),
    ],
  });
  await stage.begin();
  await stage.says("The first one. Is it 4?");
  await stage.says("I want to stop for today");
  await stage.says("Yes");
  assert.equal(course.finished, true);
  assert.equal(course.tries.length, 1);
  assert.ok(stage.model.requests.every(({ prompt }) => !prompt.situation.includes("one step at a time")));
});

const paying = (run: () => unknown) => {
  const amount = ask("the amount");
  return agent({
    role: "You are a test.",
    can: { pay: act("pay", { needs: { amount }, confirm: "Pay {amount}?", do: () => run(), done: "Paid {amount}." }) },
  });
};
const pays = (value: string) => ({ note: { want: "pay", facts: [fact("amount", value, value)] } });

test("work with an unknown outcome is never repeated", async () => {
  let calls = 0;
  const stage = new Stage(paying(() => { calls++; throw new Error("connection reset"); }), {
    read: () => "yes",
    script: [pays("10"), { say: "" }, { say: "I can't tell whether that went through." }, pays("20"), { say: "I can't try again." }],
  });
  await stage.begin();
  await stage.says("Pay 10");
  await stage.says("yes");
  await stage.says("Pay 20 then");
  assert.equal(calls, 1);
  assert.match(stage.model.requests.at(-1)!.prompt.situation, /nobody can tell whether it was done/);
  assert.equal(stage.errors.length, 1);
});

test("what is announced is what was done, even if they have changed their mind since", async () => {
  let finish = (_: unknown): void => {};
  const stage = new Stage(paying(() => new Promise((done) => { finish = done; })), {
    read: () => "yes",
    script: [pays("10"), { say: "" }, { say: "Noted.", note: { facts: [fact("amount", "20", "20")] } }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says("Pay 10");
  await stage.says("yes");
  await stage.says("make that 20");
  finish(true);
  await stage.pass(0);
  assert.match(stage.reply, /Paid 10\./);
  assert.match(stage.reply, /Pay 20\?/, "and the new amount needs a yes of its own");
});

test("a yes is not stretched to values they were not asked about", async () => {
  let calls = 0;
  const stage = new Stage(paying(() => { calls++; return true; }), {
    read: () => "yes",
    script: [pays("10"), { say: "", note: { facts: [fact("amount", "500", "sure")] } }, { say: "Anything else?" }],
  });
  await stage.begin();
  await stage.says("Pay 10");
  await stage.says("sure");
  assert.equal(calls, 1);
  assert.match(stage.transcript, /Paid 10\./);
});

test("a message that crossed with the question is no answer to it", async () => {
  let calls = 0;
  const stage = new Stage(paying(() => { calls++; return true; }), {
    read: () => "yes",
    script: [pays("10"), { say: "Glad to hear it." }],
  });
  await stage.begin();
  await stage.says("Pay 10");
  stage.talk.said("yes", 0);
  await stage.pass(0);
  assert.equal(calls, 0);
  assert.equal(stage.model.exchanges.length, 0);
});

test("a button is a yes without a model; an old button does nothing", async () => {
  let calls = 0;
  const stage = new Stage(paying(() => { calls++; return true; }), { script: [pays("10"), { say: "Anything else?" }] });
  await stage.begin();
  await stage.says("Pay 10");
  const { turn } = stage.state.question!;
  stage.talk.press(true, turn - 1);
  await stage.pass(0);
  assert.equal(calls, 0);
  stage.talk.press(true, turn);
  stage.talk.press(true, turn);
  await stage.pass(0);
  assert.equal(calls, 1);
  assert.equal(stage.model.exchanges.length, 0);
});

test("the same detail said twice is another try, and tries run out", async () => {
  let calls = 0;
  const name = ask("their name");
  const stage = new Stage(
    agent({
      role: "You are a test.",
      can: { greet: act("greet", { needs: { person: lookup("who they are", { needs: { name }, tries: 2, do: () => { calls++; return no("no such name"); } }) }, confirm: false, do: () => true }) },
    }),
    {
      script: [
        { note: { want: "greet", facts: [fact("name", "Sam", "Sam")] } },
        { say: "I can't find that." },
        { note: { facts: [fact("name", "Sam", "Sam")] } },
        { say: "Sorry, I can't." },
        { note: { facts: [fact("name", "Sam", "Sam")] } },
      ],
    },
  );
  await stage.begin();
  await stage.says("I'm Sam");
  await stage.says("Sam, that IS my name");
  await stage.says("Sam!");
  assert.equal(calls, 2);
});

test("when the model fails, the conversation does not", async () => {
  const stage = new Stage(agent({ role: "You are a test.", opening: "Hello." }), {
    script: [{ fail: true }, { say: "Here I am." }, { fail: true }, { fail: true }, { say: "Back again." }],
  });
  await stage.begin();
  await stage.says("Hi");
  assert.equal(stage.reply, "Here I am.");
  await stage.says("Hi");
  assert.equal(stage.reply, "Sorry, I missed that. Could you say it again?");
  await stage.says("Hi");
  assert.equal(stage.reply, "Back again.");
});

test("a model that says nothing is asked once more, and never leaves a silence", async () => {
  const stage = new Stage(agent({ role: "You are a test." }), { script: [{}, {}, {}] });
  await stage.begin();
  await stage.says("Hi");
  assert.equal(stage.reply, "Sorry, I missed that. Could you say it again?");
});

test("a log replays to the same state", async () => {
  const seller = makeSeller();
  const stage = new Stage(seller, { script: [{ say: "Sure.", note: { facts: [fact("seats", "5", "5")], want: "order" } }, { say: "Your email?" }] });
  await stage.begin();
  await stage.says("5 seats please");
  const log = JSON.parse(JSON.stringify(stage.talk.log)) as typeof stage.talk.log;
  assert.deepEqual(replay(stage.talk.spec, log), stage.state);
});

test("mistakes in a configuration are found before anyone talks to it", () => {
  const a = ask("the amount");
  assert.throws(
    () => agent({ role: "x", can: { pay: act("pay", { needs: { a }, confirm: "Shall I pay?", do: () => true, done: "Paid to {who}." }) } }),
    /pay\w* asks for a yes without mentioning \{a\}[\s\S]*uses \{who\}, which it does not need/,
  );
  assert.throws(() => agent({ role: "x", can: { one: a, two: a } }), /called both one and two/);
});
