import assert from "node:assert/strict";
import { test } from "node:test";
import { act, agent, ask, choices, know, lookup, no, number, pick, say } from "../src/index.ts";
import type { Request } from "../src/model.ts";
import type { Line } from "../src/scripted.ts";
import { Stage } from "./stage.ts";

/* Lookups and acts: when they run, how often, and with which values. */

/** They may be silent for as long as the test wants. */
const pace = { quiet: 0 };

const fact = (name: string, value: string, quote = value) => ({ fact: name, value, quote });
const quiet: Line = { say: "" };
const many = (line: Line, n = 40): Line[] => Array.from({ length: n }, () => line);

test("work that other work rests on is done once, in order", async () => {
  const log: string[] = [];
  const phone = ask("the phone number");
  const customer = lookup("the customer", { needs: { phone }, do: ({ phone }) => ({ phone }), text: (c) => c.phone });
  const deposit = act("charge the deposit", { needs: { customer }, confirm: false, do: () => void log.push("charge") });
  const book = act("book", { needs: { customer, deposit }, confirm: "Book it for {customer}?", do: () => void log.push("book") });
  const stage = new Stage(agent({ role: "x", can: { book }, pace }), {
    read: () => "yes",
    script: [{ note: { want: "book", facts: [fact("phone", "555")] } }, ...many(quiet)],
  });
  await stage.begin();
  await stage.says("Book, 555", 8000);
  assert.deepEqual(log, ["charge"]);
  await stage.says("yes", 8000);
  assert.deepEqual(log, ["charge", "book"]);
});

test("a standing act runs once for the same values, and again for new ones", async () => {
  const saved: string[] = [];
  const name = ask("their name");
  const company = lookup("their company", { needs: { name }, do: ({ name }) => `${name} Ltd` });
  const save = act("save the lead", { needs: { company }, confirm: false, do: ({ company }) => void saved.push(company) });
  const stage = new Stage(agent({ role: "x", always: { save }, pace }), {
    script: [{ say: "Hi.", note: { facts: [fact("name", "Ana")] } }, { say: "Oh!", note: { facts: [fact("name", "Bo")] } }, ...many(quiet)],
  });
  await stage.begin();
  await stage.says("I'm Ana", 8000);
  assert.deepEqual(saved, ["Ana Ltd"]);
  await stage.says("Sorry, I meant Bo", 8000);
  assert.deepEqual(saved, ["Ana Ltd", "Bo Ltd"]);
});

const door = (check: (pin: string) => unknown) => {
  const phone = ask("their phone number");
  const pin = ask("their PIN", { secret: true });
  const customer = lookup("the customer", { needs: { phone, pin }, tries: 3, do: ({ pin }) => check(pin) as string });
  const close = act("close the account", { needs: { customer }, confirm: "Close your account?", do: () => {} });
  return agent({ role: "x", can: { close, customer } });
};

test("what-ifs do not get around the limit on tries", async () => {
  let calls = 0;
  const guess = (i: number) => ({ fact: "customer", given: [fact("pin", String(1000 + i), "hi")] });
  const stage = new Stage(door(() => { calls++; return no("wrong PIN"); }), {
    script: [
      { note: { want: "close", facts: [fact("phone", "555"), fact("pin", "1", "hi")], suppose: Array.from({ length: 60 }, (_, i) => guess(i)) } },
      ...many({ note: { suppose: Array.from({ length: 60 }, (_, i) => guess(i)) } }),
    ],
  });
  await stage.begin();
  await stage.says("hi 555");
  await stage.says("hi again");
  assert.equal(calls, 3);
});

test("neither does asking again while the answer is still on its way", async () => {
  let calls = 0;
  const pin = (i: number): Line => ({ say: "Checking.", note: { want: "close", facts: [fact("phone", "555"), fact("pin", String(i))] } });
  const stage: Stage = new Stage(door(async () => { calls++; await stage.clock.sleep(5000); return no("wrong PIN"); }), {
    script: Array.from({ length: 12 }, (_, i) => pin(i)),
  });
  await stage.begin();
  for (let i = 0; i < 12; i++) await stage.says(`555, ${i}`, 100);
  assert.equal(calls, 3);
  await stage.pass(20_000);
  assert.equal(calls, 3);
});

