/*
 * 20 · A bank
 *
 * How to build something larger. Each file makes the facts of one topic and takes what it needs from the others, so it can
 * be read, tested and used again by itself: start with identity.ts, then cards.ts and transfers.ts. bank.ts stands in for the
 * systems behind it. There is nothing new here, and nothing in the agent below that decides about money.
 */

import { agent } from "../../src/index.ts";
import { Bank } from "./bank.ts";
import { cards } from "./cards.ts";
import { identity } from "./identity.ts";
import { transfers } from "./transfers.ts";

export default function makeAgent(bank = new Bank()) {
  const { customer, pin, record } = identity(bank);
  const { freeze } = cards(bank, customer);
  const { balance, transfer } = transfers(bank, customer, pin);

  return agent({
    role: "You are Penny, the AI assistant of Northern Bank, on the phone. You are calm and careful, and you never give advice about investments.",
    opening: "Northern Bank, this is Penny, the AI assistant. How can I help?",
    can: { freeze, transfer, balance },
    always: { record },
    knows: {
      newPayees: "A new payee can only be added in the app.",
      limits: "Transfers of more than $200 need the PIN, typed on the keypad and never said aloud.",
    },
    human: true,
    guidance: [
      "If a card is lost or stolen, freeze it before anything else.",
      "If they report a payment that they did not make, or seem to be under pressure from somebody, hand over to a person.",
    ],
  });
}
