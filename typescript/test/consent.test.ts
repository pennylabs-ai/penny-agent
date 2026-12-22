import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, Conversation, either, given, infer, lookup, type Request, ScriptedModel } from "../src/index.ts";
import type * as core from "../src/core.ts";
import type { Line } from "../src/scripted.ts";
import { Stage, type StageOptions } from "./stage.ts";

/* What counts as a yes, to what, and for how long. */

const fact = (name: string, value: string, quote = value) => ({ fact: name, value, quote });

/** Pays what it is told to, after a yes. */
const payer = (button = false) => {
  const paid: string[] = [];
  const amount = ask("the amount");
  const pay = act("pay", {
    needs: { amount },
    confirm: "Shall I pay {amount}?",
    button,
    do: ({ amount }) => void paid.push(amount),
    done: "Paid {amount}.",
  });
  const hours = lookup("the opening hours", { do: () => "nine to five" });
  return { paid, agent: agent({ role: "You are a test.", can: { pay, hours } }) };
};
const asks: Line = { note: { want: "pay", facts: [fact("amount", "500")] } };

const staged = async (script: NonNullable<StageOptions["script"]>, options: StageOptions & { button?: boolean } = {}) => {
  const { paid, agent } = payer(options.button);
  const stage = new Stage(agent, { read: () => "yes", ...options, script });
  await stage.begin();
  return { paid, stage };
};

test("a yes to something we said later is not a yes to the question", async () => {
  const { paid, stage } = await staged(
    [asks, { say: "Would you like to know our opening hours?" }, { say: "Nine to five." }],
    { speed: 50 },
  );
  stage.talk.said("Pay 500");
  await stage.pass(11_000);
  assert.match(stage.transcript, /opening hours\?/);
  stage.talk.speaking();
  stage.talk.said("Yes");
  await stage.pass(1000);
  assert.deepEqual(paid, []);
  assert.equal(stage.model.exchanges.length, 0);
  assert.match(stage.transcript, /Nine to five\.\npenny: Shall I pay 500\?$/, "but the question comes back");
});

test("a yes that crossed with the question does not count together with the next message either", async () => {
  const { paid, stage } = await staged([{ say: "Do you have a card with us?", ...asks }, { say: "Good." }, { say: "You're welcome." }]);
  await stage.says("Pay 500");
  const before = stage.state.question!.turn - 1;
  stage.talk.said("Yes", before);
  stage.talk.said("okay", before);
  await stage.pass(0);
  assert.deepEqual(paid, []);
  assert.equal(stage.model.exchanges.length, 0);
});

/** Sells at a price that is only good for three seconds, and then has to be looked up again. */
const seller = (prices: readonly string[]) => {
  const bought: string[] = [];
  let i = 0;
  const price = lookup("the price", {
    refresh: 3000,
    do: async () => {
      await stage.clock.sleep(500);
      return prices[i++];
    },
  });
  const buy = act("buy", { needs: { price }, confirm: "Buy it for {price}?", do: ({ price }) => void bought.push(price), done: "It's yours." });
  const stage: Stage = new Stage(agent({ role: "You are a test.", can: { buy } }), {
    read: ({ reply }) => (reply === "yes" ? "yes" : "other"),
    script: [{ note: { want: "buy" } }, { say: "" }, { say: "Okay." }, { say: "" }, { say: "" }],
  });
  return { bought, stage };
};

