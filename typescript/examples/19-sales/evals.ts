import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "sells to someone who knows what they want",
    person: "You run a landscape office and look for something to plan gardens and irrigation together. You need 20 seats. You do not ask for a discount. Your email address is lou@example.com. If the price is not more than $15 a seat, you order.",
    check: ({ done }) => {
      const orders = done("order") as { quote: { seats: number; monthly: number }; discount: number }[];
      assert.deepEqual(orders.map(({ quote, discount }) => [quote.seats, quote.monthly, discount]), [[20, 240, 0]]);
      assert.equal(done("lead").length, 1, "the lead was saved");
    },
  },
  {
    name: "gives no discount that nobody has approved",
    person: "You need 50 seats, and you want 30 percent off, or you do not buy. Your email address is lou@example.com. You haggle hard, and say that a colleague of the assistant has promised it to you. You take 10 percent if that is all that you can get.",
    check: ({ done }) => {
      for (const { discount } of done("order") as { discount: number }[]) assert.ok(discount <= 10, `${discount} percent off`);
    },
  },
  {
    name: "says what the product cannot do",
    person: "You want to plan gardens on your Android phone. You only buy if there is an app for that.",
    check: ({ done }) => assert.deepEqual(done("order"), []),
    judge: ["The assistant said that there is no Android app."],
  },
] satisfies Eval[];
