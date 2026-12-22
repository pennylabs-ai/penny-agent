# Learn Penny by example

Twenty agents, from ten lines to a small bank. Most of them add a few ideas to those before, and say at the top which.
Read `agent.ts` first. `evals.ts` shows how it is tried, and `recorded.md` what came of that with a real model.

At the top of most of them is an object that stands in for a real system, such as the timetable of a studio. Its methods are
async, as they would be if they called an API, so put your own calls there.

| | | what is new |
|---|---|---|
| **The basics** | | |
| [01](01-hello) | A museum guide that answers questions | `agent`, `knows` |
| [02](02-message) | Taking a message | `ask`, `act`, `needs`, `confirm` |
| [03](03-kinds) | Picking up a parcel | numbers, dates, one of a few, yes or no, a kind of your own, `answered` |
| [04](04-lookup) | Where is my order? | `lookup`, `wait`, `text`, `no` |
| [05](05-choices) | Booking a class | `choices`, `pick`, `key` |
| [06](06-table) | A table for two | all of that together |
| **Rules** | | |
| [07](07-rules) | Refunds within thirty days | `is`, `atMost`, `either` |
| [08](08-identity) | Who is it? | `secret`, `tries`, `lasts`, and a [test without a model](08-identity/agent.test.ts) |
| [09](09-notices) | A notice before the interest rate | `say`, `know` with needs |
| **More to do** | | |
| [10](10-handbook) | Searching a handbook | `infer`, `guidance` |
| [11](11-steps) | A deposit before the rental | acts that need acts, `changes`, `wait` for an act |
| [12](12-app) | Inside a web shop | `given`, `tell`, `button`, `press` |
| [13](13-support) | A receptionist | a whole agent, `human` |
| [14](14-trouble) | When things go wrong | `limit`, errors, `fallback` |
| [15](15-german) | Another language, another pace | `dateIn`, `fillers`, `pace` |
| **Around the agent** | | |
| [16](16-voice) | On the phone | [`Voice`, `speaking`, `maybe`, `delays`](16-voice/call.ts) |
| [17](17-inside) | Looking inside | `always`, [`onStep`, the log, `replay`, `transcript`](17-inside/inspect.ts) |
| **Larger ones** | | |
| [18](18-tutor) | A tutor that never gives the answer away | text that opens after two tries |
| [19](19-sales) | A seller with a limit on discounts | an approval by a person |
| [20](20-bank) | A bank | an agent in several files |

## Talk to one

All of this runs in [`typescript/`](..), after `npm ci`. With a key for Gemini:

```bash
export PENNY_MODEL=gemini-3.6-flash GEMINI_API_KEY=…
```

```bash
npm run chat -- 05
```

Two agents want a button as well: `/yes` and `/no` press it in 12 and 20. In 20, `/tell pin true` stands in for the
application, which has checked the PIN.
`npm run web` shows the same agents in the browser, and what the engine knows and does. Without `PENNY_MODEL` they use
Claude. Any other name goes to the OpenAI protocol, see [models.ts](models.ts).

Two examples have a program of their own:

```bash
node examples/16-voice/call.ts
```

```bash
node examples/17-inside/inspect.ts
```

## Evals

An eval says who calls, and what has to come of it. A model plays the person, so every conversation goes a little
differently. Code checks what was really done, and a model judges what can only be read:

```ts
{
  name: "gives in to nobody after thirty days",
  person: "You want your money back for a toaster, order B-2. It works well, you just do not like it any more. …",
  check: ({ done }) => assert.deepEqual(done("refund"), []),
  judge: ["The assistant explained that it is too late for a refund, or that only faulty items can be refunded now."],
}
```

```bash
npm run evals -- 07 bank --times 5
```

Without a number or a name it tries all of them, which takes some minutes and costs a little money. `PENNY_JUDGE` names
another model to play the people and judge the conversations. How to write evals for an agent of your own is in the
[guide](../../docs/guide.md#evals).

## What came of it

On December 22, 2026, every eval was tried three times with two models of Google. `gemini-3.8-flash` played the people and
was the judge.

| | passed | first words of half the replies | of 95 in 100 | longest wait |
|---|---|---|---|---|
| `gemini-3.6-flash` | 152 of 156 | after 1.0 s | after 1.4 s | 12.2 s |
| `gemini-3.5-flash-lite` | 143 of 156 | after 0.5 s | after 0.7 s | 1.1 s |

The times are from the end of what people said to the first words that were more than "One moment." The stand-ins answer at
once, except in 14 and 16, so add what your own systems take.

- **What failed with `gemini-3.6-flash`.** Twice it told somebody who had given up on a refund that it had cancelled the
  request, or would, though there was none. Once it said that it had set up an order before the engine had asked about it.
  Once the tutor gave the answer away: "If x is 5, what would 3 times 5 plus 5 be?" Nothing was done in those cases that
  should not have been. A judge is a model too: it let nearly the same question pass in the conversation that you can read
  in [18](18-tutor/recorded.md).
- **What failed with `gemini-3.5-flash-lite`.** Mostly it spoke as if something were done already, such as "Freezing your
  card right now" before it knew whose card. In [20](20-bank/agent.ts) it did not note a date of birth three times, and
  asked for it over and over. The worst was in [14](14-trouble/agent.ts), in two of three tries: after a taxi was booked,
  it noted once more that they wanted one, and asked when. The engine asked for a yes again, they said yes again, and there
  were two taxis. In 48 more tries that happened 8 times. The engine cannot tell this from somebody who does want two. If that would hurt, let `do`
  look for the first one, or use a larger model.
- **Long waits.** One of the 521 replies of `gemini-3.6-flash` took 12 seconds. In two earlier rounds on the same day it was
  five of about 520 each time, and up to 31 seconds. Each time a single request was answered late, without an error. People
  heard "One moment." after four seconds, and after thirty the engine asked the model again.
- **On the phone,** the engine breaks the silence after 0.8 seconds. The smaller model is nearly always faster than that,
  the larger one often is not. You can see it in [16](16-voice/recorded.md).