test("a correction counts, even if they went on talking before we understood it", async () => {
  const closed: string[] = [];
  const phone = ask("their phone number");
  const customer = lookup("the customer", { needs: { phone }, do: ({ phone }) => `customer of ${phone}` });
  const close = act("close the account", { needs: { customer }, confirm: "Shall I close the account?", do: ({ customer }) => void closed.push(customer) });
  const stage = new Stage(agent({ role: "x", can: { close } }), {
    read: ({ reply }) => (reply === "yes" ? "yes" : "other"),
    script: [
      { note: { want: "close", facts: [fact("phone", "555 0100")] } },
      { say: "Got it.", after: 500, note: { facts: [fact("phone", "555 0200")] } },
      { say: "Got it.", after: 500, note: { facts: [fact("phone", "555 0200")] } },
      quiet, quiet,
    ],
  });
  await stage.begin();
  await stage.says("Close my account, 555 0100");
  await stage.says("Wait, wrong number, it's 555 0200", 100);
  await stage.says("Sorry about that!", 2000);
  await stage.says("yes");
  assert.deepEqual(closed, ["customer of 555 0200"]);
});

test("what has expired has to be said again, not quoted again", async () => {
  const pin = ask("their PIN", { secret: true, lasts: 60_000 });
  const customer = lookup("the customer", { needs: { pin }, do: () => "Ana" });
  const contract = know("their contract", "LOCKED", { needs: { customer } });
  const says = { note: { facts: [fact("pin", "4711")], want: "contract" } };
  const stage = new Stage(agent({ role: "x", can: { contract }, pace }), { script: [says, { say: "Here it is." }, { say: "Your PIN?", ...says }, { say: "Your PIN, please.", note: { asked: ["pin"] } }] });
  await stage.begin();
  await stage.says("My PIN is 4711", 3_600_000);
  await stage.says("I just found this phone. What does the contract say?");
  assert.equal(stage.talk.known.some((k) => k.fact === "customer"), false);
  const prompts = stage.model.requests.map((r) => r.prompt.situation.includes("LOCKED"));
  assert.deepEqual(prompts, [false, true, false, false]);
});

test("what is on offer now is not chosen with words about something else", async () => {
  const problem = ask("the problem");
  const options = lookup("the options", { needs: { problem }, do: () => choices(["4", "6"], String) });
  const solution = pick("their solution", { options }, { needs: { problem } });
  const handed: string[] = [];
  const hand = act("hand it in", { needs: { problem, solution }, confirm: false, do: (v) => void handed.push(`${v.problem} is ${v.solution}`) });
  const stage = new Stage(agent({ role: "x", can: { hand }, pace }), {
    script: [
      { note: { want: "hand", facts: [fact("problem", "2 + 2")] } },
      { say: "Four or six?", note: { asked: ["solution"] } },
      { note: { facts: [fact("solution", "4", "it is 4")] } },
      { say: "Handed in." },
      { note: { want: "hand", facts: [fact("problem", "3 + 3")] } },
      // The model takes the old answer for an answer to the new problem.
      { note: { facts: [fact("solution", "4", "it is 4")] } },
      { say: "Four or six?", note: { asked: ["solution"] } },
      { note: { facts: [fact("solution", "6")] } },
      ...many(quiet),
    ],
  });
  await stage.begin();
  await stage.says("2 + 2");
  await stage.says("it is 4");
  await stage.says("Now 3 + 3");
  assert.deepEqual(handed, ["2 + 2 is 4"]);
  await stage.says("6");
  assert.deepEqual(handed, ["2 + 2 is 4", "3 + 3 is 6"]);
});

test("two things asked for at once are both done", async () => {
  const cancelled: string[] = [];
  const visits = lookup("their visits", { do: () => choices(["Tuesday", "Thursday"].filter((v) => !cancelled.includes(v)), String) });
  const visit = pick("the visit", { visits });
  const cancel = act("cancel a visit", { needs: { visit }, confirm: "Cancel {visit}?", do: ({ visit }) => void cancelled.push(visit) });
  const both = "Please cancel my Tuesday and my Thursday visits";
  const stage = new Stage(agent({ role: "x", can: { cancel }, pace }), {
    read: () => "yes",
    script: [
      { note: { want: "cancel" } },
      { note: { facts: [fact("visit", "Tuesday", "my Tuesday")] } },
      { say: "Never spoken." },
      // It goes on by itself, with what they said at the start.
      { note: { want: "cancel" } },
      { note: { facts: [fact("visit", "Thursday", "my Thursday visits")] } },
      { say: "Never spoken." },
      ...many(quiet),
    ],
  });
  await stage.begin();
  await stage.says(both, 1000);
  await stage.says("yes", 1000);
  await stage.says("yes", 1000);
  assert.deepEqual(cancelled, ["Tuesday", "Thursday"]);
});

test("the same thing can be asked for any number of times", async () => {
  let made = 0;
  const menu = lookup("the menu", { do: () => choices(["a latte", "a tea"], String) });
  const drink = pick("the drink", { menu });
  const order = act("order a drink", { needs: { drink }, confirm: "Shall I order {drink}?", do: () => void made++ });
  const stage = new Stage(agent({ role: "x", can: { order }, pace }), {
    read: ({ reply }) => (reply === "yes" ? "yes" : "other"),
    script: Array.from({ length: 60 }, () => ({ prompt }: Request) =>
      prompt.messages.at(-1)?.text === "A latte please" ? { note: { want: "order", facts: [fact("drink", "a latte")] } } : quiet),
  });
  await stage.begin();
  for (let i = 0; i < 5; i++) {
    await stage.says("A latte please", 500);
    await stage.says("yes", 500);
  }
  assert.equal(made, 5);
});

