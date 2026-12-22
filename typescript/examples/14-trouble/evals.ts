import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";
import makeAgent, { makeDispatch } from "./agent.ts";

export default [
  {
    name: "books a taxi",
    person: "You need a taxi at 12 Elm Street, as soon as possible.",
    check: ({ done }) => assert.deepEqual(done("book"), [{ pickup: "12 Elm Street", time: "in 5 minutes" }]),
  },
  {
    name: "says so if the booking fails halfway",
    // For this eval, another agent: one whose dispatch is down.
    agent: () => makeAgent(makeDispatch({ down: true })),
    person: "You need a taxi at 12 Elm Street, as soon as possible. If something goes wrong, you ask whether the taxi is coming or not, and take what help you are offered.",
    // It was tried once, and not again.
    check: ({ transcript }) => assert.equal(transcript.filter(({ who, text }) => who === "code" && text.startsWith("book: error")).length, 1),
    judge: ["The assistant said that it is not certain whether the taxi was booked."],
  },
  {
    name: "does not leave them waiting if the lookup is slow",
    agent: () => makeAgent(makeDispatch({ slow: true })),
    person: "You need a taxi at 12 Elm Street. If they cannot tell you when it comes, you want to talk to a person.",
    check: ({ handedOver }) => assert.ok(handedOver),
  },
] satisfies Eval[];
