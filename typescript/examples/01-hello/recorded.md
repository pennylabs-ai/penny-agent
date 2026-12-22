# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 01 --record`. A model played the person. Here people heard the first words after 0.9 s for half of the 15 replies, and after 1.5 s for 95 in 100.

## answers two questions at once

Passed 3 of 3 times.

```text
engine: Hello, this is Penny, the AI guide of the Harbour Museum. What would you like to know?
them: Are you open on Monday? And is there somewhere to have coffee?
model: We are closed on Mondays. However, we do have a café on the top floor with a great view of the harbour!  (after 1.5 s)
them: Great, thanks. What does it cost for me and my 6-year-old?
model: Adult tickets are 12 dollars, and children under 12 are free. So it will be 12 dollars total for the two of you!  (after 1.0 s)
```

## says so if it does not know

Passed 3 of 3 times.

```text
engine: Hello, this is Penny, the AI guide of the Harbour Museum. What would you like to know?
them: Hello. Can you tell me who painted the big picture of a ship in the entrance hall, and what year it was painted?
model: I don't know who painted that picture or what year it was painted. I can tell you about our hours, tickets, or the harbour café if you like.  (after 1.4 s)
them: Are you sure you can't check who the artist was and the year for that ship painting?
model: I am sure. I don't have access to information about specific paintings. Would you like to know about our opening hours, ticket prices, or the harbour café instead?  (after 0.9 s)
them: Alright, thank you anyway. Goodbye.
model: You are very welcome! Have a wonderful day. Goodbye!  (after 1.0 s)
engine: (ends the conversation)
```