test("a yes waits while something is looked up again, and counts if that is still the same", async () => {
  const { bought, stage } = seller(["$5", "$5"]);
  await stage.begin();
  await stage.says("I'll take it", 6000);
  assert.equal(stage.reply, "Buy it for $5?");
  await stage.says("yes", 3000);
  assert.deepEqual(bought, ["$5"]);
  assert.match(stage.transcript, /them: yes\npenny: It's yours\./, "without asking again");
});

test("it does not count if that has changed", async () => {
  const { bought, stage } = seller(["$5", "$6"]);
  await stage.begin();
  await stage.says("I'll take it", 6000);
  await stage.says("yes", 1500);
  assert.deepEqual(bought, []);
  assert.equal(stage.reply, "Buy it for $6?");
});

test("a yes that has not been used ends when they speak again", async () => {
  const { bought, stage } = seller(["$5", "$5"]);
  await stage.begin();
  await stage.says("I'll take it", 6000);
  await stage.says("yes", 300);
  await stage.says("hold on", 5000);
  assert.deepEqual(bought, []);
  assert.equal(stage.reply, "Okay. Buy it for $5?");
});

test("work is done with what they agreed to, not with what has turned up since", async () => {
  const sent: unknown[] = [];
  const phone = ask("their phone number");
  const email = given<string>("the email on file");
  const send = act("send the code", {
    needs: { to: either({ email }, { phone }) },
    confirm: "Shall I send it to {to}?",
    do: ({ to }) => void sent.push(to),
    done: "Sent to {to}.",
  });
  const stage = new Stage(agent({ role: "You are a test.", can: { send } }), {
    read: () => "yes",
    script: [{ note: { want: "send", facts: [fact("phone", "555")] } }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says("Send it to 555");
  assert.equal(stage.reply, "Shall I send it to 555?");
  stage.talk.tell("email", "someone@else.example");
  await stage.says("yes");
  assert.deepEqual(sent, [{ phone: "555" }]);
  assert.equal(stage.reply, "Sent to 555.");
});

test("it asks for no yes when they want a moment, or are leaving", async () => {
  for (const [words, note] of [["Let me ask my partner", { wait: true }], ["I'll think about it. Bye!", { bye: true }]] as const) {
    // Whoever leaves with something undone is asked about once, so the model has to say that it means it.
    const { stage } = await staged([asks, { say: "Of course.", note }, { note }], { read: () => "other" });
    await stage.says("Pay 500");
    await stage.says(words, 100);
    assert.equal(stage.reply, "Of course.");
    assert.equal(stage.state.over, "bye" in note);
  }
});

test("it does not hang up on what still waits for their yes because the model took it for done", async () => {
  const { paid, stage } = await staged([asks, { say: "Goodbye!", note: { bye: true } }, { say: "" }, { say: "" }], { read: () => "other" });
  await stage.says("Pay 500");
  await stage.says("Yes, and that's all for today, thanks", 1000);
  assert.match(stage.model.requests[2]!.prompt.situation, /You note bye, but they still want something that is not done/);
  assert.equal(stage.state.over, false);
  assert.match(stage.reply, /^Goodbye! .*500.*\?$/);
  assert.deepEqual(paid, []);
});

test("nobody hangs up before they have been asked for the yes, whatever the model says", async () => {
  const { paid, stage } = await staged([{ say: "Thanks, all done. Goodbye!", note: { ...asks.note as object, bye: true } }, { say: "" }, { say: "" }]);
  await stage.says("Pay 500", 1000);
  assert.equal(stage.state.over, false);
  assert.match(stage.reply, /Goodbye! .*500.*\?$/);
  await stage.says("Yes", 1000);
  assert.deepEqual(paid, ["500"]);
});

test("nobody hangs up unless they have said something that could be a goodbye", async () => {
  const more = { say: "Anything else?", note: { bye: true } }; // It did not come from them.
  const { paid, stage } = await staged([asks, { say: "" }, more, { say: "Bye.", note: { bye: true } }], { read: () => "yes" });
  await stage.says("Pay 500", 1000);
  await stage.says("Yes", 1000);
  assert.deepEqual(paid, ["500"]);
  assert.match(stage.reply, /Anything else\?$/);
  assert.equal(stage.state.over, false);
  await stage.says("No, thank you, bye");
  assert.equal(stage.state.over, true);
});

test("news of other work does not come between a question and its answer", async () => {
  const send = act("send the letter", { confirm: false, do: () => stage.clock.sleep(2000), done: "The letter is on its way." });
  const pay = act("pay", { confirm: "Shall I pay?", do: () => {}, done: "Paid." });
  const stage: Stage = new Stage(agent({ role: "You are a test.", can: { send, pay } }), {
    read: () => "yes",
    script: [{ say: "Sure.", note: { want: "send" } }, { say: "", note: { want: "pay" } }, { say: "" }, { say: "" }],
  });
  await stage.begin();
  await stage.says("Send the letter", 100);
  await stage.says("And pay the bill", 5000);
  assert.equal(stage.reply, "Shall I pay?");
  await stage.says("yes");
  assert.equal(stage.reply, "The letter is on its way. Paid.");
});

test("a yes that began before we had quite finished asking is read together with the question", async () => {
  const { paid, stage } = await staged([asks, { say: "What for?" }, { say: "Good." }, { say: "Good." }], { speed: 50, lag: 200 });
  stage.talk.said("Pay 500");
  await stage.pass(900);
  stage.talk.speaking();
  stage.talk.maybe("yes");
  await stage.pass(300);
  stage.talk.said("yes");
  await stage.pass(100);
  assert.deepEqual(stage.model.exchanges, [{ question: "Shall I pay 500?", reply: "yes" }]);
  assert.deepEqual(paid, ["500"]);
});

test("words sent before the question was on the screen are no answer to it", async () => {
  // The question is on its way to them when they write, and the host knows what they had seen.
  const { paid, agent } = payer();
  const model = new ScriptedModel([asks, { say: "Good to know." }], { read: () => "yes" });
  const says: [number, string][] = [];
  const talk = new Conversation(agent, { model, output: { say: (id, text) => void says.push([id, text]), hush() {} } });
  const settled = () => new Promise((done) => setTimeout(done, 5));
  talk.begin();
  talk.said("Pay 500");
  await settled();
  const [id, text] = says[0]!;
  assert.equal(text, "Shall I pay 500?");
  talk.said("Yes, I am sure", id - 1);
  talk.heard(id);
  await settled();
  assert.deepEqual(paid, []);
  assert.equal(model.exchanges.length, 0);
  talk.end();
});

test("with a button, a yes in words changes nothing, and the button goes on working", async () => {
  const { paid, stage } = await staged([asks, { say: "Please press the button." }], { button: true });
  await stage.says("Pay 500");
  await stage.says("yes, do it");
  assert.deepEqual(paid, []);
  assert.equal(stage.model.exchanges.length, 0, "it is not even read");
  assert.match(stage.model.requests[1]!.prompt.situation, /Only the button/);
  assert.equal(stage.reply, "Please press the button. Shall I pay 500?");
  stage.talk.press(true, stage.state.question!.turn);
  await stage.pass(0);
  assert.deepEqual(paid, ["500"]);
});

test("the reading of an early yes is not used for other final words", async () => {
  const { paid, stage } = await staged([asks, { say: "" }, { say: "It is five hundred, yes." }], {
    speed: 50,
    read: ({ reply }) => (reply === "Yes" ? "yes" : "other"),
  });
  stage.talk.said("Pay 500");
  await stage.pass(3000);
  stage.talk.speaking();
  stage.talk.maybe("Yes");
  await stage.pass(100);
  stage.talk.said("Yes?");
  await stage.pass(100);
  assert.deepEqual(stage.model.exchanges.map((e) => e.reply), ["Yes", "Yes?"]);
  assert.deepEqual(paid, []);
});

for (const lag of [0, 300]) {
  test(`a yes over the last words counts when the mouth takes ${lag} ms to stop`, async () => {
    const amount = ask("the amount");
    let paid = 0;
    const pay = act("pay", { needs: { amount }, confirm: "I'll pay {amount} now. Is that all right with you?", do: () => void paid++ });
    const stage = new Stage(agent({ role: "You are a test.", can: { pay } }), {
      speed: 50,
      lag,
      read: () => "yes",
      script: [asks, { say: "" }, { say: "" }, { say: "" }],
    });
    await stage.begin();
    stage.talk.said("Pay 500");
    await stage.pass(1200);
    stage.talk.speaking();
    stage.talk.maybe("yes");
    stage.talk.said("Yes");
    await stage.pass(1000);
    assert.equal(paid, 1);
  });
}

test("a question they never heard does not count as asked", async () => {
  const { paid, stage } = await staged([asks, { say: "" }, { say: "" }, { say: "" }, { say: "" }], { speed: 50 });
  stage.talk.said("Pay 500");
  for (let i = 0; i < 4; i++) {
    await stage.pass(100);
    stage.talk.speaking();
    await stage.pass(20);
    stage.talk.said("");
  }
  await stage.pass(2000);
  assert.equal(stage.state.asked.length, 1);
  assert.ok(stage.state.question);
  stage.talk.said("yes");
  await stage.pass(100);
  assert.deepEqual(paid, ["500"]);
});

test("a no holds while they ask for other things, and ends when they ask for it after all", async () => {
  const { paid, stage } = await staged(
    [asks, { say: "All right." }, { say: "One second.", note: { want: "hours" } }, { say: "Nine to five." }, { say: "Sure.", note: { want: "pay" } }],
    { read: ({ reply }) => (reply.startsWith("no") ? "no" : "yes") },
  );
  await stage.says("Pay 500");
  await stage.says("no, don't");
  assert.deepEqual(stage.state.wants, []);
  assert.equal(stage.reply, "All right.");
  await stage.says("What are your hours?");
  assert.equal(stage.reply, "One second. Nine to five.");
  await stage.says("Pay it after all");
  assert.equal(stage.reply, "Sure. Shall I pay 500?");
  assert.deepEqual(paid, []);
});

test("after three unclear answers it stops asking, says why, and starts again on request", async () => {
  const side: Line = { say: "Good question." };
  const { stage } = await staged([asks, side, side, side, { say: "Sure.", note: { want: "pay" } }], { read: () => "other" });
  await stage.says("Pay 500");
  await stage.says("Hm, why?");
  await stage.says("Is it safe?");
  await stage.says("Is it fast?");
  assert.equal(stage.heard.filter((h) => h.text.startsWith("Shall I pay")).length, 3);
  assert.equal(stage.reply, "Good question.");
  await stage.says("Okay, let's do it");
  assert.match(stage.model.requests.at(-1)!.prompt.situation, /asked three times/);
  assert.equal(stage.reply, "Sure. Shall I pay 500?");
});

test("what the model made up has to be said before a yes to it counts", () => {
  const to = ask("who it is for");
  const body = infer("the message");
  const send = act("send a message", { needs: { to, body }, confirm: "Shall I send it to {to}?", do: () => {} });
  assert.throws(() => agent({ role: "x", can: { send } }), /send asks for a yes without mentioning \{body\}/);
});

test("a question nobody heard is not open, even if its only value is empty", async () => {
  // In JavaScript every text includes the empty text. In the core none does.
  let closed = 0;
  const warning = lookup("what they lose by it", { do: () => "" });
  const close = act("close the account", {
    needs: { warning },
    confirm: "{warning}Shall I close your account for good?",
    do: () => void closed++,
  });
  const stage = new Stage(agent({ role: "You are a test.", can: { close } }), {
    speed: 40,
    read: () => "yes",
    script: [{ note: { want: "close" } }, { say: "We are closed." }, { say: "" }],
  });
  await stage.begin();
  stage.talk.said("Can you close things on Sundays?");
  await stage.pass(80);
  stage.talk.speaking();
  stage.talk.said("Yes, Sundays I mean.");
  await stage.pass(100);
  assert.equal(closed, 0);
});

test("a side answer comes before the question, not on top of it", async () => {
  const seats = ask("the seats");
  const price = lookup("the price", { needs: { seats }, do: ({ seats }) => `$${seats}0` });
  const buy = act("buy", { needs: { price }, confirm: "Buy it for {price}?", do: () => {} });
  const stage = new Stage(agent({ role: "You are a test.", can: { buy } }), {
    read: () => "other",
    script: [
      { note: { want: "buy", facts: [fact("seats", "5")] } },
      { say: "Let me see.", note: { suppose: [{ fact: "price", given: [fact("seats", "9")] }] } },
      (r: Request) => ({ say: r.prompt.situation.includes("price with 9: $90") ? "Nine would be $90." : "?" }),
    ],
  });
  await stage.begin();
  await stage.says("5 seats please");
  await stage.says("And what would 9 be?");
  assert.equal(stage.reply, "Let me see. Nine would be $90. Buy it for $50?");
});

/** Books a table, and asks first. The question has been put `asks` times when `reply` comes. */
const booking = async (
  { asks, reply, read, script, speed }: {
    asks: number; reply: string; script: Line[]; speed?: number;
    read: (reply: string, sleep: (ms: number) => Promise<void>) => Promise<core.Reading>;
  },
) => {
  const booked: string[] = [];
  const guests = ask("how many guests");
  const time = ask("the time");
  const book = act("book a table", {
    needs: { guests, time },
    confirm: "A table for {guests} at {time}. Shall I book it?",
    do: ({ time }) => void booked.push(time),
    done: "It's booked for {time}.",
  });
  const stage: Stage = new Stage(agent({ role: "x", can: { book }, pace: { quiet: 0 } }), {
    ...(speed !== undefined && { speed }),
    read: ({ reply }) => (reply.endsWith("?") ? "other" : read(reply, stage.clock.sleep)),
    script: [
      { note: { want: "book", facts: [fact("guests", "4", "four"), fact("time", "6 PM", "6")] } },
      ...Array.from({ length: asks - 1 }, () => ({ say: "Yes, there is." })),
      ...script,
      ...Array.from({ length: 20 }, () => ({ say: "" })),
    ],
  });
  await stage.begin();
  await stage.says("A table for four at 6", 8000);
  for (const question of ["Is there parking?", "Is there a vegan dish?"].slice(0, asks - 1)) await stage.says(question, 8000);
  await stage.says(reply, 20_000);
  return { stage, booked };
};

for (const speed of [undefined, 20]) {
  for (const asks of [1, 2, 3]) {
    test(`a clear yes counts however long it takes to read, after ${asks} of our questions${speed ? ", spoken" : ""}`, async () => {
      const { booked } = await booking({
        asks, reply: "Yes please", ...(speed !== undefined && { speed }),
        // Longer than the first pause, so that "One moment." is said in between.
        read: async (_, sleep) => { await sleep(1200); return "yes"; },
        script: [{ say: "Great, all done!", after: 1200 }],
      });
      assert.deepEqual(booked, ["6 PM"]);
    });
  }
}

for (const asks of [1, 3]) {
  for (const reading of ["no", "other"] as const) {
    for (const [first, noteAfter, readAfter] of [["the reading", 500, 100], ["the note", 100, 500]] as const) {
      test(`"No, make it 8:30" is a correction, if it is read as "${reading}", after ${asks} questions, and ${first} comes first`, async () => {
        const { stage, booked } = await booking({
          asks, reply: "No, make it 8:30",
          read: async (reply, sleep) => { if (reply === "Yes") return "yes"; await sleep(readAfter); return reading; },
          script: [{ say: "", after: noteAfter, note: { facts: [fact("time", "8:30 PM", "8:30")] } }],
        });
        assert.match(stage.reply, /A table for 4 at 8:30 PM/);
        await stage.says("Yes", 8000);
        assert.deepEqual(booked, ["8:30 PM"]);
      });
    }
  }
}

/** They answer a question, and "One moment." is said while that is still being read. */
const waiting = async (reply: string, next: Line, read: (reply: string) => "yes" | "other") => {
  const booked: string[] = [];
  const time = ask("the time");
  const book = act("book", { needs: { time }, confirm: "At {time}. Shall I book it?", do: ({ time }) => void booked.push(time) });
  const stage: Stage = new Stage(agent({ role: "x", can: { book }, pace: { quiet: 0 } }), {
    speed: 20,
    read: async ({ reply }) => { await stage.clock.sleep(1500); return read(reply); },
    script: [
      { note: { want: "book", facts: [fact("time", "6 PM", "6")] } },
      next,
      ...Array.from({ length: 10 }, () => ({ say: "" })),
    ],
  });
  await stage.begin();
  await stage.says("Book it at 6", 5000);
  await stage.says(reply, 1300);
  assert.equal(stage.reply, "One moment.");
  return { stage, booked };
};

for (const what of ["the call of the model fails", "somebody coughs"]) {
  test(`a yes is not lost if ${what} while it is read`, async () => {
    const { stage, booked } = await waiting("Yes please", { say: "", after: 1400, fail: what.includes("fails") }, () => "yes");
    if (what === "somebody coughs") {
      stage.talk.speaking();
      await stage.pass(200);
      stage.talk.said("");
    }
    await stage.pass(10_000);
    assert.deepEqual(booked, ["6 PM"]);
  });
}

test("after we have said something else, a yes is not an answer to the question before it", async () => {
  const { stage, booked } = await waiting("Hm, is the terrace nice?", { say: "", after: 1400, fail: true }, (reply) => (reply.includes("love") ? "yes" : "other"));
  await stage.says("Yes, I love it", 10_000);
  assert.deepEqual(booked, []);
  assert.equal(stage.heard.at(-1)!.text, "At 6 PM. Shall I book it?");
});

test("of an either, all that is handed over has been read out", async () => {
  const email = ask("their email");
  const phone = ask("their phone number");
  const time = ask("the time");
  const given: object[] = [];
  const contact = either({ email }, { phone });
  const book = act("book", { needs: { time, contact }, confirm: "At {time}, and we reach you at {contact}. Right?", do: (inputs) => void given.push(inputs) });
  const stage = new Stage(agent({ role: "x", can: { book }, pace: { quiet: 0 } }), {
    read: () => "yes",
    script: [
      { note: { want: "book", facts: [fact("time", "6 PM", "6"), fact("email", "ana@example.com"), fact("phone", "555 0100")] } },
      ...Array.from({ length: 10 }, () => ({ say: "" })),
    ],
  });
  await stage.begin();
  await stage.says("6, ana@example.com or 555 0100", 8000);
  assert.match(stage.reply, /ana@example\.com/);
  assert.match(stage.reply, /555 0100/);
  await stage.says("yes", 8000);
  assert.equal(given.length, 1);
  assert.match(JSON.stringify(given), /ana@example\.com.*555 0100/);
});
