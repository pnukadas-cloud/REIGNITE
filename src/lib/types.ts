export type QuestionType = "mcq" | "tf";

export type RoomStatus =
  | "lobby"
  | "question"
  | "reveal"
  | "leaderboard"
  | "finished";

export type SparkKind = "bolt" | "flame" | "rocket" | "clap";

export interface QuizQuestion {
  id?: string;
  orderIndex: number;
  prompt: string;
  questionType: QuestionType;
  options: string[];
  correctIndex: number;
  timeLimitSec: number;
  points: number;
  doublePoints: boolean;
  explanation: string;
}

export interface QuizSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  bannerUrl?: string;
  isDefault: boolean;
  questionCount: number;
  updatedAt: string;
  isLive?: boolean;
}

export interface QuizDetail extends QuizSummary {
  questions: QuizQuestion[];
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  avatar: string;
  score: number;
  streak: number;
  bestStreak: number;
  lastDelta: number;
  lastCorrect: boolean | null;
  lastResponseMs: number | null;
  rank: number;
  prevRank: number;
  rankDelta: number;
}

export interface SafeQuestionView {
  orderIndex: number;
  totalQuestions: number;
  prompt: string;
  questionType: QuestionType;
  options: string[];
  timeLimitSec: number;
  points: number;
  doublePoints: boolean;
  correctIndex?: number;
  explanation?: string;
}

export interface RoomStatePayload {
  pin: string;
  quizId: string;
  quizTitle: string;
  status: RoomStatus;
  currentQIdx: number;
  totalQuestions: number;
  locked: boolean;
  showMascot: boolean;
  version: number;
  serverNowMs: number;
  questionStartedAtMs: number | null;
  questionEndsAtMs: number | null;
  playerCount: number;
  answeredCount: number;
  optionCounts: number[] | null;
  fastestPlayer: { nickname: string; avatar: string; responseMs: number } | null;
  sparks: { id: string; nickname: string; avatar: string; kind: SparkKind }[];
  currentQuestion: SafeQuestionView | null;
  players: {
    id: string;
    nickname: string;
    avatar: string;
    score: number;
    teamName?: string | null;
    teamColorName?: string | null;
    teamColorHex?: string | null;
  }[];
  leaderboard: LeaderboardEntry[];
  me?: {
    playerId: string;
    nickname: string;
    avatar: string;
    score: number;
    streak: number;
    bestStreak: number;
    lastDelta: number;
    lastCorrect: boolean | null;
    lastResponseMs: number | null;
    rank: number;
    prevRank: number;
    rankDelta: number;
    kicked: boolean;
    submittedChoice: number | null;
    aheadGap: { nickname: string; rank: number; pointsBehind: number } | null;
  } | null;
}
