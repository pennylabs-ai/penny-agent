import assert from "node:assert/strict";
import { test } from "node:test";
import * as core from "../src/core.ts";
import { act, agent, type Agent, ask, atMost, choices, either, given, infer, know, lookup, number, pick, say } from "../src/index.ts";
import { makeReceptionist } from "../examples/13-support/agent.ts";
import { makeSeller } from "../examples/19-sales/agent.ts";
import { makeTutor } from "../examples/18-tutor/agent.ts";
import { random } from "./random.ts";

/*
 * Random conversations with the bare core: people who talk over everything, models that note
 * nonsense, work that fails, and events that come twice, late or not at all. Whatever happens, the
 * promises below have to hold after every single step.
 *
 * SEED=7 node --test test/fuzz.test.ts        repeats one conversation and prints it
 * SEEDS=50000 FROM=1 node --test test/fuzz.test.ts   takes longer and looks further
 */

const seeds = process.env["SEED"]
  ? [Number(process.env["SEED"])]
  : Array.from({ length: Number(process.env["SEEDS"] ?? 1500) }, (_, i) => i + Number(process.env["FROM"] ?? 1));

type Effect<K extends core.Effect["kind"]> = Extract<core.Effect, { kind: K }>;

const value = (x: string | number): core.Value =>
  core.makeValue({ data: JSON.stringify(x), text: String(x), number: typeof x === "number" ? x * 10_000 : null });

/** What is secret, unless a test wants to compare. */
const SECRET = "4711-secret";
const LOCKED = "only for those who may read this";

/** An agent that uses every kind of rule there is. */
const vault = (): Agent => {
  const phone = ask("their phone number", { lasts: 40_000 });
  const pin = ask("their PIN", { secret: true, lasts: 60_000 });
  const customer = lookup("the customer", { needs: { phone, pin }, secret: true, tries: 3, wait: "Let me look you up.", do: () => 0 });
  const visits = lookup("their visits", { needs: { customer }, refresh: 30_000, do: () => choices(["A", "B"], String) });
  const visit = pick("the visit", { visits });
  const amount = ask("the amount", { as: number });
  const approval = given<boolean>("the approval");
  const topic = infer("the topic");
  const notice = say("This call is recorded.");
  const cancel = act("cancel a visit", { needs: { customer, visit }, confirm: "Cancel {visit}, is that right?", do: () => 0, done: "I cancelled {visit}." });
  const pay = act("pay", {
    needs: { customer, amount, allowed: either({ approval }, { amount: atMost(amount, 5) }) },
    confirm: "Pay {amount}?", button: true, do: () => 0, done: "Paid {amount}.",
  });
  const articles = lookup("articles", { needs: { topic }, do: () => 0 });
  const code = ask("the code on their card", { secret: true, needs: { customer } });
  const contract = know("the contract", LOCKED, { needs: { customer, notice, code } });
  const log = act("log the call", { needs: { topic }, confirm: false, do: () => 0, changes: [] });
  return agent({ role: "x", opening: "Hello.", human: true, can: { cancel, pay, articles, contract }, always: { notice, log } });
};

const agents: readonly (readonly [string, core.Agent])[] = [
  ["vault", vault().spec],
  ["receptionist", makeReceptionist().spec],
  ["seller", makeSeller().spec],
  ["tutor", makeTutor().spec],
  ["patient", { ...makeReceptionist().spec, pace: { first: 4000, again: 10_000, limit: 30_000, quiet: 0, nudges: 2 } }],
];

