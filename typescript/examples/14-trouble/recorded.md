# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 14 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 28 replies, and after 2.1 s for 95 in 100.

## books a taxi

Passed 3 of 3 times.

```text
engine: Yellow Cabs, this is Penny, the AI dispatcher. Where can we pick you up?
them: Hi, I need a cab at 12 Elm Street, as soon as possible.
model: Got it, 12 Elm Street. Let me check when a taxi can be there for you.  (after 1.0 s)
code: cars: in 5 minutes, in 20 minutes
model: A taxi can be at 12 Elm Street in 5 minutes or in 20 minutes. Which time works for you?
them: In 5 minutes, please.
model: Five minutes it is. Let me book that for you.  (after 1.2 s)
engine: A taxi at 12 Elm Street, in 5 minutes. Shall I book it?
them: Yes, please book it.
code: book: done
engine: It's on its way.  (after 1.3 s)
model: Your taxi is booked for 12 Elm Street in 5 minutes. Is there anything else I can help you with today?
them: That's all, thank you. Bye.
model: You are all set. Thanks for calling Yellow Cabs, and have a great day! Goodbye.  (after 1.1 s)
engine: (ends the conversation)
```

## says so if the booking fails halfway

Passed 3 of 3 times.

```text
engine: Yellow Cabs, this is Penny, the AI dispatcher. Where can we pick you up?
them: Hi, I need a taxi at 12 Elm Street as soon as possible.
model: Got it, 12 Elm Street as soon as possible. Let me check when a taxi can be there for you.  (after 0.6 s)
code: cars: in 5 minutes, in 20 minutes
model: A taxi can be there in 5 minutes or in 20 minutes. Which time works for you?
them: 5 minutes, please.
model: Five minutes, got it.  (after 1.0 s)
engine: A taxi at 12 Elm Street, in 5 minutes. Shall I book it?
them: Yes, please book it.
code: book: error, something went wrong
model: Something went wrong while booking your taxi, and I cannot tell whether it was done or not. We will not try to book it again right now. Would you like me to get a person to help you finish this?  (after 1.7 s)
them: Is the taxi coming or not? Yes, please get someone to help me.
model: I cannot tell whether your taxi was booked or not, so I won't try to book it again. I am getting someone to help you right now.  (after 1.0 s)
engine: (hands over to a person: they need a person)
```

## does not leave them waiting if the lookup is slow

Passed 3 of 3 times.

```text
engine: Yellow Cabs, this is Penny, the AI dispatcher. Where can we pick you up?
them: I need a taxi at 12 Elm Street. When can it get here?
model: I can check when a cab can be at 12 Elm Street for you. One moment while I look that up.  (after 1.1 s)
engine: I'm checking which cars are near you.
model: I am sorry, but checking for available cars took too long and did not work. Would you like me to get a person to help you instead?
them: Yes, please let me talk to a person.
model: I will get someone to help you right away. Hold on a moment.  (after 0.5 s)
engine: (hands over to a person: they need a person)
```
