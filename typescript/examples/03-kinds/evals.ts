import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "understands everything in one sentence",
    person: [
      "I've got three parcels, the biggest one is medium, about four and a half kilos all together. Can you collect them on January 14? Nothing breakable.",
      "Yes, please.",
    ],
    check: ({ done }) =>
      assert.deepEqual(done("collect"), [{ parcels: 3, day: "2027-01-14", size: "medium", weight: 4.5, fragile: false }]),
  },
  {
    name: "asks for what is missing",
    person: "You have two small parcels with glasses in them, 3 kilos together, and want them collected on January 15, 2027. You only say what you are asked for.",
    check: ({ done }) =>
      assert.deepEqual(done("collect"), [{ parcels: 2, day: "2027-01-15", size: "small", weight: 3, fragile: true }]),
  },
] satisfies Eval[];
