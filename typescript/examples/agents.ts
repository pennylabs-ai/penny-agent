import type { Agent } from "../src/index.ts";
import { makeSeller } from "./sales.ts";
import { makeReceptionist } from "./support.ts";
import { makeTutor } from "./tutor.ts";

export const agents: Readonly<Record<string, () => Agent>> = {
  support: () => makeReceptionist(),
  sales: () => makeSeller(),
  tutor: () => makeTutor(),
};

export function pickAgent(name = "support"): Agent {
  const make = agents[name];
  if (make === undefined) throw new Error(`There is no agent "${name}". Try ${Object.keys(agents).join(", ")}.`);
  return make();
}
