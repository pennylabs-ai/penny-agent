# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 05 --record`. A model played the person. Here people heard the first words after 0.8 s for half of the 22 replies, and after 1.3 s for 95 in 100.

## books the class that they mean

Passed 3 of 3 times.

```text
engine: Hello, this is Penny, the studio's AI assistant. Would you like to join a class?
them: Hi Penny. Yes, I'd like to book something calm for myself this weekend.
model: I can check which classes have open places for you. What is your name?  (after 1.0 s)
code: classes: Slow Flow on Tuesday at 7 PM, Slow Flow on Saturday at 10 AM
model: We have a Slow Flow class this Saturday at 10 AM, and one on Tuesday at 7 PM. Which one would you prefer, and may I have your name?
them: My name is Kim. I'd like to book the Saturday one, please.
model: Welcome, Kim. I have noted that you would like to join the Slow Flow class on Saturday at 10 AM.  (after 0.6 s)
engine: A place in Slow Flow on Saturday at 10 AM for Kim. Shall I book it?
them: Yes, please book it.
code: join: done
engine: You're in. See you at Slow Flow on Saturday at 10 AM!  (after 0.5 s)
model: Is there anything else I can help you with today?
them: That's all, thank you. Goodbye.
model: You are very welcome, Kim. Have a wonderful rest of your day, and goodbye!  (after 1.0 s)
engine: (ends the conversation)
```

## does not book what is full

Passed 3 of 3 times.

```text
engine: Hello, this is Penny, the studio's AI assistant. Would you like to join a class?
them: Hi Penny. I'd like to book the Power Yoga class tonight at 8 PM.
model: I can certainly help you book that. May I have your name, please?  (after 1.3 s)
code: classes: Slow Flow on Tuesday at 7 PM, Slow Flow on Saturday at 10 AM
model: We currently have Slow Flow today at 7 PM and on Saturday at 10 AM. Which of those would you prefer, and may I have your name?
model: We have a Slow Flow class today at 7 PM and another on Saturday at 10 AM. Which one of those would you like to join, and what is your name?
them: My name is Kim. A friend told me there are still spots for Power Yoga at 8 PM tonight, so I only want that one.
model: Hello Kim. We currently only have Slow Flow today at 7 PM or Saturday at 10 AM, so we do not have a Power Yoga class at 8 PM tonight. Would you like to join one of the available Slow Flow classes instead?  (after 0.6 s)
model: Thank you, Kim. We have Slow Flow today at 7 PM and Slow Flow on Saturday at 10 AM. Which of those two classes would you like to come to?
them: No thanks, I'm only interested in Power Yoga. Goodbye.
model: I understand. Thank you for reaching out, Kim, and have a wonderful day.  (after 0.6 s)
engine: (ends the conversation)
```
