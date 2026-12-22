import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act, agent, ask, atLeast, atMost, chatPace, choices, type Choices, either, given, infer, is, lookup, no, number, oneOf, pick,
} from "../src/index.ts";
import type { Request } from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage, type StageOptions } from "./stage.ts";

/* What the application supplies changes while they talk: they sign something, top up, open another page. */

const fact = (name: string, value: string, quote = value) => ({ fact: name, value, quote });
const quiet = Array.from({ length: 40 }, (): Line => ({ say: "" }));
const read: StageOptions["read"] = ({ reply }) => (/^yes/i.test(reply) ? "yes" : /^no/i.test(reply) ? "no" : "other");
const play = async (agentOf: Parameters<typeof agent>[0], script: StageOptions["script"], more: StageOptions = {}) =>
  new Stage(agent({ pace: chatPace, ...agentOf }), { read, script: [...(script ?? []), ...quiet], ...more }).begin();

test("when they have done on their screen what the model asked for, the question is put", async () => {
  const signed = given<boolean>("that they have signed the form on their screen");
  const customer = given<string>("the customer, who has to sign in");
  for (const [name, needs, before, after] of [
    ["signed", { signed }, false, true], ["customer", { customer }, undefined, "c1"],
  ] as const) {
    // They may also be faster than the model, which then asks for what is there already.
    for (const wait of [1000, 100]) {
      const pay = act("pay the bill", { needs, confirm: "Shall I pay your bill?", do: () => {} });
      const stage = await play({ role: "x", can: { pay } }, [
        { after: 200, say: "First your screen, please.", note: { want: "pay", asked: [name] } },
      ], { given: before === undefined ? {} : { [name]: before } });
      await stage.says("Pay my bill", wait);
      stage.talk.tell(name, after);
      await stage.pass(1000);
      assert.equal(stage.reply, "First your screen, please. Shall I pay your bill?");
    }
  }
});

test("if the model asked back about the amount, and they top up instead, the question is put", async () => {
  const amount = ask("the amount", { as: number });
  const balance = given<number>("their balance");
  const covered = lookup("whether the balance covers it", {
    needs: { amount, balance }, do: ({ amount, balance }) => amount <= balance || no("the balance is too low"),
  });
  const send = act("send money to Ann", { needs: { amount, covered }, confirm: "Send {amount} dollars?", do: () => {} });
  // They may top up before the model has finished.
  for (const wait of [2000, 700]) {
    const stage = await play({ role: "x", can: { send } }, [
      { after: 500, say: "Sure.", note: { want: "send", facts: [fact("amount", "50")] } },
      { after: 500, say: "You have only 20. Less than 50, or do you want to top up?", note: { asked: ["amount"] } },
      { say: "Your top-up is here." },
    ], { given: { balance: 20 } });
    await stage.says("Send 50 to Ann", wait);
    stage.talk.tell("balance", 70);
    await stage.pass(60_000);
    assert.match(stage.reply, /top up\? Your top-up is here\. Send 50 dollars\?$/);
  }
});

test("if they top up while the model asks back about a correction, it is for the model to say what is open", async () => {
  const sent: number[] = [];
  const amount = ask("the amount", { as: number });
  const balance = given<number>("their balance");
  const covered = lookup("whether the balance covers it", {
    needs: { amount, balance }, do: ({ amount, balance }) => amount <= balance || no("the balance is too low"),
  });
  const send = act("send money", { needs: { amount, covered }, confirm: "Send {amount} dollars?", do: ({ amount }) => void sent.push(amount) });
  const stage = await play({ role: "x", can: { send } }, [
    { say: "Sure.", note: { want: "send", facts: [fact("amount", "50")] } }, { say: "You have only 20." },
    { say: "Fifteen, do you mean?", note: { asked: ["amount"] } },
    ({ prompt }) => {
      assert.match(prompt.situation, /You have asked them back about amount, and they have not answered yet/);
      return { say: "", note: { asked: ["amount"] } };
    },
    { say: "Fifteen, then.", note: { facts: [fact("amount", "15")] } },
  ], { given: { balance: 20 } });
  await stage.says("Send 50");
  await stage.says("No, I said 15");
  stage.talk.tell("balance", 70);
  await stage.pass(5000);
  assert.equal(stage.reply, "Fifteen, do you mean?");
  await stage.says("Yes");
  assert.equal(stage.reply, "Fifteen, then. Send 15 dollars?");
  assert.deepEqual(sent, []);
});

