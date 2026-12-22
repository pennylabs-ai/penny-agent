import * as core from "./core.ts";
import type { Entry } from "./conversation.ts";

/** How long somebody waited, in milliseconds from the end of their turn. */
export interface Delay {
  /** When they had finished talking. */
  readonly at: number;
  /** Until they heard anything at all from us, even a filler. */
  readonly sound: number | undefined;
  /** Until the first words that were more than a filler. */
  readonly words: number | undefined;
}

/**
 * Reads from a log how long people waited for each reply. It counts until the words were handed to
 * the output, so add what your speech provider needs. It is `undefined` if they spoke again first.
 */
export function delays(spec: core.Agent, log: readonly Entry[]): Delay[] {
  const all: { at: number; sound: number | undefined; words: number | undefined }[] = [];
  const fillers = new Set(spec.fillers);
  let state = core.makeState({});
  for (const { time, event } of log) {
    const before = state;
    state = core.step(spec, time, event, state);
    const turn = event.kind === "said" ? event.plain !== "" : event.kind === "pressed" && before.question?.turn === event.turn;
    if (turn && !before.over) {
      all.push({ at: time, sound: undefined, words: undefined });
    }
    const last = all.at(-1);
    if (last === undefined) continue;
    for (const effect of state.out) {
      if (effect.kind !== "say") continue;
      last.sound ??= time - last.at;
      if (!fillers.has(effect.text)) last.words ??= time - last.at;
    }
  }
  return all;
}
