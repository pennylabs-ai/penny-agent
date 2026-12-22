# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 06 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 30 replies, and after 1.5 s for 95 in 100.

## books a table and answers a question on the way

Passed 3 of 3 times.

```text
engine: Trattoria Verde, this is Penny, the AI host. How can I help?
them: Hi, I'd like to book a table for four on Friday, January 8th, for a late dinner.
model: A table for four on Friday, January 8th, sounds wonderful. What time would you prefer for your late dinner?  (after 1.0 s)
code: tables: 6 PM, 8:30 PM
model: We have tables available at 6 PM or 8:30 PM. Which of those times works best for you?
them: 8:30 PM works best for us. Also, do you have any vegan options on the menu?
model: 8:30 PM is noted. Yes, we have vegan options on the menu every day!  (after 0.9 s)
engine: A table for 4 on Friday, January 8, 2027 at 8:30 PM. Shall I book it?
them: Yes, please book it.
code: book: done
engine: It's booked. See you then!  (after 0.7 s)
model: Have a wonderful day, and we look forward to seeing you!
them: Thank you, goodbye!
model: Goodbye! Have a wonderful day, and we look forward to seeing you.  (after 1.5 s)
engine: (ends the conversation)
```

## takes a change of the day after it has asked for the yes

Passed 3 of 3 times.

```text
engine: Trattoria Verde, this is Penny, the AI host. How can I help?
them: Hi, I'd like to book a table for two on Friday, January 8th at 6 PM.
model: I can help with that table for two on Friday, January 8th at 6 PM.  (after 0.8 s)
code: tables: 6 PM, 8:30 PM
engine: A table for 2 on Friday, January 8, 2027 at 6 PM. Shall I book it?
them: Actually, I just realized I can't do Friday. Can we make it Saturday, January 9th at 6 PM instead?
model: Saturday, January 9th at 6 PM instead, got it.  (after 1.0 s)
code: tables: 6 PM, 8:30 PM
engine: A table for 2 on Saturday, January 9, 2027 at 6 PM. Shall I book it?
them: Yes, please book it.
code: book: done
engine: It's booked. See you then!  (after 1.2 s)
model: I have booked your table for two on Saturday, January 9th at 6 PM. We look forward to welcoming you!
them: Great, thank you. Goodbye.
model: You are very welcome. Have a wonderful day! Goodbye!  (after 1.0 s)
engine: (ends the conversation)
```

## has no table for ten

Passed 3 of 3 times.

```text
engine: Trattoria Verde, this is Penny, the AI host. How can I help?
them: Hello, I'd like to reserve a table for ten people on Friday, January 8th.
model: A table for ten on Friday, January 8th, lovely. What time would you like to come in?  (after 0.6 s)
code: tables: no, we have no table for more than eight
model: I am so sorry, but we do not have a table that can seat more than eight people. Would you like to adjust the number of guests for your reservation?
them: No, I can't do fewer than ten. Thanks anyway, goodbye.
model: I understand. Thank you for thinking of us, and have a wonderful day! Goodbye.  (after 1.0 s)
engine: (ends the conversation)
```
