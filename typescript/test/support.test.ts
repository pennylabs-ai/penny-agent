import assert from "node:assert/strict";
import { test } from "node:test";
import { makeClinic, makeReceptionist } from "../examples/13-support/agent.ts";
import { Stage } from "./stage.ts";

const wants = { say: "Of course. What's your phone number and date of birth?", note: { want: "reschedule", asked: ["phone", "birthday"] } };
const identifies = {
  say: "Thanks, Sam.",
  note: {
    facts: [
      { fact: "phone", value: "555 0100", quote: "555 0100" },
      { fact: "birthday", value: "1990-03-04", quote: "4 March 1990" },
    ],
  },
};
const asksDay = { say: "I see your cleaning on Tuesday. Which day would suit you better?", note: { asked: ["day"] } };
const choosesDay = {
  say: "Let me look.",
  note: {
    facts: [
      { fact: "day", value: "Thursday afternoon", quote: "Thursday afternoon" },
      { fact: "visit", value: "cleaning on Tuesday at 9 AM", quote: "my cleaning" },
    ],
  },
};
const offers = { say: "I have Thursday at 3:30 PM. Would that work?", note: { asked: ["time"] } };
const choosesTime = {
  say: "Great.",
  note: { facts: [{ fact: "time", value: "Thursday at 3:30 PM", quote: "that works" }] },
};

const toConfirmation = async (read: () => "yes" | "no" | "other", ...rest: object[]) => {
  const clinic = makeClinic();
  const stage = new Stage(makeReceptionist(clinic), {
    read,
    script: [wants, identifies, asksDay, choosesDay, offers, choosesTime, ...rest],
  });
  await stage.begin();
  await stage.says("Hi, I need to move my cleaning");
  await stage.says("555 0100, born 4 March 1990");
  await stage.says("Thursday afternoon for my cleaning");
  await stage.says("Yes that works");
  assert.match(stage.reply, /I'll move your cleaning on Tuesday at 9 AM to Thursday at 3:30 PM\. Shall I go ahead\?$/);
  assert.equal(clinic.moves.length, 0);
  return { stage, clinic };
};

test("a visit is moved after a yes, exactly once", async () => {
  const { stage, clinic } = await toConfirmation(() => "yes", { say: "Never spoken.", note: {} }, { say: "Anything else?" });
  await stage.says("yeah perfect, thanks");
  assert.deepEqual(clinic.moves.map((m) => m.to), ["Thursday at 3:30 PM"]);
  assert.doesNotMatch(stage.transcript, /Never spoken/);
  assert.match(stage.reply, /^Moving that now\. Done\. Your visit is now on Thursday at 3:30 PM\. Anything else\?$/);
  assert.deepEqual(stage.errors, []);
});

test("an answer without a single word is an answer", async () => {
  const { stage, clinic } = await toConfirmation(() => "yes", { say: "Never spoken." }, { say: "Anything else?" });
  await stage.says("👍");
  assert.deepEqual(stage.model.exchanges.map((e) => e.reply), ["👍"]);
  assert.equal(clinic.moves.length, 1);
});

test("a no does nothing, and the same question is not put again", async () => {
  const { stage, clinic } = await toConfirmation(() => "no", { say: "No problem. What would suit you better?", note: { want: "reschedule" } });
  await stage.says("hmm, no");
  assert.equal(clinic.moves.length, 0);
  assert.equal(stage.reply, "No problem. What would suit you better?");
});

test("a side question is answered, and then the confirmation comes back", async () => {
  const { stage, clinic } = await toConfirmation(() => "other", { say: "Yes, we take Delta." });
  await stage.says("Do you take Delta?");
  assert.equal(clinic.moves.length, 0);
  assert.match(stage.reply, /^Yes, we take Delta\. I'll move your cleaning .* Shall I go ahead\?$/);
});

test("a correction makes the old confirmation void", async () => {
  const { stage, clinic } = await toConfirmation(() => "other", {
    say: "Friday, sure.",
    note: { facts: [{ fact: "time", value: "Friday at 11 AM", quote: "Friday" }] },
  });
  await stage.says("yes but make it Friday");
  assert.equal(clinic.moves.length, 0);
  assert.match(stage.reply, /to Friday at 11 AM\. Shall I go ahead\?$/);
});

test("health results stay out of the prompt until the notice has been heard and they are identified", async () => {
  const stage = new Stage(makeReceptionist(), {
    script: [
      { say: "I can look at that. Your phone number and date of birth?", note: { want: "results", asked: ["phone", "birthday"] } },
      identifies,
      { say: "There is one small cavity, nothing urgent." },
    ],
  });
  await stage.begin();
  await stage.says("What did my check-up show?");
  await stage.says("555 0100, born 4 March 1990");
  assert.match(stage.transcript, /this call is recorded[\s\S]*one small cavity/);
  const prompts = stage.model.requests.map((r) => JSON.stringify(r.prompt));
  assert.deepEqual(prompts.map((p) => p.includes("cavity")), [false, false, true]);
  assert.ok(prompts.every((p) => !p.includes('"p1"') && !p.includes("p1")), "the record id is secret");
});

test("three wrong identities are the end of it", async () => {
  const wrong = (year: string) => ({
    say: "Let me check.",
    note: { facts: [{ fact: "phone", value: "555 0100", quote: "555 0100" }, { fact: "birthday", value: `${year}-03-04`, quote: year }] },
  });
  const again = { say: "I can't find you. Could you check the date?", note: { asked: ["birthday"] } };
  const stage = new Stage(makeReceptionist(), {
    script: [wants, wrong("1991"), again, wrong("1992"), again, wrong("1993"), { say: "I'm sorry, I can't find your record.", note: { human: true } }],
  });
  await stage.begin();
  await stage.says("Move my cleaning");
  await stage.says("555 0100, 1991");
  await stage.says("555 0100, 1992");
  await stage.says("555 0100, 1993");
  assert.match(stage.transcript, /handed to a person/);
  assert.equal(stage.state.failures.length, 3);
});

test("the opening is spoken at once, without the model", async () => {
  const stage = await new Stage(makeReceptionist()).begin();
  assert.deepEqual(stage.heard, [{ at: 0, who: "penny", text: "Hi, this is Penny, the AI assistant at Elm Dental. How can I help?" }]);
  assert.equal(stage.model.requests.length, 0);
});

test("what the person did not say is not taken down", async () => {
  const stage = new Stage(makeReceptionist(), {
    script: [
      { say: "Sure.", note: { facts: [{ fact: "phone", value: "555 0199", quote: "555 0199" }], want: "reschedule" } },
      { say: "What's your phone number?", note: { asked: ["phone"] } },
    ],
  });
  await stage.begin();
  await stage.says("Please move my cleaning");
  assert.equal(stage.talk.known.some((k) => k.fact === "phone"), false);
  assert.match(stage.model.requests[1]!.prompt.situation, /They did not say/);
});
