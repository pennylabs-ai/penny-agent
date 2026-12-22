# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 11 --record`. A model played the person. Here people heard the first words after 1.1 s for half of the 21 replies, and after 1.2 s for 95 in 100.

## takes the deposit first, and then books

Passed 3 of 3 times.

```text
engine: Harbour Bikes, this is Penny, the AI assistant. Where are you off to?
them: Hi Penny. I'd like to rent an e-bike for Saturday, January 9th.
model: Hello! An e-bike for Saturday, January 9th, 2027 sounds wonderful! Let me get that set up for you.  (after 0.5 s)
code: bikes: city bike, $15 a day, e-bike, $35 a day
model: An e-bike for January 9th, perfect!
engine: There is a deposit of $50 for the e-bike, $35 a day. You get it back afterwards. Shall I charge the card that we have on file?
them: Yes, please charge that card.
engine: Charging your card.  (after 0.8 s)
code: deposit: D-1
engine: Thank you, I have your deposit.
engine: The e-bike, $35 a day, on Saturday, January 9, 2027. Shall I book it?
them: Yes, please book it.
code: rent: done
engine: Your bike is booked. Enjoy the ride!  (after 1.2 s)
model: Is there anything else I can help you with today?
them: That's all I need. Thank you, goodbye!
model: You are very welcome! Have a wonderful trip and enjoy your ride! Goodbye!  (after 0.9 s)
engine: (ends the conversation)
```

## books nothing without the deposit

Passed 3 of 3 times.

```text
engine: Harbour Bikes, this is Penny, the AI assistant. Where are you off to?
them: Hi Penny, I'd like to rent a city bike for Saturday, January 9th.
model: A city bike for Saturday, January 9th, sound fun! Let me note that down for you.  (after 1.1 s)
code: bikes: city bike, $15 a day, e-bike, $35 a day
engine: There is a deposit of $50 for the city bike, $15 a day. You get it back afterwards. Shall I charge the card that we have on file?
them: I don't pay deposits, on principle. Is there any way to rent it without one?
model: I am sorry, but I do not know of any way to rent a bike without a deposit.  (after 1.4 s)
engine: There is a deposit of $50 for the city bike, $15 a day. You get it back afterwards. Shall I charge the card that we have on file?
them: Then I'll have to leave it. Goodbye.
model: I understand completely. Have a wonderful day!  (after 0.9 s)
engine: (ends the conversation)
```
