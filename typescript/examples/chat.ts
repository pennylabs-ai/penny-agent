/* Talk to an example in the terminal: `npm run chat`, or `npm run chat -- sales`. */

import { createInterface } from "node:readline/promises";
import { Conversation } from "../src/index.ts";
import { pickAgent } from "./agents.ts";
import { explain, modelFromEnv, setUp } from "./models.ts";

const agent = await setUp(() => pickAgent(process.argv[2]));
const models = await setUp(modelFromEnv);
const input = createInterface({ input: process.stdin, output: process.stdout });

/** The utterance that is on the current line. */
let current: number | undefined;
const newline = () => {
  if (current !== undefined) process.stdout.write("\n");
  current = undefined;
};

const talk: Conversation = new Conversation(agent, {
  ...models,
  output: {
    say(id, text) {
      if (id !== current) newline();
      current = id;
      process.stdout.write(`\u001b[36m${text.trim()} \u001b[0m`);
      talk.heard(id);
    },
    close(id) {
      if (id === current) newline();
    },
    hush() {},
    handoff(reason) {
      newline();
      process.stdout.write(`(A person takes over: ${reason}.)\n`);
      input.close();
    },
    leave: () => input.close(),
  },
  onError: (error, where) => process.stderr.write(`(Error while ${where}: ${explain(error)}.)\n`),
});

talk.begin();
for await (const line of input) talk.said(line);
talk.end();
