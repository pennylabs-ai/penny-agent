# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 04 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 12 replies, and after 1.1 s for 95 in 100.

## finds an order

Passed 3 of 3 times.

```text
engine: Hi, this is Penny, the bookshop's AI assistant. What can I do for you?
them: Where's my order? The number is A-1001.
model: I can check your order for you.  (after 1.1 s)
code: order: on its way, arrives on Thursday
model: Your order A-1001 is on its way and is set to arrive on Thursday.
```

## helps if the number is wrong

Passed 3 of 3 times.

```text
engine: Hi, this is Penny, the bookshop's AI assistant. What can I do for you?
them: Hi, I want to know when my book arrives. My order number is A-1020.
model: I can check on your order right away.  (after 0.7 s)
code: order: no, there is no order with that number
model: We couldn't find an order with that number. Could you please check your order number?
them: Oh, let me check again. It's actually A-1002.
model: Thanks for correcting that to A-1002. Let me look that up for you.  (after 0.7 s)
code: order: waiting for one item, arrives next week
model: Your order A-1002 is waiting for one item and is scheduled to arrive next week. Is there anything else I can help you with?
them: Alright, thanks for your help. Goodbye.
model: You are very welcome! Have a wonderful day. Goodbye!  (after 1.1 s)
engine: (ends the conversation)
```
