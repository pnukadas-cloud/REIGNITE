import crypto from "node:crypto";
import { sanitizeAvatarId } from "./avatars";
import { ensureDatabase, getSql } from "./db";
import {
  getCachedQuizQuestions,
  getCachedQuizzesList,
  getCachedRoomBase,
  getCachedRoomVersion,
  rememberRoomPlayerCount,
  type RoomVersionMeta,
} from "./room-cache";
import type {
  LeaderboardEntry,
  QuestionType,
  QuizSummary,
  RoomStatePayload,
  RoomStatus,
  SafeQuestionView,
  SparkKind,
} from "./types";

export function generatePin(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function generateSecret(): string {
  return crypto.randomBytes(16).toString("hex");
}

export function sanitizeNickname(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, 22);
}

export interface CachedQuestionItem {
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

interface RawPlayerSnap {
  id: string;
  nickname: string;
  avatar: string;
  score: number;
  streak: number;
  bestStreak: number;
  lastDelta: number;
  lastCorrect: boolean | null;
  lastResponseMs: number | null;
  prevRank: number;
  kicked: boolean;
  leftAt: boolean;
}

interface RoomBaseSnapshot {
  pin: string;
  quizId: string;
  quizTitle: string;
  status: RoomStatus;
  currentQIdx: number;
  locked: boolean;
  showMascot: boolean;
  version: number;
  hostVersion: number;
  dbNowMs: number;
  localFetchedAtMs: number;
  questionStartedAtMs: number | null;
  questions: CachedQuestionItem[];
  activePlayers: {
    id: string;
    nickname: string;
    avatar: string;
    score: number;
    teamName?: string | null;
    teamColorName?: string | null;
    teamColorHex?: string | null;
  }[];
  playerById: Map<string, RawPlayerSnap>;
  leaderboard: LeaderboardEntry[];
  lbIndexByPlayerId: Map<string, number>;
  answerChoiceByPlayerId: Map<string, number>;
  activeAnswerCount: number;
  optionCounts: number[] | null;
  fastestPlayer: { nickname: string; avatar: string; responseMs: number } | null;
  sparks: { id: string; nickname: string; avatar: string; kind: SparkKind }[];
}

/**
 * Loads quiz questions once and caches them per `quizId` inside the warm instance
 * since questions do not change during an active session.
 */
export async function getQuizQuestions(quizId: string): Promise<CachedQuestionItem[]> {
  return getCachedQuizQuestions(quizId, async () => {
    const sql = getSql();
    const rows = await sql`
      SELECT
        order_idx, prompt, question_type, options_json, correct_index,
        time_limit_sec, points, double_points, explanation
      FROM questions
      WHERE quiz_id = ${quizId}
      ORDER BY order_idx ASC
    `;
    return rows.map((rawQ) => ({
      orderIndex: Number(rawQ.order_idx),
      prompt: String(rawQ.prompt),
      questionType: rawQ.question_type as QuestionType,
      options: Array.isArray(rawQ.options_json)
        ? (rawQ.options_json as string[])
        : (JSON.parse(String(rawQ.options_json)) as string[]),
      correctIndex: Number(rawQ.correct_index),
      timeLimitSec: Number(rawQ.time_limit_sec),
      points: Number(rawQ.points),
      doublePoints: Boolean(rawQ.double_points),
      explanation: String(rawQ.explanation ?? ""),
    }));
  });
}

/**
 * Coalesces public quiz lineup queries across homepage SSR + `/api/quizzes`.
 */
export async function getPublicQuizzes(): Promise<QuizSummary[]> {
  await ensureDatabase();
  return getCachedQuizzesList(async () => {
    const sql = getSql();
    const rows = await sql`
      SELECT
        qz.id, qz.title, qz.description, qz.category, qz.banner_url, qz.is_default, qz.updated_at,
        COUNT(DISTINCT q.id)::int AS question_count,
        EXISTS (
          SELECT 1 FROM rooms rm
          WHERE rm.quiz_id = qz.id
            AND rm.status <> 'finished'
            AND rm.updated_at > NOW() - INTERVAL '90 minutes'
        ) AS is_live
      FROM quizzes qz
      LEFT JOIN questions q ON q.quiz_id = qz.id
      GROUP BY qz.id
      ORDER BY qz.is_default DESC, qz.updated_at DESC
    `;

    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      description: String(r.description ?? ""),
      category: String(r.category ?? "General"),
      bannerUrl: String(r.banner_url ?? ""),
      isDefault: Boolean(r.is_default),
      questionCount: Number(r.question_count ?? 0),
      updatedAt: new Date(String(r.updated_at)).toISOString(),
      isLive: Boolean(r.is_live),
    }));
  });
}

