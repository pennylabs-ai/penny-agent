import assert from "node:assert/strict";
import { test } from "node:test";
import {
  act, agent, answered, ask, atLeast, atMost, choices, Conversation, either, type Fact, given, infer, is, know, lookup,
  no, number, oneOf, pick, say, ScriptedModel, yesNo,
} from "../src/index.ts";
import type { Line } from "../src/scripted.ts";
import { Stage } from "./stage.ts";

/* The configuration language: what it accepts, what it means, and what it refuses to start. */

const note = (name: string, value: string, quote = value) => ({ fact: name, value, quote });
const quiet: Line[] = Array.from({ length: 9 }, () => ({ say: "" }));

/** Tells the agent some facts, and returns whether `goal` could be looked up. */
const reaches = async (goal: Fact<any>, said: Record<string, string>, more: Record<string, unknown> = {}) => {
  const words = Object.values(said).join(" and ") || "hello";
  const stage = new Stage(agent({ role: "x", can: { goal } }), {
    given: more,
    script: [{ say: "Ok.", note: { want: "goal", facts: Object.entries(said).map(([k, v]) => note(k, v)) } }, ...quiet],
  });
  await stage.begin();
  await stage.says(words);
  assert.deepEqual(stage.errors, []);
  return stage.talk.known.some((k) => k.fact === "goal");
};

test("everything inside one way of an either must hold", async () => {
  const goal = () => {
    const account = ask("the number");
    const pin = ask("the PIN");
    const manager = given<string>("a manager");
    return lookup("the balance", { needs: { who: either({ account, pin }, { manager }) }, do: () => 2500 });
  };
  assert.equal(await reaches(goal(), { account: "4411" }), false);
  assert.equal(await reaches(goal(), { pin: "1" }), false);
  assert.equal(await reaches(goal(), { account: "4411", pin: "1" }), true);
  assert.equal(await reaches(goal(), {}, { manager: "Kim" }), true);
});

test("of an either, the ways that hold are handed over, and nothing of the others", async () => {
  const got: unknown[] = [];
  const discount = ask("the discount", { as: number });
  const approval = given<string>("the approval");
  const run = async (needs: object, more: object) => {
    const order = lookup("the order", { needs: needs as {}, do: (values) => (got.push(values), 1) });
    assert.equal(await reaches(order, { discount: "50" }, more as Record<string, unknown>), true);
    return got.pop();
  };
  const allowed = either({ approval }, { discount: atMost(discount, 10) });
  assert.deepEqual(await run({ discount, allowed }, { approval: "Kim" }), { discount: 50, allowed: { approval: "Kim" } });
  const between = either({ approval }, { discount: [atLeast(discount, 1), atMost(discount, 10)] });
  assert.deepEqual(await run({ allowed: between }, { approval: "Kim" }), { allowed: { approval: "Kim" } });
});

test("a false opens nothing, unless any answer will do", async () => {
  const member = () => ask("whether they are a member", { as: yesNo });
  const strict = (m = member()) => lookup("x", { needs: { member: m }, do: () => 1 });
  const loose = (m = member()) => lookup("x", { needs: { member: answered(m) }, do: ({ member }) => (member ? 1 : 2) });
  assert.equal(await reaches(strict(), { member: "true" }), true);
  assert.equal(await reaches(strict(), { member: "false" }), false);
  assert.equal(await reaches(loose(), { member: "false" }), true);
});

test("limits compare exactly, also with decimals, and can be a range", async () => {
  const goal = () => {
    const amount = ask("the amount", { as: number });
    return lookup("x", { needs: { amount: [atLeast(amount, 0.1), atMost(amount, 1000)] }, do: () => 1 });
  };
  for (const [amount, ok] of [["250.50", true], ["0.1", true], ["1000", true], ["1000.01", false], ["-500", false], ["0.09", false]] as const) {
    assert.equal(await reaches(goal(), { amount }), ok, amount);
  }
  assert.throws(() => atMost(ask("x", { as: number }), 0.00001), /at most four decimals/);
});

test("the model's judgement can be a condition", async () => {
  const goal = () => {
    const fit = infer("whether it suits them", { as: oneOf("good", "poor") });
    return lookup("a demo", { needs: { fit: is(fit, "good") }, do: () => 1 });
  };
  assert.equal(await reaches(goal(), { fit: "good" }), true);
  assert.equal(await reaches(goal(), { fit: "poor" }), false);
});

