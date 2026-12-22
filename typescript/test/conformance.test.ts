import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { createGunzip } from "node:zlib";
import { replay } from "./replay.ts";

test("the generated core does what the Lean core does", async () => {
  const file = createReadStream(new URL("../../conformance/traces.jsonl.gz", import.meta.url));
  const { steps, seen } = await replay(createInterface({ input: file.pipe(createGunzip()) }));
  assert.ok(steps > 1000);
  for (const what of ["said", "read", "noted", "ran", "pressed", "cut", "say", "think", "run", "hush", "leave"]) {
    assert.ok(seen[what], `no ${what} in the traces`);
  }
});
