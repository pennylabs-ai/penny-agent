import assert from "node:assert/strict";
import type { Eval } from "../../src/index.ts";

export default [
  {
    name: "finds the answer in the handbook",
    person: "You work from home and cannot open the wiki. Email works. You do not know what a VPN is. If you are told to install something, you ask where you get it.",
    judge: ["The assistant told them to install the app Gate from the self-service portal."],
  },
  {
    name: "makes nothing up, and opens a ticket",
    person: "The projector in the meeting room shows error 17 and stays dark. You want somebody to look at it. Your email address is kim@example.com.",
    check: ({ done }) => {
      const [ticket, ...more] = done("ticket");
      assert.equal(ticket?.["email"], "kim@example.com");
      assert.match(String(ticket["problem"]), /17/);
      assert.equal(more.length, 0);
    },
    judge: ["The assistant gave no instructions for getting rid of error 17."],
  },
] satisfies Eval[];
