/*
 * 17 · Looking inside
 *
 * Every conversation is a list of events, and the engine is a pure function of it. So a log is enough to see what happened,
 * and why. inspect.ts holds a conversation and takes it apart: `node examples/17-inside/inspect.ts`.
 *
 * New: always, onStep, the log, replay, transcript
 */

import { act, agent, ask, infer } from "../../src/index.ts";

/** Stands in for the system that keeps the feedback. */
export const makeInbox = () => ({
  feedback: [] as { rating: string; reason: string }[],
  topics: [] as string[],
  async save(rating: string, reason: string) {
    this.feedback.push({ rating, reason });
  },
  async file(topic: string) {
    this.topics.push(topic);
  },
});

export default function makeAgent(inbox = makeInbox()) {
  const rating = ask("how they liked their stay: well, so-so or badly");
  const reason = ask("the reason for that, in their words");
  const topic = infer("what their feedback is about, in one or two words, like: noise");

  // Work that needs no yes. Nobody has asked for it, so it belongs in `always`: it is done as soon as it is possible. That
  // may be never, if they leave before. What has to happen after every conversation belongs in your own code, behind
  // `talk.end()`.
  const save = act("save their feedback", {
    needs: { rating, reason },
    confirm: false,
    do: async ({ rating, reason }) => {
      await inbox.save(rating, reason);
    },
  });
  const file = act("file the feedback under a topic", {
    needs: { save, topic }, // Only after it was saved.
    confirm: false,
    do: async ({ topic }) => {
      await inbox.file(topic);
    },
  });

  return agent({
    role: "You are Penny, the AI assistant of the Lakeside Hotel. A guest has just checked out, and you ask how it was. You are thankful for criticism, and never defend the hotel.",
    opening: "Hello, this is Penny, the AI assistant of the Lakeside Hotel. How did you like your stay with us?",
    always: { save, file },
    guidance: ["Ask once for the reason. When you have it, thank them and say goodbye."],
  });
}