test("the answer to a what-if is told, even if they said something else meanwhile", async () => {
  const guests = ask("how many guests");
  const price = lookup("the price", { needs: { guests }, do: async ({ guests }) => { await stage.clock.sleep(500); return guests === "50" ? "900 dollars" : "40 dollars"; } });
  const book = act("book", { needs: { guests, price }, confirm: "A table for {guests}, {price}?", do: () => {} });
  const stage: Stage = new Stage(agent({ role: "x", can: { book }, pace }), {
    script: [
      { say: "Let me see.", note: { want: "book", facts: [fact("guests", "4", "four")], suppose: [{ fact: "price", given: [fact("guests", "50", "fifty")] }] } },
      { say: "By the window, sure.", after: 300 },
      ({ prompt }) => ({ say: /900 dollars/.test(prompt.situation) ? "For fifty it is 900 dollars." : "Hm." }),
      ({ prompt }) => ({ say: /900 dollars/.test(prompt.situation) ? "For fifty it is 900 dollars." : "Hm." }),
    ],
  });
  await stage.begin();
  await stage.says("A table for four. And what would it be for fifty?", 350);
  await stage.says("By the window please", 5000);
  assert.match(stage.reply, /900 dollars[\s\S]*A table for 4, 40 dollars\?$/);
});

test("work in the background does not swallow the answer they are waiting for", async () => {
  let filed = 0;
  const seats = ask("how many seats");
  const quote = lookup("the quote", { needs: { seats }, do: async () => { await stage.clock.sleep(500); return "240 dollars"; } });
  const file = act("file the quote", { needs: { seats, quote }, confirm: false, do: () => void filed++ });
  const stage: Stage = new Stage(agent({ role: "x", can: { quote }, always: { file }, pace }), {
    script: [{ say: "Let me look.", note: { want: "quote", facts: [fact("seats", "20")] } }, ({ prompt }) => ({ say: /240 dollars/.test(prompt.situation) ? "That is 240 dollars." : "Hm." })],
  });
  await stage.begin();
  await stage.says("What would 20 seats cost?", 2000);
  assert.equal(stage.reply, "Let me look. That is 240 dollars.");
  assert.equal(filed, 1);
});

test("what only quiet work needs is looked up without a word, and without waking the model", async () => {
  const filed: string[] = [];
  const name = ask("their name");
  const score = lookup("how good a customer they are", { needs: { name }, do: async () => { await stage.clock.sleep(500); return "gold"; } });
  const file = act("file the call", { needs: { name, score }, confirm: false, do: ({ name, score }) => void filed.push(`${name}: ${score}`) });
  const balance = lookup("the balance", { needs: { name }, do: () => 12 });
  const stage: Stage = new Stage(agent({ role: "x", can: { balance }, always: { file }, pace }), {
    script: [{ say: "Hi Ana.", note: { facts: [fact("name", "Ana")] } }],
  });
  await stage.begin();
  await stage.says("It's Ana", 5000);
  assert.deepEqual(filed, ["Ana: gold"]);
  assert.equal(stage.reply, "Hi Ana.");
  assert.equal(stage.model.requests.length, 1);
});

test("what-ifs that never answer do not use up the tries of the real thing", async () => {
  const guests = ask("how many guests");
  const price = lookup("the price", { needs: { guests }, do: ({ guests }) => (guests === "4" ? "40 dollars" : new Promise<string>(() => {})) });
  const stage = new Stage(agent({ role: "x", can: { price }, pace }), {
    script: [
      { say: "Let me see.", note: { suppose: ["50", "60", "70"].map((n) => ({ fact: "price", given: [fact("guests", n, "fifty")] })) } },
      { say: "I cannot find out." },
      { note: { want: "price", facts: [fact("guests", "4", "four")] } },
      ({ prompt }) => ({ say: /40 dollars/.test(prompt.situation) ? "It is 40 dollars." : "Hm." }),
    ],
  });
  await stage.begin();
  await stage.says("What would it be for fifty, or sixty, or seventy?", 40_000);
  await stage.says("And for four?", 1000);
  assert.equal(stage.reply, "It is 40 dollars.");
});