class World {
  readonly seed: number;
  readonly r;
  readonly name: string;
  readonly a: core.Agent;
  s: core.State = core.makeState({});
  now = 1000;
  alarm: number | null = null;
  readonly trace: string[] = [];
  /** Yeses that were given and not used yet, with the question as it was put. */
  yeses: { readonly q: core.Question; readonly pressed: boolean; readonly call?: number }[] = [];
  /** What each call was given to read. */
  readonly exchanges = new Map<number, core.Exchange>();
  /** Acts of which we cannot tell whether they happened. */
  readonly unclear = new Set<string>();
  readonly calls = new Map<number, core.Exchange | null>();
  readonly runs = new Map<number, Effect<"run">>();
  readonly mouth: { id: number; text: string; closed: boolean }[] = [];
  readonly cuts: core.Event[] = [];
  /** Everything that got out, except the values that application code is given. */
  readonly outside: string[] = [];
  readonly secret: string;
  callsSinceTheySpoke = 0;
  acts = 0;

  constructor(seed: number, secret = SECRET) {
    this.seed = seed;
    this.secret = secret;
    this.r = random(seed);
    [this.name, this.a] = agents[seed % agents.length]!;
  }

  fail(why: string): never {
    throw new Error(`${why} (SEED=${this.seed}, ${this.name})\n${this.trace.slice(-25).join("\n")}`);
  }

  step(event: core.Event): void {
    const before = this.s;
    this.s = core.step(this.a, this.now, event, before);
    this.trace.push(`${this.now} ${JSON.stringify(event).slice(0, 200)}\n      ${this.s.out.map((o) => JSON.stringify(o, (k, v) => (k === "prompt" ? undefined : v)).slice(0, 160)).join("\n      ")}`);
    this.consent(event, before);
    if (event.kind === "said" || event.kind === "speaking" || event.kind === "maybe" || event.kind === "pressed") this.callsSinceTheySpoke = 0;
    for (const o of this.s.out) this.check(o);
    this.rest(event);
  }

  /** Keeps count of the yeses the way an auditor would, from the events alone. */
  consent(event: core.Event, before: core.State): void {
    if (event.kind === "pressed" && before.question?.turn === event.turn) this.yeses = [];
    // A yes that was read before they had certainly finished is good if those were indeed their words.
    if (event.kind === "said" && event.plain !== "") {
      this.yeses = this.yeses.filter(({ call }) =>
        call !== undefined && call === before.thought?.id && this.exchanges.get(call)?.reply.endsWith(event.text));
    }
    if (event.kind === "read" && event.reading === "yes" && before.thought?.id === event.call && before.thought.question) {
      this.yeses.push({ q: before.thought.question, pressed: false, call: event.call });
    }
    if (event.kind === "pressed" && event.yes && before.question?.turn === event.turn) {
      this.yeses.push({ q: before.question, pressed: true });
    }
  }

  check(o: core.Effect): void {
    this.outside.push(JSON.stringify(o.kind === "run" ? { ...o, inputs: o.inputs.map((i) => i.fact) } : o));
    switch (o.kind) {
      case "say": {
        if (this.s.person) this.fail("it talks while the person is talking");
        if (o.text.includes(this.secret)) this.fail("it says a secret");
        const playing = this.mouth.find((m) => m.id === o.id);
        if (playing) playing.text += o.text;
        else this.mouth.push({ id: o.id, text: o.text, closed: false });
        return;
      }
      case "close":
      case "forget": {
        const m = this.mouth.find((x) => x.id === o.id);
        if (m) m.closed = true;
        if (o.kind === "forget") this.calls.delete(o.id);
        return;
      }
      case "hush":
        this.mouth.splice(0).forEach((m, i) =>
          this.cuts.push({ kind: "cut", id: m.id, text: i > 0 ? "" : m.text.slice(0, this.r.below(m.text.length + 1)) }));
        return;
      case "think": {
        this.calls.set(o.id, o.exchange);
        if (o.exchange) this.exchanges.set(o.id, o.exchange);
        this.callsSinceTheySpoke++;
        if (this.callsSinceTheySpoke > 20) this.fail("it calls the model again and again");
        const prompt = JSON.stringify(o.prompt);
        if (prompt.includes(this.secret)) this.fail("a secret is in the prompt");
        const contract = core.agentFind(this.a, "contract");
        if (prompt.includes(LOCKED) && !(contract && core.factReady(contract, this.s.known))) this.fail("locked text is in the prompt");
        return;
      }
      case "wake":
        this.alarm = o.time;
        if (o.time <= this.now) this.fail("an alarm in the past");
        return;
      case "run":
        this.runs.set(o.id, o);
        this.started(o);
        return;
      case "handoff":
      case "leave":
        return;
    }
  }

