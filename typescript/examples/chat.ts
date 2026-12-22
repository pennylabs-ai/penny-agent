/*
 * Talk to an example in the terminal: `npm run chat`, or `npm run chat -- 05`.
 *
 * `/yes` and `/no` press the button of the question, and `/tell pin true` is what an application would do: it supplies a
 * `given`, here with the name `pin`.
 */

import { createInterface } from "node:readline/promises";
import { Conversation } from "../src/index.ts";
import { load } from "./index.ts";
import { explain, modelsFromEnv, setUp } from "./models.ts";

const example = await setUp(() => load(process.argv[2] ?? "support"));
const { model, reader } = await setUp(modelsFromEnv);
const input = createInterface({ input: process.stdin, output: process.stdout });

/** The utterance that is on the current line. */
let current: number | undefined;
const newline = () => {
  if (current !== undefined) process.stdout.write("\n");
  current = undefined;
};

const talk: Conversation = new Conversation(await setUp(example.make), {
  model, ...(reader && { reader }), given: example.start,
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
for await (const line of input) {
  const [, command, name, value] = /^\/(yes|no|tell)(?: (\S+) (.+))?$/.exec(line) ?? [];
  if (command === undefined) talk.said(line);
  else if (command !== "tell") talk.press(command === "yes");
  else {
    try {
      talk.tell(name!, JSON.parse(value!));
    } catch (error) {
      console.log(`(${String(error)})`);
    }
  }
}
talk.end();