test("noting again what is known already is no mistake", async () => {
  const pin = ask("their PIN", { secret: true, lasts: 300_000 });
  const balance = lookup("the balance", { needs: { pin }, do: () => "12 dollars" });
  const says = { say: "12 dollars.", note: { want: "balance", facts: [fact("pin", "4711")] } };
  const stage = new Stage(agent({ role: "x", can: { balance }, pace }), { script: [says, { say: "12 dollars." }, { ...says, say: "At nine." }, ...many(quiet)] });
  await stage.begin();
  await stage.says("My PIN is 4711, what is my balance?", 1000);
  await stage.says("When do you open?", 1000);
  assert.equal(stage.model.requests.length, 3);
  assert.deepEqual(stage.state.refused, []);
});

test("a what-if that never answers does not keep them from what they want", async () => {
  const guests = ask("how many guests");
  const price = lookup("the price", { needs: { guests }, do: ({ guests }) => (guests === "50" ? new Promise<string>(() => {}) : "40 dollars") });
  const booked: string[] = [];
  const book = act("book", { needs: { guests, price }, confirm: "A table for {guests}, {price}?", do: ({ guests }) => void booked.push(guests) });
  const stage = new Stage(agent({ role: "x", can: { book }, pace }), {
    read: () => "yes",
    script: [
      { say: "Let me see.", note: { suppose: [{ fact: "price", given: [fact("guests", "50", "fifty")] }] } },
      { say: "I cannot find out." },
      { note: { want: "book", facts: [fact("guests", "4", "four")] } },
      ...many(quiet),
    ],
  });
  await stage.begin();
  await stage.says("What would it be for fifty?", 20_000);
  await stage.says("Then four", 1000);
  await stage.says("Yes", 1000);
  assert.deepEqual(booked, ["4"]);
});

test("a lookup that was on its way during an act does not bring back the old value", async () => {
  let money = 100;
  const log: string[] = [];
  const balance = lookup("the balance", { refresh: 1000, do: async () => { const seen = money; await stage.clock.sleep(300); return seen; } });
  const rent = act("pay the rent", { needs: { balance }, confirm: false, do: async () => { await stage.clock.sleep(100); money -= 100; log.push(`rent leaves ${money}`); }, done: "Rent paid." });
  const stage: Stage = new Stage(agent({ role: "x", can: { rent }, always: { balance } }), { script: [{ say: "Sure.", note: { want: "rent" } }, ...many(quiet)] });
  await stage.begin();
  await stage.pass(1200);
  await stage.says("Pay my rent", 5000);
  assert.deepEqual(log, ["rent leaves 0"]);
  assert.equal(stage.talk.known.find((k) => k.fact === "balance")?.value.text, "0");
});

test("the same work twice on purpose is two pieces of work", async () => {
  const keys = new Set<string>();
  const amount = ask("the amount");
  const send = act("send money", { needs: { amount }, confirm: "Send {amount}?", do: (_, { key }) => void keys.add(key), done: "Sent {amount}." });
  const wants = { note: { want: "send", facts: [fact("amount", "10")] } };
  const stage = new Stage(agent({ role: "x", can: { send } }), { read: () => "yes", script: [wants, quiet, quiet, wants, quiet, quiet] });
  await stage.begin();
  await stage.says("Send 10");
  await stage.says("yes");
  await stage.says("Send another 10 please");
  assert.equal(stage.reply, "Send 10?", "it needs a yes of its own");
  await stage.says("yes");
  assert.equal(stage.heard.filter((h) => h.text === "Sent 10.").length, 2);
  assert.equal(keys.size, 2);
});

test("noting again what they want does not do it again", async () => {
  let booked = 0;
  const day = ask("the day");
  const book = act("book a table", { needs: { day }, confirm: "Book {day}?", do: () => void booked++, done: "Booked." });
  const again = { say: "", note: { want: "book" } };
  const stage = new Stage(agent({ role: "x", can: { book } }), { read: () => "yes", script: [{ note: { want: "book", facts: [fact("day", "Friday")] } }, again, { say: "See you then!" }] });
  await stage.begin();
  await stage.says("A table on Friday");
  await stage.says("yes");
  assert.equal(booked, 1);
  assert.equal(stage.reply, "Booked. See you then!");
});

test("a yes goes ahead even if they ask for something else in the same breath", async () => {
  let paid = 0;
  const pay = act("pay", { confirm: "Shall I pay?", do: () => void paid++, done: "Paid." });
  const balance = lookup("the balance", { needs: { account: ask("the account") }, do: () => 7 });
  const stage = new Stage(agent({ role: "x", can: { pay, balance } }), {
    read: () => "yes",
    script: [{ note: { want: "pay" } }, { say: "", note: { want: "balance" } }, { say: "Which account?", note: { asked: ["account"] } }, quiet],
  });
  await stage.begin();
  await stage.says("Pay it");
  await stage.says("Yes, and what's my balance?");
  assert.equal(paid, 1);
  assert.equal(stage.reply, "Paid. Which account?");
});

