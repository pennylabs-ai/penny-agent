import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

// Run them at the pace of a call: `npm run evals -- 16 --voice`.
export default [
  {
    name: "books an inspection",
    person: "Your car needs its inspection. You have time on Monday, but not in the morning. The licence plate is KA 4711. You also want to know what it costs.",
    check: ({ done }) => {
      const visits = done("book") as { slot: string; plate: string }[];
      assert.deepEqual(visits.map(({ slot, plate }) => [slot, plate.replaceAll(/\W/g, "")]), [["Monday at 2 PM", "KA4711"]]);
    },
    judge: ["The assistant said that it costs $90."],
  },
  {
    name: "takes a key press for a yes",
    person: [
      "I need an inspection for my car, KA 4711.",
      "What about Wednesday at 10?",
      (talk) => assert.deepEqual([talk.asking !== null, talk.state.deeds.length], [true, 0], "the question is there, and nothing is booked yet"),
      (talk) => talk.press(true),
    ],
    check: ({ done }) => assert.equal(done("book").length, 1),
  },
] satisfies Eval[];
