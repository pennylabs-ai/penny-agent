# Penny

An open source engine for conversational agents that talk naturally and keep to the rules. Support, sales, tutoring,
reception: you describe what the agent can know and do, and Penny works out the conversation. Chat and voice run on the
same engine.

The language model does the talking. It never decides whether something may happen: that is done by a small core which is
written in [Lean](https://lean-lang.org), proved there, and rendered to TypeScript.

> **Status: 0.1, a first version.** The core is proved and tested. It has not been in production, and the package is not
> on npm yet.

## An agent

```ts
import { act, agent, ask, choices, date, lookup, no, number, pick } from "penny-agent";

// Your own system. This one only keeps a list. Yours would call an API.
export const diary = {
  bookings: [] as { id: string; guests: number; day: string; time: string }[],
  async freeTimes(_day: string) {
    return ["6 PM", "8:30 PM"];
  },
  async book(id: string, guests: number, day: string, time: string) {
    this.bookings.push({ id, guests, day, time });
  },
};

const guests = ask("how many guests", { as: number });
const day = ask("which day", { as: date });

const tables = lookup("free tables", {
  needs: { guests, day },
  wait: "Let me check that day.",
  do: async ({ guests, day }) => {
    if (guests > 8) no("we have no table for more than eight");
    return choices(await diary.freeTimes(day), (time) => time);
  },
});
const time = pick("the time they chose", { tables });

const book = act("book a table", {
  needs: { guests, day, time },
  confirm: "A table for {guests} on {day} at {time}. Shall I book it?",
  do: async ({ guests, day, time }, { key }) => {
    await diary.book(key, guests, day, time);
  },
  done: "It's booked. See you then!",
});

export const host = agent({
  role: "You are Penny, the AI host of Trattoria Verde. You are warm and brief.",
  opening: "Trattoria Verde, this is Penny, the AI host. How can I help?",
  can: { book },
  knows: {
    hours: "Open Tuesday to Sunday, 5 PM to 11 PM.",
    menu: "Seasonal Italian. Vegan and gluten-free dishes every day.",
  },
});
```

That is all of it. There is no flow and no graph, and nothing says in which order to ask. "Friday, four of us, is the
menu vegan?" fills in two facts, gets its answer, and goes on with what is missing. If they change the day after the
question, the times are looked up again and the question is put again, with the new values.

## The idea

**It is `make` for conversations.** Everything the agent can know or do is a *fact*. A fact has one way to become known,
and it lists what it `needs` first. When somebody wants something, the engine works backwards from it to whatever is
missing: a question to ask, a lookup to run, a notice to read out, a yes to get.

| | becomes known when |
|---|---|
| `ask` | the person says it, and the model can quote the words |
| `pick` | the person chooses one of the items your code offered |
| `infer` | the model works it out, like a search query |
| `lookup` | your code finds it out |
| `act` | your code has done it, once, after a yes |
| `say` | the person has heard this exact line |
| `know` | reference text, which the model sees only when its needs are met |
| `given` | your application supplies it, like the customer who is signed in |

Two things follow from that.

**It is loose by default.** The model answers questions, handles side tracks, takes corrections and finds its own words.
Manners that every agent should have are built in: short spoken sentences, one or two questions at a time, no made-up
facts, saying that it is an AI when asked.

**It is strict where you say so.** A `need` is not a request to the model. The function behind `lookup` or `act` is not
called before its needs are met, whatever the model says or was talked into. The same goes for reference text: what is
locked is not in the prompt.

### No phrase lists

Nothing in Penny looks for particular words. What people mean is read by a model, in any language; the engine only
handles the structure that comes out of it. So "yeah go on then", "claro" and "👍" are all up to the model to understand.
The lines you see in a configuration are words that the engine *says*, never words that it listens for.

## What is guaranteed

These are theorems in Lean, about any agent that passes the start-up check and any sequence of events: a model that is
wrong or manipulated, a person who lies, replies that come late or twice.

- **Gate.** Your code runs only when every need is met, by exactly the values that it is handed.
- **Consent.** An act that needs a yes has one. The question was said and heard, they agreed, and the yes is good for
  exactly the values that the act is handed.
- **One yes, one act.** There are never more acts started on a yes than there were yeses.
- **No blind repeats.** If an act may have happened, because it failed halfway or timed out, it is not started again.
- **Real choices.** What was picked is one of the items your code offered.
- **Nothing outdated.** When a value changes, everything that was looked up or noted for it stops counting, and your code
  no longer gets it. Only work that is done stays done.
- **Your last word.** What your application supplies or takes back holds. Nothing that is said brings back an old value.
- **Secrets.** At any moment the model would be shown the same if a secret value were another one, or if other words were
  written in reference text that is locked. It can learn that a secret is known, whether it met a condition, and whether
  it has changed.
- **Turn-taking.** Once somebody starts to speak, the voice is told to stop, and nothing is said until they have finished
  or pressed a button. Not even a filler.

What a proof like this does not cover matters just as much. The model's free speech can still be wrong. Whether spoken
words were a yes is a model's reading, unless you ask for a button. And the proofs are about the Lean core, not about the
generator, the TypeScript around it, or your own code. [Guarantees](docs/guarantees.md) says precisely what is proved,
what is tested instead, and what is neither.

## Time to the first word

In a phone call, silence is the worst answer, so the engine is built around it.

- **One call.** The model speaks first and takes its notes afterwards, in the same call. Each sentence is spoken as soon
  as it is complete.
- **A head start.** When your speech recognition thinks that somebody has *probably* finished, the answer is already
  being prepared, in silence. It is used if they had, and thrown away if they had not.
- **Lines without a model.** Confirmations, results and notices are said by the engine at once.
- **Work first, then words.** Lookups start as soon as they can. `wait: "Let me check that day."` is said only if they
  take longer than a pause should.
- **Fillers as a last resort.** "One moment." is said only if nothing better has come within 0.8 seconds on a call, or 4
  seconds in a chat.
- **Two numbers, not one.** `delays()` reads from a log how long people waited for the first sound, and for the first
  words that were more than a filler.

In the [examples](typescript/examples/README.md#what-came-of-it), half of the replies began within 1.0 seconds with
`gemini-3.6-flash`, and within 0.6 seconds with `gemini-3.5-flash-lite`.

## Try it

You need Node 24 or later. The TypeScript core is checked in, so you do not need Lean.

```bash
git clone https://github.com/pennylabs-ai/penny-agent && cd penny-agent/typescript && npm ci
```

```bash
npm test
```

Then talk to an agent in the terminal. There are [twenty examples](typescript/examples), from ten lines to a small bank,
made to be read one after another. Each has its evals, and conversations that were recorded with a real model.

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

```bash
npm run chat -- table
```

Or in the browser at `http://localhost:7366`, where you can see what the engine knows and does, and can talk aloud if
your browser recognises speech:

```bash
npm run web
```

For Gemini, set `PENNY_MODEL=gemini-3.6-flash` and `GEMINI_API_KEY`. Any other provider that speaks the OpenAI chat
completions protocol works too: set `PENNY_MODEL` to its model, and `OPENAI_API_KEY` and `OPENAI_BASE_URL` as usual.
`PENNY_READER` names a smaller, faster model to read whether a reply was a yes.

## In your application

```ts
import { Conversation } from "penny-agent";
import { claude } from "penny-agent/claude";

const talk: Conversation = new Conversation(host, {
  model: claude(),
  output: {
    say(id, text) {
      process.stdout.write(text);
      talk.heard(id); // In a chat, shown is heard. A voice reports what was really played.
    },
    hush() {}, // Stop talking. In a chat there is nothing to stop.
  },
});

talk.begin();
talk.said("Hi, a table for four on Friday?");
```

`penny-agent/claude` uses `@anthropic-ai/sdk` and `penny-agent/openai` uses `openai`. Install the one that you need.

`Conversation` is the only thing with side effects. Everything that happens to it is an event, every event is in
`talk.log`, and `replay` turns a log back into the same state.

### Before it is on npm

Clone the repository, run `npm ci` in `typescript/`, which also builds the package, and install the folder in your own
project:

```bash
npm install ../penny-agent/typescript
```

## Read on

- [Examples](typescript/examples): twenty agents, to be read one after another.
- [Guide](docs/guide.md): how to configure an agent, connect a voice, and test it.
- [Guarantees](docs/guarantees.md): what is proved, what is tested, and what is neither.
- [Architecture](docs/architecture.md): how it works inside, how Lean becomes TypeScript, how to add a language, and what
  the design owes to others.

## Work on Penny

The engine is in [`core/`](core), the SDK in [`typescript/`](typescript). `typescript/src/core.ts` is generated; do not
edit it. You need [Lean](https://lean-lang.org/install/) as well as Node 24. After a change, run

```bash
./check.sh
```

It checks the proofs, renders the core, runs every test, and compares Lean and TypeScript on new random conversations.
The first time it also installs the packages in `typescript/`.

## Licence

[MIT](LICENSE)