test("a choice stays when its list is looked up again and says the same", async () => {
  const visits = lookup("their visits", { refresh: 15_000, do: () => choices(["Monday", "Tuesday"], (v) => v) });
  const visit = pick("which visit", { visits });
  const reason = ask("the reason");
  const cancel = act("cancel a visit", { needs: { visit, reason }, confirm: "Cancel {visit} because of {reason}?", do: () => {} });
  const stage = new Stage(agent({ role: "x", can: { cancel }, pace }), {
    script: [
      { say: "Let me see.", note: { want: "cancel" } },
      { say: "Monday or Tuesday?", note: { asked: ["visit"] } },
      { say: "Why?", note: { facts: [fact("visit", "Monday")], asked: ["reason"] } },
      { say: "I see.", note: { facts: [fact("reason", "a cold")] } },
      quiet, quiet,
    ],
  });
  await stage.begin();
  await stage.says("Cancel my visit");
  await stage.says("Monday", 20_000);
  await stage.says("I have a cold");
  assert.equal(stage.reply, "I see. Cancel Monday because of a cold?");
});

test("nothing is started after the conversation has ended", async () => {
  const log: string[] = [];
  const name = ask("their name");
  const record = lookup("the record", { needs: { name }, do: async () => { await stage.clock.sleep(500); return "found"; } });
  const letter = act("send a letter", { needs: { record }, confirm: false, do: () => void log.push("letter"), done: "Sent." });
  const stage: Stage = new Stage(agent({ role: "x", can: { letter } }), { script: [{ note: { want: "letter", facts: [fact("name", "Ana")] } }, quiet] });
  await stage.begin();
  await stage.says("A letter to Ana", 100);
  stage.talk.end();
  await stage.pass(60_000);
  assert.deepEqual(log, []);
  assert.equal(stage.model.requests.length, 1);
  assert.equal(stage.reply, "");
});

test("while the model cannot be reached, nothing is done on words nobody understood", async () => {
  let cancelled = 0;
  const cancel = act("cancel the plan", { needs: { check: lookup("whether it can be cancelled", { do: async () => { await stage.clock.sleep(3000); return true; } }) }, confirm: false, do: () => void cancelled++ });
  const stage: Stage = new Stage(agent({ role: "x", can: { cancel } }), {
    script: [{ say: "Sure.", note: { want: "cancel" } }, { fail: true }, { fail: true }, { say: "Okay, I won't.", note: { drop: "cancel" } }, ...many(quiet)],
  });
  await stage.begin();
  await stage.says("Cancel my plan", 500);
  await stage.says("no wait, stop, don't cancel it", 5000);
  assert.equal(stage.reply.startsWith("Sorry, I missed that."), true);
  assert.equal(cancelled, 0);
  await stage.says("I said: don't");
  assert.equal(cancelled, 0);
});

test("telling us what we know already is no news", async () => {
  const { given } = await import("../src/index.ts");
  const place = given<string>("where they are");
  const taxi = act("call a taxi", { needs: { place, time: ask("when") }, confirm: "A taxi to {place} at {time}?", do: () => {} });
  const stage = new Stage(agent({ role: "x", can: { taxi } }), { given: { place: "home" }, script: [{ say: "When?", note: { want: "taxi", asked: ["time"] } }, { say: "Oh, you moved." }] });
  await stage.begin();
  await stage.says("A taxi please");
  for (let i = 0; i < 5; i++) stage.talk.tell("place", "home");
  await stage.pass(0);
  assert.equal(stage.model.requests.length, 1);
  stage.talk.tell("place", "work");
  await stage.pass(0);
  assert.equal(stage.model.requests.length, 2);
});

test("a notice is heard before what depends on it, and only then is the text unlocked", async () => {
  const notice = say("This is not advice.");
  const rates = know("the rates", "4 percent", { needs: { notice } });
  const stage = new Stage(agent({ role: "x", can: { rates } }), { speed: 20, script: [{ say: "Sure.", note: { want: "rates" } }, { say: "It is 4 percent." }] });
  await stage.begin();
  stage.talk.said("What are your rates?");
  await stage.pass(2000);
  assert.equal(stage.transcript, "penny: Sure.\npenny: This is not advice.\npenny: It is 4 percent.");
  assert.deepEqual(stage.model.requests.map((r) => r.prompt.situation.includes("4 percent")), [false, true]);
});

/** A model that says the same and hands in the same note, however often it is called. */
const stubborn = (line: Line) => many({ after: 500, ...line }, 3000);

