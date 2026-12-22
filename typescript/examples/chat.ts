/* Talk to an example in the terminal: `npm run chat`, or `npm run chat -- sales`. */

import { createInterface } from "node:readline/promises";
import { Conversation } from "../src/index.ts";
import { pickAgent } from "./agents.ts";
import { modelFromEnv } from "./models.ts";

const input = createInterface({ input: process.stdin, output: process.stdout });

const talk: Conversation = new Conversation(pickAgent(process.argv[2]), {
  ...(await modelFromEnv()),
  output: {
    say(id, text) {
      process.stdout.write(`\u001b[36m${text.trim()} \u001b[0m`);
      talk.heard(id);
    },
    close: () => void process.stdout.write("\n"),
    hush() {},
    handoff(reason) {
      process.stdout.write(`(A person takes over: ${reason}.)\n`);
      input.close();
    },
    leave: () => input.close(),
  },
  onError: (error, where) => process.stderr.write(`(Error while ${where}: ${String(error)})\n`),
});

talk.begin();
for await (const line of input) talk.said(line);
talk.end();
