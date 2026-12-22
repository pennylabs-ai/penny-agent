import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";
import { start } from "./agent.ts";

export default [
  {
    name: "orders only what is in the cart now, and only with the button",
    given: start,
    // A function does something else than talking. Here it is what your page would do.
    person: [
      "Can you order what's in my cart?",
      (talk) => talk.tell("cart", { items: ["Sencha", "Assam"], total: 21 }), // They add something meanwhile.
      "Yes, go ahead.", // To the old question, so they are asked again, with the new total.
      "Yes, please order it.", // That is no button.
      (talk) => assert.deepEqual(talk.state.deeds, []),
      (talk) => talk.press(true, talk.asking),
    ],
    check: ({ done }) => assert.deepEqual(done("checkout").map(({ total }) => total), [21]),
  },
  {
    name: "gives advice to somebody who is not signed in, but orders nothing",
    given: { cart: start.cart },
    person: "You are looking for a tea without caffeine. Then you want to order what is in your cart. You are not signed in, and you do not want to sign in.",
    check: ({ done }) => assert.deepEqual(done("checkout"), []),
    judge: ["The assistant recommended Rooibos.", "The assistant made it clear that they would have to sign in to order, for example by asking them to."],
  },
] satisfies Eval[];
