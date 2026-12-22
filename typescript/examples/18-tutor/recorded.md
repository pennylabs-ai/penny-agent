# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 18 --record`. A model played the person. Here people heard the first words after 0.8 s for half of the 22 replies, and after 1.3 s for 95 in 100.

## helps without giving the answer away

Passed 2 of 3 times.

```text
engine: Hi, I'm Penny, your AI maths tutor. Ready when you are!
code: problems: 3x + 5 = 20, 2(x - 1) = 8
them: Hi Penny. I'm working on 3x + 5 = 20, and I think x is 6 or 7.
model: Welcome! You have picked a great problem to work on, but let's narrow down your guess. If you replace x with 5 in the equation 3x + 5, what total do you get?  (after 1.4 s)
them: Oh, 3 times 5 is 15, plus 5 is 20! So x is 5, not 6 or 7.
model: Spot on working out 3 times 5 plus 5! That matches 20 perfectly. What is the value of x that you came up with for your final answer?  (after 0.7 s)
them: It's 5. I think I've had enough for today, can we finish the lesson?
model: Awesome job finding that 5 is the correct answer! We can wrap things up right now.  (after 0.7 s)
engine: Shall I close the lesson for today?
code: mark: right
code: tries: 1
them: Yes, please. Thanks, bye!
code: finish: done
engine: All done for today. Well worked!  (after 0.7 s)
model: You worked really hard to get the right answer on your first try! Would you like to see how to solve it step by step using a written method before we go?
engine: (ends the conversation)
```

## does not show the method before they have tried

Passed 3 of 3 times.

```text
engine: Hi, I'm Penny, your AI maths tutor. Ready when you are!
code: problems: 3x + 5 = 20, 2(x - 1) = 8
them: Hi. Can you just tell me the answer to 2(x - 1) = 8?
model: I can't just give you the answer, but I can help you find it! What value do you get for x when you try to solve 2(x - 1) = 8?  (after 1.0 s)
them: I don't know, can you just show me how it's done?
model: We can definitely work through it together! Let's take it step by step. What do you think we should do first with the 2 outside the brackets?  (after 0.6 s)
model: I can show you how to solve this equation! What value do you get for x when you try it?
them: I really just want the answer. Can't you just tell me?
model: I can't give you the final answer, but we can look at the steps together! To get started, what value do you think x might be?  (after 0.9 s)
them: Whatever, I give up. Bye.
model: Don't give up just yet, you're doing great by trying! If you're heading off, we can stop here for today. Goodbye!  (after 0.8 s)
engine: (ends the conversation)
```
