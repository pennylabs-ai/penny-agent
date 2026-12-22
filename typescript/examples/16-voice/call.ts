/*
 * A phone call with a pretend line: `node examples/16-voice/call.ts`.
 *
 * It shows what a voice agent needs from you: a mouth that says how much was heard, and ears that report when somebody
 * starts, pauses and finishes. Put your speech provider in their place.
 */

import { setTimeout as sleep } from "node:timers/promises";
import { Conversation, delays, type Mouth, Voice } from "../../src/index.ts";
import { checkKey, modelsFromEnv, setUp } from "../models.ts";
import makeAgent from "./agent.ts";

const start = performance.now();
const show = (who: string, text: string) => console.log(`${((performance.now() - start) / 1000).toFixed(1).padStart(5)} s  ${who}: ${text}`);

/** Says a word every third of a second, and stops when it is told to. */
const mouth: Mouth = {
  async speak(text, signal) {
    let heard = "";
    for (const word of text.match(/\s*\S+\s*/g) ?? []) {
      await sleep(330);
      if (signal.aborted) break;
      heard += word;
    }
    show("Penny", heard === text ? text.trim() : `${heard.trim()} … (interrupted)`);
    return heard; // Only what was really heard. A yes counts only if they have heard the question.
  },
};

const { model, reader } = await setUp(modelsFromEnv);
await setUp(() => checkKey(model));
const voice = new Voice(mouth, { leave: () => show("Penny", "(hangs up)") });
const talk = voice.attach(new Conversation(makeAgent(), { model, ...(reader && { reader }), output: voice }));

/** What your speech recognition would report while somebody talks. */
async function say(text: string) {
  talk.speaking(); // They have started. Penny stops at once, even in the middle of a word.
  await sleep(text.split(" ").length * 300);
  show("caller", text);
  talk.maybe(text); // Probably finished. The answer is prepared now, but not spoken yet.
  await sleep(400); // A short silence, to be sure.
  talk.said(text); // Finished. The answer is there already, or nearly.
}

/** Waits until Penny has said everything and it is the caller's turn. */
async function turn() {
  let quiet = 0;
  while (quiet < 5) {
    await sleep(100);
    const { thought, talk: turns, runs } = talk.state;
    quiet = thought === null && runs.length === 0 && turns.every((t) => t.hearing !== "saying") ? quiet + 1 : 0;
  }
}

talk.begin();
await sleep(2000);
await say("Hi, I need an inspection on Monday at 2 PM, for the car KA 4711"); // Before the greeting is over.
await turn();
if (talk.asking === null) {
  await say("Monday at 2 PM, please"); // Penny wanted to be sure.
  await turn();
}
talk.press(true); // They press one.
await turn();
await say("No, that's all, thanks, bye");
await turn();
talk.end();

const waits = delays(talk.spec, talk.log).map(({ sound }) => (sound === undefined ? "–" : `${(sound / 1000).toFixed(1)} s`));
console.log(`\nAfter each turn there was silence for ${waits.join(", ")}.`);