/**
 * Coalesced version poll used by SSE streams so 100 concurrent listeners share a
 * single Neon query per 250ms window inside each warm Fluid Compute instance.
 */
export async function fetchRoomVersionMeta(
  pin: string,
  bypassCache = false
): Promise<RoomVersionMeta | null> {
  return getCachedRoomVersion(
    pin,
    async () => {
      const sql = getSql();
      const rows = await sql`
        SELECT version, COALESCE(host_version, 1) AS host_version, status
        FROM rooms
        WHERE pin = ${pin}
      `;
      if (rows.length === 0) return null;
      return {
        version: Number(rows[0].version),
        hostVersion: Number(rows[0].host_version ?? 1),
        status: rows[0].status as RoomStatus,
      };
    },
    bypassCache
  );
}

/**
 * Computes full authoritative room state from Neon Postgres with shared snapshot
 * coalescing across concurrent clients. Never leaks correct answer index or
 * explanation while question is active to non-hosts.
 */
export async function getRoomState(
  pin: string,
  options?: {
    playerId?: string | null;
    isHost?: boolean;
    bypassCache?: boolean;
    knownVersions?: RoomVersionMeta;
  }
): Promise<RoomStatePayload | null> {
  await ensureDatabase();
  const sql = getSql();
  const playerId = options?.playerId ?? null;
  const isHost = options?.isHost ?? false;
  const bypassCache = Boolean(options?.bypassCache);

  const meta =
    options?.knownVersions ?? (await fetchRoomVersionMeta(pin, bypassCache));
  if (!meta) return null;

  const cacheKey = bypassCache
    ? `bypass:${meta.version}:${meta.hostVersion}`
    : isHost
      ? `h:${meta.version}:${meta.hostVersion}`
      : `p:${meta.version}`;

  const snap = await getCachedRoomBase<RoomBaseSnapshot>(
    pin,
    cacheKey,
    async () => {
      const roomRows = await sql`
        SELECT
          r.pin, r.quiz_id, r.status, r.current_q_idx, r.question_started_at,
          r.locked, r.show_mascot, r.version, COALESCE(r.host_version, 1) AS host_version,
          EXTRACT(EPOCH FROM NOW()) * 1000 AS server_now_ms,
          EXTRACT(EPOCH FROM r.question_started_at) * 1000 AS q_start_ms,
          qz.title AS quiz_title
        FROM rooms r
        JOIN quizzes qz ON qz.id = r.quiz_id
        WHERE r.pin = ${pin}
      `;
      if (roomRows.length === 0) return null;

      const room = roomRows[0];
      const status = room.status as RoomStatus;
      const currentQIdx = Number(room.current_q_idx);
      const dbNowMs = Math.round(Number(room.server_now_ms));
      const localFetchedAtMs = Date.now();
      const questionStartedAtMs =
        room.q_start_ms !== null && room.q_start_ms !== undefined
          ? Math.round(Number(room.q_start_ms))
          : null;

      const needAnswers =
        currentQIdx >= 0 &&
        (isHost ||
          bypassCache ||
          status === "reveal" ||
          status === "leaderboard" ||
          status === "finished");
      const needSparks = isHost && status === "lobby";

      const [questions, playerRows, answerRows, sparkRows] = await Promise.all([
        getQuizQuestions(String(room.quiz_id)),
        sql`
          SELECT
            id, nickname, avatar, reg_number, score, streak, best_streak, last_delta, last_correct,
            last_response_ms, prev_rank, kicked, left_at
          FROM players
          WHERE room_pin = ${pin}
          ORDER BY score DESC, last_answered_at ASC NULLS LAST, joined_at ASC
        `,
        needAnswers
          ? sql`
              SELECT a.player_id, a.choice_idx, a.is_correct, a.response_ms, p.nickname, p.avatar
              FROM answers a
              JOIN players p ON p.id = a.player_id
              WHERE a.room_pin = ${pin} AND a.q_idx = ${currentQIdx}
            `
          : Promise.resolve([]),
        needSparks
          ? sql`
              SELECT id, nickname, avatar, kind
              FROM sparks
              WHERE room_pin = ${pin}
                AND created_at > NOW() - INTERVAL '12 seconds'
              ORDER BY created_at DESC
              LIMIT 16
            `
          : Promise.resolve([]),
      ]);

      const playerById = new Map<string, RawPlayerSnap>();
      const activeRaw: RawPlayerSnap[] = [];

      for (const p of playerRows) {
        const snapP: RawPlayerSnap = {
          id: String(p.id),
          nickname: String(p.nickname),
          avatar: sanitizeAvatarId(p.avatar),
          score: Number(p.score),
          streak: Number(p.streak),
          bestStreak: Number(p.best_streak),
          lastDelta: Number(p.last_delta),
          lastCorrect:
            p.last_correct === null || p.last_correct === undefined
              ? null
              : Boolean(p.last_correct),
          lastResponseMs:
            p.last_response_ms === null || p.last_response_ms === undefined
              ? null
              : Number(p.last_response_ms),
          prevRank: Number(p.prev_rank ?? 0),
          kicked: Boolean(p.kicked),
          leftAt: Boolean(p.left_at),
        };
        playerById.set(snapP.id, snapP);
        if (!snapP.kicked && !snapP.leftAt) {
          activeRaw.push(snapP);
        }
      }

      rememberRoomPlayerCount(pin, activeRaw.length);

      const activePlayerIds = new Set(activeRaw.map((p) => p.id));
      const lbIndexByPlayerId = new Map<string, number>();
      const leaderboard: LeaderboardEntry[] = activeRaw.map((p, idx) => {
        const rank = idx + 1;
        const rankDelta = p.prevRank > 0 ? p.prevRank - rank : 0;
        lbIndexByPlayerId.set(p.id, idx);
        return {
          playerId: p.id,
          nickname: p.nickname,
          avatar: p.avatar,
          score: p.score,
          streak: p.streak,
          bestStreak: p.bestStreak,
          lastDelta: p.lastDelta,
          lastCorrect: p.lastCorrect,
          lastResponseMs: p.lastResponseMs,
          rank,
          prevRank: p.prevRank,
          rankDelta,
        };
      });

      const answerChoiceByPlayerId = new Map<string, number>();
      let activeAnswerCount = 0;
      const rawQ =
        currentQIdx >= 0 && currentQIdx < questions.length
          ? questions[currentQIdx]
          : null;

      let optionCounts: number[] | null = null;
      let fastestPlayer: { nickname: string; avatar: string; responseMs: number } | null =
        null;

      if (rawQ && (isHost || status === "reveal" || status === "leaderboard")) {
        optionCounts = new Array<number>(rawQ.options.length).fill(0);
      }

      for (const ans of answerRows) {
        const pid = String(ans.player_id);
        const choice = Number(ans.choice_idx);
        answerChoiceByPlayerId.set(pid, choice);
        if (activePlayerIds.has(pid)) {
          activeAnswerCount += 1;
        }
        if (optionCounts && choice >= 0 && choice < optionCounts.length) {
          optionCounts[choice] += 1;
        }
        if (
          isHost &&
          (status === "reveal" || status === "leaderboard" || status === "finished") &&
          Boolean(ans.is_correct)
        ) {
          const ms = Number(ans.response_ms);
          if (!fastestPlayer || ms < fastestPlayer.responseMs) {
            fastestPlayer = {
              nickname: String(ans.nickname),
              avatar: sanitizeAvatarId(ans.avatar),
              responseMs: ms,
            };
          }
        }
      }

      // Best-effort team lookup for the Host Lobby so players who checked into an
      // event team display their allotted team badge directly beside their nickname.
      const teamByPlayerId = new Map<
        string,
        { teamName: string; teamColorName: string; teamColorHex: string }
      >();
      if (isHost && activeRaw.length > 0) {
        try {
          const teamRows = await sql`
            SELECT
              a.reg_number,
              a.name,
              t.name AS team_name,
              t.color_name AS team_color_name,
              t.color_hex AS team_color_hex
            FROM attendees a
            JOIN teams t ON t.id = a.team_id
            WHERE a.attendance_status = 'present' AND a.team_id IS NOT NULL
          `;
          const byReg = new Map<
            string,
            { teamName: string; teamColorName: string; teamColorHex: string }
          >();
          const byName = new Map<
            string,
            { teamName: string; teamColorName: string; teamColorHex: string }
          >();
          for (const tr of teamRows) {
            const info = {
              teamName: String(tr.team_name),
              teamColorName: String(tr.team_color_name),
              teamColorHex: String(tr.team_color_hex),
            };
            const rKey = String(tr.reg_number ?? "").trim().toUpperCase();
            if (rKey) byReg.set(rKey, info);
            const nKey = String(tr.name ?? "").trim().toLowerCase();
            if (nKey) byName.set(nKey, info);
          }
          for (const p of playerRows) {
            const pid = String(p.id);
            const pReg = String(p.reg_number ?? "").trim().toUpperCase();
            const pNickUpper = String(p.nickname ?? "").trim().toUpperCase();
            const pNickLower = String(p.nickname ?? "").trim().toLowerCase();
            const match =
              (pReg ? byReg.get(pReg) : undefined) ??
              byReg.get(pNickUpper) ??
              byName.get(pNickLower);
            if (match) {
              teamByPlayerId.set(pid, match);
            }
          }
        } catch {
          // Ignore if event tables have not been initialized yet
        }
      }

      return {
        pin: String(room.pin),
        quizId: String(room.quiz_id),
        quizTitle: String(room.quiz_title),
        status,
        currentQIdx,
        locked: Boolean(room.locked),
        showMascot: Boolean(room.show_mascot),
        version: Number(room.version),
        hostVersion: Number(room.host_version ?? 1),
        dbNowMs,
        localFetchedAtMs,
        questionStartedAtMs,
        questions,
        activePlayers: activeRaw.map((p) => {
          const team = teamByPlayerId.get(p.id);
          return {
            id: p.id,
            nickname: p.nickname,
            avatar: p.avatar,
            score: p.score,
            ...(team
              ? {
                  teamName: team.teamName,
                  teamColorName: team.teamColorName,
                  teamColorHex: team.teamColorHex,
                }
              : {}),
          };
        }),
        playerById,
        leaderboard,
        lbIndexByPlayerId,
        answerChoiceByPlayerId,
        activeAnswerCount,
        optionCounts,
        fastestPlayer,
        sparks: sparkRows.map((s) => ({
          id: String(s.id),
          nickname: String(s.nickname),
          avatar: sanitizeAvatarId(s.avatar),
          kind: s.kind as SparkKind,
        })),
      };
    },
    bypassCache
  );

  if (!snap) return null;

  const totalQuestions = snap.questions.length;
  const rawQ =
    snap.currentQIdx >= 0 && snap.currentQIdx < totalQuestions
      ? snap.questions[snap.currentQIdx]
      : null;

  const revealAnswers =
    isHost ||
    snap.status === "reveal" ||
    snap.status === "leaderboard" ||
    snap.status === "finished";

  let currentQuestion: SafeQuestionView | null = null;
  let questionEndsAtMs: number | null = null;

  if (rawQ) {
    if (snap.questionStartedAtMs !== null) {
      questionEndsAtMs = snap.questionStartedAtMs + rawQ.timeLimitSec * 1000;
    }

    currentQuestion = {
      orderIndex: rawQ.orderIndex,
      totalQuestions,
      prompt: rawQ.prompt,
      questionType: rawQ.questionType,
      options: rawQ.options,
      timeLimitSec: rawQ.timeLimitSec,
      points: rawQ.points,
      doublePoints: rawQ.doublePoints,
      ...(revealAnswers
        ? {
            correctIndex: rawQ.correctIndex,
            explanation: rawQ.explanation,
          }
        : {}),
    };
  }

  let me: RoomStatePayload["me"] = null;
  if (playerId) {
    const rawMe = snap.playerById.get(playerId);
    if (rawMe) {
      const lbIdx = snap.lbIndexByPlayerId.get(playerId);
      const lbEntry = lbIdx !== undefined ? snap.leaderboard[lbIdx] : null;
      const submitted = snap.answerChoiceByPlayerId.get(playerId);
      const aboveEntry =
        lbIdx !== undefined && lbIdx > 0 ? snap.leaderboard[lbIdx - 1] : null;
      const aheadGap =
        aboveEntry && aboveEntry.score > rawMe.score
          ? {
              nickname: aboveEntry.nickname,
              rank: aboveEntry.rank,
              pointsBehind: aboveEntry.score - rawMe.score,
            }
          : null;

      me = {
        playerId: rawMe.id,
        nickname: rawMe.nickname,
        avatar: rawMe.avatar,
        score: rawMe.score,
        streak: rawMe.streak,
        bestStreak: rawMe.bestStreak,
        lastDelta: rawMe.lastDelta,
        lastCorrect: rawMe.lastCorrect,
        lastResponseMs: rawMe.lastResponseMs,
        rank: lbEntry ? lbEntry.rank : snap.leaderboard.length + 1,
        prevRank: lbEntry ? lbEntry.prevRank : 0,
        rankDelta: lbEntry ? lbEntry.rankDelta : 0,
        kicked: rawMe.kicked,
        submittedChoice: submitted !== undefined ? submitted : null,
        aheadGap,
      };
    }
  }

  const serverNowMs =
    snap.dbNowMs + Math.max(0, Date.now() - snap.localFetchedAtMs);

  return {
    pin: snap.pin,
    quizId: snap.quizId,
    quizTitle: snap.quizTitle,
    status: snap.status,
    currentQIdx: snap.currentQIdx,
    totalQuestions,
    locked: snap.locked,
    showMascot: snap.showMascot,
    version: snap.version,
    serverNowMs,
    questionStartedAtMs: snap.questionStartedAtMs,
    questionEndsAtMs,
    playerCount: snap.activePlayers.length,
    answeredCount: isHost ? snap.activeAnswerCount : 0,
    optionCounts: isHost ? snap.optionCounts : null,
    fastestPlayer: isHost ? snap.fastestPlayer : null,
    sparks: isHost ? snap.sparks : [],
    currentQuestion,
    players: isHost ? snap.activePlayers : [],
    leaderboard: isHost
      ? snap.leaderboard.slice(0, snap.status === "finished" ? 500 : 50)
      : snap.status === "leaderboard" || snap.status === "finished"
        ? snap.leaderboard.slice(0, 5)
        : [],
    me,
  };
}
