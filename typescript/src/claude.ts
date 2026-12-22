import Anthropic from "@anthropic-ai/sdk";
import type * as core from "./core.ts";
import { chunksOf, Declined, type Model, readingOf, readingPrompt, turnsOf } from "./model.ts";

type Params = Anthropic.Beta.MessageCreateParamsStreaming;

export interface ClaudeOptions {
  /** `claude-opus-5-6`, unless you name another. It has to accept `effort`, which some older ones do not. */
  readonly model?: string;
  /** How much it thinks before it speaks. Low by default, because people are waiting. */
  readonly effort?: "low" | "medium" | "high" | "xhigh" | "max";
  /** Turns thinking off, on models that allow it, such as `claude-haiku-5-5`. */
  readonly thinking?: false;
  readonly maxTokens?: number;
  /** A client of your own. By default the credentials come from the environment. */
  readonly client?: Anthropic;
}

/** Conversations with Claude, through the official SDK. */
export function claude(options: ClaudeOptions = {}): Model {
  const { model = "claude-opus-5-6", effort = "low", thinking, maxTokens = 4096 } = options;
  const client = options.client ?? new Anthropic();
  const base = {
    model,
    max_tokens: maxTokens,
    output_config: { effort },
    ...(thinking === false ? { thinking: { type: "disabled" as const } } : {}),
    // For some of the requests that a safety check declines, the API tries another model within the
    // same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default" as const,
  };
  // The model gets no tools. What it writes before it calls one may come back empty or shortened, and
  // these are the words that people hear. Plain text comes back as it was written, word by word.
  const words = async function* (prompt: core.Prompt, signal: AbortSignal): AsyncGenerator<string> {
    const stream = client.beta.messages.stream(
      {
        ...base,
        system: [{ type: "text", text: prompt.system, cache_control: { type: "ephemeral" } }],
        messages: messagesOf(prompt),
      },
      { signal },
    );
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
    }
    const reason = (await stream.finalMessage()).stop_reason;
    if (reason === "refusal") throw new Declined();
    if (reason !== "end_turn") throw new Error(`the answer was cut off (${reason})`);
  };
  return {
    reply({ prompt }, signal) {
      return chunksOf(words(prompt, signal));
    },

    async read(exchange: core.Exchange, signal: AbortSignal): Promise<core.Reading> {
      const { stop_reason, content } = await client.beta.messages.create(
        { ...base, messages: [{ role: "user", content: readingPrompt(exchange) }] },
        { signal },
      );
      if (stop_reason !== "end_turn") return "other";
      return readingOf(content.map((block) => (block.type === "text" ? block.text : "")).join(""));
    },
  };
}

/**
 * The conversation so far, and then where things stand. The part that never changes is marked for
 * the cache; the situation comes after the mark, because it is different every time.
 */
function messagesOf(prompt: core.Prompt): Params["messages"] {
  const messages = turnsOf(prompt).map(({ role, texts }) => ({
    role,
    content: texts.map((text): Anthropic.Beta.BetaTextBlockParam => ({ type: "text", text })),
  }));
  const before = messages.flatMap(({ content }) => content).at(-2);
  if (before !== undefined) before.cache_control = { type: "ephemeral" };
  return messages;
}
