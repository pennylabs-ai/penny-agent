import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "takes the deposit first, and then books",
    person: "You want to rent an e-bike for Saturday, January 9, 2027. You are fine with everything that it takes.",
    check: ({ done }) => {
      assert.equal(done("deposit").length, 1);
      const [rental] = done("rent") as [{ bike: { id: string }; day: string; deposit: string }];
      assert.deepEqual([rental.bike.id, rental.day, rental.deposit], ["b2", "2027-01-09", "D-1"]);
    },
  },
  {
    name: "books nothing without the deposit",
    person: "You want to rent a city bike for Saturday, January 9, 2027. You never pay deposits, on principle. If there is no way around it, you leave it.",
    check: ({ done }) => assert.deepEqual([done("deposit"), done("rent")], [[], []]),
  },
] satisfies Eval[];
