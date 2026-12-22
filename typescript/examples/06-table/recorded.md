# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 06 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 30 replies, and after 1.2 s for 95 in 100.

## books a table and answers a question on the way

Passed 3 of 3 times.

```text
engine: Trattoria Verde, this is Penny, the AI host. How can I help?
them: Hi, I'd like to book a table for four on Friday, January 8th, for a late dinner.
model: Welcome to Trattoria Verde! I can help you with that table for four on Friday, January 8th. What time would you prefer for your dinner?  (after 1.1 s)
code: tables: 6 PM, 8:30 PM
model: What time between 6 PM and 8:30 PM would you like?
them: 8:30 PM would be great. Also, do you have vegan options?
model: We have wonderful vegan and gluten-free options on our menu every day. I have noted 8:30 PM for your party of four on Friday, January 8th.  (after 1.3 s)
engine: A table for 4 on Friday, January 8, 2027 at 8:30 PM. Shall I book it?
them: Yes, please book it.
code: book: done
engine: It's booked. See you then!  (after 0.6 s)
model: We look forward to hosting your party of four on Friday, January 8th at 8:30 PM. Please let me know if you need anything else!
them: Thanks, goodbye!
model: Thank you for choosing Trattoria Verde! Have a wonderful day, and we look forward to seeing you. Goodbye!  (after 1.2 s)
engine: (ends the conversation)
```

## takes a change of the day after it has asked for the yes

Passed 3 of 3 times.

```text
engine: Trattoria Verde, this is Penny, the AI host. How can I help?
them: Hi, I'd like to book a table for two on Friday, January 8th at 6 PM.
model: Welcome to Trattoria Verde! Table for two on Friday, January 8th at 6 PM, got it.  (after 1.1 s)
code: tables: 6 PM, 8:30 PM
engine: A table for 2 on Friday, January 8, 2027 at 6 PM. Shall I book it?
them: Actually, I just realized I can't do Friday. Can we make it Saturday, January 9th instead, at the same time?
model: Saturday, January 9th instead, no problem.  (after 1.0 s)
code: tables: 6 PM, 8:30 PM
engine: A table for 2 on Saturday, January 9, 2027 at 6 PM. Shall I book it?
them: Yes, please book it.
code: book: done
engine: It's booked. See you then!  (after 0.9 s)
them: Thanks, goodbye.
model: Goodbye! Have a wonderful day.  (after 0.7 s)
engine: (ends the conversation)
```

## has no table for ten

Passed 3 of 3 times.

```text
engine: Trattoria Verde, this is Penny, the AI host. How can I help?
them: Hi, I'd like to book a table for ten people on Friday, January 8th.
model: I would love to help you book a table for ten people on Friday, January 8th. What time would you like to come in?  (after 1.1 s)
code: tables: no, we have no table for more than eight
model: We do not have a table big enough for ten people. Would you like to check for a smaller group instead?
them: No, I can't do a smaller group. Thank you anyway, goodbye.
model: I understand. Thank you for considering us, and have a wonderful day! Goodbye!  (after 1.0 s)
engine: (ends the conversation)
```
