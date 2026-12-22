# Architecture

- [The shape](#the-shape)
- [One turn](#one-turn)
- [The notebook](#the-notebook)
- [Working backwards](#working-backwards)
- [A yes](#a-yes)
- [What the model does](#what-the-model-does)
- [Silence](#silence)
- [From Lean to TypeScript](#from-lean-to-typescript)
- [Adding a language](#adding-a-language)
- [What the design owes to others](#what-the-design-owes-to-others)

## The shape

```mermaid
flowchart LR
  person([Person]) <--> output[Your output: chat or voice]
  output -- "said, heard, cut …" --> core
  core -- "say, hush …" --> output
  core -- "think" --> model[Language model]
  model -- "words, one note" --> core
  core -- "run" --> code[Your code]
  code -- "ok, no, broke" --> core
  subgraph penny [Penny]
    core[["step: agent, time, event, state → state"]]
  end
```

The core is a pure function. It has no clock, no network and no randomness. It takes an event and gives back the new
state, whose `out` lists what has to be done. A thin shell does those things and reports what came of them, as more
events. So a conversation is a list of events, and everything else follows from the list. It can be stored, replayed,
tested and reasoned about.

| | |
|---|---|
| [`core/Penny/Agent.lean`](../core/Penny/Agent.lean) | what an agent is: a list of facts |
| [`State.lean`](../core/Penny/State.lean) | what the engine remembers, and the notebook |
| [`Plan.lean`](../core/Penny/Plan.lean) | working backwards from what is wanted |
| [`Brief.lean`](../core/Penny/Brief.lean) | what the model is told |
| [`Step.lean`](../core/Penny/Step.lean) | the engine |
| [`Check.lean`](../core/Penny/Check.lean) | the check of a configuration |
| [`Proofs/`](../core/Penny/Proofs) | the [guarantees](guarantees.md) |
| [`core/Render/`](../core/Render) | the generator |
| [`typescript/src/define.ts`](../typescript/src/define.ts) | the configuration language |
| [`conversation.ts`](../typescript/src/conversation.ts) | the shell |
| [`voice.ts`](../typescript/src/voice.ts), [`claude.ts`](../typescript/src/claude.ts), [`openai.ts`](../typescript/src/openai.ts) | adapters |

## One turn

Every event goes through the same three steps:

1. **Absorb** it: write down what was said, heard, noted or returned.
2. **Drive**: do everything that can be done without a model. Start lookups and acts, say lines, report results.
3. **Rest**: only if there is something left to say, ask the model. Otherwise wait, and set an alarm for the moment when
   the silence gets too long.

There is exactly one place that starts your code, one that says exact words, and one that passes on the words of the
model. That is what makes it possible to prove something about them.

## The notebook

What is known is kept with where it came from. Each entry has a value, a trust and its inputs.

**Trust** has three levels. `assumed` is the model's judgement. `heard` means that the person said it, with a quote that
was found in their words. `verified` means that your application or your code said so, that a line was heard, or that a
button was pressed. The model cannot produce `verified`. What a need accepts follows from the kind of fact: an `infer`
may be assumed, everything else has to be at least heard.

**Inputs** are the values that an entry was made from. An entry counts only as long as all of its inputs still have the
values they had. So a correction needs no special handling. If they give another phone number, the patient record that
was found with the old one no longer counts, nor do the visits that were looked up for that patient, nor the visit they
picked. If they go back to the old number, all of that counts again, except what has expired or was looked up since.
Their own answers are more particular: once something they belonged to has changed, the model needs a new quote for them,
so that "4" is not taken for the answer to the next problem as well. A `pick` always belongs to its list, and here that
would be a nuisance. If the list is looked up again and says something else, the model may pick from the new one by what
they said before. It needs a new quote only if something else that the `pick` needs has changed, or if an act was done
with that choice.

People also choose before there is anything to choose from: "an e-bike, on Saturday". The bikes are only looked up once
the day is known, so the engine keeps those words. As soon as the list is there, it reminds the model of them, and nobody
is asked twice. If they have said something else in the meantime, they may have taken it back. The model is then told to
look for itself whether anything that they have said so far still fits. Once something has been done with a choice, or
something else that it needs has changed, only their last words count: older ones may have been about what is done.

Finished acts are different. What is done stays done when something is forgotten, when your application supplies another
value, or when a lookup finds something else: a balance changes because it was paid. It no longer counts for a want when
the person has given another value for it, or has chosen another one in your application, if the fact says that they
choose it there. For this the engine keeps what an act was made from all the way down, to what was said, noted or
supplied. What your code or the person has said no to is treated alike. It is no new question because the number behind
it has changed.

## Working backwards

`todo` starts from what is wanted. Is it known? Then there is nothing to do. Otherwise it looks at the needs that are not
met, and at theirs, down to things that can be done now: ask for this, start that, say this line.

It is the only planner. Identification, authorization, disclosure and confirmation are not features with their own code.
Each is a fact that something else needs.

People can want several things at once. The most recent want that can still be had comes first, and what was under it
comes back when it is done. That is how a conversation returns from a side track.

Of several ways in an `either` it follows the one that they are on. The model shows that with its notes: it asks for
something that only this way needs, or writes it down, also if it is needed only for a lookup on that way.

## A yes

A yes to an act is itself a fact, with the values it is about as its inputs. It comes about like this:

1. Everything else that the act needs is there, and the person is not waiting for an answer. If something is just being
   done that changes what the question is about, such as the list that they chose from, it waits for that.
2. The engine says the confirm line, with the values filled in.
3. The output reports that it was heard. If they talked over it before the last value, it was not, and it is put again
   later.
4. They reply. The reply and the question go to a separate, small model call that answers `yes`, `no` or `other`. It
   sees no history, so nothing that was said before can colour it. At the same time the main model prepares its answer,
   which is held back.
5. On a yes the engine starts the act, and the words of the main model are dropped, since "All done!" would come too
   early. On anything else its words are said, and the question comes back later if it is still needed. A reading that
   fails counts as neither yes nor no.

The yes is used up by the act that it starts. If anything it was about changes before that, it no longer counts. If the
person says something else first, it is gone. And a "yes" that comes after we have talked about something else is no
answer to the question before that: it is asked again.

After a no the question is not put again until they ask for it after all, or give another value. The model is told, also
if they first say something else.

If the call to the model fails while a reply is being read, or somebody coughs, the question stays open and their reply
is read again. After three questions without a clear yes or no the engine stops asking by itself, but not before it has
understood the third reply. The model is told, and if they still want it, noting so has the question put again.

A button skips the reading, and gives the trust `verified`. On a phone a key does the same, also while the question is
still being read out: the voice stops, and the key counts if the last value had been heard by then.

## What the model does

It gets a prompt in three parts: instructions that never change, the conversation, which only grows, and the situation,
which comes last. Providers can cache the first two, which saves time before the first word.

The instructions list what people can ask for, and which facts that takes from them, however many steps lie in between.
Without that list, models tend to ask for whatever such a thing takes elsewhere.

It gets no tools. It writes what it wants to say, as plain text. If there is anything to note, it goes on with the mark
`<penny-note>` and one JSON object:

- `facts`: what they said, each with a quote
- `want` and `drop`: what they ask for, the first of it on top, and what they no longer want
- `asked`: what it asks them for, also if it asks back about something that is known
- `suppose`: a lookup with other values, for "and for fifty people?"
- `wait`, `human`, `bye`: they need a moment, a person, or nothing more

What comes before the mark is said, sentence by sentence, while the rest is still being written. A tool would seem the
natural place for the note, but some models do not return in full what they write before they call one. With Claude Opus
5.6 anything longer than a sentence or two comes back [empty, or as a summary if you ask for
it](https://platform.claude.com/docs/en/build-with-claude/thinking/progress-updates), and those are the words that people
are waiting for. Plain text is also what every provider can stream.

Your functions are not tools either. The model does not see them and cannot call them. It writes down what people said,
and the engine decides what follows from it.

What it writes is checked: facts that do not exist, dates that are not dates, quotes that nobody said, choices that
nobody offered, fields in the wrong shape. It is told about mistakes, and gets another turn before a yes is asked for, at
most twice for each time that the person speaks. If the mark turns up in what people say or in what your code returns,
the model is shown it in another form, so a text that it reads out cannot pass for its own note.

A correction may be noted late, for example after the model has asked back. Any words that they have said since the old
value was noted are good for a new one. Older words are not, or else a quote could bring back what has been corrected.
While the model asks back ("Fifty, do you mean?"), the engine does not put its own question about the old value behind
that, since "exactly" could be taken for a yes to it. It waits until they say something, at most three times in a row.
If your application supplies what was lacking meanwhile, the model is called, and says whether it is still waiting for
their answer. The engine knows this from `asked`, so it depends on the model to list it.

A note that says again what is known already changes nothing. If they have said it again because a lookup or an act came
to nothing, that is tried once more. It is different when people *ask* again.
Then what they want comes first once more, what did not work is tried again, and an act with a `confirm` line can be done
another time, after a new yes. If they have said nothing since, the model is told that it is done already, and to ask them
first. If the act used up a choice of theirs, they are asked which one it is to be now.

The same goes for a question of the model about something that is still missing: the engine puts none of its own behind that,
because two questions in one breath get one answer.

A `bye` ends the conversation, but models are sometimes too quick with it: "Cancel my cleaning, thanks, bye" is not yet a
yes. So it only counts as an answer to something that the person has said. If what they want takes nothing more from them
than a yes that they have never been asked for, the engine goes on until it has asked, whatever the model says. If they
have been asked, or if anything else is missing, the model is asked once whether they really mean to go, and its second
`bye` counts.

A yes and a new wish can come in one sentence: "Yes, and the check-up as well." Then what they agreed to is started
first, with the values of the question, and only then the new choice is written down. If they add something that did not
work before ("and try the other one again"), that counts as well.

Whatever the model does, it is called at most eight times in a row while the person says nothing and your application
supplies nothing that changes what there is to do. On a voice, a check-in after a long silence is one more call each time,
`pace.nudges` of them and the goodbye.

**There are no phrase lists.** The engine normalizes text to find a quote in it and to compare a guess with what was said
in the end. It cuts text into sentences by the Unicode rules. It never looks for particular words, and there is no place
to configure any.

## Silence

An answer is owed `pace.first` after the person has finished. If nothing has been said by then, the engine breaks the
silence itself: with the `wait` line of the work they are waiting for, if there is any, or else with a filler.

Most of the time it does not come to that:

- The model speaks before it takes notes, in one call. Sentences are passed on one by one, and the last one does not wait
  for the notes.
- `maybe` starts the call before it is certain that they have finished. Its words, its notes and the reading of a yes
  are all held back. If what they said in the end is the same, they are released. If it is not, or if they go on
  talking, they are thrown away. Your code is never started on a guess.
- Lookups run at the same time as each other and as the model. The engine waits for the ones that matter for the answer
  before it asks the model again, and not for those that work quietly in the background.
- If a sentence breaks off and nobody interrupted it, or a cough cuts an answer short, the rest of that reply is dropped,
  and the model is asked to finish what it was saying. Going on with the next sentence would leave a hole. A question of
  the engine that was to follow is put after that.
- The result of a what-if stays with the model until people have heard an answer, also if they cough or ask back.
- A filler does not count as an answer. If the model only takes notes behind one, it is asked for the words.
- Acts are announced at once, because the person has just agreed to them.
- If a call to the model fails, it is made once more, and after that `fallback` is said. If the provider declines a
  request, asking the same again would not help. So `fallback` is said at once, and the model no longer sees the words
  that it was about. Some providers would otherwise decline everything that follows as well. If their words were read as
  a yes by then, the engine goes ahead, and nobody has to say that again. What else they said with it is lost if it was
  declined. If the calls failed, the model is asked about it again, twice at most.

A filler is worth little when an answer is fast, and something when it is slow. In a study with 54 people and virtual
agents, natural fillers made delays of 4 and 6.5 seconds feel shorter, and made no difference at 1.5 seconds
([Mitigating Response Delays](https://arxiv.org/html/2507.22352v1)). That was in virtual reality, not on the phone. This
is why a filler never stands in the way of an answer, and why `delays()` counts the two separately: a time to first
sound that is all fillers would flatter us.

People leave about 200 milliseconds between turns, less time than it takes to prepare a word, because they start to plan
before the other has finished ([Levinson and Torreira](https://www.frontiersin.org/articles/10.3389/fpsyg.2015.00731/full)).
`maybe` is the same idea.

## From Lean to TypeScript

`Render.Extract` reads the definitions of the core from Lean itself and turns them into a small language of its own
([`Ir.lean`](../core/Render/Ir.lean)): plain data, pure functions, pattern matching, no generics and no effects.
`Render.TypeScript` prints that as TypeScript, with the comments. The result is checked in, so people who use the SDK do
not need Lean.

The generator is not verified, so its output is tested. [`Traces.lean`](../core/Conformance/Traces.lean) plays random
agents and random events, most of them plausible and some of them absurd, and writes down the state after each step.
`replay.ts` plays the same events through the TypeScript core, and the states have to be the same in every detail. Some
traces are stored in the repository, and `check.sh` and CI make new ones every time.

This is the way of [Cedar](https://arxiv.org/abs/2407.01688), the authorization language, whose authors report four bugs
found by proof and 21 more by testing the implementation against the model and its properties. The two find different
things, and you want both.

## Adding a language

1. Write `core/Render/<Language>.lean`: a printer for `Ir.lean`. It is the only thing it has to know. The one for
   TypeScript has about 500 lines.
2. Port the prelude, which is a handful of functions like natural-number subtraction whose meaning in Lean is not that
   of the obvious operator.
3. Write the equivalent of `replay.ts`, and make the stored traces pass, and then new ones.
4. Write the shell and a configuration language by hand, so that they feel at home in that language.

Steps 1 to 3 give you the engine with the same behaviour. The theorems do not have to be proved again.

## What the design owes to others

Much of this has been thought of before, by people who built it and wrote about it.

- **[Rasa](https://rasa.com/docs/mantle/build-guide/tool-constraints).** CALM separated understanding, which is the
  model's, from deciding, which is not. Its successor Mantle, which Rasa now
  [recommends instead](https://rasa.com/blog/blog-is-rasa-a-chatbot-framework), starts loose and adds enforced limits one
  at a time. Penny takes that further into one idea, the `need`. For a confirmation in free text, Mantle's documentation
  says that the engine trusts the value that the model passes. In Penny that reading is a call of its own, which sees
  nothing but the question and the reply, and what it covers is part of the state.
- **[Parlant](https://github.com/emcie-co/parlant).** Guidance that is separate from rules, and an open source engine
  made for conversations with customers.
- **[LeanGuard](https://arxiv.org/abs/2611.02332) and [Dogwood](https://github.com/dogwood-policy/dogwood).** Policies
  for the tool calls of an agent, with their semantics in Lean. Penny is not the first to use Lean for agents. The
  LeanGuard paper also shows where a gate for tools ends: in its customer-service and travel tests, attacks that need
  only the agent's words still worked in 30.2 percent of the guarded episodes, and in 41 percent without a guard. That is
  why the sentences that matter are said by the engine here, and why [Guarantees](guarantees.md) is frank about the rest.
- **`make`**, for working backwards from a target, and for knowing what is out of date.

What we have not found elsewhere in one open source engine is the combination: a conversation that plans itself from
what is needed, a yes that is tied to exact values and used once, chat and voice on one engine, and a proof about all of
it. If you know of one, please open an issue.
