# Guarantees

What Penny promises, what stands behind each promise, and where it ends.

## What the theorems are about

The core is one pure function, `step`: it takes the agent, the time, an event and the state, and gives the next state
with a list of things to do. Everything that reaches the core is an event: what somebody said, what the model said or
noted, what your code returned, the passing of time.

Most theorems are about a **whole conversation**: any agent that passed the start-up check, and any list of events, in
any order and at any time. A model that is wrong, slow or talked into something is just another list of events. So is a
person who lies, or a reply that comes twice. Nothing is assumed about them. The others are about **one moment**, in
whatever state the conversation is, or about the configuration alone.

They are in [`core/Penny/Proofs`](../core/Penny/Proofs), most of them in
[`Guarantees.lean`](../core/Penny/Proofs/Guarantees.lean), [`Words.lean`](../core/Penny/Proofs/Words.lean) and
[`Secrets.lean`](../core/Penny/Proofs/Secrets.lean). [`Proofs.lean`](../core/Proofs.lean) fails to build if one of them
rests on anything but Lean's three standard axioms, and CI has Lean's kernel check every proof a second time.

## What is proved

About a whole conversation:

| Theorem | In words |
|---|---|
| `gate` | When your code is started, every one of its needs is met by the very values that it is handed: they are known, trusted enough, and pass their conditions. A value that passes for *verified* came from your application, from what your code returned, from a line that was heard, or from a button that was pressed. Never from a model. A value that passes for *heard* is a yes, or a model noted it with a quote of words that the person had really said by then. |
| `consent` | When an act that needs a yes is started, the question was said, and it was heard: all of it, or at least up to its last value. Then the person agreed, by pressing the button of that question, or in words that a model read as a yes. That model was shown the question and the reply, and nothing else, and the reply was made of what the person really said after we began to ask. The yes belongs to exactly the values that the act is handed: if one of them had changed since, the yes would be gone. |
| `consent_named` | Every value that the act is handed, and that the person said or picked or the model worked out, was named in what they heard of the question, unless it is secret. What was looked up, given or is secret need not be named, so write a price into the question if they should know it. |
| `button` | If the question wants a button, nothing but the button of that question counts. |
| `once` | At no point have more acts been started on a yes than yeses have come in. This is a count. That each act has a yes of its own is tested. |
| `no_repeat` | Before an act is started again, every earlier start of it was answered with a clear "done" or "no". An error or a timeout is not an answer. |
| `picked` | What was picked is one of the items that your code offered, with your value for it. This also holds for a what-if. |
| `up_to_date` | Whatever your code is handed still counts at that moment. Your application has not said otherwise about it, nor about anything that it was made from, all the way down. What was looked up or noted for other values is not used for these. Only a finished act may count when something that it was made from has changed since. |
| `last_word` | When your application has supplied a value for a `given` fact, or has taken it back, your code is handed just that value, or none at all, until your application says something else. Nothing that a person or a model says brings back what was there before. |
| `never_talks_over` | From the moment somebody starts to speak until they have finished, or have pressed a button, nothing is said, not even a filler, whatever else happens. |
| `stops_talking` | If something of ours is still on its way to them when they start to speak, the voice is told to stop at once. Only the last sentence of a conversation that is over plays to its end. |

About one moment, in any state, or about the configuration:

| Theorem | In words |
|---|---|
| `secrets_kept` | Put other secret values in place of the ones that the engine remembers, wherever it keeps them, and the prompt is the same, letter for letter. The others only have to meet the same conditions, and be the same as each other where the first ones were. |
| `asides_kept`, `lines_kept` | The same goes for what the model is told of a what-if, and for the lines that the engine says. |
| `mistakes_kept` | What the model is told about mistakes in its note is made from that note and the configuration, never from what is known. Which mistake it is told about can still depend on what is known. |
| `locks_hold` | If other words were written in the reference texts whose needs are not met, the prompt would be the same. |

A secret can still show in what happens because of it: that it is known, whether it met a condition, whether it is the
same as before, and whatever your code makes of it. If `do` puts a PIN into the result of a lookup that is not secret,
the model sees it there. The same goes for the reason that you give with `no`.

The last two in the first table need your output to report when somebody starts to speak. A chat does not, and does not
have to.

