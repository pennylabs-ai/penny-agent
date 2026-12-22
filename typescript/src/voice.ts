import type * as core from "./core.ts";
import type { Conversation, Output } from "./conversation.ts";

/** Whatever turns text into sound: a speech provider, a phone line, a loudspeaker. */
export interface Mouth {
  /**
   * Speaks the text, and resolves with the part that was really heard: all of it, or less if
   * `signal` stopped it or something else went wrong. When in doubt, return less. Work is only done
   * on what was surely heard.
   */
  speak(text: string, signal: AbortSignal): Promise<string>;
}

export interface VoiceHooks extends Pick<Output, "handoff" | "leave"> {
  /** The mouth failed. An agent without a voice cannot go on, so the conversation has been ended. */
  broken?(error: unknown): void;
}

/** The pace of a phone call, where every second of silence counts. */
export const voicePace: core.Pace = { first: 800, again: 6000, limit: 15_000, quiet: 9000, nudges: 2 };

/** Spaces make no sound, so nobody needs to give them back exactly. */
const size = (text: string): number => text.replaceAll(/\s+/g, "").length;

/** The beginning of `text` that is as long as what was `heard`, with its own spaces. */
function upTo(text: string, heard: string): string {
  const sounds = [...text.matchAll(/\S/g)];
  const last = sounds[Math.min(size(heard), sounds.length) - 1];
  if (last === undefined) return "";
  return last === sounds.at(-1) ? text : text.slice(0, last.index + 1);
}

/**
 * Plays a conversation aloud. The ears are up to you: call `speaking`, `maybe` and `said` on the
 * conversation when your speech recognition hears that someone starts, pauses and finishes.
 */
export class Voice implements Output {
  readonly pace = voicePace;
  readonly handoff?: (reason: string) => void;
  readonly #mouth: Mouth;
  readonly #hooks: VoiceHooks;
  #conversation: Conversation | undefined;
  /** What is still to be spoken, in this order. The first is being spoken. */
  #queue: { readonly id: number; readonly text: string }[] = [];
  /** What has been heard of every utterance that may still go on. */
  readonly #heard = new Map<number, string>();
  readonly #closed = new Set<number>();
  #playing: AbortController | undefined;
  #leaving = false;

  constructor(mouth: Mouth, hooks: VoiceHooks = {}) {
    this.#mouth = mouth;
    this.#hooks = hooks;
    if (hooks.handoff) this.handoff = (reason) => hooks.handoff?.(reason);
  }

  /** Tells the voice which conversation to report to. */
  attach(conversation: Conversation): Conversation {
    this.#conversation = conversation;
    return conversation;
  }

  say(id: number, text: string): void {
    this.#queue.push({ id, text });
    void this.#play();
  }

  close(id: number): void {
    if (this.#queue.some((part) => part.id === id)) this.#closed.add(id);
    else this.#heard.delete(id);
  }

  hush(): void {
    // What was not spoken yet is dropped at once. The words that are being spoken are reported when
    // the mouth has stopped, and by then there may be something new to say.
    const current = this.#playing ? this.#queue[0] : undefined;
    const dropped = new Set(this.#queue.map((part) => part.id));
    this.#queue = current ? [current] : [];
    this.#playing?.abort();
    for (const id of dropped) if (id !== current?.id) this.#stopped(id);
  }

  leave(): void {
    this.#leaving = true;
    void this.#play();
  }

  #stopped(id: number): void {
    const heard = this.#heard.get(id) ?? "";
    // If it is not closed, more of it may follow, and this part of it was still heard.
    if (this.#closed.has(id)) this.#forget(id);
    this.#conversation?.cut(id, heard);
  }

  #forget(id: number): void {
    this.#heard.delete(id);
    this.#closed.delete(id);
  }

  async #play(): Promise<void> {
    if (this.#playing) return;
    const part = this.#queue[0];
    if (part === undefined) {
      if (this.#leaving) this.#hooks.leave?.();
      this.#leaving = false;
      return;
    }
    const { id, text } = part;
    const playing = new AbortController();
    this.#playing = playing;
    let heard = "";
    try {
      heard = await this.#mouth.speak(text, playing.signal);
    } catch (error) {
      // If it was told to stop, this is how it did, and we take it that nothing more was heard.
      if (!playing.signal.aborted) return this.#broke(error);
    }
    this.#playing = undefined;
    this.#queue.shift();
    this.#heard.set(id, (this.#heard.get(id) ?? "") + upTo(text, heard));
    if (playing.signal.aborted || size(heard) < size(text)) {
      this.#queue = this.#queue.filter((next) => next.id !== id);
      this.#stopped(id);
    }
    else if (!this.#queue.some((next) => next.id === id)) {
      if (this.#closed.has(id)) this.#forget(id);
      this.#conversation?.heard(id);
    }
    return this.#play();
  }

  #broke(error: unknown): void {
    this.#queue = [];
    this.#conversation?.end();
    if (this.#hooks.broken) this.#hooks.broken(error);
    else console.error("penny: the voice failed, so the conversation was ended:", error);
  }
}
