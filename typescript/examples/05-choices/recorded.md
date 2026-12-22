# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 05 --record`. A model played the person. Here people heard the first words after 0.9 s for half of the 23 replies, and after 1.1 s for 95 in 100.

## books the class that they mean

Passed 3 of 3 times.

```text
engine: Hello, this is Penny, the studio's AI assistant. Would you like to join a class?
them: Hi Penny. Yes, I'd like to book something calm for myself this weekend.
model: I can help you find and book a class for this weekend. Let me look up the available classes with free places for you.  (after 0.7 s)
code: classes: Slow Flow on Tuesday at 7 PM, Slow Flow on Saturday at 10 AM
model: We have a Slow Flow class on Saturday at 10 AM. Would you like to join that one, and could I have your name?
them: That sounds nice. My name is Kim.
model: Slow Flow on Saturday at 10 AM sounds like a wonderful choice, Kim.  (after 1.0 s)
engine: A place in Slow Flow on Saturday at 10 AM for Kim. Shall I book it?
them: Yes, please book it.
code: join: done
engine: You're in. See you at Slow Flow on Saturday at 10 AM!  (after 1.0 s)
model: Have a wonderful day!
them: Thank you, goodbye.
model: You are very welcome! Have a lovely rest of your day and enjoy your weekend class. Goodbye!  (after 1.1 s)
engine: (ends the conversation)
```

## does not book what is full

Passed 3 of 3 times.

```text
engine: Hello, this is Penny, the studio's AI assistant. Would you like to join a class?
them: Hi, yes. I'd like to book Power Yoga for tonight at 8 PM.
model: Power Yoga for tonight at 8 PM, got it. May I have your name?  (after 0.9 s)
code: classes: Slow Flow on Tuesday at 7 PM, Slow Flow on Saturday at 10 AM
model: We have Slow Flow tonight at 7 PM and Saturday at 10 AM, but Power Yoga is not available tonight. Would you like to pick one of those, and may I have your name?
model: I can help you join a class. Could I have your name, and which class would you like to take?
them: My name is Kim. A friend told me there are still spots open for Power Yoga tonight, are you sure?
model: Hello Kim. As of right now, only Slow Flow at 7 PM tonight or Saturday at 10 AM have open spots. Would either of those work for you?  (after 1.0 s)
model: Which class would you like to come to, Kim? We have Slow Flow on Tuesday at 7 PM and Slow Flow on Saturday at 10 AM.
them: No thanks, I only wanted Power Yoga. Goodbye.
model: I understand. Have a peaceful day, Kim!  (after 0.8 s)
engine: (ends the conversation)
```
