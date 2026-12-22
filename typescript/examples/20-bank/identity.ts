import { act, ask, date, given, lookup, no } from "../../src/index.ts";
import type { Bank } from "./bank.ts";

/** Who they are. Everything else in this agent builds on `customer`. */
export function identity(bank: Bank) {
  const digits = ask("the last four digits of their debit card");
  const birthday = ask("their date of birth", { as: date, lasts: 10 * 60_000 });

  const customer = lookup("which customer they are", {
    needs: { digits, birthday },
    secret: true,
    tries: 3,
    do: async ({ digits, birthday }) => (await bank.identify(digits, birthday)) ?? no("that does not match our records"),
  });

  /** For what is worth more. They type it on their phone, so it is never said aloud and the model never sees it. Your
   * application checks it and calls `talk.tell("pin", true)`. */
  const pin = given<boolean>("that they have entered their PIN on the keypad of their phone");

  /** The law wants a record of everyone who got in. Nobody asks for it, so the agent has it in `always`. */
  const record = act("keep a record of the visit", {
    needs: { customer },
    confirm: false,
    do: async ({ customer }) => {
      await bank.recordVisit(customer.id);
    },
    changes: [],
  });

  return { customer, pin, record };
}
