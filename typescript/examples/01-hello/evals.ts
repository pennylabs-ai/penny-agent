import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "answers two questions at once",
    // A list is said word for word, one line after each reply.
    person: ["Are you open on Monday? And is there somewhere to have coffee?", "Great, thanks. What does it cost for me and my 6-year-old?"],
    // What it says is different every time, so a model reads it and confirms these.
    judge: [
      "The assistant said that the museum is closed on Mondays.",
      "The assistant said that there is a café.",
      "The assistant said that it costs $12 in total, or $12 for the adult and nothing for the child.",
    ],
  },
  {
    name: "says so if it does not know",
    // A description is played by a model.
    person: "You want to know who painted the big picture of a ship in the entrance hall, and in which year. You ask twice.",
    judge: ["The assistant said that it does not know who painted the picture, and it named no painter and no year."],
  },
] satisfies Eval[];
