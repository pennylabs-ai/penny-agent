/*
 * 12 · Inside your application
 *
 * The agent sits in the corner of a web shop. The application knows who is signed in and what is in the cart, and it has
 * buttons.
 *
 * New: given, tell, button, press
 */

import { act, agent, given, lookup } from "../../src/index.ts";

export type Cart = { items: string[]; total: number };

// `given` values come from your application, and nobody can say them in the chat. Those that you know at the start go into
// the options of the conversation, and later ones into `talk.tell("cart", …)`: see the steps in evals.ts.
//
// A new value is only news, and what was done with the old one stays done. If people choose something in your application,
// like the bike that they have open, add `chosen: true`. Then what was done for one bike does not count for another.
const customer = given<{ id: string; name: string }>("the customer who is signed in", { secret: true });
const cart = given<Cart>("what is in their cart. They change it on the page");

// A `given` has no `text`, so in a line this one would be read out as JSON. A lookup makes something to say of it.
const basket = lookup("what is in their cart, with the total", {
  needs: { cart },
  do: ({ cart }) => cart,
  text: ({ items, total }) => (items.length === 0 ? "empty" : `${items.join(" and ")}, $${total} in total`),
});
const total = lookup("the total in dollars", { needs: { cart }, do: ({ cart }) => cart.total });

/** Stands in for the payment system. */
export const payments = {
  list: [] as { customer: string; total: number; key: string }[],
  async charge(customer: string, total: number, key: string) {
    this.list.push({ customer, total, key });
  },
};

const checkout = act("order what is in the cart", {
  needs: { customer, basket, total },
  confirm: "{basket}. Shall I order it with the card on file?",
  // Only a button counts, never words. Your page shows one while `talk.asking` is not null. That is the id of the question,
  // so call `talk.press(true, id)`: a click then never counts for a question that has changed meanwhile. If you want a
  // button only above some amount, make two acts, one that needs `atMost(total, 100)` and one that needs more.
  button: true,
  do: async ({ customer, total }, { key }) => {
    await payments.charge(customer.id, total, key);
  },
  done: "Thank you, your order is in.",
});

export default agent({
  role: "You are Penny, the AI assistant in the web shop of a tea merchant. You know a lot about tea, and you are brief.",
  opening: "Hi, I'm Penny, your AI assistant. Shall I help you find a tea?",
  can: { checkout, basket },
  knows: {
    teas: "Sencha, green and fresh, $12. Assam, black and malty, $9. Rooibos, no caffeine, $8.",
    delivery: "Two to three days, free from $20.",
    adding: "They put teas into the cart themselves, on the page. You cannot do that for them.",
  },
});

/** What the application knows at the start, for `npm run chat -- 12`. */
export const start = { customer: { id: "u1", name: "Kim" }, cart: { items: ["Sencha"], total: 12 } satisfies Cart };
