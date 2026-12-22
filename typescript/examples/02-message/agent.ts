/*
 * 02 · A message
 *
 * An agent that does something. It needs a name and a number, reads them back, and runs your code after a yes.
 *
 * New: ask, act, needs, confirm, do, done, can
 */

import { act, agent, ask } from "../../src/index.ts";

/** Stands in for your own system. Yours would call an API or a database here, so it is async. */
export const callbacks = {
  list: [] as { name: string; phone: string }[],
  async add(name: string, phone: string) {
    this.list.push({ name, phone });
  },
};

// Everything that an agent can know or do is a fact. `ask` makes one that people tell us. The text says what it is,
// and the model reads it.
const name = ask("their name");
const phone = ask("the phone number to call them back on");

// An `act` changes something. It says what it needs first, and that is all there is to say about the order of things:
// if they give their number before their name, or both at once, that is fine too.
const callBack = act("have somebody call them back", {
  // The names that you use here are the ones that count below: in the lines, in what `do` receives, and in your logs.
  needs: { name, phone },

  // Said word for word when everything is there. If they correct something, it is said again with the new value. It has to
  // name all that they have told you, so that they can hear what is wrong. If it does not, the agent does not start.
  confirm: "Somebody will call {name} back on {phone}. Is that right?",

  // Your code. It runs once, after a yes, with exactly the values that were read back. The conversation goes on while it
  // works. After half a minute it counts as having gone wrong: 14 shows what happens then, and how to give it longer.
  do: async ({ name, phone }) => {
    await callbacks.add(name, phone);
  },

  // Said when your code has returned. Whatever the model wanted to say after the yes is dropped, so it does not announce
  // something that has not happened yet.
  done: "Thank you. You will get a call within the hour.",
});

export default agent({
  role: "You are Penny, the AI assistant of Bright Plumbing. You are friendly and brief.",
  opening: "Bright Plumbing, this is Penny, the AI assistant. How can I help?",
  // What people can ask for. The names are up to you. The model and your logs use them.
  can: { callBack },
  knows: { hours: "We work Monday to Friday, 7 AM to 5 PM." },
});
