/* Chat and speech in the browser, on one engine: `npm run web`, then open http://localhost:7366. */

import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { chatPace, Conversation, voicePace } from "../../src/index.ts";
import { load, names } from "../index.ts";
import { explain, modelsFromEnv, setUp } from "../models.ts";

const port = Number(process.env["PORT"] ?? 7366);
const { model, reader } = await setUp(modelsFromEnv);
const talks = new Map<string, Conversation>();

/** Only our own page may talk to us, and no other site that is open in the same browser. */
const hosts = new Set(["localhost", "127.0.0.1"].map((name) => `${name}:${port}`));
const ours = ({ headers }: IncomingMessage): boolean =>
  hosts.has(headers.host ?? "") && ["same-origin", "none", undefined].includes(headers["sec-fetch-site"] as string | undefined);

/** Opens a conversation. The browser gets what the agent says as server-sent events. */
async function open(name: string, voice: boolean, response: ServerResponse): Promise<void> {
  const { make, start } = await load(name);
  const agent = make();
  response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
  const send = (event: object): void => void response.write(`data: ${JSON.stringify(event)}\n\n`);
  const secret = new Set(agent.spec.facts.filter((f) => f.secret).map((f) => f.name));
  const talk: Conversation = new Conversation(agent, {
    model, ...(reader && { reader }), given: start,
    output: {
      pace: voice ? voicePace : chatPace,
      say: (id, text) => send({ kind: "say", id, text }),
      close: (id) => send({ kind: "close", id }),
      hush: () => send({ kind: "hush" }),
      handoff: (reason) => send({ kind: "end", text: `A person takes over: ${reason}.` }),
      leave: () => send({ kind: "end", text: "The conversation is over." }),
    },
    onStep: (_, { wants, runs, question, deeds, thought }) =>
      send({
        kind: "state",
        wants,
        known: talk.known.map((k) => [k.fact, secret.has(k.fact) ? "a secret" : k.value.text, k.trust]),
        busy: [...runs.map((r) => r.fact), ...(thought ? ["thinking"] : [])],
        question: question?.turn ?? null,
        done: deeds.map((d) => d.fact),
      }),
    onError: (error, where) => {
      console.error(`Error while ${where}:`, error);
      send({ kind: "error", text: `Error while ${where}: ${explain(error)}.` });
    },
  });
  talks.set(talk.id, talk);
  send({ kind: "hello", id: talk.id });
  talk.begin();
  response.on("close", () => {
    talk.end();
    talks.delete(talk.id);
  });
}

/** What the browser reports: what the person does, and how much of a reply was played. */
async function report(request: IncomingMessage, response: ServerResponse): Promise<void> {
  let body = "";
  request.setEncoding("utf8");
  for await (const part of request) {
    body += part;
    if (body.length > 20_000) return void response.writeHead(413).end();
  }
  const { talk: id, kind, text, turn, yes, seen } = JSON.parse(body) as Record<string, unknown>;
  const talk = talks.get(String(id));
  if (talk === undefined) return void response.writeHead(404).end();
  if (kind === "speaking") talk.speaking();
  else if (kind === "maybe") talk.maybe(String(text));
  else if (kind === "said") talk.said(String(text), typeof seen === "number" ? seen : undefined);
  else if (kind === "heard") talk.heard(Number(turn));
  else if (kind === "cut") talk.cut(Number(turn), String(text));
  else if (kind === "press") talk.press(yes === true, Number(turn));
  response.writeHead(204).end();
}

const server = createServer((request, response) => {
  const work = async (): Promise<void> => {
    if (!ours(request)) return void response.writeHead(403).end();
    const { pathname, searchParams } = new URL(`http://localhost${request.url}`);
    if (request.method === "POST" && pathname === "/report") return report(request, response);
    if (pathname === "/talk") return open(searchParams.get("agent") ?? "support", searchParams.has("voice"), response);
    if (pathname === "/agents") return void response.end(JSON.stringify(names));
    if (pathname !== "/") return void response.writeHead(404).end();
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(await readFile(new URL("index.html", import.meta.url)));
  };
  work().catch((error: unknown) => {
    console.error(error);
    if (!response.headersSent) response.writeHead(400);
    response.end();
  });
});

// Only this computer can reach it: it spends your model credits and has no login.
server.listen(port, "127.0.0.1", () => console.log(`Penny is at http://localhost:${port}`));
