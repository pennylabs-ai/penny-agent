/*
 * 05 · Choosing from a list
 *
 * Your code offers what there is, and they choose. The model can only note what is on the list, so nobody gets a place
 * in a class that does not exist.
 *
 * New: choices, pick, key
 */

import { act, agent, ask, choices, lookup, pick } from "../../src/index.ts";

/** Stands in for the timetable and the bookings of a yoga studio. */
export const makeStudio = () => ({
  timetable: [
    { id: 1, name: "Slow Flow", at: "Tuesday at 7 PM", free: 4 },
    { id: 2, name: "Power Yoga", at: "Tuesday at 8 PM", free: 0 },
    { id: 3, name: "Slow Flow", at: "Saturday at 10 AM", free: 1 },
  ],
  bookings: [] as { id: string; class: number; name: string }[],
  async freeClasses() {
    return this.timetable.filter((c) => c.free > 0);
  },
  async book(id: string, chosen: number, name: string) {
    this.bookings.push({ id, class: chosen, name });
    this.timetable.find((c) => c.id === chosen)!.free--;
  },
});

/** A function makes the agent, so that every test can give it a studio of its own. */
export default function makeAgent(studio = makeStudio()) {
  // The first argument is the list for your code, and the second says how to read an item aloud. No two may read the same.
  const classes = lookup("the classes this week that have a free place", {
    do: async () => choices(await studio.freeClasses(), (c) => `${c.name} on ${c.at}`),
  });

  // "The one on Saturday" is enough. The model works out which one that is.
  const chosen = pick("which class they want to come to", { classes });
  const name = ask("their name");

  // An act may change what there is to choose from. So the list is out of date afterwards, and it is looked up again when
  // it is needed next.
  const join = act("book a place in a class", {
    needs: { chosen, name },
    confirm: "A place in {chosen} for {name}. Shall I book it?",
    // What they chose is the whole item, with its id. The `key` is different for every start: hand it to whatever does
    // the work, so that a repeated request does not book twice.
    do: async ({ chosen, name }, { key }) => {
      await studio.book(key, chosen.id, name);
    },
    done: "You're in. See you at {chosen}!",
  });

  return agent({
    role: "You are Penny, the AI assistant of a yoga studio. You are calm and warm.",
    opening: "Hello, this is Penny, the studio's AI assistant. Would you like to join a class?",
    can: { join, classes },
  });
}
