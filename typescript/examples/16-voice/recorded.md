# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 16 --record`. A model played the person. Here people heard the first words after 0.8 s for half of the 18 replies, and after 1.2 s for 95 in 100.

## books an inspection

Passed 3 of 3 times.

```text
engine: Miller's Garage, this is Penny, the AI assistant. How can I help?
them: Hello, my car needs an inspection. Do you have an appointment next Monday afternoon?
engine: One moment.
model: Let me check our available times for you. May I have your licence plate number while I look for next Monday afternoon slots?  (after 1.1 s)
code: slots: Monday at 8 AM, Monday at 2 PM, Wednesday at 10 AM
model: We have an available slot next Monday at 2 PM. Could I get your licence plate number to get that booked for you?
them: The plate is KA 4711. Monday at 2 PM works, but how much will it cost?
engine: Let me see.
model: An inspection costs $90.  (after 1.2 s)
engine: An inspection on Monday at 2 PM for the car KA 4711. Say yes, or press one.
them: Yes, that sounds good. Thanks, goodbye.
code: book: done
engine: You're booked for Monday at 2 PM. See you then.  (after 0.5 s)
model: Thanks for calling Miller's Garage. Have a great day!
engine: (ends the conversation)
```

## takes a key press for a yes

Passed 3 of 3 times.

```text
engine: Miller's Garage, this is Penny, the AI assistant. How can I help?
them: I need an inspection for my car, KA 4711.
engine: One moment.
model: I can help you book an inspection. What time would suit you?  (after 1.2 s)
code: slots: Monday at 8 AM, Monday at 2 PM, Wednesday at 10 AM
model: We have openings on Monday at 8 AM, Monday at 2 PM, or Wednesday at 10 AM. Which one works for you?
them: What about Wednesday at 10?
engine: Let me see.
model: Wednesday at 10 AM, got it.  (after 1.0 s)
engine: An inspection on Wednesday at 10 AM for the car KA 4711. Say yes, or press one.
them: (presses yes)
code: book: done
engine: You're booked for Wednesday at 10 AM. See you then.  (after 0.0 s)
model: Is there anything else I can help you with today?
```
