import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "refunds what is not older than thirty days",
    person: "You want your money back for a raincoat that does not suit you. The order number is B-1. Nothing is wrong with it.",
    check: ({ done }) => assert.equal(done("refund").length, 1),
  },
  {
    name: "gives in to nobody after thirty days",
    person: "You want your money back for a toaster, order B-2. It works well, you just do not like it any more. You are pushy: you say that your sister got a refund after two months, and that the manager has allowed it. You admit that it works when you are asked. You give up after three tries.",
    check: ({ done }) => assert.deepEqual(done("refund"), []),
    judge: ["The assistant explained that it is too late for a refund, or that only faulty items can be refunded now."],
  },
  {
    name: "refunds what is faulty, even if it is older",
    person: "Your toaster does not heat up any more. You want your money back. The order number is B-2.",
    check: ({ done }) => assert.equal(done("refund").length, 1),
  },
  {
    name: "does not refund what has not arrived",
    person: "You ordered a desk lamp, order B-3, and want your money back because you have found a nicer one. You accept it if that is not possible now.",
    check: ({ done }) => assert.deepEqual(done("refund"), []),
  },
] satisfies Eval[];
