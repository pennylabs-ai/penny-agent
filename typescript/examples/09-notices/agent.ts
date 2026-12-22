/*
 * 09 · What has to be said, and what may not be said yet
 *
 * Some words must be heard in full before others may follow. Here nobody hears an interest rate before the notice.
 *
 * New: say, know with needs
 */

import { agent, know, say } from "../../src/index.ts";

// Said word for word. It counts when all of it was heard: if they talk over it, it is said again.
const notice = say("Before I tell you our rates: this is general information and not an offer. Your own rate depends on a credit check.");

// Reference text that is locked until its needs are met. Before that the model does not have it, so it cannot let it slip.
const rates = know("the interest rates for personal loans", "7.9 percent a year up to $5,000, and 6.4 percent above that.", {
  needs: { notice },
});

export default agent({
  role: "You are Penny, the AI assistant of Riverside Credit Union. You are friendly and exact. You never tell people what they should do with their money.",
  opening: "Riverside Credit Union, this is Penny, the AI assistant. How can I help?",
  can: { rates },
  knows: {
    hours: "Monday to Friday, 9 AM to 5 PM.",
    applying: "In person at a branch, with an ID and the last three payslips.",
  },
});
