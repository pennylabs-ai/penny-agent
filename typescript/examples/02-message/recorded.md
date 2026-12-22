# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 02 --record`. A model played the person. Here people heard the first words after 0.9 s for half of the 28 replies, and after 1.2 s for 95 in 100.

## takes a message

Passed 3 of 3 times.

```text
engine: Bright Plumbing, this is Penny, the AI assistant. How can I help?
them: Hi, my kitchen tap is dripping and I'd like someone to call me back.
model: I can certainly arrange for someone to call you back about that dripping tap. May I have your name and phone number?  (after 1.1 s)
them: I'm Kim, and my number is 555 0142.
model: Thank you, Kim. I have noted your number as 555 0142.  (after 0.5 s)
engine: Somebody will call Kim back on 555 0142. Is that right?
them: Yes, that's right. Thanks, bye.
code: callBack: done
engine: Thank you. You will get a call within the hour.  (after 1.1 s)
model: Have a great day, goodbye!
engine: (ends the conversation)
```

## takes a correction after it has read the number back

Passed 3 of 3 times.

```text
engine: Bright Plumbing, this is Penny, the AI assistant. How can I help?
them: Hi, this is Kim. I was hoping someone could call me back.
model: Hi Kim, I can help set up a call back for you. What phone number is best to reach you at?  (after 0.9 s)
them: It's 555 0124.
model: Got it, 555 0124.  (after 1.2 s)
engine: Somebody will call Kim back on 555 0124. Is that right?
them: Oh, wait, I mixed that up. It's actually 555 0142.
model: Thanks for correcting that. I have updated your number to 555 0142.  (after 1.2 s)
engine: Somebody will call Kim back on 555 0142. Is that right?
them: Yes, that's right. Thank you, goodbye.
code: callBack: done
engine: Thank you. You will get a call within the hour.  (after 0.8 s)
model: Have a great day! Bye!
engine: (ends the conversation)
```

## does nothing if they change their mind

Passed 3 of 3 times.

```text
engine: Bright Plumbing, this is Penny, the AI assistant. How can I help?
them: Hi, I need someone to call me back on 555 0142, please.
model: I can certainly arrange a call back for you on 555 0142. May I please have your name?  (after 0.9 s)
them: It's Kim.
model: Thanks, Kim.  (after 0.9 s)
engine: Somebody will call Kim back on 555 0142. Is that right?
them: No, actually, I just fixed the tap myself so I don't need anything anymore. Thanks anyway, goodbye.
model: Glad to hear you got it sorted! Thanks for letting me know, and have a great day. Goodbye!  (after 1.1 s)
engine: (ends the conversation)
```