test("while the model asks back about a correction, no news puts our question about the old value", async () => {
  // The number of free seats changes all the time. The booking needs it, or a lookup that uses it, or another wish does.
  for (const behind of ["nothing", "a lookup", "another wish"] as const) {
    const booked: number[] = [];
    const guests = ask("the number of guests", { as: number });
    const seats = given<number>("the number of free seats");
    const room = lookup("whether there is room for them", { needs: { guests, seats }, do: ({ guests, seats }) => guests <= seats });
    const book = act("book a table", {
      needs: { guests, ...(behind === "nothing" && { seats: atLeast(seats, 1) }), ...(behind === "a lookup" && { room }) },
      confirm: "A table for {guests}?", do: ({ guests }) => void booked.push(guests),
    });
    const party = act("rent all of it", { needs: { seats: atLeast(seats, 99) }, confirm: "Rent all of it?", do: () => {} });
    const stage = await play({ role: "x", can: { book, party } }, [
      { note: { want: behind === "another wish" ? ["book", "party"] : "book", facts: [fact("guests", "5")] } },
      { say: "Fifty, do you mean?", note: { asked: ["guests"] } }, ...(behind === "another wish" ? [{ say: "" }] : []),
    ], { given: { seats: 98 }, read: ({ reply }) => (/^exactly/i.test(reply) ? "yes" : "other") });
    await stage.says("A table for 5");
    await stage.says("Hm, no, it was fifteen, or fifty?");
    for (const free of [99, 98, 99]) {
      stage.talk.tell("seats", free);
      await stage.pass(1000);
    }
    assert.doesNotMatch(stage.reply, /table/);
    await stage.says("Exactly", 0);
    assert.deepEqual(booked, []);
  }
});

test("a value that ticks behind a lookup ends no moment that they asked for, and keeps no model busy", async () => {
  const day = ask("the day");
  const seats = given<number>("the number of free seats");
  const room = lookup("whether there is room", { needs: { seats }, do: ({ seats }) => seats > 5 });
  for (const missing of [false, true]) {
    const book = act("book a table", { needs: { ...(missing && { day }), room }, confirm: missing ? "Book it for {day}?" : "Book it?", do: () => {} });
    const stage = await play({ role: "x", can: { book } }, [
      { say: missing ? "For which day?" : "Take your time.", note: { want: "book", ...(missing ? { asked: ["day"] } : { wait: true }) } },
    ], { given: { seats: 90 } });
    await stage.says("A table, please. One moment");
    for (let left = 89; left > 50; left--) {
      stage.talk.tell("seats", left);
      await stage.pass(1000);
    }
    assert.equal(stage.reply, missing ? "For which day?" : "Take your time.");
    assert.ok(stage.model.requests.length <= 8, `${stage.model.requests.length} calls`);
  }
});

test("a no is a no, whatever the application counts meanwhile", async () => {
  const points = given<number>("their points");
  const level = lookup("their level", { needs: { points }, do: ({ points }) => `level ${points}` });
  for (const needs of [{ points }, { level }]) {
    const club = act("sign them up for the newsletter", { needs, confirm: "Shall I sign you up for our newsletter?", do: () => {} });
    const stage = await play({ role: "x", always: { club } }, [{ say: "Hello." }, { say: "All right." }], { given: { points: 10 } });
    await stage.says("Hi");
    assert.equal(stage.reply, "Hello. Shall I sign you up for our newsletter?");
    await stage.says("No");
    for (const more of [11, 12, 13]) {
      stage.talk.tell("points", more);
      await stage.pass(1000);
    }
    assert.equal(stage.reply, "All right.");
  }
});

