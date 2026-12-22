import OpenAI from "openai";
import type * as core from "./core.ts";
import { chunksOf, Declined, type Model, readingOf, readingPrompt, turnsOf, withoutThoughts } from "./model.ts";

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
    if (reason === "content_filter") throw new Declined();
    if (reason === "length") throw new Error("the answer was cut off at the limit for tokens");
    if (reason === null) throw new Error("the answer broke off");
  };
  return {
    reply({ prompt }, signal) {
      return chunksOf(withoutThoughts(words(prompt, signal)));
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

function messagesOf(prompt: core.Prompt): OpenAI.ChatCompletionMessageParam[] {
  return [
    { role: "system", content: prompt.system },
    ...turnsOf(prompt).map(({ role, texts }) => ({ role, content: texts.join("\n\n") })),
  ];
}