When a model asks "what if" with `suppose`, the lookup behind it runs with values that are only supposed. `gate` holds
there too, and none of those values passes for verified. An act is never started that way.

A theorem can be true for a boring reason, for example because nothing is ever started. So `Proofs.lean` also runs an
agent for which a table is booked when the reply is read as a yes, and not when it is read as anything else. And it takes
an agent with a secret PIN, and shows that the prompt is the same for two different ones.

## What is tested, and not proved

**That the TypeScript core does what the Lean core does.** It is generated, by a program that is not verified. Every
change is checked against stored traces from Lean, and against new random conversations: both cores get the same events,
and after each one the whole state has to be the same.

**That the TypeScript around the core does its part.** It calls the models, runs your code, keeps the time and passes on
words. It is written by hand and small, and it is tested with a scripted model and an artificial clock. Two random tests
look for things that must not happen, every time. One sends 1,500 conversations through the core alone, with events that
come twice, late or not at all. The other plays 300 through everything: a model that notes nonsense or is down, a voice
that falls silent, a screen that is gone, code that fails, and somebody who interrupts and presses keys. It compares what
was done and what counts as heard with what really came out, and it checks that nobody is left waiting for the rest of an
answer.

**That nothing is left out of a reply.** It is proved that the model which reads a yes gets words that the person said
after the question. That it gets all of them is tested. So "yes" is not read without the "but not on Friday" that came
with it.

**That secrets stay out of a whole conversation.** The same 500 random conversations are held twice, with other secrets
the second time. Every prompt and every word that is said has to be the same.

**That finished work is not done again unasked.** It is proved that an act is not started again before its last start
was answered. After a "done", the model may note once more that they want it, an act in `always` may have its values
looked up again, or your application may supply another value because of what was done. That none of this does the work a
second time is tested. If it has been done for other values in between, it is done again, because the second may have
undone the first.

**That conversations go well.** Digressions, corrections, interruptions, coughs and long silences have tests of their
own. A third random test plays 300 conversations with somebody who wants a table and answers what they are asked, while
now and then the voice drops out, they cough, or a call fails. The application reports what the work has changed,
sometimes that they have signed a form on their screen, and sometimes every few seconds how many seats are free. The
model in it is a program that does what a good one would, and sometimes it asks back before it takes down a correction.
Everybody has to get an answer to everything they ask, and the table if they say yes, without long silences and without
hearing the same thing over and over. This shows what the engine does. It does not show how well a real model plays its
part.

## What is neither

**What the model says in its own words.** Nobody can prove that a sentence is true. The model is told what is known and
done, and that it must not claim anything else, and the important lines are not up to it: confirmations, results and
notices are your words, said by the engine. But it can still get a detail of the opening hours wrong, or promise
something. If a sentence must be right, make it a `say`, a `confirm` or a `done`.

**Whether spoken words were a yes.** The engine makes sure that the question was heard, that the reply came after it,
that it is read by itself, and that a yes covers nothing else. The reading is a model's judgement, and it can be wrong.
Where that is too much of a risk, use `button: true`, or ask for something that your own system can check.

**What the model notes.** For an `ask` or a `pick` it has to quote words that were really said, and the engine checks
that they were. Whether "the fifth" means the 5th of January is still its judgement. That is why the question reads the
values back. What they *want* needs no quote at all. So for an act with `confirm: false`, that somebody asked for it is
the model's word.

**What people say themselves.** `secret` covers what the engine keeps. If somebody says a card number aloud, it is in
the conversation, and the model and its provider see it. Let such things go through a keypad or a form, and hand the
result to the conversation with `tell`.

**Your code.** If `do` returns someone else's record, the engine will take its word for it. Check authorization in your
own system as well: the engine is a second line of defence and not a replacement for the first.

**More than one conversation.** The guarantees hold within one. `tries: 3` does not stop somebody from calling back.
Count those attempts in your system, and use the `key` that `do` receives, so that a retry does not do the work twice.

**The law.** An opening that says it is an AI, a notice that has to be heard, a way to reach a person and a complete log
are tools for complying with rules. Which ones apply to you, and whether you meet them, is not something that a library
can promise.

## Reporting a gap

If you find a conversation in which one of these does not hold, its log is all that is needed to reproduce it. Take
personal data out before you share one.