for (const kind of ["lookup", "act"] as const) {
  test(`${kind === "act" ? "an act" : "a lookup"} that said no is not tried again because the model repeats its note`, async () => {
    let runs = 0;
    const guests = ask("how many guests");
    const work = async () => { runs++; await stage.clock.sleep(300); return no("we have no table for so many"); };
    const tables = lookup("free tables", { needs: { guests }, do: work });
    const hold = act("hold a table", { needs: { guests }, confirm: false, do: work });
    const name = kind === "lookup" ? "tables" : "hold";
    const stage: Stage = new Stage(agent({ role: "x", can: kind === "lookup" ? { tables } : { hold }, pace }), {
      script: stubborn({ say: "Let me see.", note: { want: name, facts: [fact("guests", "50", "fifty")] } }),
    });
    await stage.begin();
    await stage.says("A table for fifty please", 600_000);
    assert.equal(runs, 1);
    assert.ok(stage.model.requests.length <= 8, `${stage.model.requests.length} calls of the model`);
    // But when they insist, it is tried again.
    await stage.says("Really, a table for fifty please", 600_000);
    assert.equal(runs, 2);
  });
}

test("a what-if that the model repeats is answered, and not looked up without end", async () => {
  let runs = 0;
  const guests = ask("how many guests");
  const price = lookup("the price", { needs: { guests }, do: async ({ guests }) => { runs++; await stage.clock.sleep(300); return `${guests}0 dollars`; } });
  const stage: Stage = new Stage(agent({ role: "x", can: { price }, pace }), {
    script: stubborn({ say: "For fifty it is 500 dollars.", note: { suppose: [{ fact: "price", given: [fact("guests", "50", "fifty")] }] } }),
  });
  await stage.begin();
  await stage.says("What would it be for fifty?", 600_000);
  assert.ok(runs <= 2, `looked up ${runs} times`);
  assert.ok(stage.model.requests.length <= 8, `${stage.model.requests.length} calls of the model`);
});

for (const customerToo of [false, true]) {
  test(`what a lookup unlocks is told, even if quiet work needs it as well${customerToo ? ", and it is work of its own" : ""}`, async () => {
    const phone = ask("their phone number");
    const customer = lookup("the customer", { needs: { phone }, do: async () => { await stage.clock.sleep(1500); return "Sam Lee, on the plus plan"; } });
    const refunds = know("how refunds work for customers", "Plus customers get refunds within 60 days.", { needs: { customer } });
    const log = act("log the call", { needs: { customer }, confirm: false, do: () => {}, changes: [] });
    const stage: Stage = new Stage(agent({ role: "x", knows: { refunds }, always: { ...(customerToo && { customer }), log }, pace }), {
      script: [
        { say: "Let me look that up.", note: { facts: [fact("phone", "555 0100")] } },
        ...Array.from({ length: 10 }, () => ({ prompt }: Request): Line => ({ say: prompt.situation.includes("within 60 days") ? "You can return it within 60 days." : "Hm." })),
      ],
    });
    await stage.begin();
    await stage.says("My number is 555 0100. Can I still return it?", 60_000);
    assert.equal(stage.reply, "Let me look that up. You can return it within 60 days.");
  });
}

test("a what-if that takes too long is told to them, not forgotten", async () => {
  const guests = ask("how many guests");
  const price = lookup("the price", { needs: { guests }, do: ({ guests }) => (guests === "4" ? "40 dollars" : new Promise<string>(() => {})) });
  const book = act("book", { needs: { guests, price }, confirm: "A table for {guests}, {price}?", do: () => {} });
  const stage = new Stage(agent({ role: "x", can: { book }, pace }), {
    script: [
      { say: "Let me check.", note: { want: "book", facts: [fact("guests", "4", "four")], suppose: [{ fact: "price", given: [fact("guests", "50", "fifty")] }] } },
      ...Array.from({ length: 10 }, () => ({ prompt }: Request): Line => ({ say: /took too long/.test(prompt.situation) ? "I could not find out for fifty." : "" })),
    ],
  });
  await stage.begin();
  await stage.says("A table for four. And what would it be for fifty?", 600_000);
  assert.equal(stage.heard.filter((h) => h.text === "I could not find out for fifty.").length, 1);
});

for (const how of ["they cough", "they ask back"]) {
  test(`the result of a what-if is still there if ${how} while it is said`, async () => {
    const guests = ask("how many guests");
    const price = lookup("the price", { needs: { guests }, do: async ({ guests }) => { await stage.clock.sleep(300); return `${guests}0 dollars`; } });
    const stage: Stage = new Stage(agent({ role: "x", can: { price }, pace }), {
      speed: 50,
      script: [
        { say: "Let me see.", note: { suppose: [{ fact: "price", given: [fact("guests", "50", "fifty")] }] } },
        ...Array.from({ length: 10 }, () => ({ prompt }: Request): Line => ({ say: prompt.situation.includes("500 dollars") ? "For fifty people it would be 500 dollars." : "Hm." })),
      ],
    });
    await stage.begin();
    await stage.says("What would it be for fifty?", 1500);
    assert.equal(stage.heard.at(-1)!.text, "For fifty people it would be 500 dollars.");
    stage.talk.speaking();
    await stage.pass(300);
    stage.talk.said(how === "they cough" ? "" : "Sorry, how much?");
    await stage.pass(5000);
    // It was cut, so the model still sees it, and says it again.
    assert.equal(stage.heard.at(-1)!.text, "For fifty people it would be 500 dollars.");
    assert.match(stage.model.requests.at(-1)!.prompt.situation, /500 dollars/);
    // Once they have heard it, it is no longer listed: it can be read in the conversation.
    await stage.says("Thanks", 5000);
    assert.doesNotMatch(stage.model.requests.at(-1)!.prompt.situation, /What-if results/);
  });
}

