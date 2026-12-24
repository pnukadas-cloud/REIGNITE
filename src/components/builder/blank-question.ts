import type { QuizQuestion } from "@/lib/types";

export function blankMcq(orderIndex: number): QuizQuestion {
  return {
    orderIndex,
    prompt: "",
    questionType: "mcq",
    options: ["", "", "", ""],
    correctIndex: 0,
    timeLimitSec: 20,
    points: 1000,
    doublePoints: false,
    explanation: "",
  };
}
