import OpenAI from "openai";
import type * as core from "./core.ts";
import { chunksOf, type Model, readingOf, readingPrompt } from "./model.ts";

export interface OpenAiOptions {
  readonly model: string;
  /** A client of your own, for example with the `baseURL` of any compatible provider. */
  readonly client?: OpenAI;
  /** Anything else for the request, such as `reasoning_effort`. */
  readonly extra?: Partial<OpenAI.ChatCompletionCreateParams>;
}

/** Any provider that speaks the OpenAI chat completions protocol. */
export function openai({ model, client = new OpenAI(), extra = {} }: OpenAiOptions): Model {
  const words = async function* (prompt: core.Prompt, signal: AbortSignal): AsyncGenerator<string> {
    const stream = await client.chat.completions.create(
      { ...extra, model, stream: true, messages: messagesOf(prompt) },
      { signal },
    );
    let reason: string | null = null;
    for await (const { choices } of stream) {
      const choice = choices[0];
      if (choice?.delta.content) yield choice.delta.content;
      reason = choice?.finish_reason ?? reason;
    }
    if (reason === "content_filter") throw new Error("the model declined to answer");
  };
  return {
    reply({ prompt }, signal) {
      return chunksOf(words(prompt, signal));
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
