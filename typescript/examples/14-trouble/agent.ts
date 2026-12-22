/*
 * 14 · When things go wrong
 *
 * Systems are slow, or down, or fail halfway. The engine keeps the conversation going and never pretends.
 *
 * New: limit, errors, fallback
 */

import { act, agent, ask, choices, lookup, no, pick } from "../../src/index.ts";

/** Stands in for a taxi company's dispatch, with trouble that you can switch on. */
export const makeDispatch = (trouble: { slow?: boolean; down?: boolean } = {}) => ({
  booked: [] as string[],
  async cars(from: string) {
    // Longer than anyone would wait, so the lookup below gives up on it.
    if (trouble.slow) await new Promise((done) => setTimeout(done, 20_000).unref());
    if (from === "") return no("there is no such place");
    return ["in 5 minutes", "in 20 minutes"];
  },
  async book(car: string, key: string) {
    if (trouble.down) throw new Error("the connection was lost"); // Before or after it was booked? Nobody knows.
    this.booked.push(`${car} ${key}`);
  },
});

export default function makeAgent(dispatch = makeDispatch()) {
  const pickup = ask("the address where the taxi should pick them up");

  const cars = lookup("when a taxi can be there", {
    needs: { pickup },
    wait: "I'm checking which cars are near you.",
    // In milliseconds, for one attempt. Without it, that is half a minute in a chat and 15 seconds on the phone. Looking
    // something up again does no harm, so the engine makes three attempts before it counts as failed and the model tells
    // them so. If an answer comes after all, it is used.
    limit: 4000,
    do: async ({ pickup }) => choices(await dispatch.cars(pickup), (time) => time),
  });
  const time = pick("when they want it", { cars });

  const book = act("book a taxi", {
    needs: { pickup, time },
    confirm: "A taxi at {pickup}, {time}. Shall I book it?",
    // If this throws or takes too long, nobody knows whether it was done. An act is not tried again, because two taxis
    // might come, and the model tells them how it is. `no("…")` is different: then it was certainly not done.
    do: async ({ time }, { key }) => dispatch.book(time, key),
    done: "It's on its way.",
  });

  return agent({
    role: "You are Penny, the AI dispatcher of Yellow Cabs. You are quick and calm.",
    opening: "Yellow Cabs, this is Penny, the AI dispatcher. Where can we pick you up?",
    can: { book, cars },
    human: true,
    guidance: ["If something does not work, say so plainly and offer to connect them with a colleague."],
    // Said word for word if the model itself cannot be reached.
    fallback: "Sorry, I have trouble hearing you. Could you say that again?",
  });
}
