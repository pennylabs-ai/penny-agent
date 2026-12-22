# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 04 --record`. A model played the person. Here people heard the first words after 0.8 s for half of the 12 replies, and after 1.3 s for 95 in 100.

## finds an order

Passed 3 of 3 times.

```text
engine: Hi, this is Penny, the bookshop's AI assistant. What can I do for you?
them: Where's my order? The number is A-1001.
model: I can check that for you right away.  (after 1.1 s)
code: order: on its way, arrives on Thursday
model: Your order A-1001 is on its way and arrives on Thursday.
```

## helps if the number is wrong

Passed 3 of 3 times.

```text
engine: Hi, this is Penny, the bookshop's AI assistant. What can I do for you?
them: Hi, I'd like to know when my book is going to arrive. My order number is A-1020.
model: I can check that for you right away.  (after 1.3 s)
code: order: no, there is no order with that number
model: It looks like there is no order with the number A-1020. Could you double-check your order number for me?
them: Let me look again. Ah, it's A-1002.
model: Order A-1002, thanks for correcting that! Let me check where your order is now.  (after 0.6 s)
code: order: waiting for one item, arrives next week
model: Your order A-1002 is currently waiting for one item and is scheduled to arrive next week.
them: Alright, thank you for checking. Goodbye.
model: You are very welcome! Have a wonderful day, goodbye!  (after 0.8 s)
engine: (ends the conversation)
```
