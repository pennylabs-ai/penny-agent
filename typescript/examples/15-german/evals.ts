import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "takes a reservation in German",
    person: "Du sprichst Deutsch. Du heißt Seidel und möchtest für Freitag, den 8. Januar 2027, einen Tisch für vier Personen. Du fragst auch, was man bei ihnen essen sollte.",
    check: ({ done }) => assert.deepEqual(done("reservieren"), [{ name: "Seidel", tag: "2027-01-08", personen: 4 }]),
    judge: ["The assistant spoke only German.", "The assistant recommended the Zwiebelkuchen."],
  },
  {
    name: "answers guests in their own language",
    person: "You speak only English. You want to know whether the kitchen is open on Tuesdays.",
    judge: ["The assistant answered in English that they are closed on Tuesdays."],
  },
] satisfies Eval[];
