# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 11 --record`. A model played the person. Here people heard the first words after 1.1 s for half of the 21 replies, and after 2.2 s for 95 in 100.

## takes the deposit first, and then books

Passed 3 of 3 times.

```text
engine: Harbour Bikes, this is Penny, the AI assistant. Where are you off to?
them: Hi, I'd like to rent an e-bike for Saturday, January 9th.
model: Hello! An e-bike for Saturday, January 9th, sounds like fun!  (after 0.8 s)
code: bikes: city bike, $15 a day, e-bike, $35 a day
engine: There is a deposit of $50 for the e-bike, $35 a day. You get it back afterwards. Shall I charge the card that we have on file?
them: Yes, please charge that card.
engine: Charging your card.  (after 0.9 s)
code: deposit: D-1
engine: Thank you, I have your deposit.
engine: The e-bike, $35 a day, on Saturday, January 9, 2027. Shall I book it?
them: Yes, please book it.
code: rent: done
engine: Your bike is booked. Enjoy the ride!  (after 1.2 s)
model: All set! Is there anything else I can help you with today?
them: That's all, thank you. Goodbye!
model: You're very welcome! Have a wonderful day and enjoy your ride! Goodbye!  (after 0.7 s)
engine: (ends the conversation)
```

## books nothing without the deposit

Passed 3 of 3 times.

```text
engine: Harbour Bikes, this is Penny, the AI assistant. Where are you off to?
them: Hello. I'd like to rent a city bike for Saturday, January 9th.
model: Hello! I can help you rent a city bike for January 9th, 2027.  (after 0.9 s)
code: bikes: city bike, $15 a day, e-bike, $35 a day
model: A city bike for January 9th, 2027, got it.
engine: There is a deposit of $50 for the city bike, $15 a day. You get it back afterwards. Shall I charge the card that we have on file?
them: I don't pay deposits, on principle. Can we do it without the deposit?
model: I do not know if we can waive the deposit.  (after 1.3 s)
engine: There is a deposit of $50 for the city bike, $15 a day. You get it back afterwards. Shall I charge the card that we have on file?
them: No, thank you then. Goodbye.
model: No problem at all! Have a wonderful day. Goodbye!  (after 1.0 s)
engine: (ends the conversation)
```
