/*
 * 03 · Kinds of values
 *
 * People say "tomorrow" and "four and a half kilos". Your code gets a date and a number.
 *
 * New: as, number, date, oneOf, yesNo, answered, a kind of your own
 */

import { act, agent, answered, ask, date, type Kind, number, oneOf, yesNo } from "../../src/index.ts";

type Pickup = { parcels: number; day: string; size: "small" | "medium" | "large"; fragile: boolean; weight: number };

/** Stands in for the couriers' own system. */
export const couriers = {
  pickups: [] as Pickup[],
  async send(pickup: Pickup) {
    this.pickups.push(pickup);
  },
};

// `as` says what kind of value it has to be. If what they say does not fit, the model sorts that out with them.
const parcels = ask("how many parcels there are", { as: number });
const day = ask("the day to collect them", { as: date }); // Your code gets "2027-01-14". People hear "Thursday, January 14, 2027".
const size = ask("the size of the largest parcel", { as: oneOf("small", "medium", "large") });
const fragile = ask("whether anything in them can break", { as: yesNo });

/** A kind of your own: how the model has to write it, and what to make of that. */
const kilos: Kind<number> = {
  hint: "a weight in kilograms, like 2.5",
  read(written) {
    const weight = Number(written);
    // `undefined` means that it does not work. The model is told so, with the hint.
    return weight > 0 && weight <= 500 ? { value: weight, text: `${weight} kg` } : undefined;
  },
};
const weight = ask("how much they weigh together", { as: kilos });

const collect = act("send a courier to collect parcels", {
  // A yes/no that is needed has to be a yes, which is right for "whether they agree". Here a no is just as good, as
  // long as they have answered.
  needs: { parcels, day, size, weight, fragile: answered(fragile) },
  confirm: "Number of parcels: {parcels}. The largest is {size}, and together they weigh {weight}. Fragile: {fragile}. A courier comes on {day}. Is that right?",
  // Every value has its type: hover over them in your editor.
  do: async ({ parcels, day, size, weight, fragile }) => {
    await couriers.send({ parcels, day, size, weight, fragile });
  },
  done: "The courier is booked for {day}.",
});

export default agent({
  role: "You are Penny, the AI assistant of Swift Couriers. You are quick and friendly.",
  opening: "Swift Couriers, this is Penny, the AI assistant. What can I do for you?",
  can: { collect },
});
