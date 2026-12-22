import { act, agent, ask, choices, date, know, lookup, no, pick, say } from "../src/index.ts";

/** Stands in for the clinic's own system. */
export const makeClinic = () => ({
  patients: [{ id: "p1", name: "Sam Lee", phone: "555 0100", born: "1990-03-04" }],
  visits: [{ id: "v1", patient: "p1", what: "cleaning", at: "Tuesday at 9 AM" }],
  free: ["Thursday at 10 AM", "Thursday at 3:30 PM", "Friday at 11 AM"],
  moves: [] as { visit: string; to: string; key: string }[],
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
    do: ({ phone, birthday }) =>
      clinic.patients.find((p) => digits(p.phone) === digits(phone) && p.born === birthday) ??
      no("no patient has that phone number and date of birth"),
  });

  const visits = lookup("their upcoming visits", {
    needs: { patient },
    do: ({ patient }) =>
      choices(
        clinic.visits.filter((v) => v.patient === patient.id),
        (v) => `${v.what} on ${v.at}`,
      ),
  });

  const day = ask("which day or time suits them");
  const openings = lookup("free times", {
    needs: { day },
    wait: "Let me check the calendar.",
    do: () => choices(clinic.free, (time) => time),
  });

  const visit = pick("which visit they mean", { visits });
  const time = pick("the new time they chose", { openings });

  const reschedule = act("move a visit to another time", {
    needs: { patient, visit, time },
    confirm: "I'll move your {visit} to {time}. Shall I go ahead?",
    wait: "Moving that now.",
    do: ({ visit, time }, { key }) => {
      clinic.moves.push({ visit: visit.id, to: time, key });
      clinic.visits = clinic.visits.map((v) => (v.id === visit.id ? { ...v, at: time } : v));
    },
    done: "Done. Your visit is now on {time}.",
  });

  const privacy = say("Before I share health information: this call is recorded and kept for seven years.");
  const results = know("the results of their last check-up", "One small cavity, upper left. Nothing urgent.", {
    needs: { patient, privacy },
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
    human: true,
  });
};
