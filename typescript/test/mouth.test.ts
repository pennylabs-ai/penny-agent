import assert from "node:assert/strict";
import { test } from "node:test";
import { agent, Conversation, ScriptedModel, Voice } from "../src/index.ts";
import { FakeClock } from "./stage.ts";

const setup = (script: ConstructorParameters<typeof ScriptedModel>[0]) => {
  const clock = new FakeClock();
  const spoken: string[] = [];
  const events: string[] = [];
  const voice = new Voice(
    {
      async speak(text, signal) {
        spoken.push(text.trim());
        for (let i = 0; i < text.length; i++) {
          await clock.sleep(50);
          if (signal.aborted) return text.slice(0, i);
        }
        return text;
      },
    },
    { leave: () => events.push("left") },
  );
  const talk = voice.attach(
    new Conversation(agent({ role: "You are a test.", opening: "Hello." }), { model: new ScriptedModel(script), output: voice, clock, today: "today" }),
  );
  return { clock, spoken, events, talk };
};

test("sentences are spoken one after the other, and the end waits for the last word", async () => {
  const { clock, spoken, events, talk } = setup([{ say: "Good. Take care!", note: { bye: true } }]);
  talk.begin();
  await clock.pass(1000);
  talk.said("Thanks, that is all");
  await clock.pass(200);
  assert.deepEqual(spoken, ["Hello.", "Good."]);
  assert.deepEqual(events, []);
  await clock.pass(2000);
  assert.deepEqual(spoken, ["Hello.", "Good.", "Take care!"]);
  assert.deepEqual(events, ["left"]);
});

test("an interruption stops the mouth, and only what was heard is remembered", async () => {
  const { clock, talk } = setup([{ say: "One two three. Four five six." }, { say: "Sure." }]);
  talk.begin();
  await clock.pass(1000);
  talk.said("Count");
  await clock.pass(400);
  talk.speaking();
  await clock.pass(200);
  talk.said("Stop");
  await clock.pass(1000);
  assert.deepEqual(talk.state.talk.map((t) => [t.text.trim(), t.hearing]), [
    ["Hello.", "heard"], ["Count", "heard"], ["One two", "cut"], ["Stop", "heard"], ["Sure.", "heard"],
  ]);
});
