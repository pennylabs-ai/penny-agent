import assert from "node:assert/strict";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { claude } from "../src/claude.ts";
import { openai } from "../src/openai.ts";
import { chunksOf } from "../src/index.ts";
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

const claudeStream = (stop: string, ...texts: string[]) => {
  const usage = { input_tokens: 1, output_tokens: 1 };
  return sse(
    [
      { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, stop_sequence: null, usage } },
      // The model thinks first. Its thoughts come back empty, and are never said.
      { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "s" } },
      { type: "content_block_stop", index: 0 },
      { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
      ...texts.map((text) => ({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text } })),
      { type: "content_block_stop", index: 1 },
      { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage },
      { type: "message_stop" },
    ].map((e) => [e.type, e] as const),
  );
};

test("claude: words are streamed, then the note", async () => {
  const { bodies, fetch } = fake(() => claudeStream("end_turn", "Hi ", "Sam.\n<no", 'te>{"want":', '"pay"}'));
  const model = claude({ client: new Anthropic({ apiKey: "test", fetch }) });
  assert.deepEqual(await collect(model), [
    { kind: "text", text: "Hi " },
    { kind: "text", text: "Sam.\n" },
    { kind: "spoken" },
    { kind: "note", input: { want: "pay" } },
  ]);
  const [body] = bodies;
  assert.equal(body.model, "claude-opus-5-6");
  assert.deepEqual(body.output_config, { effort: "low" });
  assert.equal(body.fallbacks, "default");
  // With a tool to call, what the model writes before the call may come back empty.
  assert.equal(body.tools, undefined);
  assert.deepEqual(body.messages.map((m: any) => m.role), ["user", "assistant", "user"]);
  const last = body.messages.at(-1).content;
  assert.deepEqual(last.map((b: any) => [b.text, b.cache_control !== undefined]), [
    ["Hi, I'm Sam.", true],
    ["Now: nothing.", false],
  ]);
});

test("claude: a note that was cut off is not used, and a refusal is an error", async () => {
  const cut = fake(() => claudeStream("max_tokens", 'Hi.<note>{"want":"pa'));
  const chunks = await collect(claude({ client: new Anthropic({ apiKey: "test", fetch: cut.fetch }) }));
  assert.deepEqual(chunks.at(-1), { kind: "note", input: '{"want":"pa' });
  const refused = fake(() => claudeStream("refusal", "Hi."));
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
      chunk({ content: "Sam.<note>" }),
      chunk({ content: '{"want":"pay"}' }),
      chunk({}, "stop"),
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
  assert.equal(bodies[0].tools, undefined);
});

test("words and note are told apart, however the text is cut into pieces", async () => {
  const cut = async (text: string, size: number) => {
    async function* pieces() {
      for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size);
    }
    let words = "";
    const kinds: string[] = [];
    let note: unknown;
    for await (const chunk of chunksOf(pieces())) {
      if (chunk.kind === "text") words += chunk.text;
      else kinds.push(chunk.kind);
      if (chunk.kind === "note") note = chunk.input;
    }
    return { words, kinds, note };
  };
  const cases: [text: string, words: string, note?: unknown][] = [
    ["Two < three, <no> and <not", "Two < three, <no> and <not"],
    ["", ""],
    ["Sure.<note>{\"bye\":true}", "Sure.", { bye: true }],
    ["<note>{\"wait\":true}</note>", "", { wait: true }],
    ["Sure. <<note>\n```json\n{\"facts\":[{\"value\":\"}<note>\"}]}\n```", "Sure. <", { facts: [{ value: "}<note>" }] }],
    ["Sure.<note>nothing", "Sure.", "nothing"],
    ["Sure.<note>", "Sure.", ""],
  ];
  for (const [text, words, note] of cases) {
    for (let size = 1; size <= text.length + 1; size++) {
      const kinds = note === undefined ? [] : ["spoken", "note"];
      assert.deepEqual(await cut(text, size), { words, kinds, note }, `${text} in pieces of ${size}`);
    }
  }
});
