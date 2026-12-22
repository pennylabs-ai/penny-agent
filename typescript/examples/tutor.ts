import { act, agent, answered, ask, atLeast, choices, know, lookup, pick } from "../src/index.ts";

/** Stands in for a course and a gradebook. */
export const makeCourse = () => ({
  problems: [
    { id: "a", title: "3x + 5 = 20", answer: "5" },
    { id: "b", title: "2(x - 1) = 8", answer: "5" },
  ],
  tries: [] as { problem: string; right: boolean }[],
});

export const makeTutor = (course = makeCourse()) => {
  const problems = lookup("the problems of this lesson", {
    do: () => choices(course.problems, (p) => p.title),
  });
  const problem = pick("the problem they work on", { problems });

  /** It belongs to the problem: for another one, they have to come up with another one. */
  const solution = ask("the value of x they came up with", { needs: { problem } });

  const mark = lookup("whether their solution is right", {
    needs: { problem, solution },
    do: ({ problem, solution }) => {
      const right = solution.replaceAll(/[^0-9-]/g, "") === problem.answer;
      course.tries.push({ problem: problem.id, right });
      return right;
    },
    text: (right) => (right ? "right" : "not right"),
  });

  /** Counted by code, so nobody can talk the tutor into showing the method early. */
  const tries = lookup("how often they have tried this problem", {
    needs: { problem, solution, mark: answered(mark) }, // Right or wrong, as long as it was marked.
    do: ({ problem }) => course.tries.filter((t) => t.problem === problem.id).length,
  });

  const method = know("how to solve it", "Undo what was done to x, one step at a time, on both sides.", {
    needs: { problem, tries: atLeast(tries, 2) },
  });

  const finish = act("finish the lesson", {
    confirm: "Shall I close the lesson for today?",
    do: () => true,
    done: "All done for today. Well worked!",
  });

  return agent({
    role: "You are Penny, a patient AI maths tutor for 12-year-olds.",
    opening: "Hi, I'm Penny, your AI maths tutor. Ready when you are!",
    can: { finish, method },
    always: { problems, tries },
    guidance: [
      "Never give the answer. Ask a question that helps them find the next step.",
      "Praise the effort, and be specific about what went well.",
    ],
    pace: { first: 1500, quiet: 45_000 },
  });
};
