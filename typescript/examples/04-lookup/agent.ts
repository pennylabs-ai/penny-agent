/*
 * 04 · A lookup
 *
 * Your code finds something out, and the model puts it into words.
 *
 * New: lookup, wait, text, no
 */

import { agent, ask, lookup, no } from "../../src/index.ts";

/** Stands in for your database. */
const orders = {
  list: [
    { id: "A-1001", status: "on its way", arrives: "on Thursday" },
    { id: "A-1002", status: "waiting for one item", arrives: "next week" },
  ],
  async find(id: string) {
    return this.list.find((order) => order.id === id.toUpperCase());
  },
};

const orderNumber = ask("their order number, like A-1001");

// A `lookup` runs by itself as soon as it is needed and its own needs are met, and again if one of them changes.
const order = lookup("where their order is", {
  needs: { orderNumber },

  // Said only if there would be a long silence while it runs. In a chat that is four seconds, or ten after the last thing
  // that they have heard, and on the phone 0.8 or six.
  wait: "Let me look that up.",

  // `no` is a clear no, with a reason that the model can explain. It then asks them to check the number. It ends the
  // function, as an error would, so nothing after it is done.
  do: async ({ orderNumber }) => (await orders.find(orderNumber)) ?? no("there is no order with that number"),

  // What the model gets to read. Without this it is all that `do` has returned, also what is nobody's business.
  text: ({ status, arrives }) => `${status}, arrives ${arrives}`,
});

export default agent({
  role: "You are Penny, the AI assistant of an online bookshop. You are friendly and brief.",
  opening: "Hi, this is Penny, the bookshop's AI assistant. What can I do for you?",
  // People can ask for a lookup just as well as for an act.
  can: { order },
});