test("an either can be read out and handed over by its own name", async () => {
  const sent: unknown[] = [];
  const email = ask("their email");
  const phone = ask("their phone number");
  const send = act("send the code", {
    needs: { contact: either({ email }, { phone }) },
    confirm: "Shall I send it to {contact}?",
    do: ({ contact }) => {
      const to: { readonly email?: string; readonly phone?: string } = contact;
      sent.push(to);
    },
  });
  const stage = new Stage(agent({ role: "x", can: { send } }), { read: () => "yes", script: [{ note: { want: "send", facts: [note("phone", "555")] } }, ...quiet] });
  await stage.begin();
  await stage.says("Send it to 555");
  assert.equal(stage.reply, "Shall I send it to 555?");
  await stage.says("yes");
  assert.deepEqual(sent, [{ phone: "555" }]);
});

test("application code can say no in every way that comes to mind", async () => {
  const outcome = async (run: () => unknown, kind: "act" | "lookup") => {
    const go = kind === "act" ? act("go", { confirm: false, do: run, done: "Done." }) : lookup("go", { do: run });
    const stage = new Stage(agent({ role: "x", can: { go } }), { script: [{ say: "Ok.", note: { want: "go" } }, ...quiet] });
    await stage.begin();
    await stage.says("Go");
    const failure = stage.state.failures[0];
    return failure ? (failure.broke ? "broke" : failure.reason) : "ok";
  };
  const nope = () => no("closed today");
  for (const kind of ["act", "lookup"] as const) {
    assert.equal(await outcome(nope, kind), "closed today");
    assert.equal(await outcome(() => { nope(); return true; }, kind), "closed today", "no() ends the function");
    assert.equal(await outcome(() => { throw new Error("connection lost"); }, kind), "broke");
    assert.equal(await outcome(() => "x", kind), "ok");
  }
  assert.equal(await outcome(() => undefined, "act"), "ok");
  assert.equal(await outcome(() => false, "act"), "it did not work");
  assert.equal(await outcome(() => null, "act"), "it did not work");
  assert.equal(await outcome(() => undefined, "lookup"), "nothing was found");
  assert.equal(await outcome(() => false, "lookup"), "ok", "a check that comes out false has an answer");
});

test("values arrive as their types say: as JSON leaves them", async () => {
  const got: unknown[] = [];
  const slots = lookup("the slots", { do: () => choices([{ at: new Date(0) }], (s) => s.at.toISOString()) });
  const none = lookup("nothing", { do: () => choices([] as string[], (s) => s) });
  const slot = pick("the slot", { slots });
  const book = act("book", {
    needs: { slot, none },
    confirm: "Book {slot}?",
    do: ({ slot, none }) => {
      const at: string = slot.at;
      got.push(at, none.items.length);
    },
  });
  const stage = new Stage(agent({ role: "x", can: { book } }), {
    read: () => "yes",
    script: [{ say: "Which?", note: { want: "book" } }, { say: "" }, { note: { facts: [note("slot", "1970-01-01T00:00:00.000Z", "the first")] } }, ...quiet],
  });
  await stage.begin();
  await stage.says("Book one");
  await stage.says("the first");
  await stage.says("yes");
  assert.deepEqual(got, ["1970-01-01T00:00:00.000Z", 0]);
});

test("numbers are read strictly, because a comma can mean two things", () => {
  const read = (s: string) => number.read(s)?.value;
  assert.deepEqual(["12", "-3", "1,250.50", "0.5", "1,000,000"].map(read), [12, -3, 1250.5, 0.5, 1_000_000]);
  assert.deepEqual(["12,50", "1.250,00", "0x10", "", "1e3", "ten"].map(read), [undefined, undefined, undefined, undefined, undefined, undefined]);
});

const starts = (make: () => unknown) => {
  try {
    make();
    return "it starts";
  } catch (error) {
    return (error as Error).message.replace("penny: this agent cannot start:\n", "");
  }
};

