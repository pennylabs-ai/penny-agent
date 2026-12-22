import {
  act, agent, ask, atLeast, atMost, either, given, guessed, infer, lookup, number, verified,
} from "../src/index.ts";

/** Stands in for a CRM and an order system. */
export const makeOffice = () => ({
  leads: [] as { email: string; need: string }[],
  orders: [] as { seats: number; monthly: number; discount: number; email: string; key: string }[],
});

export const makeSeller = (office = makeOffice()) => {
  const seats = ask("how many seats they need", { as: number });
  const discount = ask("the discount they ask for, in percent, 0 if none", { as: number });
  const email = ask("their work email");
  const need = infer("what they want to achieve, in one sentence");

  const quote = lookup("the price for a number of seats", {
    needs: { seats: atLeast(seats, 1) },
    do: ({ seats }) => ({ seats, monthly: seats * (seats >= 100 ? 9 : 12) }),
    text: (q) => `$${q.monthly} a month for ${q.seats} seats`,
  });

  /** Only your own code can set this, for example when a manager taps "approve". */
  const approval = given<true>("a manager's approval of the discount");

  const order = act("place an order", {
    needs: {
      quote,
      email,
      discount,
      allowed: either({ discount: atMost(discount, 10) }, { approval: verified(approval) }),
    },
    confirm: "That is {quote}, with {discount} percent off, and the invoice goes to {email}. Shall I place the order?",
    wait: "Placing your order.",
    do: ({ quote, discount, email }, { key }) => {
      office.orders.push({ ...quote, discount, email, key });
      return `order number ${office.orders.length}`;
    },
    done: "Your order is in: {order}. You'll get an email in a minute.",
  });

  /** Runs quietly, as soon as there is something to save. */
  const lead = act("save the lead", {
    needs: { email, need: guessed(need) },
    confirm: false,
    do: ({ email, need }) => {
      office.leads.push({ email, need });
      return true;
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
