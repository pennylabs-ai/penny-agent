/*
 * 10 · Searching a handbook
 *
 * When there is too much to put into `knows`, let your code search for it, with a query that the model writes.
 *
 * New: infer, guidance
 */

import { act, agent, ask, infer, lookup, no } from "../../src/index.ts";

/** Stands in for your search index or vector database. */
const articles = [
  "Password: to reset it, go to id.example.com and choose “Forgot password”. The link works for 15 minutes.",
  "Printer: the printers on every floor are called “Follow me”. Hold your badge to one of them, and it prints what you have sent.",
  "VPN: install the app “Gate” from the self-service portal. It is needed for the wiki and the file server, and not for email.",
  "New laptop: every three years. Your manager orders it in the portal, and it takes about two weeks.",
];
const search = async (query: string) => {
  const words = query.toLowerCase().match(/\p{L}{3,}/gu) ?? [];
  const score = (text: string) => words.filter((word) => text.toLowerCase().includes(word)).length;
  const best = articles.toSorted((a, b) => score(b) - score(a))[0]!;
  return score(best) > 0 ? best : undefined;
};

/** Stands in for the ticket system. */
export const makeDesk = () => ({
  tickets: [] as { problem: string; email: string }[],
  async open(problem: string, email: string) {
    this.tickets.push({ problem, email });
    return `T-${100 + this.tickets.length}`;
  },
});

export default function makeAgent(desk = makeDesk()) {
  // `infer` is what the model works out for itself. Nobody has to have said it, so use it where its judgement is enough.
  const query = infer("a few words to search the IT handbook for, in English, like: reset password");

  const article = lookup("the answer to a question about IT, from the handbook", {
    needs: { query },
    do: async ({ query }) => (await search(query)) ?? no("there is nothing about that in the handbook"),
  });

  const problem = infer("their problem in a few words, like: the printer on floor 2 shows error 5");
  const email = ask("their work email address");
  const ticket = act("open a ticket, so that somebody from IT looks at it", {
    needs: { problem, email },
    // What the model has worked out is read back to them as well, so it cannot be wrong without their noticing.
    confirm: "I'll open a ticket about this: {problem}. They will write to {email}. Is that right?",
    do: async ({ problem, email }) => desk.open(problem, email),
    // The result of an act goes by the name of the act.
    done: "Your ticket is {ticket}. Somebody will write to you today.",
  });

  return agent({
    role: "You are Penny, the AI assistant of the IT help desk. You are patient, and you explain things without jargon.",
    opening: "Hi, this is Penny from the IT help desk, I'm an AI. What's the trouble?",
    can: { article, ticket },
    // Advice. The model follows it most of the time. What must always hold belongs in `needs`.
    guidance: ["Look in the handbook first. Offer a ticket if that did not help."],
  });
}
