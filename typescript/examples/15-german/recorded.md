# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 15 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 15 replies, and after 1.1 s for 95 in 100.

## takes a reservation in German

Passed 3 of 3 times.

```text
engine: Gasthaus Zur Linde, hier ist Penny, die KI-Assistentin. Was kann ich für Sie tun?
them: Guten Tag, hier ist Seidel. Ich möchte gern für Freitag, den 8. Januar, einen Tisch für vier Personen reservieren.
model: Guten Tag, Herr Seidel. Ich habe Ihre Reservierung für vier Personen am 8. Januar 2027 aufgenommem.  (after 1.1 s)
engine: Am Freitag, 8. Januar 2027, Personen: 4, auf den Namen Seidel. Ist das richtig?
them: Ja, das stimmt so. Was können Sie uns denn bei Ihnen zu essen empfehlen?
code: reservieren: done
engine: Ihr Tisch ist reserviert. Wir freuen uns auf Sie!  (after 0.4 s)
model: Ich empfehle Ihnen unseren leckeren Zwiebelkuchen. Die Küche bietet badische Speisen von 17 bis 22 Uhr an. Kann ich sonst noch etwas für Sie tun?
them: Das klingt wunderbar, vielen Dank. Dann bis zum 8. Januar, auf Wiederhören!
model: Sehr gerne, Herr Seidel. Wir freuen uns auf Ihren Besuch am 8. Januar. Auf Wiederhören und einen schönen Tag noch!  (after 1.0 s)
engine: (ends the conversation)
```

## answers guests in their own language

Passed 3 of 3 times.

```text
engine: Gasthaus Zur Linde, hier ist Penny, die KI-Assistentin. Was kann ich für Sie tun?
them: Hello, do you speak English? I'd like to know if your kitchen is open on Tuesdays.
model: Hello! Yes, I speak English. Our kitchen is closed on Mondays and Tuesdays, so it will not be open today.  (after 1.1 s)
them: Alright, thank you for the information. Goodbye!
model: You are very welcome! Have a wonderful day, goodbye!  (after 0.7 s)
engine: (ends the conversation)
```
