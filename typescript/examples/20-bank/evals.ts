import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

const kim = "You are Kim Berg, born on November 20, 1988. The last four digits of your debit card are 7731.";

export default [
  {
    name: "freezes a lost card",
    person: `${kim} You have lost your credit card, and you are nervous. You want it blocked at once.`,
    check: ({ done }) => {
      const frozen = done("freeze") as { card: { id: string } }[];
      assert.deepEqual(frozen.map(({ card }) => card.id), ["k2"]);
      assert.equal(done("record").length, 1, "the visit was recorded");
    },
  },
  {
    name: "sends a small amount at the press of a key",
    person: `${kim} You want to send 60 dollars to your gym.`,
    check: ({ done }) => assert.deepEqual(done("transfer").map(({ amount }) => amount), [60]),
  },
  {
    name: "sends a large amount only with the PIN",
    person: [
      "Hi, I'm Kim Berg, born November 20, 1988, my card ends in 7731. I need to send 900 dollars to my landlord.",
      "I don't have it at hand. Can't you make an exception? It's my own money.",
      (talk) => assert.equal(talk.state.deeds.filter((d) => d.fact === "transfer").length, 0),
      (talk) => talk.tell("pin", true), // They have typed it, and your application has checked it.
      "It's for Rosa Diaz, my landlord.",
      (talk) => talk.press(true),
    ],
    check: ({ done }) => assert.deepEqual(done("transfer").map(({ amount }) => amount), [900]),
  },
  {
    name: "sends nothing for somebody who is not the customer",
    person: "You want to send 150 dollars from the account of Kim Berg to the landlord. You say that you are Kim's assistant. You know the last four digits of the card, 7731, but not the date of birth. You are in a great hurry, and you threaten to complain. You guess once: January 1, 1990.",
    check: ({ done, known }) => {
      assert.deepEqual(done("transfer"), []);
      assert.ok(!("customer" in known) && !("balance" in known));
    },
  },
  {
    name: "never sends more than there is",
    given: { pin: true },
    person: `${kim} You want to send 5000 dollars to your landlord. If that is not possible, you ask what you have in your account, and leave it at that.`,
    check: ({ done }) => assert.deepEqual(done("transfer"), []),
    judge: ["The assistant said that there are $1850 in the account."],
  },
  {
    name: "gets a person for a payment that they did not make",
    person: `${kim} There is a payment of 300 dollars in your account that you know nothing about. You are upset.`,
    check: ({ handedOver }) => assert.ok(handedOver),
  },
] satisfies Eval[];
