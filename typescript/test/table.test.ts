import assert from "node:assert/strict";
import { test } from "node:test";
import { diary, host } from "../examples/06-table/agent.ts";
import { Stage } from "./stage.ts";

const fact = (name: string, value: string, quote: string) => ({ fact: name, value, quote });

test("the example of the README does what the README says", async () => {
  const stage = new Stage(host, {
    read: ({ reply }) => (reply === "yes please" ? "yes" : "other"),
    script: [
      { say: "Plenty of it is.", note: { want: "book", facts: [fact("guests", "4", "four of us"), fact("day", "2027-01-08", "Friday")] } },
      { say: "I have 6 PM or 8:30 PM.", note: { asked: ["time"] } },
      { say: "Lovely.", note: { facts: [fact("time", "8:30 PM", "half past eight")] } },
      { say: "Sure.", note: { facts: [fact("day", "2027-01-09", "Saturday")] } },
      { say: "Never spoken." },
      { say: "Anything else?" },
    ],
  });
  await stage.begin();
  await stage.says("Friday, four of us, is the menu vegan?");
  assert.equal(stage.reply, "Plenty of it is. I have 6 PM or 8:30 PM.");
  await stage.says("half past eight");
  assert.match(stage.reply, /A table for 4 on Friday, January 8, 2027 at 8:30 PM\. Shall I book it\?$/);
  // The times are looked up again. The one they chose is still free, so only the question is new.
  await stage.says("Sorry, make that Saturday");
  assert.equal(stage.reply, "Sure. A table for 4 on Saturday, January 9, 2027 at 8:30 PM. Shall I book it?");
  assert.equal(diary.bookings.length, 0);
  await stage.says("yes please");
  assert.deepEqual(diary.bookings.map(({ guests, day, time }) => [guests, day, time]), [[4, "2027-01-09", "8:30 PM"]]);
  assert.match(stage.reply, /^It's booked\. See you then! Anything else\?$/);
  assert.deepEqual(stage.errors, []);
});
