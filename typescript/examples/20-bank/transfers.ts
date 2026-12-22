import { act, ask, atLeast, atMost, choices, either, type Fact, lookup, number, pick } from "../../src/index.ts";
import type { Bank, Customer } from "./bank.ts";

/** Up to this amount, in dollars, a transfer takes no PIN. */
const small = 200;

/** Money only goes to people they have paid before, never for more than there is, and with a PIN if it is much. */
export function transfers(bank: Bank, customer: Fact<Customer>, pin: Fact<boolean>) {
  const balance = lookup("what is in their account", {
    needs: { customer },
    do: async ({ customer }) => bank.balance(customer.id),
    text: (dollars) => `$${dollars}`,
  });

  const payees = lookup("the people and companies that they can send money to", {
    needs: { customer },
    do: async ({ customer }) => choices(await bank.payeesOf(customer.id), (p) => p.name),
  });
  const payee = pick("who gets the money", { payees });
  const amount = ask("how much to send, in dollars", { as: number });

  const covered = lookup("whether there is enough in the account", {
    needs: { customer, amount },
    do: async ({ customer, amount }) => amount <= (await bank.balance(customer.id)),
  });

  const transfer = act("send money", {
    needs: {
      customer,
      payee,
      amount: atLeast(amount, 1),
      covered, // A yes/no that is needed has to be a yes.
      // If neither holds, they are asked for what comes first: the PIN, and not another amount.
      allowed: either({ pin }, { amount: atMost(amount, small) }),
    },
    confirm: "{amount} dollars to {payee}. Press yes to send it.",
    button: true, // On the phone it is a key. A yes that was misheard would be expensive.
    do: async ({ customer, payee, amount }, { key }) => bank.transfer(customer.id, payee.id, amount, key),
    done: "Done. {amount} dollars are on their way to {payee}.",
  });

  return { balance, transfer };
}