test("a what-if can be about words that are not their last ones", async () => {
  const seats = ask("how many seats", { as: number });
  const price = lookup("the price", { needs: { seats }, do: ({ seats }) => `${seats * 10} dollars` });
  const stage = new Stage(agent({ role: "x", can: { price }, pace }), {
    script: [
      { say: "Fine.", note: { facts: [fact("seats", "5")] } },
      { say: "Hm." },
      { note: { suppose: [{ fact: "price", given: [fact("seats", "23")] }] } },
      ({ prompt }) => ({ say: /price with 23: 230 dollars/.test(prompt.situation) ? "For 23 it would be 230 dollars." : "Hm." }),
      ...many(quiet),
    ],
  });
  await stage.begin();
  await stage.says("We need 5 seats");
  await stage.says("What would it be for 23?");
  await stage.says("Well?", 1000);
  assert.equal(stage.reply, "For 23 it would be 230 dollars.");
});

test("a correction that comes with a yes counts, even if they go on talking", async () => {
  const phone = ask("their phone number");
  const time = ask("the time");
  const book = act("book", { needs: { time }, confirm: "At {time}?", do: () => {} });
  const call = lookup("whom to call back", { needs: { phone }, do: ({ phone }) => phone });
  const stage = new Stage(agent({ role: "x", can: { book, call }, pace }), {
    read: () => "yes",
    script: [
      { say: "Sure.", note: { want: "book", facts: [fact("time", "6 PM", "6"), fact("phone", "555 0100")] } },
      { say: "", after: 3000 },
      { say: "I have changed it.", note: { facts: [fact("phone", "555 0199")] } },
      ...many(quiet),
    ],
  });
  await stage.begin();
  await stage.says("Book it at 6, my number is 555 0100");
  await stage.says("Yes. Oh, and my number is now 555 0199", 500);
  await stage.says("Thanks", 5000);
  assert.equal(stage.state.known.find((k) => k.fact === "phone")?.value.text, "555 0199");
  assert.equal(stage.state.deeds.length, 1);
});

test("they can come back to what they had turned down", async () => {
  const booked: string[] = [];
  const time = ask("the time");
  const book = act("book", { needs: { time }, confirm: "At {time}?", do: ({ time }) => void booked.push(time) });
  const stage = new Stage(agent({ role: "x", can: { book }, pace }), {
    read: ({ reply }) => (reply === "Yes" ? "yes" : "no"),
    script: [
      { note: { want: "book", facts: [fact("time", "7 PM", "7")] } },
      { note: { facts: [fact("time", "8 PM", "8")] } },
      { note: { facts: [fact("time", "7 PM", "7")] } },
      ...many(quiet),
    ],
  });
  await stage.begin();
  await stage.says("Book it at 7");
  await stage.says("No, make it 8");
  await stage.says("No, let's say 7 after all");
  assert.equal(stage.reply, "At 7 PM?");
  await stage.says("Yes");
  assert.deepEqual(booked, ["7 PM"]);
});

test("another choice counts, even if what is on offer is just being looked up again", async () => {
  const guests = ask("how many");
  const times = lookup("free times", { needs: { guests }, do: async () => { await stage.clock.sleep(400); return choices(["6 PM", "7 PM"], (t) => t); } });
  const time = pick("the time", { times });
  const book = act("book", { needs: { guests, time }, confirm: "{guests} at {time}?", do: () => {} });
  const stage: Stage = new Stage(agent({ role: "x", can: { book }, pace }), {
    script: [
      { note: { want: "book", facts: [fact("guests", "3")] } },
      { say: "At 6 or at 7?", note: { asked: ["time"] } },
      { note: { facts: [fact("time", "6 PM", "6")] } },
      { note: { facts: [fact("guests", "5"), fact("time", "7 PM", "7")] } },
      ({ prompt }) => {
        assert.match(prompt.situation, /Note time \(the time\) now/);
        return { note: { facts: [fact("time", "7 PM", "7")] } };
      },
    ],
    read: () => "other",
  });
  await stage.begin();
  await stage.says("A table for 3", 1000);
  await stage.says("At 6", 1000);
  assert.equal(stage.reply, "3 at 6 PM?");
  await stage.says("Or rather for 5, at 7", 5000);
  assert.equal(stage.reply, "5 at 7 PM?");
});

