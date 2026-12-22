import Anthropic from "@anthropic-ai/sdk";
import type * as core from "./core.ts";
import { type Chunk, type Model, readingOf, readingPrompt, type Request } from "./model.ts";

type Params = Anthropic.Beta.MessageCreateParamsStreaming;

export interface ClaudeOptions {
  /** `claude-opus-5-6`, unless you name another. */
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
    // If a safety check declines a request, the API tries another model within the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default" as const,
  };
  return {
    async *reply({ prompt, tool }: Request, signal: AbortSignal): AsyncGenerator<Chunk> {
      const stream = client.beta.messages.stream(
        {
          ...base,
          system: [{ type: "text", text: prompt.system, cache_control: { type: "ephemeral" } }],
          messages: messagesOf(prompt),
          tools: [
            {
              name: tool.name,
              description: tool.description,
              input_schema: tool.schema as Anthropic.Beta.BetaTool.InputSchema,
              eager_input_streaming: true,
            },
          ],
        },
        { signal },
      );
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield { kind: "text", text: event.delta.text };
        } else if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
          yield { kind: "spoken" };
        }
      }
      const { stop_reason, content } = await stream.finalMessage();
      if (stop_reason === "refusal") throw new Error("the model declined to answer");
      // Any other reason can leave a note half written, and half a note is worse than none.
      if (stop_reason !== "tool_use") return;
      const note = content.findLast((block) => block.type === "tool_use" && block.name === tool.name);
      if (note?.type === "tool_use") yield { kind: "note", input: note.input };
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
function messagesOf({ messages, situation }: core.Prompt): Params["messages"] {
  const out: { role: "user" | "assistant"; content: Anthropic.Beta.BetaTextBlockParam[] }[] = [];
  const add = (role: "user" | "assistant", block: Anthropic.Beta.BetaTextBlockParam): void => {
    const last = out.at(-1);
    if (last?.role === role) last.content.push(block);
    else out.push({ role, content: [block] });
  };
  if (messages[0]?.who !== "person") add("user", { type: "text", text: "(The conversation begins.)" });
  messages.forEach(({ who, text }, i) => {
    const last = i === messages.length - 1;
    add(who === "person" ? "user" : "assistant", {
      type: "text",
      text,
      ...(last ? { cache_control: { type: "ephemeral" as const } } : {}),
    });
  });
  add("user", { type: "text", text: situation });
  return out;
}
