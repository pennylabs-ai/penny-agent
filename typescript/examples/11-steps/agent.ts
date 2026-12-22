/*
 * 11 · One thing after another
 *
 * An act can need another act. Nobody has to write down the order: whoever wants to rent a bike and has not paid the
 * deposit yet is asked for the deposit first.
 *
 * New: acts that need acts, changes, wait for an act
 */

import { act, agent, choices, date, ask, lookup, pick } from "../../src/index.ts";

/** Stands in for the rental's own system. */
export const makeRental = () => ({
  bikes: [
    { id: "b1", name: "city bike", price: 15 },
    { id: "b2", name: "e-bike", price: 35 },
  ],
  deposits: [] as { bike: string; key: string }[],
  rentals: [] as { bike: string; day: string; deposit: string }[],
  async list() {
    return this.bikes;
  },
  async charge(bike: string, key: string) {
    this.deposits.push({ bike, key });
    return `D-${this.deposits.length}`;
  },
  async rent(bike: string, day: string, deposit: string) {
    this.rentals.push({ bike, day, deposit });
  },
});

export default function makeAgent(rental = makeRental()) {
  const bikes = lookup("the bikes that they can rent", {
    do: async () => choices(await rental.list(), (b) => `${b.name}, $${b.price} a day`),
  });
  const bike = pick("the bike that they want", { bikes });
  const day = ask("the day they want it for", { as: date });

  const deposit = act("take the deposit of 50 dollars for a bike", {
    needs: { bike },
    confirm: "There is a deposit of $50 for the {bike}. You get it back afterwards. Shall I charge the card that we have on file?",
    // For an act this is said as soon as it starts, and not only if it takes long.
    wait: "Charging your card.",
    do: async ({ bike }, { key }) => rental.charge(bike.id, key),
    done: "Thank you, I have your deposit.",
    // Normally all that was looked up is out of date after an act, except for secrets, and what they had chosen is used
    // up. This one changes nothing of that, so they do not have to choose their bike a second time.
    changes: [],
  });

  const rent = act("rent a bike for a day", {
    // The result of the deposit, its number, is there for `do`.
    needs: { bike, day, deposit },
    confirm: "The {bike}, on {day}. Shall I book it?",
    do: async ({ bike, day, deposit }) => {
      await rental.rent(bike.id, day, deposit);
    },
    done: "Your bike is booked. Enjoy the ride!",
  });

  return agent({
    role: "You are Penny, the AI assistant of Harbour Bikes. You are cheerful and brief.",
    opening: "Harbour Bikes, this is Penny, the AI assistant. Where are you off to?",
    can: { rent, bikes },
    knows: { helmets: "Helmets are free.", hours: "Pick up from 9 AM, and return by 6 PM." },
  });
}