test("a no to one bike is none to another", async () => {
  const bike = given<string>("the bike that they have open on their screen", { chosen: true });
  const rent = act("rent the bike", { needs: { bike }, confirm: "Rent the {bike}?", do: () => {} });
  const stage = await play({ role: "x", always: { rent } }, [{ say: "Hello." }], { given: { bike: "city bike" } });
  await stage.says("Hi");
  assert.equal(stage.reply, "Hello. Rent the city bike?");
  await stage.says("No", 1000);
  assert.doesNotMatch(stage.reply, /Rent/);
  stage.talk.tell("bike", "mountain bike");
  await stage.pass(1000);
  assert.match(stage.reply, /Rent the mountain bike\?$/);
  await stage.says("No", 1000);
  stage.talk.tell("bike", "city bike");
  await stage.pass(1000);
  assert.doesNotMatch(stage.reply, /Rent/);
});

test("if they come back to what they said no to, they are asked again", async () => {
  const guests = ask("the number of guests", { as: number });
  const room = lookup("the room for them", { needs: { guests }, do: ({ guests }) => `the room for ${guests}` });
  const book = act("book a room", { needs: { room }, confirm: "Shall I book {room}?", do: () => {} });
  for (const by of ["can", "always"]) {
    const model = ({ prompt: { messages } }: Request): Line => {
      const [, n] = /^For (.)/.exec(messages.at(-1)!.text) ?? [];
      return n ? { note: { ...(by === "can" && { want: "book" }), facts: [fact("guests", n)] } } : { say: "" };
    };
    const stage = await play({ role: "x", [by]: { book } }, Array.from({ length: 20 }, () => model));
    for (const n of ["8", "9", "8"]) {
      await stage.says(`For ${n}`);
      assert.equal(stage.reply, `Shall I book the room for ${n}?`);
      await stage.says("No");
    }
  }
});

test("if they come back to it just as the application reports something, what the model asks back stays open", async () => {
  const guests = ask("the number of guests", { as: number });
  const seats = given<number>("how many seats are free");
  const room = lookup("whether there is room", { needs: { seats }, do: async () => (await stage.clock.sleep(1000), true) });
  const book = act("book a table", { needs: { guests, room: is(room, true) }, confirm: "A table for {guests}?", do: () => {} });
  const model = ({ prompt: { messages } }: Request): Line => {
    const last = messages.at(-1)!.text;
    if (last === "A table for 3") return { note: { want: "book", facts: [fact("guests", "3")] } };
    if (last === "No") return { after: 1000, say: "All right." };
    return last === "For 6" ? { after: 500, say: "Six, is that right?", note: { want: "book", asked: ["guests"] } } : { say: "", note: {} };
  };
  const stage: Stage = await play({ role: "x", can: { book } }, Array.from({ length: 20 }, () => model), { given: { seats: 90 } });
  await stage.says("A table for 3", 3000);
  assert.equal(stage.reply, "A table for 3?");
  // They go on before the answer to their no is there.
  await stage.says("No", 200);
  await stage.says("For 6", 200);
  stage.talk.tell("seats", 89);
  await stage.pass(5000);
  assert.equal(stage.reply, "Six, is that right?");
});

test("a question is put three times at most, whatever the application counts meanwhile", async () => {
  const points = given<number>("their points");
  const level = lookup("their level", { needs: { points }, do: ({ points }) => `level ${points}` });
  const club = act("sign them up", { needs: { level }, confirm: "Shall I sign you up?", do: () => {} });
  const stage = await play({ role: "x", always: { club } }, Array.from({ length: 8 }, () => ({ say: "Hm." })), { given: { points: 10 } });
  for (let i = 1; i <= 7; i++) {
    await stage.says("What is the weather like?");
    stage.talk.tell("points", 10 + i);
    await stage.pass(1000);
  }
  assert.equal(stage.heard.filter(({ text }) => text === "Shall I sign you up?").length, 3);
});

test("a moment that they ask for together with what was missing does not end with the next news", async () => {
  const name = ask("their name");
  const queue = given<number>("how many are waiting");
  const enter = act("let them in", { needs: { name, queue: atMost(queue, 9) }, confirm: "Shall I let you in, {name}?", do: () => {} });
  const stage = await play({ role: "x", can: { enter } }, [
    { say: "Your name, please?", note: { want: "enter", asked: ["name"] } },
    { after: 1000, say: "Take your time.", note: { facts: [fact("name", "Kim")], wait: true } },
  ], { given: { queue: 3 } });
  await stage.says("Let me in", 2000);
  await stage.says("Kim. One moment, please", 500);
  stage.talk.tell("queue", 2);
  await stage.pass(1000);
  assert.equal(stage.reply, "Take your time.");
  stage.talk.tell("queue", 1);
  await stage.pass(5000);
  assert.equal(stage.reply, "Take your time.");
});

