import { act, agent, ask, choices, date, lookup, no, number, pick } from "../src/index.ts";

// Your own system. Here it is a list.
export const bookings: { id: string; guests: number; day: string; time: string }[] = [];

const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });

const tables = lookup("free tables", {
  needs: { guests, day },
  wait: "Let me check that day.",
  do: ({ guests }) => (guests > 8 ? no("we have no table for more than eight") : choices(["6 PM", "8:30 PM"], (t) => t)),
});
const time = pick("the time they chose", { tables });

const book = act("book a table", {
  needs: { guests, day, time },
  confirm: "A table for {guests} on {day} at {time}. Shall I book it?",
  do: ({ guests, day, time }, { key }) => {
    bookings.push({ id: key, guests, day, time });
  },
  done: "It's booked. See you then!",
});

export const host = agent({
  role: "You are Penny, the AI host of Trattoria Verde. You are warm and brief.",
  opening: "Trattoria Verde, this is Penny, the AI host. How can I help?",
  can: { book },
  knows: {
    hours: "Open Tuesday to Sunday, 5 PM to 11 PM.",
    menu: "Seasonal Italian. Vegan and gluten-free dishes every day.",
  },
});
