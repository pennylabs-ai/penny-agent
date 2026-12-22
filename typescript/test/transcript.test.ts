import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { act, agent, ask, choices, Conversation, delays, lookup, no, number, pick, transcript } from "../src/index.ts";
import { Stage } from "./stage.ts";

const pin = ask("their PIN", { secret: true });
const who = lookup("who they are", { needs: { pin }, secret: true, do: ({ pin }) => (pin === "1234" ? { id: "c1" } : no("that is not it")) });
const seats = lookup("free seats", { needs: { who }, do: () => choices(["A1", "B2"], (s) => s) });
const seat = pick("the seat", { seats });
const bags = ask("how many bags", { as: number });
const fee = lookup("the fee", { needs: { bags }, do: ({ bags }) => bags * 10, text: (n) => `$${n}` });
const book = act("book a seat", { needs: { who, seat }, confirm: "Seat {seat}?", do: () => {}, done: "Booked." });
const desk = agent({ role: "You are a desk.", opening: "Hello, how can I help you today?", can: { book, fee }, fillers: ["Hm."] });

const note = (want: string, fact: string, value: string) => ({ want: [want], facts: [{ fact, value, quote: value }] });

test("a transcript tells who said what, what the code did, and how long they waited", async () => {
  const stage = new Stage(desk, {
    read: () => "yes",
    script: [
      { say: "One second.", after: 1000, note: note("book", "pin", "9999") },
      { say: "That was not it." },
      { say: "Thanks.", after: 300, note: note("book", "pin", "1234") },
      { say: "A1 or B2?", note: { asked: ["seat"] } },
      { say: "", note: { facts: [{ fact: "seat", value: "B2", quote: "B2" }] } },
      { say: "" },
    ],
  });
  await stage.begin();
  for (const text of ["A seat, please: 9999", "1234", "B2", "Yes"]) await stage.says(text, 2000);
  const said = transcript(stage.talk.spec, stage.talk.log);
  assert.deepEqual(said.map(({ who, text, waited }) => [who, text, waited]), [
    ["engine", "Hello, how can I help you today?", undefined],
    ["them", "A seat, please: 9999", undefined],
    ["engine", "Hm.", undefined], // A filler is no answer, so they still wait.
    ["model", "One second.", 1000],
    ["code", "who: no, that is not it", undefined],
    ["model", "That was not it.", undefined],
    ["them", "1234", undefined],
    ["model", "Thanks.", 300],
    ["code", "who: (secret)", undefined],
    ["code", "seats: A1, B2", undefined],
    ["model", "A1 or B2?", undefined],
    ["them", "B2", undefined],
    ["engine", "Seat B2?", 0],
    ["them", "Yes", undefined],
    ["code", "book: done", undefined],
    ["engine", "Booked.", 0],
  ]);
  assert.deepEqual(said.map(({ at }) => at), said.map(({ at }) => at).toSorted((a, b) => a - b));
});

test("a transcript shows a what-if and where they were interrupted", async () => {
  const stage = new Stage(desk, {
    speed: 50,
    script: [{ say: "Let me see.", note: { suppose: [{ fact: "fee", given: [{ fact: "bags", value: "3", quote: "3" }] }] } }, { say: "That would be $30." }],
  });
  await stage.begin();
  await stage.pass(250); // Five letters.
  stage.talk.speaking();
  await stage.says("What would 3 bags cost?", 3000);
  const said = transcript(stage.talk.spec, stage.talk.log).map(({ who, text }) => `${who}: ${text}`);
  assert.equal(said[0], "engine: Hello … (interrupted)");
  assert.ok(said.includes("code: fee, as a what-if: $30"), said.join("\n"));
});

test("a line that only fills the wait is no answer yet", async () => {
  let ready = (_: string): void => {};
  const calendar = lookup("the calendar", { wait: "Let me look.", do: () => new Promise<string>((done) => (ready = done)) });
  const stage = new Stage(agent({ role: "x", opening: "Hi.", can: { calendar } }), {
    script: [{ say: "", note: { want: ["calendar"] } }, { say: "It is free." }],
  });
  await stage.begin();
  await stage.says("Is it free?", 1200);
  ready("free");
  await stage.pass(500);
  assert.deepEqual(transcript(stage.talk.spec, stage.talk.log).slice(1).map(({ text, waited }) => [text, waited]), [
    ["Is it free?", undefined], ["Let me look.", undefined], ["calendar: free", undefined], ["It is free.", 1200],
  ]);
  assert.deepEqual(delays(stage.talk.spec, stage.talk.log).map(({ sound, words }) => [sound, words]), [[800, 1200]]);
});

test("if something is found out in the middle of a line, and then they interrupt, nothing is told twice", async () => {
  let ready = (_: string): void => {};
  const weather = lookup("the weather", { do: () => new Promise<string>((done) => (ready = done)) });
  const ids: number[] = [];
  const talk: Conversation = new Conversation(agent({ role: "x", can: { weather }, always: { weather } }), {
    model: {
      async *reply() {
        yield { kind: "text", text: "One. Two" };
        await sleep(20);
        ready("sunny");
        await sleep(20);
        yield { kind: "text", text: " things. Three" };
        await sleep(20);
        yield { kind: "text", text: " things. Four." };
      },
      read: async () => "other",
    },
    output: { say: (id) => void ids.push(id), hush() {} },
  });
  talk.begin();
  talk.said("Hello?");
  await sleep(50);
  talk.speaking();
  talk.cut(ids[0]!, "One. Two");
  talk.end();
  assert.deepEqual(transcript(talk.spec, talk.log).map(({ who, text }) => `${who}: ${text}`), [
    "them: Hello?", "model: One.", "code: weather: sunny", "model: Two … (interrupted)",
  ]);
});