  started(o: Effect<"run">): void {
    const f = core.agentFind(this.a, o.fact) ?? this.fail("it runs something that does not exist");
    const given = (fact: string) => o.inputs.find((i) => i.fact === fact);
    for (const group of core.factAllNeeds(f)) {
      const met = group.some((way) => way.every((n) => {
        const i = given(n.fact);
        return i !== undefined && core.trustCovers(i.trust, n.trust) && core.testPasses(n.test, i.value);
      }));
      if (!met) this.fail(`${o.fact} runs although its needs are not met`);
    }
    if (!core.factActs(f)) return;
    this.acts++;
    if (this.s.person) this.fail("it acts while the person is talking");
    // A yes is read before the rest of what they said, and does not outlive their next words.
    if (this.s.unread && !o.inputs.some((i) => core.agentIsConfirm(this.a, i.fact))) this.fail("it acts on words that nobody has understood");
    if (this.unclear.has(o.fact)) this.fail("it does something again that may have happened");
    if ([...this.runs.values()].some((r) => r !== o && r.fact === o.fact)) this.fail("it does something twice at once");
    for (const i of o.inputs.filter((i) => core.agentIsConfirm(this.a, i.fact))) {
      const yes = this.yeses.findIndex(({ q, pressed }) =>
        q.fact === i.fact
        && (pressed || !core.agentWantsButton(this.a, i.fact))
        && o.inputs.every((x) => x.fact === i.fact || q.inputs.some((y) => y.fact === x.fact && y.value.data === x.value.data)));
      if (yes < 0) this.fail(`${o.fact} without a yes to exactly that`);
      this.yeses.splice(yes, 1);
    }
  }

  /** There must always be something that keeps the conversation going. */
  rest(event: core.Event): void {
    const { s } = this;
    const last = s.talk.findLast((t) => t.who === "agent");
    const { question } = s;
    if (question && question.turn !== last?.id && !s.talk.some((t) => core.turnAnswers(t, question.turn) && t.id < last!.id)) {
      this.fail("a question is open although something else was said since, and they had not replied");
    }
    if (s.over || s.person || core.audible(s)) return;
    const wakes = s.out.some((o) => o.kind === "wake");
    if (!wakes && this.a.pace.quiet > 0) this.fail("it is silent, and nothing will wake it");
    if (!wakes && s.unanswered && !core.asking(this.a, s) && !core.unheard(s)) this.fail("they wait for an answer, and nothing will wake it");
    if (s.thought && !s.thought.finished && event.kind !== "lost" && !this.calls.has(s.thought.id)) this.fail("it waits for a call that is gone");
  }

  /* What can happen next. */

  readonly words = ["five", "six", "yes", "no", "sam", "monday", "and what is that", "555 0100", "april 2 1990"];

  value(f: core.Fact): core.Value {
    const { r } = this;
    if (f.how.kind === "pick") {
      const items = core.look(this.s.known, f.how.list)?.value.items ?? [];
      return value(items.length > 0 && r.chance(0.95) ? r.one(items).text : "something else");
    }
    if (f.secret) return value(r.chance(0.7) ? this.secret : `${this.secret}!`);
    return /number|percent/.test(f.about) ? value(r.one([1, 5, 30])) : value(r.one(["A", "B"]));
  }

  note(f: core.Fact): core.Note {
    const theirs = this.s.talk.filter((t) => t.who === "person");
    const quote = this.r.chance(0.8) ? theirs.at(-1)?.plain : this.r.chance(0.5) && theirs.length > 0 ? this.r.one(theirs).plain : "bogus";
    return { fact: f.name, value: this.value(f), quote: quote ?? "" };
  }

