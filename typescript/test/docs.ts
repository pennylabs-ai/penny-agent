/* Makes a program of the code in every document, so that `tsc` can check it: `npm run docs`. */

import { mkdir, readFile, writeFile } from "node:fs/promises";

const from = new URL("../../", import.meta.url);
const to = new URL("../from-docs/", import.meta.url);
await mkdir(to, { recursive: true });

const sources = { "penny-agent": "index", "penny-agent/claude": "claude", "penny-agent/openai": "openai" };

for (const [name, path] of Object.entries({ readme: "README.md", guide: "docs/guide.md" })) {
  const blocks = [...(await readFile(new URL(path, from), "utf8")).matchAll(/^```ts\n(.*?)^```$/gms)];
  if (blocks.length === 0) throw new Error(`there is no code in ${path}`);
  const code = blocks.map((block) => block[1]).join("\n");
  const local = code.replaceAll(/from "(penny-agent[^"]*)"/g, (_, module: keyof typeof sources) => `from "../src/${sources[module]}.ts"`);
  await writeFile(new URL(`${name}.ts`, to), local);
}

// The README shows an example that can be tried, so it has to be that example.
const shown = await readFile(new URL("readme.ts", to), "utf8");
if (!shown.startsWith(await readFile(new URL("../examples/table.ts", import.meta.url), "utf8"))) {
  throw new Error("the first example of the README is not examples/table.ts");
}
