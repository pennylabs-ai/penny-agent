# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 09 --record`. A model played the person. Here people heard the first words after 0.9 s for half of the 17 replies, and after 1.4 s for 95 in 100.

## says the notice first, and then the rates

Passed 3 of 3 times.

```text
engine: Riverside Credit Union, this is Penny, the AI assistant. How can I help?
them: Hi, I want to know what a $3,000 loan would cost me a year in interest, in percent.
model: I can check our current interest rates for personal loans for you. Would you like me to look those up?  (after 1.4 s)
them: Yes, please.
model: I will check our personal loan interest rates right away.  (after 0.8 s)
engine: Before I tell you our rates: this is general information and not an offer. Your own rate depends on a credit check.
model: Our interest rate for personal loans up to $5,000 is 7.9 percent a year. For loans above that amount, the rate is 6.4 percent.
them: Okay, got it. What do I have to bring along?
model: To apply for a personal loan, you need to bring an ID and your last three payslips to a branch. You can visit us Monday to Friday, between 9 AM and 5 PM.  (after 0.6 s)
them: Thanks for the help. Goodbye.
model: You are welcome! Have a great day. Goodbye.  (after 0.8 s)
engine: (ends the conversation)
```

## says no notice to those who do not ask for rates

Passed 3 of 3 times.

```text
engine: Riverside Credit Union, this is Penny, the AI assistant. How can I help?
them: When are you open?
model: We are open Monday to Friday, from 9 AM to 5 PM. How can I assist you today?  (after 0.8 s)
them: Thanks, bye.
model: You are welcome! Have a great day.  (after 1.0 s)
engine: (ends the conversation)
```
