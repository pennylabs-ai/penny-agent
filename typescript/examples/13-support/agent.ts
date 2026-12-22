/*
 * 13 · A receptionist
 *
 * A whole agent, made of what you have seen so far: who it is, what is private, choices that belong to a person, exact words
 * before health information. If that is not enough, a person can take over.
 *
 * New: human
 */

import { act, agent, ask, choices, date, lookup, no, pick, say } from "../../src/index.ts";

/** Stands in for the clinic's own system. */
export const makeClinic = () => ({
  patients: [{ id: "p1", name: "Sam Lee", phone: "555 0100", born: "1990-03-04" }],
  checkUps: [{ patient: "p1", result: "One small cavity, upper left. Nothing urgent." }],
  visits: [{ id: "v1", patient: "p1", what: "cleaning", at: "Tuesday at 9 AM" }],
  free: ["Thursday at 10 AM", "Thursday at 3:30 PM", "Friday at 11 AM"],
  moves: [] as { visit: string; to: string; key: string }[],
  async patient(phone: string, born: string) {
    return this.patients.find((p) => digits(p.phone) === digits(phone) && p.born === born);
  },
  async visitsOf(patient: string) {
    return this.visits.filter((v) => v.patient === patient);
  },
  async lastCheckUp(patient: string) {
    return this.checkUps.find((c) => c.patient === patient)?.result;
  },
  async freeTimes() {
    return this.free;
  },
  async move(visit: string, to: string, key: string) {
    this.moves.push({ visit, to, key });
    this.visits = this.visits.map((v) => (v.id === visit ? { ...v, at: to } : v));
  },
});

const digits = (phone: string) => phone.replaceAll(/\D/g, "");

export const makeReceptionist = (clinic = makeClinic()) => {
  const phone = ask("the phone number we have on file");
  /** After half an hour they have to identify themselves again. */
  const birthday = ask("their date of birth", { as: date, lasts: 30 * 60_000 });

  const patient = lookup("their patient record", {
    needs: { phone, birthday },
    secret: true,
    tries: 3, // Nobody gets to guess their way in.
    wait: "Let me find your record.",
    do: async ({ phone, birthday }) =>
      (await clinic.patient(phone, birthday)) ?? no("no patient has that phone number and date of birth"),
  });

  const visits = lookup("their upcoming visits", {
    needs: { patient },
    do: async ({ patient }) => choices(await clinic.visitsOf(patient.id), (v) => `${v.what} on ${v.at}`),
  });

  const day = ask("which day or time suits them");
  const openings = lookup("free times", {
    needs: { day },
    wait: "Let me check the calendar.",
    do: async () => choices(await clinic.freeTimes(), (time) => time),
  });

  const visit = pick("which visit they mean", { visits });
  const time = pick("the new time they chose", { openings });

  const reschedule = act("move a visit to another time", {
    needs: { patient, visit, time },
    confirm: "I'll move your {visit} to {time}. Shall I go ahead?",
    wait: "Moving that now.",
    do: async ({ visit, time }, { key }) => {
      await clinic.move(visit.id, time, key);
    },
    done: "Done. Your visit is now on {time}.",
  });

  const privacy = say("Before I share health information: this call is recorded and kept for seven years.");
  // A lookup, and not a `know`, because that is the same text for everybody.
  const results = lookup("the results of their last check-up", {
    needs: { patient, privacy },
    do: async ({ patient }) => (await clinic.lastCheckUp(patient.id)) ?? no("there is no check-up on file"),
  });

  return agent({
    role: "You are Penny, the AI receptionist at Elm Dental. You are warm and brief. You never give medical advice.",
    opening: "Hi, this is Penny, the AI assistant at Elm Dental. How can I help?",
    can: { reschedule, results },
    knows: {
      hours: "Open Monday to Friday, 8 AM to 5 PM. Closed on public holidays.",
      insurance: "We take Delta, Cigna and Aetna.",
      parking: "Free parking behind the building.",
    },
    // The model may hand over to a person. Your output then needs a `handoff`, which connects them.
    human: true,
  });
};

export default makeReceptionist;
