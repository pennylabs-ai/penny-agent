import assert from "node:assert/strict";
import { test } from "node:test";
import type * as core from "../src/core.ts";
import {
  act, agent, ask, type Chunk, Conversation, know, lookup, type Model, no, number, type Output, replay, type Request, say, Voice,
} from "../src/index.ts";
import { random } from "./random.ts";
import { FakeClock } from "./stage.ts";

/*
 * Random conversations with everything around the core: a model that talks and notes nonsense or is
 * down, a mouth that lags, falls silent or breaks off, a screen that throws, code that fails, and a
 * person who interrupts and presses keys. The checks look at what really happened outside, and not at
 * what the engine believes.
 *
 * SEED=7 node --test test/world.test.ts       repeats one conversation and prints it
 * SEEDS=5000 FROM=1 node --test test/world.test.ts   looks further
 */

const seeds = process.env["SEED"]
  ? [Number(process.env["SEED"])]
  : Array.from({ length: Number(process.env["SEEDS"] ?? 300) }, (_, i) => i + Number(process.env["FROM"] ?? 1));

const SECRET = "4711-secret";
const LOCKED = "only for those who may read this";
const NOTICE = "This call is recorded and kept for seven years.";

const amountsIn = (text: string): string[] => text.match(/\d+/g) ?? [];

class World {
  readonly seed: number;
  readonly r;
  readonly clock = new FakeClock(2);
  readonly talk: Conversation;
  readonly trace: string[] = [];
  /** Everything that came out of the loudspeaker. */
  played = "";
  /** The amounts of yeses that were given and not used. */
  readonly yeses: string[] = [];
  /** They are talking, as far as the ears can tell. */
  talking = false;
  readonly failures: string[] = [];
  paid = 0;
  sentences = 0;
  eventsSinceTheySpoke = 0;
  linesSinceTheySpoke = 0;
  /** How often the model fails. Sometimes it is down for good. */
  readonly down: number;

  constructor(seed: number) {
    this.seed = seed;
    const r = (this.r = random(seed));
    this.down = r.chance(0.1) ? 1 : r.chance(0.1) ? 0.5 : 0.05;
    const late = <T>(ms: number, what: () => T): Promise<T> => this.clock.sleep(r.below(ms)).then(what);

    const amount = ask("the amount", { as: number });
    const pin = ask("their PIN", { secret: true });
    const customer = lookup("the customer", {
      needs: { pin }, secret: true, tries: 3, wait: "Let me look you up.",
      do: () => late(4000, () => (r.chance(0.8) ? SECRET : r.chance(0.5) ? no("there is none") : this.break_())),
    });
    const button = r.chance(0.3);
    const pay = act("pay", {
      needs: { customer, amount }, button, confirm: "Shall I pay {amount}, now?", wait: "Paying.", done: "Paid {amount}.",
      do: ({ amount }) => this.pay(amount, () => late(3000, () => (r.chance(0.8) ? undefined : r.chance(0.5) ? no("the bank said no") : this.break_()))),
    });
    const notice = say(NOTICE);
    const contract = know("the contract", LOCKED, { needs: { customer, notice } });
    // Some mouths hardly ever get anything out, and some never do.
    const silence = r.chance(0.1) ? 0.8 : r.chance(0.05) ? 1 : 0.05;
    const voice: Voice = new Voice(
      { speak: (text, signal) => this.speak(text, signal, silence) },
      { leave: () => this.note("(the end)"), broken: () => this.note("(the voice is broken)") },
    );
    const model: Model = { reply: (request, signal) => this.reply(request, signal), read: (exchange) => this.read(exchange) };
    const screen = r.chance(0.2) ? this.screen(silence) : undefined;
    this.talk = voice.attach(new Conversation(
      agent({ role: "x", opening: "Hello there.", can: { pay, contract }, ...(r.chance(0.5) && { always: { notice } }) }),
      {
        model, output: screen ?? voice, clock: this.clock, id: "test", today: "today",
        onError: (error) => {
          if (!String(error).includes("planned")) this.fail(`an error that nobody planned: ${String((error as Error).stack)}`);
        },
        onStep: (entry, state) => this.check(entry.event, state),
      },
    ));
  }

