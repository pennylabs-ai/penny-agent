/*
 * 19 · A seller
 *
 * It finds out what they need, computes the price, asks a manager for a discount that is too high, and saves the lead
 * quietly.
 */

import { act, agent, ask, atLeast, atMost, either, infer, lookup, number } from "../../src/index.ts";

/** Stands in for a CRM and an order system. */
export const makeOffice = () => ({
  leads: [] as { email: string; need: string }[],
  orders: [] as { seats: number; monthly: number; discount: number; email: string; key: string }[],
  /** Rings a manager. This one always says no. */
  approve: async (_: { seats: number; discount: number }): Promise<boolean> => false,
  async save(email: string, need: string) {
    this.leads.push({ email, need });
  },
  async order(deal: { seats: number; monthly: number; discount: number; email: string; key: string }) {
    this.orders.push(deal);
    return `order number ${this.orders.length}`;
  },
});

export const makeSeller = (office = makeOffice()) => {
  const seats = ask("how many seats they need", { as: number });
  /** Nobody should be asked whether they want a discount, so the model notes what it has heard. It is read back below. */
  const discount = infer("the discount that they have asked for, in percent, or 0 if they have not", { as: number });
  const email = ask("their work email");
  const need = infer("what they want to achieve, in one sentence");

  const quote = lookup("the price for a number of seats", {
    needs: { seats: [atLeast(seats, 1), atMost(seats, 5000)] },
    do: ({ seats }) => ({ seats, monthly: seats * (seats >= 100 ? 9 : 12) }),
    text: (q) => `$${q.monthly} a month for ${q.seats} seats`,
  });

  /** It covers exactly this discount for exactly these seats. If either changes, so does this. */
  const approval = lookup("a manager's approval of the discount", {
    needs: { seats, discount },
    wait: "That needs a manager's approval. Give me a minute.",
    limit: 10 * 60_000,
    do: async (deal) => office.approve(deal),
  });

  const order = act("place an order", {
    needs: {
      quote,
      email,
      discount,
      allowed: either({ approval }, { discount: atMost(discount, 10) }),
    },
    confirm: "That is {quote}, with {discount} percent off, and the invoice goes to {email}. Shall I place the order?",
    wait: "Placing your order.",
    do: async ({ quote, discount, email }, { key }) => office.order({ ...quote, discount, email, key }),
    done: "Your order is in: {order}. You'll get an email in a minute.",
  });

  /** Saved quietly, as soon as there is something to save. */
  const lead = act("save the lead", {
    needs: { email, need },
    confirm: false,
    do: async ({ email, need }) => {
      await office.save(email, need);
    },
    changes: [],
  });

  return agent({
    role: "You are Penny, the AI sales assistant of Fernwood, a planning tool for landscape architects.",
    opening: "Hi, I'm Penny, Fernwood's AI assistant. What are you working on?",
    can: { order },
    always: { lead },
    knows: {
      product: "Fernwood plans planting, irrigation and budgets on one map, and works offline on a tablet.",
      pricing: "$12 a seat each month, or $9 from 100 seats. No setup fee. Cancel at any time.",
      limits: "There is no Android app and no CAD export yet.",
    },
    guidance: [
      "Find out what they are trying to do before you talk about price.",
      "If Fernwood is not right for them, say so.",
    ],
  });
};

export default makeSeller;
