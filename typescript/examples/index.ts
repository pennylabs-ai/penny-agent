import { readdirSync } from "node:fs";
import type { Agent, Eval } from "../src/index.ts";

/** Every example is a folder. Its `agent.ts` makes the agent, and its `evals.ts` says what has to come of it. */
export interface Example {
  readonly name: string;
  readonly make: () => Agent;
  /** What an application would supply at the start. */
  readonly start: Readonly<Record<string, unknown>>;
  readonly evals: readonly Eval[];
}

export const names: readonly string[] = readdirSync(new URL(".", import.meta.url)).filter((name) => /^\d\d-/.test(name)).toSorted();

/** Finds an example by its number or its name: "05", "choices" or "05-choices". */
export async function load(wanted: string): Promise<Example> {
  const name = names.find((n) => [n, n.slice(0, 2), n.slice(3)].includes(wanted));
  if (name === undefined) throw new Error(`There is no example "${wanted}". There are ${names.join(", ")}.`);
  const [{ default: made, start = {} }, { default: evals }] = await Promise.all([
    import(`./${name}/agent.ts`) as Promise<{ default: Agent | (() => Agent); start?: Record<string, unknown> }>,
    import(`./${name}/evals.ts`) as Promise<{ default: readonly Eval[] }>,
  ]);
  return { name, make: typeof made === "function" ? () => made() : () => made, start, evals };
}
