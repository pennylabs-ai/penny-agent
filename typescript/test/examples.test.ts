import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { load, names } from "../examples/index.ts";

/* Whether real models do well with the examples is tried with `npm run evals`. Here it is only seen that they start. */

test("the examples are numbered from one, and each has its evals", async () => {
  assert.deepEqual(names.map((name) => Number(name.slice(0, 2))), names.map((_, i) => i + 1));
  for (const name of names) {
    const { make, start, evals } = await load(name);
    const facts = new Set(make().spec.facts.map((f) => f.name));
    assert.ok(evals.length > 0, name);
    assert.equal(new Set(evals.map((e) => e.name)).size, evals.length, `${name} has two evals of the same name`);
    for (const given of [start, ...evals.map((e) => e.given ?? {})]) for (const fact of Object.keys(given)) assert.ok(facts.has(fact), `${name} has no ${fact}`);
    for (const one of evals) assert.ok(one.check || one.judge, `${name}: "${one.name}" checks nothing`);
    const source = await readFile(new URL(`../examples/${name}/agent.ts`, import.meta.url), "utf8");
    assert.match(source, new RegExp(`^/\\*\\n \\* ${name.slice(0, 2)} · `), `${name} does not say what it is about`);
  }
});

test("an example is found by its number, its name or both", async () => {
  for (const wanted of ["05", "choices", "05-choices"]) assert.equal((await load(wanted)).name, "05-choices");
  await assert.rejects(load("nothing"), /05-choices/);
});
