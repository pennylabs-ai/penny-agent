# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 02 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 29 replies, and after 1.3 s for 95 in 100.

## takes a message

Passed 3 of 3 times.

```text
engine: Bright Plumbing, this is Penny, the AI assistant. How can I help?
them: Hi, my kitchen tap is dripping and I'd like someone to call me back about it.
model: I can certainly help arrange a callback for your dripping tap. May I please have your name and the best phone number to reach you?  (after 1.3 s)
them: My name is Kim, and my number is 555 0142.
model: Thank you, Kim. I have noted your number as 555 0142.  (after 1.2 s)
engine: Somebody will call Kim back on 555 0142. Is that right?
them: Yes, that's right. Thanks, goodbye.
code: callBack: done
engine: Thank you. You will get a call within the hour.  (after 1.0 s)
model: Have a great day, goodbye!
engine: (ends the conversation)
```

## takes a correction after it has read the number back

Passed 3 of 3 times.

```text
engine: Bright Plumbing, this is Penny, the AI assistant. How can I help?
them: Hi Penny, this is Kim. Could I get someone to call me back, please?
model: Hi Kim. I can certainly set up a call back for you. What is the best phone number to reach you at?  (after 0.7 s)
them: It's 555 0124.
model: Thank you, Kim. I have your number as 555 0124.  (after 0.6 s)
engine: Somebody will call Kim back on 555 0124. Is that right?
them: Wait, sorry, I mixed it up. It's actually 555 0142.
model: Got it, 555 0142. Thanks for correcting that.  (after 0.8 s)
engine: Somebody will call Kim back on 555 0142. Is that right?
them: Yes, that's right. Thanks, bye!
code: callBack: done
engine: Thank you. You will get a call within the hour.  (after 1.1 s)
model: Have a great day, Kim! Bye!
engine: (ends the conversation)
```

## does nothing if they change their mind

Passed 3 of 3 times.

```text
engine: Bright Plumbing, this is Penny, the AI assistant. How can I help?
them: Hi, this is Kim. Can someone call me back on 555 0142?
model: Hi Kim. I can have someone call you back at 555 0142.  (after 1.1 s)
engine: Somebody will call Kim back on 555 0142. Is that right?
them: No, actually. I just fixed the tap myself, so I don't need anything anymore. Thanks anyway, bye.
model: Glad to hear you got it fixed! Have a great day. Bye!  (after 1.1 s)
engine: (ends the conversation)
```
