/*
 * 15 · Another language, another pace
 *
 * The model answers people in their own language anyway. The lines that are said word for word are yours, so write those in
 * the language of your callers.
 *
 * New: dateIn, fillers, pace
 */

import { act, agent, ask, dateIn, number } from "../../src/index.ts";

/** Stands in for the reservations of the inn. */
export const buch = {
  tische: [] as { name: string; tag: string; personen: number }[],
  async reservieren(name: string, tag: string, personen: number) {
    this.tische.push({ name, tag, personen });
  },
};

const name = ask("der Name für die Reservierung");
const tag = ask("der Tag", { as: dateIn("de-DE") }); // Zu hören ist "Freitag, 8. Januar 2027".
const personen = ask("wie viele Personen kommen", { as: number });

const reservieren = act("einen Tisch für den Abend reservieren", {
  needs: { name, tag, personen },
  confirm: "Am {tag}, Personen: {personen}, auf den Namen {name}. Ist das richtig?",
  do: async ({ name, tag, personen }) => {
    await buch.reservieren(name, tag, personen);
  },
  done: "Ihr Tisch ist reserviert. Wir freuen uns auf Sie!",
});

export default agent({
  role: "Du bist Penny, die KI-Assistentin im Gasthaus Zur Linde. Du bist herzlich und siezt die Gäste. Du sprichst Deutsch, und wer eine andere Sprache spricht, bekommt die Antwort in seiner.",
  opening: "Gasthaus Zur Linde, hier ist Penny, die KI-Assistentin. Was kann ich für Sie tun?",
  can: { reservieren },
  knows: {
    küche: "Badische Küche, warme Speisen von 17 bis 22 Uhr. Montag und Dienstag Ruhetag.",
    allergien: "Zu Allergien berät der Koch am Tisch.",
  },
  guidance: ["Frag nach einem Anlass, wenn mehr als sechs Personen kommen.", "Empfiehl den Zwiebelkuchen, wenn jemand nach dem Essen fragt."],
  // Said if the model needs longer than `pace.first`, in milliseconds. Keep them true, whatever happens next.
  fillers: ["Einen Moment, bitte.", "Ich schaue kurz nach."],
  pace: { first: 1500 },
  fallback: "Entschuldigung, das habe ich nicht verstanden. Können Sie das bitte wiederholen?",
});
