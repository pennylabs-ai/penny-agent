import assert from "node:assert/strict";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { claude } from "../src/claude.ts";
import { openai } from "../src/openai.ts";
import type { Chunk, Model, Request } from "../src/index.ts";

/* The providers' own SDKs, talking to a pretend server: no key, no network, no cost. */

const request: Request = {
  prompt: {
    system: "You are a test.",
    messages: [
      { who: "agent", text: "Hello." },
      { who: "person", text: "Hi, I'm Sam." },
    ],
    situation: "Now: nothing.",
  },
  tool: { name: "note", description: "Take a note.", schema: { type: "object", properties: {} } },
};

const collect = async (model: Model): Promise<Chunk[]> => {
  const chunks: Chunk[] = [];
  for await (const chunk of model.reply(request, new AbortController().signal)) chunks.push(chunk);
  return chunks;
};

const sse = (events: readonly (readonly [string | undefined, unknown])[]) =>
  new Response(
    events.map(([name, data]) => `${name ? `event: ${name}\n` : ""}data: ${typeof data === "string" ? data : JSON.stringify(data)}\n\n`).join(""),
    { headers: { "content-type": "text/event-stream" } },
  );

const fake = (reply: () => Response) => {
  const bodies: any[] = [];
  const fetch = async (_: unknown, init?: { body?: unknown }): Promise<Response> => {
    bodies.push(JSON.parse(String(init?.body)));
    return reply();
  };
  return { bodies, fetch: fetch as typeof globalThis.fetch };
};

const claudeStream = (stop: string, note = '{"want":"pay"}') => {
  const usage = { input_tokens: 1, output_tokens: 1 };
  return sse(
    [
      { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, stop_sequence: null, usage } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hi " } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Sam." } },
      { type: "content_block_stop", index: 0 },
      { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "t", name: "note", input: {} } },
      { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: note } },
      { type: "content_block_stop", index: 1 },
      { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage },
      { type: "message_stop" },
    ].map((e) => [e.type, e] as const),
  );
};

test("claude: words are streamed, then the note", async () => {
  const { bodies, fetch } = fake(() => claudeStream("tool_use"));
  const model = claude({ client: new Anthropic({ apiKey: "test", fetch }) });
  assert.deepEqual(await collect(model), [
    { kind: "text", text: "Hi " },
    { kind: "text", text: "Sam." },
    { kind: "spoken" },
    { kind: "note", input: { want: "pay" } },
  ]);
  const [body] = bodies;
  assert.equal(body.model, "claude-opus-5-6");
  assert.deepEqual(body.output_config, { effort: "low" });
  assert.equal(body.fallbacks, "default");
  assert.equal(body.tool_choice, undefined);
  assert.deepEqual(body.messages.map((m: any) => m.role), ["user", "assistant", "user"]);
  const last = body.messages.at(-1).content;
  assert.deepEqual(last.map((b: any) => [b.text, b.cache_control !== undefined]), [
    ["Hi, I'm Sam.", true],
    ["Now: nothing.", false],
  ]);
});

test("claude: a note that was cut off is not used, and a refusal is an error", async () => {
  const cut = fake(() => claudeStream("max_tokens", '{"want":"pa'));
  const chunks = await collect(claude({ client: new Anthropic({ apiKey: "test", fetch: cut.fetch }) }));
  assert.ok(chunks.every((c) => c.kind !== "note"));
  const refused = fake(() => claudeStream("refusal"));
  await assert.rejects(collect(claude({ client: new Anthropic({ apiKey: "test", fetch: refused.fetch }) })), /declined/);
});

test("claude: reads a reply without the rest of the conversation", async () => {
  const { bodies, fetch } = fake(() =>
    Response.json({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: "Yes" }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }),
  );
  const model = claude({ client: new Anthropic({ apiKey: "test", fetch }) });
  assert.equal(await model.read({ question: "Pay 10?", reply: "gerne" }, new AbortController().signal), "yes");
  assert.equal(bodies[0].messages.length, 1);
  assert.match(bodies[0].messages[0].content, /"Pay 10\?"[\s\S]*"gerne"/);
});

test("openai: words are streamed, then the note", async () => {
  const chunk = (delta: object, finish_reason: string | null = null) =>
    [undefined, { id: "c", object: "chat.completion.chunk", created: 0, model: "x", choices: [{ index: 0, delta, finish_reason }] }] as const;
  const { bodies, fetch } = fake(() =>
    sse([
      chunk({ role: "assistant", content: "Hi " }),
      chunk({ content: "Sam." }),
      chunk({ tool_calls: [{ index: 0, id: "t", type: "function", function: { name: "note", arguments: '{"want":' } }] }),
      chunk({ tool_calls: [{ index: 0, function: { arguments: '"pay"}' } }] }),
      chunk({}, "tool_calls"),
      [undefined, "[DONE]"],
    ]),
  );
  const model = openai({ model: "any", client: new OpenAI({ apiKey: "test", fetch }) });
  assert.deepEqual(await collect(model), [
    { kind: "text", text: "Hi " },
    { kind: "text", text: "Sam." },
    { kind: "spoken" },
    { kind: "note", input: { want: "pay" } },
  ]);
  assert.deepEqual(bodies[0].messages.map((m: any) => m.role), ["system", "assistant", "user", "user"]);
});
