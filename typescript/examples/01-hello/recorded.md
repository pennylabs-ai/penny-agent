# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 01 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 15 replies, and after 1.4 s for 95 in 100.

## answers two questions at once

Passed 3 of 3 times.

```text
engine: Hello, this is Penny, the AI guide of the Harbour Museum. What would you like to know?
them: Are you open on Monday? And is there somewhere to have coffee?
model: We are closed on Mondays. However, we do have a café on the top floor with a great view of the harbour! Is there anything else you would like to know?  (after 0.6 s)
them: Great, thanks. What does it cost for me and my 6-year-old?
model: Adult tickets are $12, and children under 12 are free. So it will be $12 in total for both of you. Can I help you with anything else today?  (after 1.2 s)
```

## says so if it does not know

Passed 3 of 3 times.

```text
engine: Hello, this is Penny, the AI guide of the Harbour Museum. What would you like to know?
them: Hello. Can you tell me who painted the big picture of a ship in the entrance hall, and in which year?
model: I do not know who painted that picture or what year it was painted. Is there anything else about our hours, tickets, or café I can help you with?  (after 1.4 s)
them: Are you sure you can't check who the artist was and the year it was made? It's the big ship painting right in the entrance.
model: I am sure, as I do not have information about specific paintings. I can only help with our opening hours, ticket prices, and the harbour view café.  (after 1.0 s)
them: Alright, thank you anyway. Goodbye.
model: You are very welcome! Have a wonderful day, and goodbye.  (after 1.2 s)
engine: (ends the conversation)
```
