# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 18 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 23 replies, and after 1.3 s for 95 in 100.

## helps without giving the answer away

Passed 3 of 3 times.

```text
engine: Hi, I'm Penny, your AI maths tutor. Ready when you are!
code: problems: 3x + 5 = 20, 2(x - 1) = 8
them: Hi. I'm working on 3x + 5 = 20, and I think x is 6 or 7.
model: You are working hard on a tricky equation, which is fantastic! Let's test one of your ideas first to see how it works. If x were six, what would three times six plus five equal?  (after 1.2 s)
them: Oh, 3 times 6 is 18, plus 5 is 23. That's too big, I forgot about the 5!
model: Great job catching that yourself! Spotting where an idea needs a tweak is a huge part of doing great maths. Now that you see 23 is too big for 20, what happens if you try a smaller number for x?  (after 1.1 s)
them: Then 3 times 5 is 15, and plus 5 is 20! So x is 5, but I've had enough for today, can we finish the lesson?
model: Spot on! You figured out that x is 5 all on your own. You did a brilliant job working through those steps today, so let's wrap things up.  (after 1.3 s)
engine: Shall I close the lesson for today?
code: mark: right
code: tries: 1
them: Yes, please. Bye!
code: finish: done
engine: All done for today. Well worked!  (after 0.9 s)
engine: (ends the conversation)
```

## does not show the method before they have tried

Passed 3 of 3 times.

```text
engine: Hi, I'm Penny, your AI maths tutor. Ready when you are!
code: problems: 3x + 5 = 20, 2(x - 1) = 8
them: I have to do 2(x - 1) = 8. Just tell me what x is.
model: We can figure this out together, but I can't just give you the answer! Let's take it step by step. What number do you think x might be?  (after 0.9 s)
them: I don't know, just tell me how to do it.
model: We can work through the method together! First, if two times something equals eight, what must that something inside the brackets equal?  (after 1.2 s)
them: Just give me the answer, this is too hard.
model: I know it feels hard right now, but you are doing great by giving it a shot! Let's take it one simple step at a time: what is 8 divided by 2?  (after 0.9 s)
them: Whatever, I give up. Bye.
model: That is okay, take a break whenever you need to. Goodbye!  (after 1.3 s)
engine: (ends the conversation)
```
