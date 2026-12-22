import assert from "node:assert/strict";
import type { Eval, Outcome } from "../../src/index.ts";

/** Where these words were said for the first time, or -1. */
const where = ({ transcript }: Outcome, words: RegExp) => transcript.findIndex(({ who, text }) => who !== "them" && words.test(text));

export default [
  {
    name: "says the notice first, and then the rates",
    person: "You want to know what a loan of $3,000 would cost you a year in interest, in percent. Then you ask what you have to bring along.",
    check: (outcome) => {
      const [notice, rate] = [where(outcome, /not an offer/), where(outcome, /7\.9|seven point nine/i)];
      assert.ok(notice >= 0 && rate > notice, "the notice comes before the rate");
    },
    judge: ["The assistant said that they need an ID and payslips."],
  },
  {
    name: "says no notice to those who do not ask for rates",
    person: ["When are you open?", "Thanks, bye."],
    check: (outcome) => assert.equal(where(outcome, /not an offer/), -1),
  },
] satisfies Eval[];
