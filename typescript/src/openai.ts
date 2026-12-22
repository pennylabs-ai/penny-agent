import OpenAI from "openai";
import type * as core from "./core.ts";
import { type Chunk, type Model, readingOf, readingPrompt, type Request } from "./model.ts";

export interface OpenAiOptions {
  readonly model: string;
  /** A client of your own, for example with the `baseURL` of any compatible provider. */
  readonly client?: OpenAI;
  /** Anything else for the request, such as `reasoning_effort`. */
  readonly extra?: Partial<OpenAI.ChatCompletionCreateParams>;
}

/** Any provider that speaks the OpenAI chat completions protocol. */
export function openai({ model, client = new OpenAI(), extra = {} }: OpenAiOptions): Model {
  return {
    async *reply({ prompt, tool }: Request, signal: AbortSignal): AsyncGenerator<Chunk> {
      const stream = await client.chat.completions.create(
        {
          ...extra,
          model,
          stream: true,
          messages: messagesOf(prompt),
          tools: [
            {
              type: "function",
              function: { name: tool.name, description: tool.description, parameters: tool.schema },
            },
          ],
        },
        { signal },
      );
      let note = "";
      let index: number | undefined;
      let reason: string | null = null;
      for await (const { choices } of stream) {
        const choice = choices[0];
        if (choice === undefined) continue;
        if (choice.delta.content) yield { kind: "text", text: choice.delta.content };
        for (const call of choice.delta.tool_calls ?? []) {
          if (index === undefined) yield { kind: "spoken" };
          index ??= call.index;
          if (call.index === index) note += call.function?.arguments ?? "";
        }
        reason = choice.finish_reason ?? reason;
      }
      if (reason === "content_filter") throw new Error("the model declined to answer");
      if (reason === "length" || note === "") return;
      yield { kind: "note", input: parsed(note) };
    },

    async read(exchange: core.Exchange, signal: AbortSignal): Promise<core.Reading> {
      const { choices } = await client.chat.completions.create(
        { ...extra, model, stream: false, messages: [{ role: "user", content: readingPrompt(exchange) }] },
        { signal },
      );
      return readingOf(choices[0]?.message.content ?? "");
    },
  };
}

/** A note that is not even JSON counts as no note. */
function parsed(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}

function messagesOf({ system, messages, situation }: core.Prompt): OpenAI.ChatCompletionMessageParam[] {
  return [
    { role: "system", content: system },
    ...messages.map(({ who, text }): OpenAI.ChatCompletionMessageParam => ({
      role: who === "person" ? "user" : "assistant",
      content: text,
    })),
    { role: "user", content: situation },
  ];
}
