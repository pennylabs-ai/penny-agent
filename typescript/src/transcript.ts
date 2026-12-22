import * as core from "./core.ts";
import type { Entry } from "./conversation.ts";

/** One line of a conversation that is over, or still going on. */
export interface Said {
  /** Milliseconds since the beginning. */
  readonly at: number;
  /**
   * `them`: the person. `model`: the model, in its own words. `engine`: a line of the configuration, word for
   * word. `code`: what a `lookup` or an `act` of yours has brought. `app`: what your application has told us.
   */
  readonly who: "them" | "model" | "engine" | "code" | "app";
  readonly text: string;
  /** For the first words of a reply that are an answer, and not just a filler or a `wait` line: how long they waited
   * for them, in milliseconds. */
  readonly waited?: number;
}

/** Turns a log into something to read. Secret values are left out, but not what people have said aloud. */
export function transcript(spec: core.Agent, log: readonly Entry[]): Said[] {
  const lines: { at: number; who: Said["who"]; text: string; waited?: number; id?: number }[] = [];
  const start = log[0]?.time ?? 0;
  const secret = new Set(spec.facts.filter((f) => f.secret).map((f) => f.name));
  const valueOf = (fact: string, { text }: core.Value): string => (secret.has(fact) ? "(secret)" : text);
  let state = core.makeState({});
  /** Since when they are waiting for an answer. */
  let asked: number | undefined;

  for (const { time, event } of log) {
    const before = state;
    state = core.step(spec, time, event, state);
    const add = (who: Said["who"], text: string, id?: number): void => {
      const waited = (who === "model" || who === "engine") && asked !== undefined && !state.unanswered ? time - asked : undefined;
      if (waited !== undefined) asked = undefined;
      lines.push({ at: time - start, who, text, ...(waited !== undefined && { waited }), ...(id !== undefined && { id }) });
    };
    if (before.over && event.kind !== "ran") continue;
    switch (event.kind) {
      case "said":
        if (event.plain !== "" || event.text.trim() !== "") {
          add("them", event.text);
          asked = time;
        }
        break;
      case "pressed":
        if (before.question?.turn === event.turn) {
          add("them", `(presses ${event.yes ? "yes" : "no"})`);
          asked = time;
        }
        break;
      case "told":
        if (event.fact !== "today") add("app", `${event.fact}: ${event.value === null ? "(taken back)" : valueOf(event.fact, event.value)}`);
        break;
      case "ran": {
        const run = before.runs.find((r) => r.id === event.run);
        if (run === undefined) break;
        const { outcome } = event;
        const name = run.aside ? `${run.fact}, as a what-if` : run.fact;
        if (outcome.kind !== "ok") add("code", `${name}: ${outcome.kind === "no" ? "no" : "error"}, ${outcome.reason}`);
        else if (core.agentIsAct(spec, run.fact) && outcome.value.data === "true") add("code", `${name}: done`);
        else add("code", `${name}: ${valueOf(run.fact, outcome.value)}`);
        break;
      }
      case "cut": {
        // Something may have been reported in the middle of it. What they had heard before that stays where it is.
        let heard = event.text;
        for (const line of lines.filter((l) => l.id === event.id)) {
          if (heard.length > line.text.length && heard.startsWith(line.text)) heard = heard.slice(line.text.length);
          else if (heard === "") lines.splice(lines.indexOf(line), 1);
          else {
            line.text = `${heard.trim()} … (interrupted)`;
            heard = "";
          }
        }
        break;
      }
    }
    for (const effect of state.out) {
      if (effect.kind === "say") {
        const last = lines.at(-1);
        if (last?.id === effect.id) last.text += effect.text;
        else add(state.talk.find((t) => t.id === effect.id)?.own ? "model" : "engine", effect.text, effect.id);
      }
      if (effect.kind === "handoff") add("engine", `(hands over to a person: ${effect.reason})`);
      if (effect.kind === "leave") add("engine", "(ends the conversation)");
    }
  }
  return lines.map(({ id: _, text, ...line }) => ({ ...line, text: text.trim().replaceAll(/\s+/g, " ") }));
}
