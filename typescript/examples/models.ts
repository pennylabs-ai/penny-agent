import type { Model } from "../src/index.ts";

/**
 * Picks a model from the environment. `PENNY_MODEL` names it. What starts with `claude` goes to Anthropic, what
 * starts with `gemini` to Google, and everything else to the OpenAI protocol, whose `OPENAI_BASE_URL` can point at
 * any provider. `PENNY_READER` names a smaller one to read whether a reply is a yes, and `PENNY_EFFORT` says how
 * much the first one may think before it speaks.
 */
export async function modelsFromEnv(): Promise<{ name: string; model: Model; reader?: Model }> {
  const { PENNY_MODEL: name = "claude-opus-5-6", PENNY_READER, PENNY_EFFORT } = process.env;
  const model = await modelNamed(name, PENNY_EFFORT);
  return { name, model, ...(PENNY_READER !== undefined && { reader: await modelNamed(PENNY_READER) }) };
}

/** Without this, a missing key would only show in the first call, or the key of one provider would go to another. */
const keyFrom = (variable: string, name: string): string => {
  const key = process.env[variable];
  if (key === undefined || key === "") throw new Error(`${name} needs a key: set ${variable}, or choose another model`);
  return key;
};

export async function modelNamed(name: string, effort?: string): Promise<Model> {
  if (name.startsWith("claude")) {
    const { claude } = await import("../src/claude.ts");
    return claude({ model: name, ...(effort !== undefined && { effort: effort as "low" }) });
  }
  const [{ openai }, { default: OpenAI }] = await Promise.all([import("../src/openai.ts"), import("openai")]);
  if (!name.startsWith("gemini")) {
    keyFrom("OPENAI_API_KEY", name);
    return openai({ model: name, ...(effort !== undefined && { extra: { reasoning_effort: effort as "low" } }) });
  }
  // Google speaks the same protocol. People are waiting, so it should think as little as it can.
  const client = new OpenAI({ apiKey: keyFrom("GEMINI_API_KEY", name), baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/" });
  return openai({ model: name, client, extra: { reasoning_effort: (effort ?? least(name)) as "low" } });
}

/** The least that a Gemini model can think. From 3.8 on, that is no longer next to nothing. */
const least = (name: string): string => (/^gemini-(2|3-|3\.[0-7]-)/.test(name) ? (name.startsWith("gemini-2") ? "none" : "minimal") : "low");

/** Asks the model for a word, so that a program which cannot reach it says so at once, and only once. */
export async function checkKey(model: Model): Promise<void> {
  const prompt = { system: "Answer with one word.", messages: [], situation: "Say hello." };
  try {
    for await (const _ of model.reply({ prompt }, new AbortController().signal));
  } catch (error) {
    throw new Error(explain(error));
  }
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
  return "the provider does not know who you are. For Claude, run `ant auth login` or set ANTHROPIC_API_KEY; for Gemini, set GEMINI_API_KEY; for others, set OPENAI_API_KEY";
}
