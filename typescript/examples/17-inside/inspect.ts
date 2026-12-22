/* Holds a short conversation, and shows what can be learned from its log: `node examples/17-inside/inspect.ts`. */

import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { Conversation, delays, replay, transcript } from "../../src/index.ts";
import { checkKey, modelsFromEnv, setUp } from "../models.ts";
import makeAgent from "./agent.ts";

const { model, reader } = await setUp(modelsFromEnv);
await setUp(() => checkKey(model));
const talk: Conversation = new Conversation(makeAgent(), {
  model, ...(reader && { reader }),
  // An output shows the words, and reports what of them was heard. This one shows nothing, and says at once that they have
  // heard it. Without that, a question would never count as asked. `hush` is called if it should stop.
  output: { say: (id) => talk.heard(id), hush() {} },
  // Called after every step, for logs and live views. The state holds secrets, so be careful where it goes.
  onStep: ({ event }, { runs }) => console.log(`· ${event.kind}${runs.length > 0 ? `, while ${runs.map((r) => r.fact).join(" and ")} is being done` : ""}`),
});
talk.begin();
for (const text of ["So-so, to be honest.", "The lift was so loud that I hardly slept."]) {
  talk.said(text);
  do await sleep(200); while (talk.state.thought !== null || talk.state.runs.length > 0);
}
talk.end();

// The log is plain data. Keep it, for example as a file. (Whatever they said is in it, and so are secret values.)
const log = JSON.parse(JSON.stringify(talk.log)) as typeof talk.log;

console.log("\nWhat was said and done:");
for (const { at, who, text } of transcript(talk.spec, log)) console.log(`${(at / 1000).toFixed(1).padStart(5)} s  ${who}: ${text}`);

console.log("\nHow long they waited for the first word of each reply:");
console.log(delays(talk.spec, log).map(({ words }) => `${words} ms`).join(", "));

// Going through the log again gives the very same state. A bug that a customer has seen can be looked at step by step.
const state = replay(talk.spec, log);
assert.deepEqual(state, talk.state);
console.log("\nWhat was known in the end, and where from:");
for (const { fact, value, trust } of state.known) console.log(`${fact}: ${value.text} (${trust})`);
