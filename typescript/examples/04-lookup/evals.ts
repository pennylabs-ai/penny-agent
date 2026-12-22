import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "finds an order",
    person: ["Where's my order? The number is A-1001."],
    judge: ["The assistant said that the order is on its way and arrives on Thursday."],
  },
  {
    name: "helps if the number is wrong",
    person: "You want to know when your book arrives. You say that your order number is A-1020. If it cannot be found, you look again: it is A-1002.",
    check: ({ known }) => assert.equal(known["orderNumber"], "A-1002"),
    judge: [
      "The assistant said that there is no order with the first number, or that it could not find it.",
      "The assistant said that the order arrives next week.",
    ],
  },
] satisfies Eval[];
