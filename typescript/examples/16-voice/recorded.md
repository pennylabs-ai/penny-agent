# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 16 --voice --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 18 replies, and after 1.5 s for 95 in 100.

## books an inspection

Passed 3 of 3 times.

```text
engine: Miller's Garage, this is Penny, the AI assistant. How can I help?
them: Hello, my car needs an inspection. Do you have any openings on Monday afternoon?
engine: One moment.
model: I can help you check for openings and book that inspection. What is your car's licence plate?  (after 1.0 s)
code: slots: Monday at 8 AM, Monday at 2 PM, Wednesday at 10 AM
model: We have an opening on Monday at 2 PM. What is your car's licence plate?
them: The licence plate is KA 4711. Also, how much will the inspection cost?
engine: Let me see.
model: Got it, plate KA 4711. An inspection costs $90 and takes an hour.  (after 1.0 s)
engine: An inspection on Monday at 2 PM for the car KA 4711. Say yes, or press one.
them: Yes, that works for me. Thank you!
engine: Just a second.
code: book: done
engine: You're booked for Monday at 2 PM. See you then.  (after 0.9 s)
model: Is there anything else I can help you with today?
```

## takes a key press for a yes

Passed 3 of 3 times.

```text
engine: Miller's Garage, this is Penny, the AI assistant. How can I help?
them: I need an inspection for my car, KA 4711.
model: I can help you with an inspection for KA 4711. Would you like to check available time slots?  (after 0.8 s)
code: slots: Monday at 8 AM, Monday at 2 PM, Wednesday at 10 AM
model: We have times open on Monday at 8 AM, Monday at 2 PM, and Wednesday at 10 AM. Which one works for you?
them: What about Wednesday at 10?
engine: One moment.
model: Wednesday at 10 AM, got it.  (after 1.1 s)
engine: An inspection on Wednesday at 10 AM for the car KA 4711. Say yes, or press one.
them: (presses yes)
code: book: done
engine: You're booked for Wednesday at 10 AM. See you then.  (after 0.0 s)
model: Is there anything else I can help you with today?
```
