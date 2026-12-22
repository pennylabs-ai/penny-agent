import assert from "node:assert/strict";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { claude } from "../src/claude.ts";
import { openai } from "../src/openai.ts";
import { chunksOf, Declined, readingOf, withoutThoughts } from "../src/index.ts";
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
  const { bodies, fetch } = fake(() => claudeStream("end_turn", "Hi ", "Sam.\n<penny-no", 'te>{"want":', '"pay"}'));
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

test("claude: an answer that was cut off is an error, and so is a refusal", async () => {
  const cut = fake(() => claudeStream("max_tokens", 'Hi.<penny-note>{"want":"pa'));
  await assert.rejects(collect(claude({ client: new Anthropic({ apiKey: "test", fetch: cut.fetch }) })), /cut off \(max_tokens\)/);
  const refused = fake(() => claudeStream("refusal", "Hi."));
  await assert.rejects(collect(claude({ client: new Anthropic({ apiKey: "test", fetch: refused.fetch }) })), Declined);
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

const chunk = (delta: object, finish_reason: string | null = null) =>
  [undefined, { id: "c", object: "chat.completion.chunk", created: 0, model: "x", choices: [{ index: 0, delta, finish_reason }] }] as const;

test("openai: words are streamed, then the note", async () => {
  const { bodies, fetch } = fake(() =>
    sse([
      chunk({ role: "assistant", content: "Hi " }),
      chunk({ content: "Sam.<penny-note>" }),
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
  // Some models insist that the two take turns, and that the person begins.
  assert.deepEqual(bodies[0].messages.map((m: any) => m.role), ["system", "user", "assistant", "user"]);
  assert.equal(bodies[0].messages.at(-1).content, "Hi, I'm Sam.\n\nNow: nothing.");
  assert.equal(bodies[0].tools, undefined);
});

test("openai: an answer that ends too early is an error, and so is a refusal", async () => {
  const ending = (reason: string | null) => {
    const { fetch } = fake(() => sse([chunk({ content: "Hi." }, reason), [undefined, "[DONE]"]]));
    return collect(openai({ model: "any", client: new OpenAI({ apiKey: "test", fetch }) }));
  };
  await assert.rejects(ending(null), /broke off/);
  await assert.rejects(ending("length"), /cut off/);
  await assert.rejects(ending("content_filter"), Declined);
});

test("openai: thoughts in front of an answer are not said, and do not hide a yes", async () => {
  const thoughts = "<think>\nThey want a table.</think>\n\n";
  const { fetch } = fake(() => sse([...`${thoughts}Which day?`].map((content) => chunk({ content })).concat([chunk({}, "stop")])));
  const chunks = await collect(openai({ model: "any", client: new OpenAI({ apiKey: "test", fetch }) }));
  assert.equal(chunks.map((c) => (c.kind === "text" ? c.text : "")).join(""), "Which day?");
  assert.equal(readingOf(`${thoughts}yes`), "yes");
  assert.equal(readingOf(`${thoughts}no`), "no");
});

test("thoughts are only left out in front, however the text is cut into pieces", async () => {
  for (const [text, words] of [
    ["<think>a < b</think> Hi.", "Hi."],
    [" \n<think></think>Hi <think>there</think>.", "Hi <think>there</think>."],
    ["<thin", "<thin"],
    ["<thing> is a tag.", "<thing> is a tag."],
    ["<think>without an end", ""],
    ["", ""],
  ] as const) {
    for (let size = 1; size <= text.length + 1; size++) {
      let out = "";
      for await (const part of withoutThoughts(cutUp(text, size))) out += part;
      assert.equal(out, words, `${text} in pieces of ${size}`);
    }
  }
});

async function* cutUp(text: string, size: number) {
  for (let i = 0; i < text.length; i += size) yield text.slice(i, i + size);
}

test("a note is understood even if a model closes it in its own way", async () => {
  const note = async (text: string): Promise<Chunk | undefined> => {
    const all: Chunk[] = [];
    const stream = (async function* () { yield `Hi. <penny-note>${text}`; })();
    for await (const chunk of chunksOf(stream)) all.push(chunk);
    return all.find((c) => c.kind === "note");
  };
  const fine = { kind: "note", input: { want: ["pay } {"], facts: [{ quote: 'a "b" }' }] } };
  const json = JSON.stringify(fine.input);
  for (const text of [json, `${json}</penny-note>`, `${json}</penny>`, `${json}}`, `${json}]}`, `\`\`\`json\n${json}\n\`\`\``, `\n${json}\n</penny-note>\n`]) {
    assert.deepEqual(await note(text), fine, text);
  }
  // Anything more than that may have been meant for them.
  assert.deepEqual(await note(`${json} And one more thing.`), { ...fine, stray: true });
  // Of two notes, neither is taken, or else one would get lost without a word.
  assert.deepEqual(await note(`{"want":["pay"]}\n{"wait":true}`), { kind: "note", input: `{"want":["pay"]}\n{"wait":true}` });
});

test("words and note are told apart, however the text is cut into pieces", async () => {
  const cut = async (text: string, size: number) => {
    let words = "";
    const kinds: string[] = [];
    let note: unknown;
    let stray = false;
    for await (const chunk of chunksOf(cutUp(text, size))) {
      if (chunk.kind === "text") words += chunk.text;
      else kinds.push(chunk.kind);
      if (chunk.kind === "note") {
        note = chunk.input;
        stray = chunk.stray === true;
      }
    }
    return { words, kinds, note, stray };
  };
  const mark = "<penny-note>";
  const cases: [text: string, words: string, note?: unknown, stray?: true][] = [
    ["Two < three, <no> and <penny-not", "Two < three, <no> and <penny-not"],
    ["In XML that is <note><to>Tove</to></note>.", "In XML that is <note><to>Tove</to></note>."],
    ["", ""],
    [`Sure.${mark}{"bye":true}`, "Sure.", { bye: true }],
    [`${mark}{"wait":true}</penny-note>`, "", { wait: true }],
    [`Sure. <${mark}\n\`\`\`json\n{"facts":[{"value":"}${mark}"}]}\n\`\`\``, "Sure. <", { facts: [{ value: `}${mark}` }] }],
    [`Sure.\n\`\`\`json\n${mark}{"bye":true}\n\`\`\``, "Sure.\n", { bye: true }],
    [`Sure.\n\`\`\`\n${mark}\n{"bye":true}${mark.replace("<", "</")}\n\`\`\``, "Sure.\n", { bye: true }],
    ["Write `x`, or ```js\nx```", "Write `x`, or ```js\nx```"],
    [`Sure.${mark}{"bye":true} Goodbye!`, "Sure.", { bye: true }, true],
    [`${mark}{"bye":true}\nGoodbye!`, "", { bye: true }, true],
    [`Sure.${mark}nothing`, "Sure.", "nothing"],
    [`Sure.${mark}`, "Sure.", {}],
    [`Sure.${mark}\n</penny-note>`, "Sure.", {}],
  ];
  for (const [text, words, note, stray = false] of cases) {
    for (let size = 1; size <= text.length + 1; size++) {
      const kinds = note === undefined ? [] : ["spoken", "note"];
      assert.deepEqual(await cut(text, size), { words, kinds, note, stray }, `${text} in pieces of ${size}`);
    }
  }
});
