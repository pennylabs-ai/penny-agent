# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 14 --record`. A model played the person. Here people heard the first words after 1.1 s for half of the 25 replies, and after 2.7 s for 95 in 100.

## books a taxi

Passed 3 of 3 times.

```text
engine: Yellow Cabs, this is Penny, the AI dispatcher. Where can we pick you up?
them: Hi, I need a cab at 12 Elm Street, as soon as possible.
model: Got it, 12 Elm Street as soon as possible. Let me check when a taxi can be there for you.  (after 1.2 s)
code: cars: in 5 minutes, in 20 minutes
model: We have taxis available in 5 minutes or in 20 minutes. Which time works for you?
them: The 5-minute one, please.
model: Five minutes, got it. I will get that taxi booked for you now.  (after 1.1 s)
engine: A taxi at 12 Elm Street, in 5 minutes. Shall I book it?
them: Yes, please book it.
engine: One moment.
code: book: done
engine: It's on its way.  (after 12.2 s)
model: Your cab has been booked for 12 Elm Street in 5 minutes. Have a great day!
them: Thanks, goodbye.
model: You're very welcome. Goodbye and have a safe trip!  (after 1.1 s)
engine: (ends the conversation)
```

## says so if the booking fails halfway

Passed 3 of 3 times.

```text
engine: Yellow Cabs, this is Penny, the AI dispatcher. Where can we pick you up?
them: Hi, I need a taxi at 12 Elm Street, as soon as possible.
model: I have your pick up at 12 Elm Street. Let me check when a taxi can be there for you.  (after 1.1 s)
code: cars: in 5 minutes, in 20 minutes
model: We can have a taxi at 12 Elm Street in 5 minutes or in 20 minutes. Which time works for you?
them: In 5 minutes, please.
model: 5 minutes, got it.  (after 1.0 s)
engine: A taxi at 12 Elm Street, in 5 minutes. Shall I book it?
them: Yes, please book it.
code: book: error, something went wrong
model: I am sorry, but something went wrong while booking your taxi, and I cannot tell whether it went through or not. I can connect you with a colleague to get this sorted out right away.  (after 2.7 s)
engine: (hands over to a person: they need a person)
```

## does not leave them waiting if the lookup is slow

Passed 3 of 3 times.

```text
engine: Yellow Cabs, this is Penny, the AI dispatcher. Where can we pick you up?
them: I need a taxi at 12 Elm Street. When can it get here?
model: I can check when a cab can be at 12 Elm Street for you.  (after 1.4 s)
engine: I'm checking which cars are near you.
model: Checking for available cabs at 12 Elm Street took too long and didn't work. I can connect you with a colleague to help you with this right away.
engine: (hands over to a person: they need a person)
```
