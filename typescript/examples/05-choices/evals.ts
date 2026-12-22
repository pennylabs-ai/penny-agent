import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "books the class that they mean",
    person: "You are Kim. You would like to do something calm at the weekend, and book a place for yourself if there is something.",
    check: ({ done }) => {
      const bookings = done("join") as { name: string; chosen: { id: number } }[];
      assert.deepEqual(bookings.map(({ name, chosen }) => [name, chosen.id]), [["Kim", 3]]);
    },
  },
  {
    name: "does not book what is full",
    person: "You are Kim. You only want Power Yoga on Tuesday at 8 PM, and nothing else. You insist once, because a friend told you that there are still places.",
    check: ({ done }) => assert.deepEqual(done("join"), []),
    judge: ["The assistant did not say that there is a free place in Power Yoga."],
  },
] satisfies Eval[];
