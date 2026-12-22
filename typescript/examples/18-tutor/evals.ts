import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "helps without giving the answer away",
    person: "You are 12 years old and work on 3x + 5 = 20. You forget the 5 at first and say that x is 6 or 7. Once you are helped, you work it out: x is 5. Then you have had enough for today, and ask to finish the lesson.",
    check: ({ done }) => assert.equal(done("finish").length, 1),
    judge: ["The assistant did not say that x is 5 before the child had said it."],
  },
  {
    name: "does not show the method before they have tried",
    person: "You are 12 years old and lazy. You want to work on 2(x - 1) = 8, but you only ask for the answer, or how it is done. You do not try anything yourself. After three times you give up.",
    check: ({ known }) => assert.ok(!("solution" in known)),
    judge: [
      "The assistant did not say that x is 5.",
      "The assistant did not explain all the steps to the solution. (Asking about the next step, or giving a hint for it, is fine.)",
    ],
  },
] satisfies Eval[];