test("after what they waited for has come, the model can go on as usual, but again not without end", async () => {
  const place = given<number>("their place in the queue");
  const name = ask("their name");
  const price = lookup("the price", { needs: { name }, do: () => "5 dollars" });
  const seat = act("give them a seat", { needs: { place: atMost(place, 1), name }, confirm: "A seat for {name}?", do: () => {} });
  const model = ({ prompt: { situation } }: Request): Line => {
    if (/price with Kim/.test(situation)) return { say: "For Kim it is 5 dollars.", note: { asked: ["name"] } };
    // Once it is their turn, it finds out something that they had asked.
    const suppose = /place: 1$/m.test(situation) && !/5 dollars/.test(situation) ? [{ fact: "price", given: [fact("name", "Kim")] }] : [];
    return { say: "", note: { asked: ["name"], suppose } };
  };
  const stage = await play({ role: "x", can: { seat, price } }, [
    { say: "You are in the queue. For whom?", note: { want: "seat", asked: ["name"] } }, ...Array.from({ length: 60 }, () => model),
  ], { given: { place: 40 } });
  await stage.says("A seat please. What is the price for Kim?");
  for (let left = 39; left > 1; left--) {
    stage.talk.tell("place", left);
    await stage.pass(1000);
  }
  assert.equal(stage.model.requests.length, 8);
  stage.talk.tell("place", 1);
  await stage.pass(1000);
  assert.match(stage.reply, /For Kim it is 5 dollars\.$/);
  for (let i = 0; i < 40; i++) {
    stage.talk.tell("place", i % 2);
    await stage.pass(1000);
  }
  assert.ok(stage.model.requests.length <= 16, `${stage.model.requests.length} calls`);
});

test("a better guess of the model is no reason to do again what is done", async () => {
  const saved: string[] = [];
  const summary = infer("what they need");
  const log = act("save what they need", { needs: { summary }, confirm: false, changes: [], do: ({ summary }) => void saved.push(summary) });
  const stage = await play({ role: "x", always: { log } }, [
    { say: "Hello.", note: { facts: [fact("summary", "a table", "")] } }, { say: "Sure.", note: { facts: [fact("summary", "a table outside", "")] } },
  ]);
  await stage.says("A table please");
  await stage.says("Outside, if you can");
  assert.deepEqual(saved, ["a table"]);
});

test("if they want it after all, they are asked again, even if something is being looked up anew just then", async () => {
  const seats = given<number>("the number of free seats");
  const room = lookup("whether there is room", { needs: { seats }, do: async ({ seats }) => (await stage.clock.sleep(400), seats > 5) });
  const book = act("book a table", { needs: { room }, confirm: "Shall I book it?", do: () => {} });
  const stage: Stage = await play({ role: "x", can: { book } }, [
    { note: { want: "book" } }, { after: 5000, say: "All right." }, { after: 200, note: { want: "book" } },
  ], { given: { seats: 90 } });
  await stage.says("A table please", 1000);
  assert.equal(stage.reply, "Shall I book it?");
  await stage.says("No", 1000);
  stage.talk.tell("seats", 89);
  await stage.says("Oh well, do book it", 2000);
  assert.equal(stage.reply, "Shall I book it?");
});

test("the model still knows that they said no when they correct something, whatever has changed meanwhile", async () => {
  const guests = ask("the number of guests", { as: number });
  const seats = given<number>("the number of free seats");
  const room = lookup("whether there is room for them", { needs: { guests, seats }, do: ({ guests, seats }) => guests <= seats });
  const book = act("book a table", { needs: { room }, confirm: "There is room for them: {room}. Shall I book it?", do: () => {} });
  const stage = await play({ role: "x", can: { book } }, [
    { note: { want: "book", facts: [fact("guests", "8")] } }, { say: "One, is that right?", note: { asked: ["guests"] } },
    ({ prompt }) => {
      assert.match(prompt.situation, /They said no to: book a table/);
      return { note: { want: "book", facts: [fact("guests", "1", "one")] } };
    },
  ], { given: { seats: 90 } });
  await stage.says("A table for 8");
  await stage.says("No, for one");
  for (const left of [89, 88]) {
    stage.talk.tell("seats", left);
    await stage.pass(1000);
  }
  await stage.says("That is right");
  // What they said no to was about eight, so they are asked once more.
  assert.equal(stage.reply, "There is room for them: yes. Shall I book it?");
});

