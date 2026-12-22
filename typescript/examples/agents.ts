import type { Agent } from "../src/index.ts";
import { makeSeller } from "./sales.ts";
import { makeReceptionist } from "./support.ts";
import { host } from "./table.ts";
import { makeTutor } from "./tutor.ts";

export const agents: Readonly<Record<string, () => Agent>> = {
  support: () => makeReceptionist(),
  sales: () => makeSeller(),
  tutor: () => makeTutor(),
  table: () => host,
};

export function pickAgent(name = "support"): Agent {
  const make = Object.hasOwn(agents, name) ? agents[name] : undefined;
  if (make === undefined) throw new Error(`There is no agent "${name}". Try ${Object.keys(agents).join(", ")}.`);
  return make();
}
