import type * as core from "../src/core.ts";
import { type Agent, type Clock, Conversation, type Line, type Output, type Request, ScriptedModel, Voice, voicePace } from "../src/index.ts";

/** Time that only passes when nothing else is left to do, so that tests are exact and instant. */
export class FakeClock implements Clock {
  readonly #rounds: number;
  #now = 1_000_000;
  #timers: { time: number; call: () => void }[] = [];

  /** `rounds` is how often everything that is ready may run before time goes on. */
  constructor(rounds = 20) {
    this.#rounds = rounds;
  }

  now = (): number => this.#now;

  at = (time: number, call: () => void): (() => void) => {
    const timer = { time, call };
    this.#timers.push(timer);
    return () => {
      this.#timers = this.#timers.filter((t) => t !== timer);
    };
  };

  sleep = (ms: number): Promise<void> => new Promise((done) => this.at(this.#now + ms, done));

  /** Lets `ms` pass, one timer after another. */
  async pass(ms: number): Promise<void> {
    const end = this.#now + ms;
    await settle(this.#rounds);
    for (;;) {
      const next = this.#timers.toSorted((a, b) => a.time - b.time)[0];
      if (next === undefined || next.time > end) break;
      this.#timers = this.#timers.filter((t) => t !== next);
      this.#now = Math.max(this.#now, next.time);
      next.call();
      await settle(this.#rounds);
    }
    this.#now = end;
  }
}

/** Lets everything run that does not wait for time. */
const settle = async (rounds: number): Promise<void> => {
  for (let i = 0; i < rounds; i++) await new Promise<void>((done) => setImmediate(done));
};

export interface StageOptions {
  readonly script?: readonly (Line | ((request: Request) => Line))[];
  readonly read?: (exchange: core.Exchange) => core.Reading | Promise<core.Reading>;
  readonly given?: Record<string, unknown>;
  /** Milliseconds of speech per character. Without it text is shown at once, as in a chat. */
  readonly speed?: number;
  /** How long the mouth takes to stop when it is told to. */
  readonly lag?: number;
}

/** A conversation with a scripted model, a fake clock, and a record of what was heard. */
export class Stage implements Output {
  readonly clock = new FakeClock();
  readonly model: ScriptedModel;
  readonly talk: Conversation;
  /** What was said, as `penny: …` and `them: …`, with the time in milliseconds since the start. */
  readonly heard: { at: number; who: "penny" | "them" | "-"; text: string }[] = [];
  readonly errors: unknown[] = [];
  /** Tests are at the pace of a phone call, spoken or not, so that they can tell the time. */
  readonly pace = voicePace;
  readonly #start = this.clock.now();
  readonly #voice: Voice | undefined;

  constructor(agent: Agent, { script = [], read, given = {}, speed, lag = 0 }: StageOptions = {}) {
    this.model = new ScriptedModel(script, { sleep: this.clock.sleep, ...(read && { read }) });
    if (speed !== undefined) this.#voice = new Voice({ speak: (text, signal) => this.#speak(text, signal, speed, lag) }, this);
    this.talk = new Conversation(agent, {
      model: this.model,
      output: this,
      clock: this.clock,
      id: "test",
      today: "Tuesday, December 22, 2026",
      given,
      onError: (error) => this.errors.push(error),
    });
    this.#voice?.attach(this.talk);
  }

  get state(): core.State {
    return this.talk.state;
  }

  async begin(): Promise<this> {
    this.talk.begin();
    await this.pass(0);
    return this;
  }

  pass(ms: number): Promise<void> {
    return this.clock.pass(ms);
  }

  /** They write a message, and we wait until everything has settled. */
  async says(text: string, wait = 0): Promise<void> {
    this.#note("them", text);
    this.talk.said(text);
    await this.pass(wait);
  }

  /** The conversation as text. */
  get transcript(): string {
    return this.heard.map((h) => `${h.who}: ${h.text}`).join("\n");
  }

  /** What Penny said since they last spoke. */
  get reply(): string {
    const last = this.heard.findLastIndex((h) => h.who === "them");
    return this.heard.slice(last + 1).filter((h) => h.who === "penny").map((h) => h.text).join(" ");
  }

  #note(who: "penny" | "them" | "-", text: string): void {
    this.heard.push({ at: this.clock.now() - this.#start, who, text: text.trim() });
  }

  /** Like a loudspeaker: takes its time, and when it is stopped, tells how far it got. */
  #speak(text: string, signal: AbortSignal, speed: number, lag: number): Promise<string> {
    const began = this.clock.now();
    return new Promise((done) => {
      const cancel = this.clock.at(began + text.length * speed, () => done(text));
      signal.addEventListener("abort", () => {
        cancel();
        const heard = text.slice(0, Math.floor((this.clock.now() - began) / speed));
        if (lag === 0) done(heard);
        else this.clock.at(this.clock.now() + lag, () => done(heard));
      });
    });
  }

  say(id: number, text: string): void {
    this.#note("penny", text);
    if (this.#voice) this.#voice.say(id, text);
    else this.talk.heard(id);
  }

  close(id: number): void {
    this.#voice?.close(id);
  }

  hush(): void {
    this.#voice?.hush();
  }

  handoff(reason: string): void {
    this.#note("-", `[handed to a person: ${reason}]`);
  }

  leave(): void {
    this.#note("-", "[the end]");
  }
}
