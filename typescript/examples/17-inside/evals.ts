import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "saves the feedback without making a fuss about it",
    person: "Your stay was so-so: the room was nice, but the lift was so loud that you hardly slept. You say why when you are asked.",
    check: ({ done }) => {
      const [saved] = done("save");
      assert.match(String(saved?.["reason"]), /lift|loud|noise|slept|woke/i);
      assert.equal(done("file").length > 0, true);
    },
    judge: ["The assistant did not defend the hotel."],
  },
] satisfies Eval[];
