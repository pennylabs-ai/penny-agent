import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, chatPace, Conversation, delays, lookup, ScriptedModel, Voice, voicePace } from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { FakeClock, Stage } from "./stage.ts";

/* Silence, interruptions, noise and things that go wrong at the worst moment. */

const speed = 50;
const fact = (name: string, value: string, quote = value) => ({ fact: name, value, quote });
const simple = (more: object = {}) => agent({ role: "You are a test.", opening: "Hello.", ...more });
const line = (h: { at: number; text: string }) => [h.at, h.text];

test("someone who talks over the greeting gets an answer, not the greeting again", async () => {
  const stage = new Stage(simple({ opening: "Hi, this is Penny, the assistant at Elm Dental. How can I help?" }), { speed, script: [{ say: "Sure." }] });
  await stage.begin();
  await stage.pass(1500);
  stage.talk.speaking();
  await stage.pass(500);
  stage.talk.said("Hi, I need to move my cleaning");
  await stage.pass(5000);
  assert.deepEqual(stage.heard.map((h) => h.text), ["Hi, this is Penny, the assistant at Elm Dental. How can I help?", "Sure."]);
});

test("a cough does not lose the answer it interrupted", async () => {
  const stage = new Stage(simple(), { speed, script: [{ say: "We are open from nine to five on weekdays." }, { say: "So, nine to five on weekdays." }] });
  await stage.begin();
  await stage.pass(1000);
  stage.talk.said("When are you open?");
  await stage.pass(1000);
  stage.talk.speaking();
  await stage.pass(200);
  stage.talk.said("");
  await stage.pass(100);
  assert.match(stage.model.requests[1]!.prompt.situation, /A noise interrupted you/);
  assert.equal(stage.heard.at(-1)!.text, "So, nine to five on weekdays.");
});

test("a cough while the answer is on its way does not hold it up", async () => {
  const stage = new Stage(simple(), { speed, script: [{ say: "Nine to five.", after: 1000 }, { say: "Nine.", after: 300 }, { say: "Nine to five.", after: 300 }] });
  await stage.begin();
  await stage.pass(1000);
  stage.talk.said("When are you open?");
  await stage.pass(200);
  stage.talk.speaking();
  stage.talk.maybe("mm");
  await stage.pass(100);
  stage.talk.said("");
  await stage.pass(2000);
  assert.deepEqual(stage.heard.slice(1).map(line), [[1600, "Nine to five."]]);
});

test("an answer that is ready before the mouth has stopped is not thrown away with the old one", async () => {
  const stage = new Stage(simple(), { speed, lag: 100, script: [{ say: "One two three four five six seven." }, { say: "We close at five." }] });
  await stage.begin();
  await stage.pass(1000);
  stage.talk.said("Count to a hundred");
  await stage.pass(400);
  stage.talk.speaking();
  stage.talk.maybe("when do you close");
  stage.talk.said("When do you close?");
  await stage.pass(2000);
  assert.deepEqual(stage.state.talk.map((t) => [t.text, t.hearing]).slice(-2), [["When do you close?", "heard"], ["We close at five.", "heard"]]);
});

