# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 03 --record`. A model played the person. Here people heard the first words after 0.9 s for half of the 21 replies, and after 1.2 s for 95 in 100.

## understands everything in one sentence

Passed 3 of 3 times.

```text
engine: Swift Couriers, this is Penny, the AI assistant. What can I do for you?
them: I've got three parcels, the biggest one is medium, about four and a half kilos all together. Can you collect them on January 14? Nothing breakable.
model: I can arrange a courier collection for your three medium-sized parcels on January 14.  (after 0.6 s)
engine: Number of parcels: 3. The largest is medium, and together they weigh 4.5 kg. Fragile: no. A courier comes on Thursday, January 14, 2027. Is that right?
them: Yes, please.
code: collect: done
engine: The courier is booked for Thursday, January 14, 2027.  (after 1.5 s)
model: Is there anything else I can help you with today?
```

## asks for what is missing

Passed 3 of 3 times.

```text
engine: Swift Couriers, this is Penny, the AI assistant. What can I do for you?
them: Hello, I would like to arrange a collection for two parcels.
model: I can help with that. What day would you like us to collect the parcels?  (after 0.6 s)
them: On January 15, 2027.
model: January 15, 2027, noted. What is the size of the largest parcel, and how much do they weigh together?  (after 0.5 s)
them: They are small parcels, and they weigh 3 kilos together.
model: Small parcels weighing 3 kilograms together, got it. Are any of the items inside fragile?  (after 0.6 s)
them: Yes, there are glasses in them.
model: Fragile items, got it.  (after 0.9 s)
engine: Number of parcels: 2. The largest is small, and together they weigh 3 kg. Fragile: yes. A courier comes on Friday, January 15, 2027. Is that right?
them: Yes, that is right. Thank you, goodbye.
code: collect: done
engine: The courier is booked for Friday, January 15, 2027.  (after 0.8 s)
model: Have a wonderful day! Goodbye!
engine: (ends the conversation)
```
