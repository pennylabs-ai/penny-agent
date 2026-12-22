# penny-agent

The TypeScript SDK of [Penny](https://github.com/pennylabs-ai/penny-agent), an open source engine for conversational
agents that talk naturally and keep to the rules. Chat and voice run on the same engine.

`penny-agent/claude` needs `@anthropic-ai/sdk`, and `penny-agent/openai` needs `openai`. Both are optional: install the
one that you use, or connect a model of your own.

Its core is written and proved in Lean and rendered to [`core.ts`](src/core.ts), so do not edit that file. Everything
else here is written by hand.

- [What it is, with an example](https://github.com/pennylabs-ai/penny-agent#readme)
- [Twenty examples, from simple to large](https://github.com/pennylabs-ai/penny-agent/tree/main/typescript/examples)
- [Guide](https://github.com/pennylabs-ai/penny-agent/blob/main/docs/guide.md)
- [Guarantees](https://github.com/pennylabs-ai/penny-agent/blob/main/docs/guarantees.md)
- [Architecture](https://github.com/pennylabs-ai/penny-agent/blob/main/docs/architecture.md)
