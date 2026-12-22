# Recorded with gemini-3.6-flash

Real conversations, word for word: `npm run evals -- 15 --record`. A model played the person. Here people heard the first words after 1.0 s for half of the 15 replies, and after 1.4 s for 95 in 100.

## takes a reservation in German

Passed 3 of 3 times.

```text
engine: Gasthaus Zur Linde, hier ist Penny, die KI-Assistentin. Was kann ich für Sie tun?
them: Guten Tag, hier ist Seidel. Ich möchte gern für Freitag, den 8. Januar, einen Tisch für vier Personen reservieren.
model: Guten Tag, Herr Seidel. Ich note... Sehr gerne, einen Tisch für vier Personen am Freitag, den 8. Januar. Ich habe die Daten aufgenommen.  (after 1.4 s)
engine: Am Freitag, 8. Januar 2027, Personen: 4, auf den Namen Seidel. Ist das richtig?
them: Ja, das stimmt genau. Was sollte man denn bei Ihnen unbedingt essen?
code: reservieren: done
engine: Ihr Tisch ist reserviert. Wir freuen uns auf Sie!  (after 1.0 s)
model: Da kann ich Ihnen unseren Zwiebelkuchen wärmstens empfehlen! Haben Sie sonst noch einen Wunsch oder eine Frage?
them: Klingt gut, vielen Dank. Dann bis zum Januar, auf Wiederhören!
model: Sehr gerne, Herr Seidel. Auf Wiederhören und bis zum Januar!  (after 1.0 s)
engine: (ends the conversation)
```

## answers guests in their own language

Passed 3 of 3 times.

```text
engine: Gasthaus Zur Linde, hier ist Penny, die KI-Assistentin. Was kann ich für Sie tun?
them: Hello, do you speak English? I'd like to know if your kitchen is open on Tuesdays.
model: Hello! Yes, I speak English. Our kitchen is closed on Mondays and Tuesdays, so it is not open today. May I help you with anything else?  (after 0.8 s)
them: Alright, thank you for the information. Goodbye.
model: You are very welcome. Have a wonderful day, goodbye!  (after 0.9 s)
engine: (ends the conversation)
```
