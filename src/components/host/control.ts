export type HostAction =
  | "start"
  | "reveal"
  | "leaderboard"
  | "next"
  | "finish"
  | "toggleLock"
  | "toggleMascot"
  | "kickPlayer";

export type SendControl = (action: HostAction, playerId?: string) => Promise<void>;