  notes(): core.Notes {
    const { a, r } = this;
    const open = a.facts.filter((f) => core.factOpen(f) && r.chance(0.6));
    const odd = r.chance(0.1) ? [r.one(a.facts)] : [];
    const lookups = a.facts.filter((f) => core.factWork(f) !== null);
    return core.makeNotes({
      facts: [...open, ...odd].map((f) => this.note(f)),
      want: a.can.filter(() => r.chance(0.6 / a.can.length)),
      drop: a.can.filter(() => r.chance(0.05 / a.can.length)),
      asked: r.chance(0.5) ? core.missing(a, this.s) : [],
      suppose: r.chance(0.1) && lookups.length > 0 ? [{ fact: r.one(lookups).name, given: a.facts.filter(core.factOpen).map((f) => this.note(f)) }] : [],
      wait: r.chance(0.05),
      human: r.chance(0.01),
      bye: r.chance(0.03),
      faults: r.chance(0.05) ? ["That is not a date."] : [],
    });
  }

  model(call: number): void {
    const { r } = this;
    const exchange = this.calls.get(call);
    if (exchange && r.chance(0.5)) {
      this.calls.set(call, null);
      return this.step({ kind: "read", call, reading: r.one(["yes", "yes", "no", "other"]) });
    }
    if (r.chance(0.4)) return this.step({ kind: "spoke", call, text: r.one(["Sure. ", "Which one? ", "It is done! "]) });
    if (r.chance(0.6)) return this.step({ kind: "noted", call, notes: this.notes() });
    // The host reports how the reply was read before it reports the end, one way or another.
    if (exchange) this.step({ kind: "read", call, reading: r.one(["yes", "no", "other"]) });
    this.calls.delete(call);
    if (r.chance(0.12)) return this.step({ kind: "lost", call, declined: r.chance(0.2) });
    this.step({ kind: "thought", call });
  }

  application(run: Effect<"run">): void {
    const { r, a } = this;
    this.runs.delete(run.id);
    const list = a.facts.some((f) => f.how.kind === "pick" && f.how.list === run.fact);
    const f = core.agentFind(a, run.fact)!;
    const ok: core.Value = list
      ? core.makeValue({ data: "[1,2]", text: "x or y", items: ["x", "y"].map((t) => ({ data: `"${t}"`, text: t, number: null })) })
      : f.secret ? value(this.secret) : value(r.one([1, 2]));
    const outcome: core.Outcome = r.chance(0.7) ? { kind: "ok", value: ok } : { kind: r.chance(0.5) ? "no" : "broke", reason: "it did not work" };
    if (outcome.kind === "broke" && core.factActs(f)) this.unclear.add(run.fact);
    else this.unclear.delete(run.fact);
    this.step({ kind: "ran", run: run.id, outcome });
  }

  /** The alarm goes off, perhaps a little late. */
  tick(): void {
    this.now = Math.max(this.now, this.alarm! + (this.r.chance(0.2) ? this.r.below(3000) : 0));
    this.alarm = null;
    for (const run of this.runs.values()) {
      const known = this.s.runs.find((x) => x.id === run.id);
      if (known && core.agentIsAct(this.a, run.fact) && core.runDue(known, this.a) <= this.now) this.unclear.add(run.fact);
    }
    this.step({ kind: "tick" });
  }

  heard(): void {
    const first = this.mouth.find((m) => m.closed)!;
    this.mouth.splice(0, this.mouth.indexOf(first) + 1);
    this.now += first.text.length * this.r.one([0, 10, 60]);
    this.step({ kind: "heard", id: first.id });
  }

