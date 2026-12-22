import type { Conversation, Output } from "./conversation.ts";

/** Whatever turns text into sound: a speech provider, a phone line, a loudspeaker. */
export interface Mouth {
  /**
   * Speaks the text, and resolves with the part that was really heard: all of it, or less if
   * `signal` stopped it. When in doubt, return less. Work is only done on what was surely heard.
   */
  speak(text: string, signal: AbortSignal): Promise<string>;
}

/**
 * Plays a conversation aloud. The ears are up to you: call `speaking`, `maybe` and `said` on the
 * conversation when your speech recognition hears that someone starts, pauses and finishes.
 */
export class Voice implements Output {
  readonly #mouth: Mouth;
  readonly #hooks: Pick<Output, "handoff" | "leave">;
  #conversation: Conversation | undefined;
  #queue: { readonly id: number; parts: string[]; heard: string; closed: boolean }[] = [];
  #playing: AbortController | undefined;
  #leaving = false;

  constructor(mouth: Mouth, hooks: Pick<Output, "handoff" | "leave"> = {}) {
    this.#mouth = mouth;
    this.#hooks = hooks;
  }

  /** Tells the voice which conversation to report to. */
  attach(conversation: Conversation): Conversation {
    this.#conversation = conversation;
    return conversation;
  }

  say(id: number, text: string): void {
    const utterance = this.#queue.find((u) => u.id === id);
    if (utterance) utterance.parts.push(text);
    else this.#queue.push({ id, parts: [text], heard: "", closed: false });
    void this.#play();
  }

  close(id: number): void {
    const utterance = this.#queue.find((u) => u.id === id);
    if (utterance) utterance.closed = true;
    void this.#play();
  }

  hush(): void {
    if (this.#playing) {
      this.#playing.abort();
      return; // `#play` reports what was heard as soon as the mouth has stopped.
    }
    this.#drop();
  }

  handoff(reason: string): void {
    this.#hooks.handoff?.(reason);
  }

  leave(): void {
    this.#leaving = true;
    void this.#play();
  }

  #drop(): void {
    const dropped = this.#queue;
    this.#queue = [];
    for (const { id, heard } of dropped) this.#conversation?.cut(id, heard);
  }

  async #play(): Promise<void> {
    if (this.#playing) return;
    const utterance = this.#queue[0];
    if (utterance === undefined) {
      if (this.#leaving) this.#hooks.leave?.();
      this.#leaving = false;
      return;
    }
    const text = utterance.parts.shift();
    if (text === undefined) {
      if (!utterance.closed) return;
      this.#queue.shift();
      this.#conversation?.heard(utterance.id);
      return this.#play();
    }
    const playing = new AbortController();
    this.#playing = playing;
    try {
      utterance.heard += await this.#mouth.speak(text, playing.signal);
    } catch {
      playing.abort(); // The mouth is broken: nothing more was heard.
    }
    this.#playing = undefined;
    if (playing.signal.aborted) this.#drop();
    return this.#play();
  }
}