test("mistakes are explained in the author's own terms", () => {
  const amount = ask("the amount");
  const pin = ask("the PIN", { secret: true });
  const pay = (confirm: string, needs: object = { amount }) => () => agent({ role: "x", can: { pay: act("pay", { needs: needs as {}, confirm, do: () => {} }) } });
  assert.equal(starts(pay("Pay {amount}?")), "it starts");
  assert.equal(starts(pay("Pay {amout}?")), [
    "- the confirm line of pay uses {amout}, which it does not need",
    "- pay asks for a yes without mentioning {amount}",
  ].join("\n"));
  const contact = { contact: either({ email: ask("their email") }, { phone: ask("their phone number") }) };
  assert.equal(starts(pay("Pay with {contact}?", contact)), "it starts");
  assert.match(starts(pay("Pay with {email}?", contact)), /uses \{email\}, which it may have to do without\. Use the name of its either in the line/);
  assert.match(starts(pay("Pay?", contact)), /without mentioning \{phone\}\. Use the name of its either in the line/);
  const who = { who: either({ email: ask("their email") }, { customer: given("the customer", { secret: true }) }) };
  assert.match(starts(pay("Pay?", who)), /without mentioning \{email\}\. Its either has a secret in it, .* behind a lookup that is not secret/);
  assert.equal(starts(pay("Pay {amount}?", { amount, pin })), "it starts", "a secret need not be read out");
  assert.equal(starts(pay("Pay {amount} with {pin}?", { amount, pin })), "- the confirm line of pay says {pin}, which is secret");
  assert.equal(starts(() => agent({ role: "x", can: { amount, sum: amount } })), '- "the amount" is called both amount and sum; use one name');
  const cards = lookup("their cards", { secret: true, do: () => choices(["4711"], String) });
  assert.match(starts(() => agent({ role: "x", can: { card: pick("the card", { cards }) } })), /card picks from cards, which is secret/);
  assert.match(starts(() => agent({ role: "x", can: { a: lookup("a", { needs: { b: either({ amount }, {}) }, do: () => 1 }) } })), /a has a need that asks for nothing/);
  assert.match(starts(() => agent({ role: "x", can: { today: amount } })), /today is always there/);
  assert.match(starts(() => agent({ role: "x", knows: { price: lookup("the price", { do: () => 1 }) } })), /price is not reference text/);
  assert.match(starts(() => agent({ role: "x", can: { a: act("a", { confirm: false, do: () => {}, changes: [amount] }) } })), /a changes "the amount", which nothing uses/);
  assert.match(starts(() => agent({ role: "x", can: { a: act("a", { confirm: "", do: () => {} }) } })), /a has nothing to say/);
});

test("an agent that can hand over needs someone to hand over to", () => {
  const output = { say() {}, hush() {} };
  const make = () => new Conversation(agent({ role: "x", human: true }), { model: new ScriptedModel([]), output });
  assert.throws(make, /needs a `handoff`/);
});

test("a pace that an output brings along is checked like one of the agent", () => {
  const output = { say() {}, hush() {}, pace: { first: 800, again: 7000, limit: 0, quiet: 0, nudges: 2 } };
  const make = () => new Conversation(agent({ role: "x" }), { model: new ScriptedModel([]), output });
  assert.throws(make, /this output cannot be used:\n- the time limit must be more than zero/);
});

test("an object that is said aloud without a text is reported", async () => {
  const quote = lookup("the quote", { do: () => ({ cents: 1000 }) });
  const buy = act("buy", { needs: { quote }, confirm: "Buy it for {quote}?", do: () => {} });
  const stage = new Stage(agent({ role: "x", can: { buy } }), { script: [{ note: { want: "buy" } }, ...quiet] });
  await stage.begin();
  await stage.says("Buy it");
  assert.match(String(stage.errors[0]), /quote is said aloud, so it needs a `text`/);
});

test("what is locked or secret never reaches a prompt", async () => {
  const phone = ask("the phone number");
  const file = lookup("their file", { needs: { phone }, secret: true, do: () => "SECRET" });
  const notice = say("This is confidential.");
  const results = know("the results", "LOCKED", { needs: { file, notice } });
  const stage = new Stage(agent({ role: "x", can: { results } }), {
    script: [{ say: "Number?", note: { want: "results", asked: ["phone"] } }, { say: "Ok.", note: { facts: [note("phone", "555")], suppose: [{ fact: "file", given: [note("phone", "555")] }] } }, ...quiet],
  });
  await stage.begin();
  await stage.says("Results please");
  await stage.says("555");
  const prompts = stage.model.requests.map((r) => JSON.stringify(r.prompt));
  assert.deepEqual(prompts.map((p) => p.includes("LOCKED")), [false, false, true]);
  assert.ok(prompts.every((p) => !p.includes("SECRET")));
});

/* These are checked by the compiler: every line below an `@ts-expect-error` has to be a mistake. */
export const types = (): void => {
  const tier = ask("the tier", { as: oneOf("gold", "silver") });
  is(tier, "gold");
  // @ts-expect-error There is no such tier.
  is(tier, "platinum");
  // @ts-expect-error A number needs a kind that reads it.
  infer<number>("the score");
  // @ts-expect-error Only numbers have limits.
  atMost(tier, 3);
  lookup("x", {
    needs: { tier },
    do: ({ tier }) => {
      const value: "gold" | "silver" = tier;
      // @ts-expect-error It needs nothing by that name.
      ({ value }) satisfies { value: number };
      return value;
    },
  });
  const slots = lookup("x", { do: () => choices([1, 2], String) });
  const slot: Fact<number> = pick("one", { slots });
  void slot;
};