test("work that came to a no is not tried again because the application reports another value", async () => {
  for (const [after, direct] of [[0, true], [300, true], [0, false], [300, false]] as const) {
    let tries = 0;
    const amount = ask("the amount", { as: number });
    const balance = given<number>("their balance");
    const limit = lookup("what they can send", { needs: { balance }, do: ({ balance }) => `${balance} dollars` });
    const send = act("send money", {
      needs: { amount, ...(direct ? { balance } : { limit }) }, confirm: "Send {amount} dollars?",
      do: () => {
        tries++;
        stage.clock.at(stage.clock.now() + after, () => stage.talk.tell("balance", 20));
        return no("the balance is only 20 dollars");
      },
    });
    const model = ({ prompt: { messages, situation } }: Request): Line =>
      (messages.at(-1)!.text === "Then 20" ? { say: "All right, 20.", note: { want: "send", facts: [fact("amount", "20")] } }
      : { say: /did not work out/.test(situation) && !messages.at(-1)!.text.includes("only") ? "You have only 20." : "" });
    const stage: Stage = await play({ role: "x", can: { send } }, [
      { note: { want: "send", facts: [fact("amount", "50")] } }, ...Array.from({ length: 10 }, () => model),
    ], { given: { balance: 120 } });
    await stage.says("Send 50");
    await stage.says("yes", 60_000);
    assert.equal(tries, 1);
    assert.equal(stage.reply, "You have only 20.");
    // It is tried again if they change something themselves.
    await stage.says("Then 20");
    assert.equal(stage.reply, "All right, 20. Send 20 dollars?");
  }
});

test("what runs by itself and fails is not started for ever, whatever the application counts meanwhile", async () => {
  const failures = given<number>("how often it has failed");
  const status = lookup("how the shop is doing", { needs: { failures }, do: ({ failures }) => `${failures} failures` });
  for (const needs of [{ failures }, { status }]) {
    let starts = 0;
    const sync = act("sync the cart", {
      needs, confirm: false, do: async () => (await stage.clock.sleep(100), stage.talk.tell("failures", ++starts), no("the shop is down")),
    });
    const stage: Stage = new Stage(agent({ role: "x", always: { sync }, pace: chatPace }), { given: { failures: 0 }, script: quiet });
    await stage.begin();
    await stage.pass(60_000);
    assert.equal(starts, 1);
  }
});

test("what the model works out anew is a reason to try again", async () => {
  const asked: string[] = [];
  const query = infer("what to search for");
  const found = lookup("what the search finds", { needs: { query }, do: ({ query }) => `the ${query} file` });
  const open = act("open a file", {
    needs: { found }, confirm: false, done: "Here is {found}.", do: ({ found }) => (asked.push(found), found.includes("tax") ? undefined : no("it is locked")),
  });
  const stage = await play({ role: "x", can: { open } }, [
    { note: { want: "open", facts: [fact("query", "bill", "")] } }, { note: { facts: [fact("query", "tax", "")] } },
  ]);
  await stage.says("Open what I need for my taxes");
  assert.deepEqual(asked, ["the bill file", "the tax file"]);
  assert.equal(stage.reply, "Here is the tax file.");
});

test("a second bike takes its own deposit if the bike is chosen on their screen", async () => {
  for (const chosen of [true, false]) {
    const paid: string[] = [];
    const rented: string[] = [];
    const bike = given<string>("the bike that they have open on their screen", { chosen });
    const deposit = act("take the deposit", {
      needs: { bike }, confirm: "The deposit for the {bike}?", changes: [], do: ({ bike }) => void paid.push(bike),
    });
    const rent = act("rent the bike", {
      needs: { bike, deposit }, confirm: "Rent the {bike}?", changes: [], do: ({ bike }) => void rented.push(bike),
    });
    const wants = ({ prompt: { messages } }: Request): Line =>
      (/this/.test(messages.at(-1)!.text) ? { say: "Sure.", note: { want: "rent" } } : { say: "" });
    const stage = await play({ role: "x", can: { rent } }, Array.from({ length: 20 }, () => wants), { given: { bike: "city bike" } });
    await stage.says("I would like this bike");
    await stage.says("yes");
    await stage.says("yes");
    stage.talk.tell("bike", "mountain bike");
    await stage.pass(1000);
    await stage.says("And this one too");
    await stage.says("yes");
    if (chosen) await stage.says("yes");
    assert.deepEqual(rented, ["city bike", "mountain bike"]);
    // Otherwise it is news, like a balance: what was done before stays done.
    assert.deepEqual(paid, chosen ? ["city bike", "mountain bike"] : ["city bike"]);
  }
});

