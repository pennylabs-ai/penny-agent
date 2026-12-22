/*
 * 07 · Rules
 *
 * A rule is a condition on what something needs. The model cannot be talked out of it, because it is not the model
 * that checks it.
 *
 * New: is, atMost, either
 */

import { act, agent, ask, atMost, either, is, type Kind, lookup, no, yesNo } from "../../src/index.ts";

type Order = { id: string; item: string; status: "on its way" | "delivered"; daysAgo: number };

/** Stands in for the shop's own system. */
export const makeShop = () => ({
  orders: [
    { id: "B-1", item: "blue raincoat", status: "delivered", daysAgo: 12 },
    { id: "B-2", item: "toaster", status: "delivered", daysAgo: 45 },
    { id: "B-3", item: "desk lamp", status: "on its way", daysAgo: 2 },
  ] as Order[],
  refunds: [] as string[],
  async find(id: string) {
    return this.orders.find((order) => order.id === id.toUpperCase());
  },
  async refund(id: string) {
    this.refunds.push(id);
  },
});

/** A yes or no that reads well in the question below. */
const defect: Kind<boolean> = {
  hint: yesNo.hint,
  read(written) {
    const answer = yesNo.read(written);
    return answer && { value: answer.value, text: answer.value ? "it is faulty" : "it is not faulty" };
  },
};

export default function makeAgent(shop = makeShop()) {
  const orderNumber = ask("their order number, like B-1");
  const order = lookup("the order", {
    needs: { orderNumber },
    do: async ({ orderNumber }) => (await shop.find(orderNumber)) ?? no("there is no order with that number"),
    text: ({ item }) => item,
  });

  // A condition looks at one value, so what a rule is about gets a lookup of its own. There is nothing to wait for here,
  // so these are not async.
  const status = lookup("the status of the order", { needs: { order }, do: ({ order }) => order.status });
  const days = lookup("how long ago it was ordered", {
    needs: { order },
    do: ({ order }) => order.daysAgo,
    text: (days) => `you ordered it ${days} days ago`,
  });
  const faulty = ask("whether it is broken or faulty", { as: defect });

  const refund = act("refund an order", {
    needs: {
      order,
      status: is(status, "delivered"),
      // One of these is enough: thirty days for any reason, or longer if it is faulty. There are also `isNot` and
      // `atLeast`. In a list, like [atLeast(days, 1), atMost(days, 30)], all of them have to hold.
      reason: either({ days: atMost(days, 30) }, { faulty }),
    },
    // An `either` goes by the name that you gave it, and reads as whatever holds: "you ordered it 12 days ago". It has to
    // be here, because it may be something that they have told us. What was looked up need not be, like the status.
    confirm: "A refund for your {order}, because {reason}. Shall I go ahead?",
    do: async ({ order }) => {
      await shop.refund(order.id);
    },
    done: "Your refund is on its way. It takes three to five days.",
  });

  return agent({
    role: "You are Penny, the AI assistant of a department store. You are friendly and fair.",
    opening: "Hello, this is Penny, the store's AI assistant. How can I help?",
    can: { refund, status },
    knows: { returns: "Refunds within 30 days for any reason. After that only if the item is faulty. It has to have arrived first." },
  });
}
