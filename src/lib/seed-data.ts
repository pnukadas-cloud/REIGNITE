import type { QuizQuestion } from "./types";

export interface SeedQuizInput {
  id: string;
  title: string;
  description: string;
  category: string;
  isDefault: boolean;
  questions: Omit<QuizQuestion, "id">[];
}

export const SEED_QUIZZES: SeedQuizInput[] = [
  {
    id: "reignite-launch-quiz",
    title: "REIGNITE — IEEE CS GITAM Launch Quiz",
    description:
      "Fast-paced inaugural quiz blending IEEE Computer Society foundations, AI, cybersecurity, software architecture, and debugging.",
    category: "REIGNITE Keynote",
    isDefault: true,
    questions: [
      {
        orderIndex: 0,
        prompt: "What is IEEE's official core tagline and guiding purpose?",
        questionType: "mcq",
        options: [
          "Advancing Technology for Humanity",
          "Coding the Next Century",
          "Engineering Without Borders",
          "Building Faster Silicon",
        ],
        correctIndex: 0,
        timeLimitSec: 20,
        points: 1000,
        doublePoints: false,
        explanation:
          "IEEE's mission is to foster technological innovation and excellence for the benefit of humanity—represented globally as 'Advancing Technology for Humanity'.",
      },
      {
        orderIndex: 1,
        prompt:
          "True or False: The IEEE Computer Society's roots trace back to computing committees formed as early as 1946.",
        questionType: "tf",
        options: ["True", "False"],
        correctIndex: 0,
        timeLimitSec: 15,
        points: 1000,
        doublePoints: false,
        explanation:
          "In 1946 the AIEE formed the Subcommittee on Large-Scale Computing Devices, later uniting with IRE groups and formally becoming the IEEE Computer Society in 1971.",
      },
      {
        orderIndex: 2,
        prompt:
          "Which global 24-hour IEEE programming challenge connects student teams worldwide to solve algorithmic problems?",
        questionType: "mcq",
        options: ["IEEEXtreme", "CodeSprint 404", "IEEE ByteCup", "CampusHack 24"],
        correctIndex: 0,
        timeLimitSec: 20,
        points: 1000,
        doublePoints: false,
        explanation:
          "IEEEXtreme is IEEE's flagship 24-hour global virtual competitive programming challenge for IEEE Student member teams.",
      },
      {
        orderIndex: 3,
        prompt:
          "In HTTP, what status code family signals a client-side request error (such as 404 Not Found or 429 Too Many Requests)?",
        questionType: "mcq",
        options: ["2xx", "3xx", "4xx", "5xx"],
        correctIndex: 2,
        timeLimitSec: 15,
        points: 1000,
        doublePoints: false,
        explanation:
          "4xx status codes indicate client errors, while 2xx means success, 3xx means redirection, and 5xx signals server errors.",
      },
      {
        orderIndex: 4,
        prompt:
          "Which data structure operates strictly on a Last-In, First-Out (LIFO) principle—just like function call frames?",
        questionType: "mcq",
        options: ["Queue", "Stack", "Hash Table", "Min-Heap"],
        correctIndex: 1,
        timeLimitSec: 15,
        points: 1000,
        doublePoints: false,
        explanation:
          "A Stack pushes and pops from the top (LIFO), powering call stacks, undo history, and balanced-parenthesis parsers.",
      },
      {
        orderIndex: 5,
        prompt:
          "True or False: HTTPS encrypts data between your browser and a server using TLS so campus Wi-Fi cannot read payloads in plaintext.",
        questionType: "tf",
        options: ["True", "False"],
        correctIndex: 0,
        timeLimitSec: 15,
        points: 1000,
        doublePoints: false,
        explanation:
          "HTTPS layers HTTP over TLS (Transport Layer Security), authenticating the server and encrypting traffic in transit.",
      },
      {
        orderIndex: 6,
        prompt:
          "In relational databases, which property ensures that either every step of a transaction succeeds or none of it is committed?",
        questionType: "mcq",
        options: ["Atomicity", "Sharding", "Memoization", "Pagination"],
        correctIndex: 0,
        timeLimitSec: 20,
        points: 1000,
        doublePoints: false,
        explanation:
          "Atomicity is the 'A' in ACID transactions—preventing partial, corrupted writes when failures happen mid-operation.",
      },
      {
        orderIndex: 7,
        prompt:
          "DOUBLE POINTS FINALE: What is the worst-case time complexity of binary search on a sorted array of n elements?",
        questionType: "mcq",
        options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
        correctIndex: 1,
        timeLimitSec: 20,
        points: 1000,
        doublePoints: true,
        explanation:
          "Each comparison halves the remaining search interval, yielding O(log n) worst-case time complexity.",
      },
    ],
  },
  {
    id: "gitam-icebreaker-sprint",
    title: "Campus Tech Icebreaker — 4-Round Sprint",
    description:
      "Quick 60-second auditorium warm-up round to test live QR joining, speed bonuses, and leaderboard updates.",
    category: "Icebreaker",
    isDefault: false,
    questions: [
      {
        orderIndex: 0,
        prompt: "Which keyboard shortcut opens Developer Tools in most desktop browsers?",
        questionType: "mcq",
        options: ["F12 / Ctrl+Shift+I", "Ctrl+Alt+Home", "Shift+Esc", "Alt+F4"],
        correctIndex: 0,
        timeLimitSec: 15,
        points: 1000,
        doublePoints: false,
        explanation: "F12 or Ctrl+Shift+I (Cmd+Option+I on macOS) opens DevTools.",
      },
      {
        orderIndex: 1,
        prompt: "True or False: Git and GitHub are the exact same software tool.",
        questionType: "tf",
        options: ["True", "False"],
        correctIndex: 1,
        timeLimitSec: 12,
        points: 1000,
        doublePoints: false,
        explanation:
          "Git is a distributed version control system that runs locally; GitHub is a cloud hosting platform built around Git repositories.",
      },
      {
        orderIndex: 2,
        prompt: "In CSS and design systems, what does the hex code #090909 represent?",
        questionType: "mcq",
        options: [
          "Pure White",
          "Obsidian Black",
          "Golden Amber",
          "Electric Blue",
        ],
        correctIndex: 1,
        timeLimitSec: 15,
        points: 1000,
        doublePoints: false,
        explanation:
          "#090909 is the near-black Obsidian tone used across the REIGNITE IEEE CS GITAM visual system.",
      },
      {
        orderIndex: 3,
        prompt:
          "DOUBLE POINTS: What does 'API' stand for in software engineering?",
        questionType: "mcq",
        options: [
          "Automated Process Index",
          "Application Programming Interface",
          "Asynchronous Packet Injector",
          "Applied Protocol Instance",
        ],
        correctIndex: 1,
        timeLimitSec: 15,
        points: 1000,
        doublePoints: true,
        explanation:
          "An API (Application Programming Interface) defines the contract for how two software components communicate.",
      },
    ],
  },
];

