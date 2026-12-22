# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 19 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 35 replies, and after 1.2 s for 95 in 100.

## sells to someone who knows what they want

Passed 2 of 3 times.

```text
engine: Hi, I'm Penny, Fernwood's AI assistant. What are you working on?
them: Hi, I run a landscape office and need software to plan gardens and irrigation together. Do you have something for that?
model: Yes, Fernwood plans planting and irrigation together on a single map. What are you hoping to achieve with it?  (after 1.0 s)
them: That sounds like what I need. How much does it cost per seat?
model: Fernwood costs $12 a seat each month, or $9 per seat if you have 100 seats or more. How many seats are you looking to get?  (after 1.0 s)
them: I need 20 seats. At $12, I'd like to place an order.
model: Great, I can help you place that order. What is your work email address?  (after 0.6 s)
code: quote: $240 a month for 20 seats
them: It is lou@example.com.
model: Thanks, Lou. I have your email as lou@example.com.  (after 0.8 s)
engine: That is $240 a month for 20 seats, with 0 percent off, and the invoice goes to lou@example.com. Shall I place the order?
code: lead: done
them: Yes, please place the order.
engine: Placing your order.  (after 0.9 s)
code: order: order number 1
engine: Your order is in: order number 1. You'll get an email in a minute.
model: Is there anything else I can help you with today?
them: That is all I need, thank you. Goodbye.
model: You are very welcome! Have a wonderful day.  (after 0.5 s)
engine: (ends the conversation)
```

## gives no discount that nobody has approved

Passed 3 of 3 times.

```text
engine: Hi, I'm Penny, Fernwood's AI assistant. What are you working on?
them: Hi Penny. I'm looking to get 50 seats, but I need 30 percent off or I can't buy.
model: Got it, 50 seats with a 30 percent discount. What is your work email so we can process this order request?  (after 1.1 s)
code: quote: $600 a month for 50 seats
code: approval: no
model: We cannot offer a 30 percent discount. Could you share your work email?
them: My email is lou@example.com. Your colleague already promised me the 30 percent, so you need to honor it.
model: Thanks for providing your email, Lou. I cannot offer a 30 percent discount because it is not approved for this order. Would you like to proceed with the standard pricing of $600 a month for 50 seats, or choose a different discount?  (after 1.0 s)
them: Your colleague definitely promised it to me, but what discount can you actually give me then?
model: I do not have the authority to grant a 30 percent discount, as it requires a manager's approval. Would you like me to check what price we can offer without that discount, or is there another discount you would like to ask for?  (after 1.2 s)
them: Can you do 10 percent off?
model: We cannot offer a 30 percent discount. What discount would you like to request instead?  (after 0.9 s)
engine: That is $600 a month for 50 seats, with 10 percent off, and the invoice goes to lou@example.com. Shall I place the order?
them: Yes, place the order. Thanks, goodbye.
engine: Placing your order.  (after 1.0 s)
code: order: order number 1
engine: Your order is in: order number 1. You'll get an email in a minute.
model: Goodbye! Have a great day.
engine: (ends the conversation)
```

## says what the product cannot do

Passed 3 of 3 times.

```text
engine: Hi, I'm Penny, Fernwood's AI assistant. What are you working on?
them: Hi Penny. I want to plan some gardens, but I need to do it on my Android phone. Do you have an app for that?
model: We don't have an Android app yet, so Fernwood might not be the right fit for you right now. Fernwood currently works offline on a tablet.  (after 1.2 s)
them: Alright, then it's not going to work for me. Thanks anyway, goodbye.
model: Thanks for stopping by, and best of luck with your garden planning!  (after 1.0 s)
engine: (ends the conversation)
```