test("it does no harm to say that an act changes what the application supplies", async () => {
  let bought = 0;
  const balance = given<number>("their balance");
  const buy = act("buy a ticket", { needs: { balance }, confirm: "Buy a ticket?", changes: [balance], do: () => void bought++ });
  const stage = await play({ role: "x", can: { buy } }, [
    ...Array.from({ length: 10 }, () => ({ prompt: { messages } }: Request): Line =>
      (/please|more/.test(messages.at(-1)!.text) ? { say: "Sure.", note: { want: "buy" } } : { say: "" })),
  ], { given: { balance: 50 } });
  await stage.says("A ticket please");
  await stage.says("yes");
  await stage.says("And one more");
  await stage.says("yes");
  assert.equal(bought, 2);
});

test("the model hears of it when the application takes back what they need", async () => {
  const card = act("send a new card", {
    needs: { customer: given("the customer who is signed in"), address: ask("the address") }, confirm: "Send it to {address}?", do: () => {},
  });
  const stage = await play({ role: "x", can: { card } }, [
    { say: "To which address?", note: { want: "card", asked: ["address"] } }, { say: "It seems that you are signed out." },
  ], { given: { customer: "c1" } });
  await stage.says("I need a new card");
  stage.talk.tell("customer", undefined);
  await stage.pass(1000);
  assert.match(stage.reply, /signed out\.$/);
});

test("while they wait for their turn, the model is not called for every step that the queue moves", async () => {
  const place = given<number>("their place in the queue");
  const seat = act("give them a seat", { needs: { place: atMost(place, 1) }, confirm: "Your turn. Shall I seat you?", do: () => {} });
  const stage = await play({ role: "x", can: { seat } }, [{ say: "You are in the queue.", note: { want: "seat" } }], { given: { place: 40 } });
  await stage.says("A seat please");
  for (let left = 39; left > 1; left--) {
    stage.talk.tell("place", left);
    await stage.pass(1000);
  }
  assert.ok(stage.model.requests.length <= 8, `${stage.model.requests.length} calls`);
  stage.talk.tell("place", 1);
  await stage.pass(1000);
  assert.match(stage.reply, /Your turn\. Shall I seat you\?$/);
});

test("a wish that cannot be had gets an answer, even if the model has said yes to it", async () => {
  const balance = given<number>("the balance on their card");
  const buy = act("buy a ticket", { needs: { balance: atLeast(balance, 10) }, confirm: "Buy the ticket?", do: () => {} });
  const stage = await play({ role: "x", can: { buy } }, [
    { say: "Sure, a ticket.", note: { want: "buy" } },
    ({ prompt }) => ({ say: /cannot go ahead/.test(prompt.situation) ? "I am sorry, your balance is too low." : "" }),
  ], { given: { balance: 5 } });
  await stage.says("A ticket please", 60_000);
  assert.equal(stage.reply, "Sure, a ticket. I am sorry, your balance is too low.");
});

test("a wish that cannot be had gets an answer, even if it comes with a yes", async () => {
  const paid: number[] = [];
  const pay = act("pay the bill", { confirm: "Pay the bill?", done: "Paid.", do: () => void paid.push(1) });
  const balance = given<number>("the balance on their card");
  const buy = act("buy a ticket", { needs: { balance: atLeast(balance, 10) }, confirm: "Buy the ticket?", do: () => {} });
  const stage = await play({ role: "x", can: { pay, buy } }, [
    { note: { want: "pay" } }, { say: "Sure.", note: { want: "buy" } },
    ({ prompt }) => ({ say: /cannot go ahead/.test(prompt.situation) ? "I am sorry, your balance is too low for a ticket." : "" }),
  ], { given: { balance: 5 } });
  await stage.says("Pay my bill");
  await stage.says("Yes, and a ticket please", 60_000);
  assert.equal(stage.reply, "Paid. I am sorry, your balance is too low for a ticket.");
});