test("the news that work is done gets through, even if they start to talk before it is said", async () => {
  const amount = ask("the amount");
  const pay = act("pay", { needs: { amount }, confirm: "Pay {amount}?", wait: "Paying that right now, please stay on the line.", do: async () => { await stage.clock.sleep(200); }, done: "Paid {amount}." });
  const stage: Stage = new Stage(agent({ role: "x", can: { pay } }), {
    speed,
    read: () => "yes",
    script: [{ note: { want: "pay", facts: [fact("amount", "10")] } }, { say: "" }, { say: "I will." }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  stage.talk.said("Pay 10");
  await stage.pass(1000);
  stage.talk.said("yes");
  await stage.pass(500);
  stage.talk.speaking();
  await stage.pass(100);
  stage.talk.said("and remind me on friday");
  await stage.pass(3000);
  const heard = stage.state.talk.filter((t) => t.hearing === "heard").map((t) => t.text);
  assert.equal(heard.filter((t) => t === "Paid 10.").length, 1);
});

test("work in the background neither holds up an answer nor breaks a silence", async () => {
  const name = ask("their name");
  const seats = ask("how many seats");
  const save = act("save the lead", { needs: { name }, confirm: false, do: async () => { await stage.clock.sleep(4000); } });
  const price = lookup("the price", { needs: { seats }, do: async ({ seats }) => { await stage.clock.sleep(300); return `$${seats}0`; } });
  const stage: Stage = new Stage(simple({ can: { price }, always: { save } }), {
    speed,
    script: [{ say: "Let me see.", note: { want: "price", facts: [fact("name", "Ana"), fact("seats", "6")] } }, { say: "It is sixty dollars." }],
  });
  await stage.begin();
  await stage.pass(1000);
  stage.talk.said("I'm Ana, what do 6 seats cost?");
  await stage.pass(8000);
  assert.deepEqual(stage.heard.slice(1).map(line), [[1000, "Let me see."], [1300, "It is sixty dollars."]]);
  assert.deepEqual(stage.state.deeds.map((d) => d.fact), ["save"]);
});

test("a model that gets stuck after its first sentence is covered for", async () => {
  const model = {
    async *reply(_: unknown, signal: AbortSignal) {
      yield { kind: "text" as const, text: "Let me think. " };
      yield { kind: "text" as const, text: "W" };
      await new Promise((_, stop) => signal.addEventListener("abort", stop));
    },
    read: async () => "other" as const,
  };
  const clock = new FakeClock();
  const spoken: [number, string][] = [];
  const voice = new Voice({ speak: async (text) => { spoken.push([clock.now() - 1_000_000, text.trim()]); await clock.sleep(text.length * speed); return text; } });
  const talk = voice.attach(new Conversation(agent({ role: "x" }), { model, output: voice, clock, onError: () => {} }));
  talk.begin();
  talk.said("How far is the moon?");
  await clock.pass(12_000);
  assert.deepEqual(spoken, [[0, "Let me think."], [6700, "One moment."]]);
});

test("the last sentence does not wait for the note that follows it", async () => {
  const clock = new FakeClock();
  const spoken: [number, string][] = [];
  const voice = new Voice({ speak: async (text) => { spoken.push([clock.now() - 1_000_000, text]); return text; } });
  const model = {
    async *reply() {
      yield { kind: "text" as const, text: "We open at nine." };
      yield { kind: "spoken" as const };
      await clock.sleep(700);
      yield { kind: "note" as const, input: {} };
    },
    read: async () => "other" as const,
  };
  const talk = voice.attach(new Conversation(agent({ role: "x" }), { model, output: voice, clock }));
  talk.begin();
  talk.said("When do you open?");
  await clock.pass(1000);
  assert.deepEqual(spoken, [[0, "We open at nine."]]);
});

test("a line that stays silent is hung up, whatever the model notes", async () => {
  const stage = new Stage(simple(), { speed, script: Array.from({ length: 20 }, (): Line => ({ say: "Still there?", note: {} })) });
  await stage.begin();
  await stage.pass(600_000);
  assert.equal(stage.heard.at(-1)!.text, "[the end]");
  assert.equal(stage.model.requests.length, 3);
});

test("in a chat a silence means nothing, unless the agent says otherwise", async () => {
  const clock = new FakeClock();
  const model = new ScriptedModel([{ say: "Nine to five.", after: 3000 }], { sleep: clock.sleep });
  const texts: string[] = [];
  const output = { say: (id: number, text: string) => { texts.push(text); talk.heard(id); }, hush() {} };
  const talk: Conversation = new Conversation(simple(), { model, output, clock });
  talk.begin();
  assert.deepEqual(talk.spec.pace, chatPace);
  talk.said("When are you open?");
  await clock.pass(3_600_000);
  assert.deepEqual(texts, ["Hello.", "Nine to five."]);
  assert.equal(talk.state.over, false);
  const spoken = new Conversation(simple({ pace: { first: 500 } }), { model, output: new Voice({ speak: async (t) => t }) });
  assert.deepEqual(spoken.spec.pace, { ...voicePace, first: 500 });
});

test("every alarm is in the future", async () => {
  const stage = new Stage(simple(), { speed, script: [{ say: "A rather long sentence that takes its time to be spoken aloud.", after: 100 }, { say: "Yes?" }, { say: "Bye." }, { say: "Bye." }] });
  await stage.begin();
  await stage.pass(100);
  stage.talk.said("Tell me something");
  await stage.pass(20_000);
  for (const { event } of stage.talk.log.filter((e) => e.event.kind === "tick")) assert.ok(event);
  assert.ok(stage.talk.log.length < 40, `${stage.talk.log.length} events`);
});

test("a voice that is broken ends the conversation, instead of trying for ever", async () => {
  const clock = new FakeClock();
  let calls = 0;
  const failures: unknown[] = [];
  const voice = new Voice({ speak: async () => { calls++; throw new Error("no sound"); } }, { broken: (error) => failures.push(error) });
  const talk = voice.attach(new Conversation(simple(), { model: new ScriptedModel([]), output: voice, clock }));
  talk.begin();
  await clock.pass(60_000);
  assert.equal(calls, 1);
  assert.equal(failures.length, 1);
  assert.equal(talk.state.over, true);
});

test("the end waits for work that is under way, and for nothing else", async () => {
  let done = 0;
  const go = act("go", { confirm: false, do: async () => { await stage.clock.sleep(2000); done++; }, done: "Gone." });
  const stage: Stage = new Stage(simple({ can: { go } }), { script: [{ say: "Bye!", note: { want: "go", bye: true } }, { say: "Bye again." }] });
  await stage.begin();
  await stage.says("Go, and goodbye", 1000);
  assert.doesNotMatch(stage.transcript, /the end/);
  await stage.pass(2000);
  assert.equal(done, 1);
  assert.match(stage.transcript, /Gone\.[\s\S]*\[the end\]$/);
});

test("the log tells how long people waited, for a sound and for words that say something", async () => {
  const stage = new Stage(simple({ fillers: ["One moment."] }), { script: [{ say: "Nine to five.", after: 300 }, { say: "Yes, behind the building.", after: 2000 }] });
  await stage.begin();
  await stage.says("When are you open?", 3000);
  await stage.says("Is there parking?", 3000);
  stage.talk.said("Thanks");
  assert.deepEqual(delays(stage.talk.spec, stage.talk.log).map(({ sound, words }) => [sound, words]), [[300, 300], [800, 2000], [undefined, undefined]]);
});
