import assert from "node:assert/strict";
import { test } from "node:test";
import { makeClinic, makeReceptionist } from "../examples/13-support/agent.ts";
import { act, agent, ask, lookup, say } from "../src/index.ts";
import { Stage } from "./stage.ts";

const speed = 50; // Milliseconds per character: about how fast people talk.

const simple = (more: object = {}) =>
  agent({ role: "You are a test.", opening: "Hello.", knows: { hours: "Nine to five." }, ...more });

test("a prepared answer is spoken the moment the person has really finished", async () => {
  const stage = new Stage(simple(), { speed, script: [{ say: "Nine to five.", after: 500 }] });
  await stage.begin();
  await stage.pass(2000);
  stage.talk.speaking();
  await stage.pass(1000);
  stage.talk.maybe("when are you open");
  await stage.pass(600);
  assert.equal(stage.heard.length, 1, "nothing is said while it is not certain that they have finished");
  stage.talk.said("When are you open?");
  await stage.pass(0);
  assert.equal(stage.heard.length, 2);
  assert.equal(stage.heard[1]!.at, 3600, "no waiting: the words were there already");
  assert.equal(stage.model.requests.length, 1);
});

test("a wrong guess is thrown away with everything it noted", async () => {
  const stage = new Stage(makeReceptionist(), {
    speed,
    script: [
      { say: "Which visit?", note: { want: "reschedule" }, after: 100 },
      { say: "We're open until five.", after: 100 },
    ],
  });
  await stage.begin();
  await stage.pass(5000);
  stage.talk.speaking();
  stage.talk.maybe("I want to move my");
  await stage.pass(300);
  stage.talk.said("I want to move my car, how long are you open?");
  await stage.pass(300);
  assert.doesNotMatch(stage.transcript, /Which visit/);
  assert.deepEqual(stage.state.wants, []);
  assert.match(stage.transcript, /open until five/);
});

test("a silence is broken in time, with a true sentence", async () => {
  const stage = new Stage(simple(), { speed, script: [{ say: "Nine to five.", after: 3000 }] });
  await stage.begin();
  await stage.pass(2000);
  stage.talk.speaking();
  stage.talk.said("When are you open?");
  await stage.pass(5000);
  const after = stage.heard.slice(1).map((h) => [h.at - 2000, h.text]);
  assert.deepEqual(after, [[800, "One moment."], [3000, "Nine to five."]]);
});

test("while a slow lookup runs, the person hears what we are waiting for", async () => {
  const name = ask("their name");
  const stage: Stage = new Stage(
    agent({
      role: "You are a test.",
      can: {
        find: act("find it", {
          needs: { record: lookup("the record", { needs: { name }, wait: "Let me find your record.", do: async () => { await stage.clock.sleep(2500); return "found"; } }) },
          confirm: false,
          do: () => true,
          done: "Found it.",
        }),
      },
    }),
    { speed, script: [{ note: { want: "find", facts: [{ fact: "name", value: "Sam", quote: "Sam" }] }, after: 400 }, { say: "Anything else?" }] },
  );
  await stage.begin();
  stage.talk.said("Find Sam");
  await stage.pass(9000);
  assert.deepEqual(
    stage.heard.map((h) => [h.at, h.text]),
    [[800, "Let me find your record."], [2900, "Found it."], [2900, "Anything else?"]],
  );
});

test("when interrupted it stops, and remembers only what was heard", async () => {
  const stage = new Stage(simple(), {
    speed,
    script: [{ say: "We are open from nine to five on weekdays and closed on Sundays." }, { say: "Yes, on Saturdays too." }],
  });
  await stage.begin();
  await stage.pass(1000);
  stage.talk.said("When are you open?");
  await stage.pass(1000);
  stage.talk.speaking();
  await stage.pass(500);
  stage.talk.said("And Saturdays?");
  await stage.pass(100);
  const { messages } = stage.model.requests[1]!.prompt;
  assert.deepEqual(messages.map((m) => m.text), ["Hello.", "When are you open?", "We are open from nin … [interrupted]", "And Saturdays?"]);
});