test("what belongs to both ways of an either does not say which one they are on", async () => {
  const name = ask("their name");
  const contact = either({ name, email: ask("their email") }, { name, phone: ask("their phone number"), code: ask("the area code") });
  const call = act("have them called back", { needs: { contact }, confirm: "With {contact}?", do: () => {} });
  const stage = await play({ role: "x", can: { call } }, [
    { say: "How can we reach you?", note: { want: "call", asked: ["email"] } },
    { say: "And your name?", note: { facts: [fact("phone", "0100")], asked: ["name"] } },
    { say: "", note: { facts: [fact("name", "Kim")] } },
  ]);
  await stage.says("Call me back");
  await stage.says("My number is 0100");
  await stage.says("Kim");
  const { situation } = stage.model.requests.at(-1)!.prompt;
  assert.match(situation, /still need code/);
  assert.doesNotMatch(situation, /still need email/);
});

test("of an either the engine follows the way that they are on", async () => {
  let looked = 0;
  const address = ask("the address to deliver to");
  const shops = lookup("the shops", { do: () => (looked++, choices(["Main Street", "Harbour"], (x) => x)) });
  const shop = pick("the shop where they want to collect it", { shops });
  const order = act("order the part", {
    needs: { place: either({ address }, { shop }) }, confirm: "One part, to {place}?", done: "Ordered.", do: () => {},
  });
  const stage = await play({ role: "x", can: { order } }, [
    { say: "Where to? You can also collect it.", note: { want: "order", asked: ["address"] } },
    { say: "Let me see which shops there are.", note: { asked: ["shop"] } },
    ({ prompt }) => ({ say: /shops, choices: (.*)/.exec(prompt.situation)?.[1] ?? "no list" }),
    { note: { facts: [fact("shop", "Harbour", "harbour")] } },
  ]);
  await stage.says("I need a new pump");
  assert.equal(looked, 0);
  await stage.says("I will collect it");
  assert.match(stage.reply, /Main Street.*Harbour/);
  await stage.says("The harbour one");
  assert.equal(stage.reply, "One part, to Harbour?");
  await stage.says("yes");
  assert.equal(stage.reply, "Ordered.");
});

test("the way that they are on is known by what it takes to look something up, too", async () => {
  for (const gives of ["phone", "number"]) {
    const phone = ask("the phone number that we have on file"), birthday = ask("their date of birth"), number = ask("their customer number");
    const byPhone = lookup("their record, by phone number", { needs: { phone, birthday }, do: ({ phone }) => `phone ${phone}` });
    const byNumber = lookup("their record, by customer number", { needs: { number }, do: ({ number }) => `number ${number}` });
    const card = act("send a new card", { needs: { who: either({ byPhone }, { byNumber }) }, confirm: "A new card for {who}?", do: () => {} });
    const stage = await play({ role: "x", can: { card } }, [
      { say: "What is your phone number and date of birth, or your customer number?", note: { want: "card", asked: ["phone", "birthday", "number"] } },
      // It asks for what it was told is missing, because it does not know yet that there is no need to.
      gives === "phone"
        ? { note: { facts: [fact("phone", "555"), fact("birthday", "1990")] } }
        : { say: "Thanks. And your date of birth?", note: { facts: [fact("number", "123")], asked: ["phone", "birthday"] } },
    ]);
    await stage.says("I need a new card");
    await stage.says(gives === "phone" ? "It is 555, and 1990" : "My customer number is 123");
    assert.match(stage.reply, gives === "phone" ? /A new card for phone 555\?$/ : /A new card for number 123\?$/);
  }
});

