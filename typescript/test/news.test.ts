import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, atLeast, atMost, chatPace, choices, either, given, lookup, no, number, pick } from "../src/index.ts";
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
  const stage = await play({ role: "x", can: { send } }, [
    { say: "Sure.", note: { want: "send", facts: [fact("amount", "50")] } },
    { say: "You have only 20. Less than 50, or do you want to top up?", note: { asked: ["amount"] } },
  ], { given: { balance: 20 } });
  await stage.says("Send 50 to Ann");
  stage.talk.tell("balance", 70);
  await stage.pass(60_000);
  assert.match(stage.reply, /Send 50 dollars\?$/);
});

test("work that came to a no is not tried again because the application reports another value", async () => {
  for (const after of [0, 300]) {
    let tries = 0;
    const amount = ask("the amount", { as: number });
    const balance = given<number>("their balance");
    const send = act("send money", {
      needs: { amount, balance }, confirm: "Send {amount} dollars?",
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
  let starts = 0;
  const failures = given<number>("how often it has failed");
  const sync = act("sync the cart", {
    needs: { failures }, confirm: false, do: () => (stage.talk.tell("failures", ++starts), no("the shop is down")),
  });
  const stage = new Stage(agent({ role: "x", always: { sync }, pace: chatPace }), { given: { failures: 0 }, script: quiet });
  await stage.begin();
  await stage.pass(60_000);
  assert.equal(starts, 1);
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
    ({ prompt }) => ({ say: /is not possible/.test(prompt.situation) ? "I am sorry, your balance is too low." : "" }),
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
    ({ prompt }) => ({ say: /is not possible/.test(prompt.situation) ? "I am sorry, your balance is too low for a ticket." : "" }),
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
