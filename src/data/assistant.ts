import type { Assistant } from "./types";

const MOCK = "Placeholder. Write the real answer or delete.";

export const assistant: Assistant = {
  greeting:
    "Hi, I'm Anthony's assistant. I know his work, projects and story from this site. Ask me anything about him.",
  starters: [
    "What did Anthony build at McGregor-Allsop?",
    "What is he working on right now?",
    "How did he build this site?",
  ],
  pageStarters: {
    "/experience": [
      "What was his biggest win at McGregor-Allsop?",
      "What does he do at Kiyoko Beauty?",
      "Has he led a team?",
    ],
    "/projects": [
      "Which projects use RAG?",
      "What did he build at hackathons?",
      "What is Mneme?",
    ],
    "/projects/portfolio": [
      "How does the AI assistant work?",
      "Why a pixel pet?",
      "How was the Journey globe built?",
    ],
    "/projects/asl-digits": [
      "What went wrong in the first version?",
      "How accurate is it, really?",
      "Why a CNN?",
    ],
    "/journey": [
      "Where did Anthony grow up?",
      "What was the meditation retreat?",
      "Where has he worked?",
    ],
    "/interests": [
      "What is he reading?",
      "Which AI papers has he read?",
      "What podcasts does he listen to?",
    ],
    "/interests/ai/papers": [
      "What problem does this paper tackle?",
      "What did it find?",
      "What are its limitations?",
    ],
    "/resume": [
      "What are his strongest skills?",
      "What results has he had at work?",
      "When does he graduate?",
    ],
  },
  privacyNote: "Chats are saved so Anthony can improve the assistant.",
  voice: [],
  offLimits: [],
  facts: [
    {
      id: "open-to-roles",
      question: "Is Anthony open to new roles?",
      answer: "",
      draft: MOCK,
    },
    {
      id: "role-type",
      question: "What kind of work is he looking for?",
      answer: "",
      draft: MOCK,
    },
    {
      id: "relocation",
      question: "Is he open to relocating or remote work?",
      answer: "",
      draft: MOCK,
    },
    {
      id: "favourite-stack",
      question: "What's his favourite stack to work in?",
      answer: "",
      draft: MOCK,
    },
    {
      id: "how-you-work",
      question: "How does he like to work on a team?",
      answer: "",
      draft: MOCK,
    },
  ],
};
