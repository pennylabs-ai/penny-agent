import type { Model } from "../src/index.ts";

/**
 * Picks a model from the environment. `PENNY_MODEL` names it; anything that starts with `claude`
 * goes to Anthropic, everything else to the OpenAI protocol, whose `OPENAI_BASE_URL` can point at
 * any provider. `PENNY_READER` names a smaller one to read whether a reply is a yes.
 */
export async function modelFromEnv(): Promise<{ model: Model; reader?: Model }> {
  const make = async (name: string): Promise<Model> => {
    if (name.startsWith("claude")) {
      const { claude } = await import("../src/claude.ts");
      return claude({ model: name });
    }
    const { openai } = await import("../src/openai.ts");
    return openai({ model: name });
  };
  const { PENNY_MODEL, PENNY_READER } = process.env;
  const model = await make(PENNY_MODEL ?? "claude-opus-5-6");
  return PENNY_READER === undefined ? { model } : { model, reader: await make(PENNY_READER) };
}

/** Does what has to work before a program can start. If it does not, the message says enough. */
export async function setUp<T>(work: () => T | Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

/** An error in one line, and what to do about it if nobody is signed in. */
export function explain(error: unknown): string {
  const { name, status } = error as { name?: string; status?: number };
  if (name !== "CredentialsError" && status !== 401) return String(error);
  return "the provider does not know who you are. For Claude, run `ant auth login` or set ANTHROPIC_API_KEY; for others, set OPENAI_API_KEY";
}
