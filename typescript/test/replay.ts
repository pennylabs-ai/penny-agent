/**
 * Replays conversations that Lean made up: every state that Lean computed has to come out of the
 * generated TypeScript as well, exactly.
 *
 *   lake exe traces 7 400 80 | node typescript/test/replay.ts
 */
import { realpathSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import * as core from "../src/core.ts";
import { div, has, mod, split, takeWhile } from "../src/prelude.ts";

const prelude: Record<string, (...args: any[]) => unknown> = {
  div,
  mod,
  has,
  split,
  takeSmall: (xs: readonly number[], n: number) => takeWhile(xs, (x) => x < n),
};

const value = core.makeValue({ data: "d", text: "t" });
/** Every structure of the core with only its required fields given, as in Lean's `defaults`. */
const defaults: Record<string, unknown> = {
  Item: core.makeItem({ data: "d", text: "t" }),
  Value: value,
  Need: core.makeNeed({ fact: "f" }),
  Work: core.makeWork({}),
  Fact: core.makeFact({ name: "n", about: "a", how: { kind: "ask" } }),
  Pace: core.makePace({}),
  Agent: core.makeAgent({ role: "r", facts: [] }),
  Known: core.makeKnown({ fact: "f", value, trust: "heard", since: 0 }),
  Run: core.makeRun({ id: 0, fact: "f", inputs: [], since: 0 }),
  Failure: core.makeFailure({ id: 0, fact: "f", inputs: [], reason: "r" }),
  Turn: core.makeTurn({ id: 0, who: "agent", text: "t" }),
  Note: core.makeNote({ fact: "f", value }),
  Notes: core.makeNotes({}),
  Thought: core.makeThought({ id: 0, since: 0 }),
  State: core.makeState({}),
};

/** Nothing may be changed in place, so everything is frozen before it is handed over. */
const freeze = <T>(x: T): T => {
  if (typeof x === "object" && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x)) freeze(v);
  }
  return x;
};

/** The first place where two values differ. */
const difference = (lean: any, ours: any, at: string): string => {
  if (typeof lean === "object" && typeof ours === "object" && lean !== null && ours !== null) {
    for (const k of new Set([...Object.keys(lean), ...Object.keys(ours)])) {
      if (!isDeepStrictEqual(lean[k], ours[k])) return difference(lean[k], ours[k], `${at}.${k}`);
    }
  }
  return `${at}\n    Lean:       ${JSON.stringify(lean)}\n    TypeScript: ${JSON.stringify(ours)}`;
};

export interface Tally {
  steps: number;
  /** How often each event and each effect came up, to see that nothing is left out. */
  readonly seen: Record<string, number>;
}

/** Throws at the first difference. */
export async function replay(lines: Iterable<string> | AsyncIterable<string>): Promise<Tally> {
  const tally: Tally = { steps: 0, seen: {} };
  const count = (what: string) => (tally.seen[what] = (tally.seen[what] ?? 0) + 1);
  let agent = core.makeAgent({ role: "", facts: [] });
  let state = core.makeState({});
  let number = 0;

  for await (const line of lines) {
    if (line === "") continue;
    number++;
    const entry = freeze(JSON.parse(line));
    const same = (what: string, ours: unknown): void => {
      if (isDeepStrictEqual(entry[what], ours)) return;
      const during = entry.event ? `\nduring ${JSON.stringify(entry.event)} at ${entry.now} with ${JSON.stringify(agent)}` : "";
      throw new Error(`line ${number}: ${difference(entry[what], ours, what)}${during}`);
    };
    switch (entry.kind) {
      case "prelude":
        same("value", prelude[entry.name]!(...entry.args));
        break;
      case "defaults":
        for (const [name, made] of Object.entries(defaults)) same(name, made);
        break;
      case "agent":
        agent = entry.agent;
        state = core.makeState({});
        same("problems", core.agentProblems(agent));
        break;
      case "resume":
        agent = entry.agent;
        break;
      case "step":
        state = freeze(core.step(agent, entry.now, entry.event, state));
        same("state", state);
        same("missing", core.missing(agent, state));
        same("pending", core.pending(agent, state));
        tally.steps++;
        count(entry.event.kind);
        for (const o of state.out) count(o.kind);
        break;
      default:
        throw new Error(`line ${number} is not part of a trace`);
    }
  }
  return tally;
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tally = await replay(createInterface({ input: process.stdin }));
  if (tally.steps === 0) throw new Error("no steps came in");
  console.log(`${tally.steps} steps, all the same`, tally.seen);
}
