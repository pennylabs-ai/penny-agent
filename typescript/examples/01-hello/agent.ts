/*
 * 01 · Hello
 *
 * An agent that only talks. It has a role, first words, and a few things that it knows.
 *
 * New: agent, role, opening, knows
 */

import { agent } from "../../src/index.ts";

export default agent({
  // Who it is. The model reads this, so say it to the model: "You are …".
  role: "You are Penny, the AI guide of the Harbour Museum. You are cheerful and brief.",

  // Its first words, said exactly like this.
  opening: "Hello, this is Penny, the AI guide of the Harbour Museum. What would you like to know?",

  // All that it knows about the museum. If they ask for anything else, it is to say that it does not know:
  // that, and other good manners, are built in.
  knows: {
    hours: "Open Tuesday to Sunday, 10 AM to 6 PM. Closed on Mondays.",
    tickets: "Adults $12, children under 12 free. Tickets are sold at the door.",
    café: "On the top floor, with a view of the harbour.",
  },
});
