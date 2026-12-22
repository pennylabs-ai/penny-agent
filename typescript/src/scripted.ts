import type * as core from "./core.ts";
import type { Chunk, Model, Request } from "./model.ts";

/** What a scripted model does when it is asked: say something, note something, or both. */
export interface Line {
  readonly say?: string;
  readonly note?: unknown;
  /** Milliseconds until the first word. */
  readonly after?: number;
  readonly fail?: boolean;
}

/** A model that follows a script, for tests and for trying things out without a provider. */
export class ScriptedModel implements Model {
  readonly requests: Request[] = [];
  readonly exchanges: core.Exchange[] = [];
  readonly #lines: (Line | ((request: Request) => Line))[];
  readonly #read: (exchange: core.Exchange) => core.Reading | Promise<core.Reading>;
  readonly #sleep: (ms: number) => Promise<void>;

  constructor(
    lines: readonly (Line | ((request: Request) => Line))[],
    options: {
      readonly read?: (exchange: core.Exchange) => core.Reading | Promise<core.Reading>;
      readonly sleep?: (ms: number) => Promise<void>;
    } = {},
  ) {
    this.#lines = [...lines];
    this.#read = options.read ?? (() => "other");
    this.#sleep = options.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms)));
  }

  /** What is left of the script. */
  get left(): number {
    return this.#lines.length;
  }

  async *reply(request: Request, signal: AbortSignal): AsyncGenerator<Chunk> {
    this.requests.push(request);
    const next = this.#lines.shift();
    if (next === undefined) throw new Error("the script has ended");
    const line = typeof next === "function" ? next(request) : next;
    if (line.after !== undefined) await this.#sleep(line.after);
    if (signal.aborted) return;
    if (line.fail) throw new Error("the model failed, as scripted");
    if (line.say !== undefined) yield { kind: "text", text: line.say };
    if (line.note !== undefined) yield { kind: "note", input: line.note };
  }

  async read(exchange: core.Exchange): Promise<core.Reading> {
    this.exchanges.push(exchange);
    return this.#read(exchange);
  }
}