  person(): void {
    const { r, s } = this;
    const text = r.one(this.words);
    if (s.question && r.chance(0.2)) return this.step({ kind: "pressed", yes: r.chance(0.8), turn: s.question.turn });
    if (!s.person && r.chance(0.6)) return this.step({ kind: "speaking" });
    if (r.chance(0.3)) return this.step({ kind: "maybe", text, plain: text });
    const same = s.thought?.guess;
    const plain = r.chance(0.1) ? "" : same && r.chance(0.6) ? same : text;
    this.step({ kind: "said", text: plain, plain, seen: r.chance(0.15) ? r.below(s.nextId) : null });
  }

  /** Something that a careless host might send. */
  nonsense(): void {
    const { r, s, a } = this;
    const id = r.below(s.nextId + 2);
    this.step(r.one<core.Event>([
      { kind: "heard", id }, { kind: "cut", id, text: r.one(["", "Pay", "Pay 5"]) }, { kind: "spoke", call: id, text: "Done!" },
      { kind: "noted", call: id, notes: this.notes() }, { kind: "read", call: id, reading: "yes" }, { kind: "ran", run: 99_999, outcome: { kind: "ok", value: value(1) } },
      { kind: "pressed", yes: true, turn: id === s.question?.turn ? 0 : id }, { kind: "tick" },
      { kind: "told", fact: r.one(a.facts).name, value: r.chance(0.6) ? value(r.one([1, 2])) : null },
    ]));
  }

  /** One thing that can happen now, or false if nothing can. */
  happen(theyTalk: boolean): boolean {
    const { r } = this;
    this.now += r.below(300);
    const cut = this.cuts.shift();
    if (cut) return this.step(cut), true;
    const can: (() => void)[] = [
      ...[...this.calls.keys()].flatMap((call) => [() => this.model(call), () => this.model(call)]),
      ...[...this.runs.values()].map((run) => () => this.application(run)),
    ];
    if (this.mouth.some((m) => m.closed)) can.push(() => this.heard(), () => this.heard());
    if (this.alarm !== null) can.push(() => this.tick());
    if (theyTalk) can.push(() => this.person(), () => this.person(), () => this.nonsense());
    if (can.length === 0) return false;
    r.one(can)();
    return true;
  }
}

test("whatever happens, the promises hold and the conversation goes on", () => {
  let acts = 0;
  let steps = 0;
  for (const seed of seeds) {
    const w = new World(seed);
    w.step({ kind: "begin" });
    for (let i = 0; i < 120 && !w.s.over; i++) w.happen(true);
    // From here on they are silent, and everything has to come to rest.
    if (!w.s.over && w.s.person) w.step({ kind: "said", text: "", plain: "", seen: null });
    let left = 400;
    while (!w.s.over && w.happen(false)) if (left-- === 0) w.fail("it never comes to rest");
    if (!w.s.over) {
      if (w.a.pace.quiet > 0) w.fail("nothing can happen any more, and it has not ended");
      if (w.s.unanswered && !core.asking(w.a, w.s) && !core.unheard(w.s)) w.fail("they wait for ever");
    }
    acts += w.acts;
    steps += w.trace.length;
    if (seeds.length === 1) console.log(w.trace.join("\n"));
  }
  if (seeds.length > 1) assert.ok(acts > seeds.length / 3, `only ${acts} acts in ${steps} steps: this tests too little`);
});

test("with other secrets the same conversation looks and sounds the same", () => {
  let secrets = 0;
  for (const seed of seeds.slice(0, 500)) {
    const [one, other] = [SECRET, "quite another one"].map((secret) => {
      const w = new World(seed, secret);
      w.step({ kind: "begin" });
      for (let i = 0; i < 120 && !w.s.over; i++) w.happen(true);
      return w;
    }) as [World, World];
    secrets += one.s.known.filter((k) => core.agentIsSecret(one.a, k.fact)).length;
    assert.deepEqual(other.outside, one.outside, `SEED=${seed}`);
  }
  if (seeds.length > 1) assert.ok(secrets > Math.min(seeds.length, 500) / 10, `only ${secrets} secrets were known: this tests too little`);
});