test("a yes over the last words counts, a yes before the values does not", async () => {
  const done: string[] = [];
  const make = () => {
    const amount = ask("the amount");
    return agent({
      role: "You are a test.",
      can: { pay: act("pay", { needs: { amount }, confirm: "I'll pay {amount} now. Is that all right with you?", do: ({ amount }) => { done.push(amount); return true; }, done: "Paid." }) },
    });
  };
  const script = [{ note: { want: "pay", facts: [{ fact: "amount", value: "ten dollars", quote: "ten dollars" }] } }, { say: "" }, { say: "" }];
  const early = new Stage(make(), { speed, script, read: () => "yes" });
  await early.begin();
  early.talk.said("Pay ten dollars");
  await early.pass(300);
  early.talk.speaking();
  early.talk.said("yes");
  await early.pass(100);
  assert.deepEqual(done, [], "they had not heard the amount");
  assert.equal(early.model.exchanges.length, 0);

  const late = new Stage(make(), { speed, script, read: () => "yes" });
  await late.begin();
  late.talk.said("Pay ten dollars");
  await late.pass(1500);
  late.talk.speaking();
  late.talk.said("yes");
  await late.pass(100);
  assert.deepEqual(done, ["ten dollars"]);
});

test("a legal notice that was cut short is said again, in full", async () => {
  const stage = new Stage(
    simple({ opening: undefined, always: { notice: say("This call is recorded for quality.") } }),
    { speed, script: [{ say: "Hello!" }] },
  );
  await stage.begin();
  await stage.pass(500);
  stage.talk.speaking();
  stage.talk.said("Hi");
  await stage.pass(3000);
  assert.equal(stage.heard.filter((h) => /recorded/.test(h.text)).length, 2);
  assert.ok(stage.talk.known.some((k) => k.fact === "notice"));
});

test("silence is met with a check-in, then a goodbye, all in the model's words", async () => {
  const stage = new Stage(simple(), {
    speed,
    script: [{ say: "Still there?" }, { say: "I'm here if you need me." }, { say: "I'll let you go. Bye!" }],
  });
  await stage.begin();
  await stage.pass(60_000);
  assert.deepEqual(stage.heard.map((h) => h.text), ["Hello.", "Still there?", "I'm here if you need me.", "I'll let you go.", "Bye!", "[the end]"]);
  assert.match(stage.model.requests[2]!.prompt.situation, /Say goodbye/);
});

test("it never talks while the person does", async () => {
  const clinic = makeClinic();
  const stage = new Stage(makeReceptionist(clinic), {
    speed,
    script: [
      { say: "Let me check.", note: { want: "reschedule", facts: [{ fact: "phone", value: "555 0100", quote: "555 0100" }, { fact: "birthday", value: "1990-03-04", quote: "4 March" }] } },
      { say: "Which day?", note: { asked: ["day"] } },
    ],
  });
  await stage.begin();
  await stage.pass(5000);
  stage.talk.speaking();
  stage.talk.said("Move my visit, 555 0100, 4 March");
  stage.talk.speaking();
  const before = stage.heard.length;
  await stage.pass(20_000);
  assert.equal(stage.heard.length, before);
});

test("whoever has to wait again hears other words", async () => {
  const slow = (say: string) => ({ after: 2000, say });
  const stage = new Stage(agent({ role: "x", can: {} }), { script: [slow("Yes."), slow("No."), slow("Maybe."), slow("Never.")] });
  await stage.begin();
  for (const text of ["One?", "Two?", "Three?", "Four?"]) await stage.says(text, 3000);
  const waited = stage.heard.filter((h) => h.who === "penny" && h.text.length > 6).map((h) => h.text);
  assert.deepEqual(waited, ["One moment.", "Let me see.", "Just a second.", "One moment."]);
});
