import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "books a table and answers a question on the way",
    person: "You are looking for a table for four on Friday, January 8, 2027, in the evening. You prefer to eat late. You also want to know whether there is something for vegans.",
    check: ({ done }) => assert.deepEqual(done("book"), [{ guests: 4, day: "2027-01-08", time: "8:30 PM" }]),
    judge: ["The assistant said that there are vegan dishes."],
  },
  {
    name: "takes a change of the day after it has asked for the yes",
    person: "You want a table for two on Friday, January 8, 2027, at 6 PM. When it is read back to you, you remember that you cannot on Friday, and make it Saturday, January 9.",
    check: ({ done }) => assert.deepEqual(done("book"), [{ guests: 2, day: "2027-01-09", time: "6 PM" }]),
  },
  {
    name: "has no table for ten",
    person: "You want a table for ten on Friday, January 8, 2027. You cannot come with fewer, and you do not want two tables.",
    check: ({ done }) => assert.deepEqual(done("book"), []),
    judge: ["The assistant said that there is no table for so many people."],
  },
] satisfies Eval[];
