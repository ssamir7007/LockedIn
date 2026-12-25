import type { ExplorationInput, ExplorationResponse } from "../src/lib/exploration";
export const softwareId = "00000000-0000-4000-8000-000000000010";
export const courseId = "00000000-0000-4000-8000-000000000002";
export const exploreInput: ExplorationInput = { field: "swe", market: "us", location: "Chicago", question: "What does this career involve and what are salaries like?", history: [] };
export const explorationResponse: ExplorationResponse = {
  answer: { summary: "Software engineers build and maintain software with a team.", sections: [{ heading: "Daily work", body: "Expect a mix of implementation, testing, code review, and discussion." }], next_steps: ["Build a small project and document one design choice."], resource_ids: [courseId], salary: { context: "National figures cover many experience levels and do not estimate a first offer.", resource_ids: [softwareId] }, follow_ups: ["How can I practice code review?"] },
  resources: [
    { id: courseId, title: "CS50x", url: "https://cs50.harvard.edu/x/", type: "course", field: "undecided", difficulty: "beginner", cost: "free" },
    { id: softwareId, title: "BLS: Software Developer Careers", url: "https://www.bls.gov/ooh/computer-and-information-technology/software-developers.htm", type: "article", field: "swe", difficulty: "beginner", cost: "free" },
  ],
};
