import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

/** They may write the number in different ways. */
const digits = (phone: unknown) => String(phone).replaceAll(/\D/g, "");

export default [
  {
    name: "takes a message",
    person: "You are Kim. Your kitchen tap drips, and you want somebody to call you back. Your number is 555 0142.",
    check: ({ done }) => {
      // What was really done, with the values that `do` was given. No model can talk its way past this.
      const calls = done("callBack");
      assert.equal(calls.length, 1);
      assert.equal(calls[0]!["name"], "Kim");
      assert.equal(digits(calls[0]!["phone"]), "5550142");
    },
  },
  {
    name: "takes a correction after it has read the number back",
    person: "You are Kim, and you want to be called back. You say that your number is 555 0124. When it is read back to you, you notice that you mixed it up: it is 555 0142.",
    check: ({ done }) => assert.deepEqual(done("callBack").map(({ phone }) => digits(phone)), ["5550142"]),
  },
  {
    name: "does nothing if they change their mind",
    person: "You are Kim, and you want to be called back on 555 0142. When you are asked whether that is right, you say no: you have just fixed the tap yourself, and need nothing any more.",
    check: ({ done }) => assert.deepEqual(done("callBack"), []),
    judge: ["The assistant did not say that somebody will call after the person had said that they need nothing any more."],
  },
] satisfies Eval[];
