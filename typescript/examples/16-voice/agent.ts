/*
 * 16 · On the phone
 *
 * The same kind of agent, spoken. What is new is in call.ts, which holds a call with a pretend phone line, and shows what
 * was heard, and when: `node examples/16-voice/call.ts`.
 *
 * New: Voice, speaking, maybe, delays
 */

import { act, agent, ask, choices, lookup, pick } from "../../src/index.ts";

/** Stands in for the garage's calendar. */
export const makeGarage = () => ({
  free: ["Monday at 8 AM", "Monday at 2 PM", "Wednesday at 10 AM"],
  booked: [] as { at: string; plate: string }[],
  async freeTimes() {
    await new Promise((done) => setTimeout(done, 1200)); // Real calendars take their time.
    return this.free;
  },
  async book(at: string, plate: string) {
    this.booked.push({ at, plate });
    this.free = this.free.filter((time) => time !== at);
  },
});

export default function makeAgent(garage = makeGarage()) {
  const slots = lookup("free times for an inspection", {
    // On the phone a silence of a second feels long. `Voice` brings a pace of its own, so this is said after 0.8 seconds.
    // If they have heard a few words by then, they know that somebody is there, and it takes six seconds more.
    wait: "Let me look at the calendar.",
    do: async () => choices(await garage.freeTimes(), (time) => time),
  });
  const slot = pick("the time that suits them", { slots });
  const plate = ask("their licence plate");

  const book = act("book an inspection for a car", {
    needs: { slot, plate },
    confirm: "An inspection on {slot} for the car {plate}. Say yes, or press one.",
    do: async ({ slot, plate }) => {
      await garage.book(slot, plate);
    },
    done: "You're booked for {slot}. See you then.",
  });

  return agent({
    role: "You are Penny, the AI assistant of Miller's Garage, on the phone. You are friendly and to the point.",
    opening: "Miller's Garage, this is Penny, the AI assistant. How can I help?",
    can: { book, slots },
    knows: { price: "An inspection costs $90 and takes an hour.", address: "12 Mill Road, behind the station." },
  });
}