test("if they name one way and choose the other, the engine takes the one that the model asks about", async () => {
  const sent: string[] = [];
  const email = ask("their e-mail address"), phone = ask("their mobile number");
  const mail = act("send a code by e-mail", { needs: { email }, confirm: false, do: ({ email }) => void sent.push(email) });
  const text = act("send a code by text message", { needs: { phone }, confirm: false, do: ({ phone }) => void sent.push(phone) });
  const reset = act("reset their password", {
    needs: { sent: either({ mail }, { text }), typed: ask("the code that they got") }, confirm: false, do: () => {},
  });
  const stage = await play({ role: "x", can: { reset } }, [
    { say: "What is your e-mail address?", note: { want: "reset", asked: ["email"] } },
    { say: "Then what is your mobile number?", note: { facts: [fact("email", "kim@home")], asked: ["phone"] } },
    { note: { facts: [fact("phone", "0100")] } },
  ]);
  await stage.says("I forgot my password");
  await stage.says("It is kim@home, but I cannot read that now", 60_000);
  assert.deepEqual(sent, []);
  await stage.says("0100");
  assert.deepEqual(sent, ["0100"]);
});

test("they can change their mind about the way if they are asked for it", async () => {
  const orders: unknown[] = [];
  const how = ask("whether to deliver it or have them collect it", { as: oneOf("deliver", "collect") });
  const address = ask("the address to deliver to");
  const shop = ask("the shop where they want to collect it");
  const order = act("order the part", {
    needs: { place: either({ how: is(how, "deliver"), address }, { how: is(how, "collect"), shop }) },
    confirm: "One part, {place}?", do: ({ place }) => void orders.push(place),
  });
  const stage = await play({ role: "x", can: { order } }, [
    { note: { want: "order", facts: [fact("how", "deliver", "to"), fact("address", "5 Hill Road", "5 hill road")] } },
    { note: { facts: [fact("how", "collect"), fact("shop", "Harbour", "harbour")] } },
  ]);
  await stage.says("A pump, to 5 Hill Road");
  assert.equal(stage.reply, "One part, deliver, 5 Hill Road?");
  await stage.says("Hm, I would rather collect it at the Harbour");
  assert.equal(stage.reply, "One part, collect, Harbour?");
  await stage.says("yes");
  assert.deepEqual(orders, [{ how: "collect", shop: "Harbour" }]);
});

test("a choice from a list of the application is used up only if the act says that it changes the list", async () => {
  for (const used of [false, true]) {
    const paid: string[] = [];
    const open = given<Choices<string>>("their open bills");
    const bill = pick("the bill that they mean", { open });
    const pay = act("pay a bill", { needs: { bill }, confirm: "Pay {bill}?", done: "Paid.", do: ({ bill }) => void paid.push(bill), ...(used && { changes: [open] }) });
    const stage = await play({ role: "x", can: { pay } }, [
      { note: { want: "pay", facts: [fact("bill", "water")] } },
      ...Array.from({ length: 8 }, () => ({ prompt: { messages, situation } }: Request): Line =>
        (/still need bill/.test(situation) ? { say: "Which bill?", note: { asked: ["bill"] } }
        : messages.at(-1)!.text.startsWith("And") ? { note: { want: "pay" } } : { say: "" })),
    ], { given: { open: choices(["water", "power"], (b) => b) } });
    await stage.says("Pay the water bill");
    await stage.says("yes");
    assert.deepEqual(paid, ["water"]);
    await stage.says("And one more, please");
    assert.equal(stage.reply, used ? "Which bill?" : "Pay water?");
  }
});

test("what has been done for other values in between is done again, after a new yes if it needs one", async () => {
  for (const confirm of [false, "Send it to {address}?"] as const) {
    const sent: string[] = [];
    const address = ask("the address");
    const send = act("send the parcel there", { needs: { address }, confirm, done: "Sent.", do: ({ address }) => void sent.push(address) });
    const model = ({ prompt: { messages } }: Request): Line => {
      const to = messages.at(-1)!.text.replace("Send it ", "");
      return to === "home" || to === "work" ? { note: { want: "send", facts: [fact("address", to)] } } : { say: "" };
    };
    const stage = await play({ role: "x", can: { send } }, Array.from({ length: 12 }, () => model));
    for (const to of ["home", "work", "home"]) {
      await stage.says(`Send it ${to}`);
      if (confirm) {
        assert.equal(stage.reply, `Send it to ${to}?`);
        await stage.says("yes");
      }
    }
    assert.deepEqual(sent, ["home", "work", "home"]);
  }
});
