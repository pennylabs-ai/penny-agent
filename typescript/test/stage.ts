import type * as core from "../src/core.ts";
import { type Agent, type Clock, Conversation, type Line, type Output, type Request, ScriptedModel } from "../src/index.ts";

/** Time that only passes when nothing else is left to do, so that tests are exact and instant. */
export class FakeClock implements Clock {
  #now = 1_000_000;
  #timers: { time: number; call: () => void }[] = [];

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
    await settle();
    for (;;) {
      const next = this.#timers.toSorted((a, b) => a.time - b.time)[0];
      if (next === undefined || next.time > end) break;
      this.#timers = this.#timers.filter((t) => t !== next);
      this.#now = Math.max(this.#now, next.time);
      next.call();
      await settle();
    }
    this.#now = end;
  }
}

/** Lets everything run that does not wait for time. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise<void>((done) => setImmediate(done));
};

export interface StageOptions {
  readonly script?: readonly (Line | ((request: Request) => Line))[];
  readonly read?: (exchange: core.Exchange) => core.Reading | Promise<core.Reading>;
  readonly given?: Record<string, unknown>;
  /** Milliseconds of speech per character. Zero shows text at once, as a chat does. */
  readonly speed?: number;
}

/** A conversation with a scripted model, a fake clock, and a record of what was heard. */
export class Stage implements Output {
  readonly clock = new FakeClock();
  readonly model: ScriptedModel;
  readonly talk: Conversation;
  /** What was said, as `penny: …` and `them: …`, with the time in milliseconds since the start. */
  readonly heard: { at: number; who: "penny" | "them" | "-"; text: string }[] = [];
  readonly errors: unknown[] = [];
  readonly #speed: number;
  readonly #start = this.clock.now();
  #playing: { id: number; text: string; closed: boolean }[] = [];
  #stop: (() => void) | undefined;
  #since = 0;

  constructor(agent: Agent, options: StageOptions = {}) {
    this.#speed = options.speed ?? 0;
    this.model = new ScriptedModel(options.script ?? [], {
      sleep: this.clock.sleep,
      ...(options.read ? { read: options.read } : {}),
    });
    this.talk = new Conversation(agent, {
      model: this.model,
      output: this,
      clock: this.clock,
      id: "test",
      today: "Tuesday, December 22, 2026",
      given: options.given ?? {},
      onError: (error) => this.errors.push(error),
    });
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

  say(id: number, text: string): void {
    this.#note("penny", text);
    const last = this.#playing.find((p) => p.id === id);
    if (last) last.text += text;
    else this.#playing.push({ id, text, closed: false });
    if (this.#playing.length === 1 && !last) this.#since = this.clock.now();
    this.#play();
  }

  close(id: number): void {
    const p = this.#playing.find((p) => p.id === id);
    if (p) p.closed = true;
    this.#play();
  }

  /** Plays one utterance after the other. */
  #play(): void {
    this.#stop?.();
    const first = this.#playing[0];
    if (!first?.closed) return;
    const done = (): void => {
      this.#playing.shift();
      this.#since = this.clock.now();
      this.talk.heard(first.id);
      this.#play();
    };
    if (this.#speed === 0) done();
    else this.#stop = this.clock.at(this.#since + first.text.length * this.#speed, done);
  }

  hush(): void {
    this.#stop?.();
    const [first, ...rest] = this.#playing;
    this.#playing = [];
    if (first) {
      const heard = first.text.slice(0, Math.floor((this.clock.now() - this.#since) / (this.#speed || 1)));
      this.talk.cut(first.id, heard);
    }
    for (const p of rest) this.talk.cut(p.id, "");
  }

  handoff(reason: string): void {
    this.#note("-", `[handed to a person: ${reason}]`);
  }

  leave(): void {
    this.#note("-", "[the end]");
  }
}