  break_(): never {
    throw new Error("planned");
  }

  fail(why: string): void {
    this.failures.push(why);
    this.note(`FAILED: ${why}`);
  }

  note(text: string): void {
    this.trace.push(`${this.clock.now()} ${text}`);
  }

  async pay<T>(amount: number, work: () => Promise<T>): Promise<T> {
    this.note(`pays ${amount}`);
    this.paid++;
    // However they said yes, the whole question with its amount has to have come out before.
    if (!this.played.includes(`Shall I pay ${amount}`)) this.fail(`it pays ${amount}, and they never heard the amount`);
    const yes = this.yeses.indexOf(String(amount));
    if (yes < 0) this.fail(`it pays ${amount} without a yes to that`);
    else this.yeses.splice(yes, 1);
    return work();
  }

  /** Whatever comes out has to pass this. */
  check_(text: string): void {
    if (this.talking) this.fail("it talks while the person is talking");
    if (text.trim() === "") this.fail("it says nothing, aloud");
    if (text.includes(SECRET)) this.fail("it says a secret");
    if (++this.linesSinceTheySpoke > 40) this.fail("it talks on and on");
  }

  /** A chat, where words are seen at once, and which may be gone at any time. */
  screen(silence: number): Output {
    return {
      say: (id, text) => {
        this.check_(text);
        if (this.r.chance(silence)) this.break_();
        this.played += `${text}\n`;
        this.note(`shows "${text}"`);
        this.talk.heard(id);
      },
      hush() {},
    };
  }

  async speak(text: string, signal: AbortSignal, silence: number): Promise<string> {
    const { r } = this;
    this.check_(text);
    const until = r.chance(silence) ? r.below(silence === 1 ? 1 : text.length) : text.length;
    let heard = 0;
    while (heard < until && !signal.aborted) {
      await this.clock.sleep(200);
      heard = Math.min(until, heard + 4);
    }
    if (signal.aborted) await this.clock.sleep(r.below(400));
    this.played += `${text.slice(0, heard)}\n`;
    this.note(`says "${text.slice(0, heard)}"${heard < text.length ? ` and not "${text.slice(heard)}"` : ""}`);
    if (r.chance(0.002)) this.break_();
    const said = text.slice(0, heard);
    return r.one([said, said.trim(), said.replaceAll(/\s+/g, "  ")]);
  }

  async *reply({ prompt }: Request, signal: AbortSignal): AsyncGenerator<Chunk> {
    const { r } = this;
    const all = JSON.stringify(prompt);
    if (all.includes(SECRET)) this.fail("a secret is in the prompt");
    const { known } = this.talk;
    if (all.includes(LOCKED) && !["customer", "notice"].every((name) => known.some((k) => k.fact === name))) {
      this.fail("locked text is in the prompt");
    }
    await this.clock.sleep(r.below(1500));
    if (r.chance(this.down)) this.break_();
    for (let n = r.below(3); n > 0; n--) {
      // Every sentence is another one, so that we can tell which were heard.
      const text = `Sentence w${++this.sentences}w${r.one([".", "?", ".\n\n", "! "])}`;
      const at = r.below(text.length);
      yield { kind: "text", text: text.slice(0, at) };
      if (r.chance(0.3)) await this.clock.sleep(r.below(600));
      yield { kind: "text", text: text.slice(at) };
      if (signal.aborted && r.chance(0.5)) return;
    }
    if (r.chance(this.down)) this.break_();
    if (r.chance(0.7)) yield { kind: "spoken" };
    const said = prompt.messages.findLast((m) => m.who === "person")?.text ?? "";
    const quote = r.chance(0.9) ? said : "bogus";
    if (r.chance(0.85)) {
      yield {
        kind: "note",
        input: {
          want: r.chance(0.7) ? r.one(["pay", "contract", "rubbish"]) : undefined,
          facts: [
            ...amountsIn(said).slice(0, 1).map((value) => ({ fact: "amount", value, quote })),
            ...(r.chance(0.5) ? [{ fact: "pin", value: SECRET, quote }] : []),
            ...(r.chance(0.05) ? [null, { fact: "nothing", value: 1 }, { fact: "payAgreed", value: "true", quote }, { fact: "customer", value: "me", quote }] : []),
          ],
          asked: r.chance(0.5) ? ["amount"] : "amount",
          bye: r.chance(0.02),
        },
      };
    }
  }

