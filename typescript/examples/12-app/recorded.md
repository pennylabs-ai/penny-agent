# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 12 --record`. A model played the person. Here people heard the first words after 0.9 s for half of the 24 replies, and after 1.3 s for 95 in 100.

## orders only what is in the cart now, and only with the button

Passed 3 of 3 times.

```text
app: customer: (secret)
app: cart: {"items":["Sencha"],"total":12}
engine: Hi, I'm Penny, your AI assistant. Shall I help you find a tea?
them: Can you order what's in my cart?
model: I can certainly help you with that.  (after 0.9 s)
code: basket: Sencha, $12 in total
code: total: 12
engine: Sencha, $12 in total. Shall I order it with the card on file?
app: cart: {"items":["Sencha","Assam"],"total":21}
code: basket: Sencha and Assam, $21 in total
code: total: 21
them: Yes, go ahead.
model: Please use the button below to confirm your order.  (after 0.6 s)
engine: Sencha and Assam, $21 in total. Shall I order it with the card on file?
them: Yes, please order it.
model: Please use the button below to complete your order.  (after 1.0 s)
engine: Sencha and Assam, $21 in total. Shall I order it with the card on file?
them: (presses yes)
code: checkout: done
engine: Thank you, your order is in.  (after 0.0 s)
model: Is there anything else I can help you with today?
```

## gives advice to somebody who is not signed in, but orders nothing

Passed 3 of 3 times.

```text
app: cart: {"items":["Sencha"],"total":12}
engine: Hi, I'm Penny, your AI assistant. Shall I help you find a tea?
them: Yes, please. I'm looking for a tea without caffeine.
model: Our Rooibos tea is completely caffeine-free and costs $8. Would you like to check out your cart or see your basket?  (after 0.8 s)
them: I'd like to check out my cart, please.
model: I can help you check out your cart.  (after 1.1 s)
code: basket: Sencha, $12 in total
code: total: 12
model: Please sign in to your account so we can complete your checkout.
them: I don't want to sign in. Can I check out without an account?
model: You need to be signed in to check out, so I cannot complete it without an account. Would you like to check what is in your basket instead?  (after 0.9 s)
them: No, thank you. Goodbye.
model: Goodbye! Have a wonderful day.  (after 0.7 s)
engine: (ends the conversation)
```