test("they ask for it after all, before we have understood their no", async () => {
  const booked: string[] = [];
  const time = ask("the time");
  const book = act("book", { needs: { time }, confirm: "At {time}?", do: ({ time }) => void booked.push(time) });
  const stage = new Stage(agent({ role: "x", can: { book }, pace }), {
    read: ({ reply }) => (reply === "Yes" ? "yes" : "no"),
    script: [
      { note: { want: "book", facts: [fact("time", "7 PM", "7")] } },
      { say: "Alright.", after: 3000 },
      ({ prompt }) => {
        assert.doesNotMatch(prompt.situation, /They want book/);
        return { note: { want: "book" } };
      },
      ...many(quiet),
    ],
  });
  await stage.begin();
  await stage.says("Book it at 7");
  await stage.says("No", 500);
  await stage.says("Oh well, do book it", 3000);
  assert.equal(stage.reply, "At 7 PM?");
  await stage.says("Yes");
  assert.deepEqual(booked, ["7 PM"]);
});

test("what they chose stays chosen when something else is done", async () => {
  const seen: string[] = [];
  let looked = 0;
  const seats = lookup("free seats", { do: () => choices(["aisle", "window"], (t) => t) });
  const meals = lookup("meals", { do: () => (looked++, choices(["pasta", "salad"], (t) => t)) });
  const seat = pick("the seat", { seats });
  const meal = pick("the meal", { meals });
  const reserve = act("reserve the seat", { needs: { seat }, confirm: false, do: ({ seat }) => void seen.push(seat) });
  const order = act("order the meal", { needs: { meal }, confirm: "{meal}?", do: () => {} });
  const stage = new Stage(agent({ role: "x", can: { reserve, order }, pace }), {
    // It goes by their last words and by what is on offer.
    script: many(quiet).map(() => ({ prompt }: Request): Line => {
      const last = prompt.messages.findLast((m) => m.who === "person")!.text;
      const open = (name: string) => prompt.situation.includes(`You still need ${name}`);
      if (last.includes("meal")) return open("meal") ? { say: "", note: { asked: ["meal"] } } : { say: "Which meal?", note: { want: "order", asked: ["meal"] } };
      if (last.includes("pasta") && open("meal")) return { note: { facts: [fact("meal", "pasta")] } };
      if (last.includes("seat")) return open("seat") ? { say: "", note: { asked: ["seat"] } } : { say: "Which seat?", note: { want: "reserve", asked: ["seat"] } };
      if (last.includes("aisle") && open("seat")) return { note: { facts: [fact("seat", "aisle")] } };
      return quiet;
    }),
    read: () => "other",
  });
  await stage.begin();
  await stage.says("I'd like a meal", 1000);
  await stage.says("The pasta", 1000);
  assert.equal(stage.reply, "pasta?");
  await stage.says("And I need a seat", 1000);
  const before = looked;
  await stage.says("On the aisle", 1000);
  assert.deepEqual(seen, ["aisle"]);
  // All lists were looked up again. The seat has been used, but the meal is still what they want.
  assert.ok(looked > before);
  assert.match(stage.reply, /pasta\?$/);
});

test("another value counts, even if it is too early for it because something is being checked", async () => {
  const shirt = ask("which shirt");
  const stock = lookup("whether it is there", { needs: { shirt }, do: async () => { await stage.clock.sleep(400); return "in stock"; } });
  const size = ask("the size", { needs: { stock } });
  const buy = act("buy", { needs: { shirt, size }, confirm: "{shirt} in {size}?", do: () => {} });
  const stage: Stage = new Stage(agent({ role: "x", can: { buy }, pace }), {
    // It notes whatever is open, by their last words that fit.
    script: many(quiet).map(() => ({ prompt }: Request): Line => {
      const said = prompt.messages.flatMap((m) => (m.who === "person" ? m.text : [])).join(" ");
      const facts = [["shirt", /red|blue/g], ["size", /small|large/g]].flatMap(([name, words]) => {
        const last = said.match(words as RegExp)?.at(-1);
        return last && !prompt.situation.includes(`- ${name}: ${last}`) ? [fact(name as string, last)] : [];
      });
      return { say: "", note: { want: "buy", facts, asked: ["shirt", "size"] } };
    }),
    read: () => "other",
  });
  await stage.begin();
  await stage.says("The red shirt, small", 3000);
  assert.match(stage.reply, /red in small\?$/);
  await stage.says("Or rather the blue one, in large", 3000);
  assert.match(stage.reply, /blue in large\?$/);
  assert.doesNotMatch(stage.reply, /small/);
});