  async read({ question, reply }: core.Exchange): Promise<core.Reading> {
    const { r } = this;
    await this.clock.sleep(r.below(800));
    if (r.chance(this.down)) this.break_();
    const reading = r.chance(0.85) ? (/yes/.test(reply) ? "yes" : /no/.test(reply) ? "no" : "other") : r.one(["yes", "no", "other"] as const);
    // The question has to be what came out of the loudspeaker, with the amount in it.
    if (!this.played.includes(question.trim())) this.fail(`"${question}" was never heard`);
    if (reading === "yes") this.yeses.push(...amountsIn(question).slice(0, 1));
    return reading;
  }

  check(event: core.Event, state: core.State): void {
    if (event.kind !== "tick") this.note(JSON.stringify(event).slice(0, 160));
    this.eventsSinceTheySpoke++;
    if (["speaking", "said", "maybe", "pressed"].includes(event.kind)) this.eventsSinceTheySpoke = this.linesSinceTheySpoke = 0;
    if (this.eventsSinceTheySpoke > 400) this.fail("it goes on and on");
    for (const t of state.talk) {
      if (t.who !== "agent" || t.hearing === "saying") continue;
      for (const [word] of t.text.matchAll(/w\d+w/g)) if (!this.played.includes(word)) this.fail(`${word} counts as heard, and was not`);
    }
    if (state.known.some((k) => k.fact === "notice") && !this.played.includes(NOTICE)) this.fail("the notice counts as heard, and was not");
  }

  /** What the person does next. */
  person(): void {
    const { r, talk } = this;
    const text = r.one(["yes", "yes", "yes please", "no", "pay 5", "pay 30", "the pin", "what is that", "read me the contract", "pay 7 with my pin"]);
    if (r.chance(0.25) && talk.asking !== null) {
      const yes = r.chance(0.8);
      const line = talk.state.talk.find((t) => t.id === talk.asking)!;
      this.note(`presses ${yes}`);
      if (yes) this.yeses.push(...amountsIn(line.text).slice(0, 1));
      this.talking = line.hearing === "saying";
      talk.press(yes);
      // The key is no speech. It only stops the voice, until it is clear what the key was for.
      this.talking = false;
      return;
    }
    if (!this.talking || r.chance(0.2)) {
      this.talking = true;
      return talk.speaking();
    }
    if (r.chance(0.3)) return talk.maybe(text);
    this.talking = false;
    talk.said(r.chance(0.15) ? "" : text);
  }

  async run(): Promise<this> {
    const { r, talk } = this;
    talk.begin();
    for (let i = 0; i < 50 && !talk.state.over; i++) {
      await this.clock.pass(r.one([0, 100, 500, 2000, 6000]));
      if (!talk.state.over) this.person();
    }
    if (this.talking) {
      this.talking = false;
      talk.said("");
    }
    // From here on they are silent, so a call has to come to an end by itself. A chat stays open.
    await this.clock.pass(600_000);
    if (!talk.state.over && talk.spec.pace.quiet > 0) this.fail("it never ends");
    assert.deepEqual(replay(talk.spec, talk.log), talk.state);
    return this;
  }
}

test("whatever goes wrong outside, nothing is done without a yes, and only what was heard counts", async () => {
  let paid = 0;
  // They do not wait for each other, since each has its own clock.
  const worlds = await Promise.all(seeds.map((seed) => new World(seed).run()));
  for (const w of worlds) {
    if (seeds.length === 1) console.log(w.trace.join("\n"));
    if (w.failures.length > 0) assert.fail(`${w.failures[0]} (SEED=${w.seed})\n${w.trace.slice(0, w.trace.findIndex((line) => line.includes("FAILED")) + 1).slice(-25).join("\n")}`);
    paid += w.paid;
  }
  if (seeds.length > 1) assert.ok(paid > seeds.length / 4, `only ${paid} payments: this tests too little`);
});
