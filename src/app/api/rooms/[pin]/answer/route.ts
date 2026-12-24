import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { sanitizeAvatarId } from "@/lib/avatars";
import { ensureDatabase, getSql } from "@/lib/db";
import { invalidateRoomCache, peekRoomPlayerCount } from "@/lib/room-cache";
import type { QuestionType, RoomStatePayload } from "@/lib/types";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ pin: string }> }
) {
  try {
    await ensureDatabase();
    const { pin } = await ctx.params;
    const body = (await req.json()) as {
      playerId?: string;
      qIdx?: number;
      choiceIdx?: number;
    };

    const playerId = (body.playerId ?? "").trim();
    const qIdx = Number(body.qIdx);
    const choiceIdx = Number(body.choiceIdx);

    if (!playerId || !Number.isInteger(qIdx) || !Number.isInteger(choiceIdx)) {
      return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
    }

    const sql = getSql();
    const rows = await sql`
      SELECT
        r.pin, r.quiz_id, r.status, r.current_q_idx, r.locked, r.show_mascot,
        qz.title AS quiz_title,
        EXTRACT(EPOCH FROM NOW()) * 1000 AS now_ms,
        EXTRACT(EPOCH FROM r.question_started_at) * 1000 AS start_ms,
        q.prompt, q.question_type, q.correct_index, q.time_limit_sec,
        q.points, q.double_points, q.options_json,
        (SELECT COUNT(*)::int FROM questions q2 WHERE q2.quiz_id = r.quiz_id) AS total_q,
        p.id AS p_id, p.nickname AS p_nickname, p.avatar AS p_avatar,
        p.streak AS p_streak, p.best_streak AS p_best_streak,
        p.prev_rank AS p_prev_rank, p.kicked AS p_kicked
      FROM rooms r
      JOIN quizzes qz ON qz.id = r.quiz_id
      JOIN questions q ON q.quiz_id = r.quiz_id AND q.order_idx = r.current_q_idx
      LEFT JOIN players p ON p.id = ${playerId} AND p.room_pin = r.pin
      WHERE r.pin = ${pin}
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Active question not found." }, { status: 404 });
    }

    const r = rows[0];
    if (r.status !== "question" || Number(r.current_q_idx) !== qIdx) {
      return NextResponse.json(
        { error: "Question is no longer accepting answers." },
        { status: 409 }
      );
    }

    const opts = Array.isArray(r.options_json)
      ? (r.options_json as string[])
      : (JSON.parse(String(r.options_json)) as string[]);
    if (choiceIdx < 0 || choiceIdx >= opts.length) {
      return NextResponse.json({ error: "Invalid option choice." }, { status: 400 });
    }

    if (!r.p_id || r.p_kicked) {
      return NextResponse.json(
        { error: "Player session not authorized." },
        { status: 403 }
      );
    }

    const timeLimitSec = Number(r.time_limit_sec);
    const timeLimitMs = timeLimitSec * 1000;
    const elapsedMs = Math.max(0, Number(r.now_ms) - Number(r.start_ms));
    // 1.5s grace period for network transport latency
    if (elapsedMs > timeLimitMs + 1500) {
      return NextResponse.json(
        { error: "Time expired for this question." },
        { status: 409 }
      );
    }

    const isCorrect = choiceIdx === Number(r.correct_index);
    const basePoints = Number(r.points) * (r.double_points ? 2 : 1);
    const clampedElapsed = Math.min(elapsedMs, timeLimitMs);
    const remainingRatio = Math.max(0, 1 - clampedElapsed / timeLimitMs);

    const prevStreak = Number(r.p_streak);
    const nextStreak = isCorrect ? prevStreak + 1 : 0;
    const nextBestStreak = Math.max(Number(r.p_best_streak), nextStreak);

    let pointsAwarded = 0;
    if (isCorrect) {
      const speedPoints = Math.round(basePoints * (0.5 + 0.5 * remainingRatio));
      const streakBonus = nextStreak > 1 ? 100 * Math.min(nextStreak - 1, 5) : 0;
      pointsAwarded = speedPoints + streakBonus;
    }

    const ansId = `a-${crypto.randomBytes(6).toString("hex")}`;
    const roundedElapsed = Math.round(clampedElapsed);

    // Single atomic CTE avoids double-submission races and bumps host_version only
    // so the host stage tracks live answer counts without triggering a 100-phone SSE storm.
    const writeRows = await sql`
      WITH ins AS (
        INSERT INTO answers (
          id, room_pin, q_idx, player_id, choice_idx, is_correct, response_ms, points_awarded
        )
        VALUES (
          ${ansId}, ${pin}, ${qIdx}, ${playerId}, ${choiceIdx},
          ${isCorrect}, ${roundedElapsed}, ${pointsAwarded}
        )
        ON CONFLICT (room_pin, q_idx, player_id) DO NOTHING
        RETURNING id
      ),
      upd_p AS (
        UPDATE players
        SET
          score = score + ${pointsAwarded},
          streak = ${nextStreak},
          best_streak = ${nextBestStreak},
          last_delta = ${pointsAwarded},
          last_correct = ${isCorrect},
          last_response_ms = ${roundedElapsed},
          last_answered_at = NOW(),
          left_at = NULL,
          last_seen_at = NOW()
        WHERE id = ${playerId} AND EXISTS (SELECT 1 FROM ins)
        RETURNING score, streak, best_streak, last_delta, last_correct, last_response_ms, prev_rank
      ),
      upd_r AS (
        UPDATE rooms
        SET host_version = COALESCE(host_version, 1) + 1, updated_at = NOW()
        WHERE pin = ${pin} AND EXISTS (SELECT 1 FROM ins)
        RETURNING version, EXTRACT(EPOCH FROM NOW()) * 1000 AS now_ms
      )
      SELECT
        (SELECT COUNT(*)::int FROM ins) AS inserted_cnt,
        (SELECT score FROM upd_p) AS score,
        (SELECT streak FROM upd_p) AS streak,
        (SELECT best_streak FROM upd_p) AS best_streak,
        (SELECT last_delta FROM upd_p) AS last_delta,
        (SELECT last_correct FROM upd_p) AS last_correct,
        (SELECT last_response_ms FROM upd_p) AS last_response_ms,
        (SELECT prev_rank FROM upd_p) AS prev_rank,
        (SELECT version FROM upd_r) AS version,
        (SELECT now_ms FROM upd_r) AS now_ms
    `;

    const resRow = writeRows[0];
    if (!resRow || Number(resRow.inserted_cnt ?? 0) === 0) {
      return NextResponse.json(
        { error: "Answer already recorded for this question." },
        { status: 409 }
      );
    }

    invalidateRoomCache(pin);
    const totalQuestions = Number(r.total_q ?? 1);
    const questionStartedAtMs =
      r.start_ms !== null && r.start_ms !== undefined
        ? Math.round(Number(r.start_ms))
        : null;
    const prevRank = Number(resRow.prev_rank ?? r.p_prev_rank ?? 0);

    const state: RoomStatePayload = {
      pin: String(r.pin),
      quizId: String(r.quiz_id),
      quizTitle: String(r.quiz_title),
      status: "question",
      currentQIdx: qIdx,
      totalQuestions,
      locked: Boolean(r.locked),
      showMascot: Boolean(r.show_mascot),
      version: Number(resRow.version ?? 1),
      serverNowMs: Math.round(Number(resRow.now_ms ?? r.now_ms)),
      questionStartedAtMs,
      questionEndsAtMs:
        questionStartedAtMs !== null ? questionStartedAtMs + timeLimitMs : null,
      playerCount: Math.max(1, peekRoomPlayerCount(pin)),
      answeredCount: 0,
      optionCounts: null,
      fastestPlayer: null,
      sparks: [],
      currentQuestion: {
        orderIndex: qIdx,
        totalQuestions,
        prompt: String(r.prompt),
        questionType: r.question_type as QuestionType,
        options: opts,
        timeLimitSec,
        points: Number(r.points),
        doublePoints: Boolean(r.double_points),
      },
      players: [],
      leaderboard: [],
      me: {
        playerId,
        nickname: String(r.p_nickname),
        avatar: sanitizeAvatarId(r.p_avatar),
        score: Number(resRow.score ?? 0),
        streak: Number(resRow.streak ?? 0),
        bestStreak: Number(resRow.best_streak ?? 0),
        lastDelta: Number(resRow.last_delta ?? 0),
        lastCorrect: Boolean(resRow.last_correct),
        lastResponseMs: Number(resRow.last_response_ms ?? roundedElapsed),
        rank: prevRank > 0 ? prevRank : 1,
        prevRank,
        rankDelta: 0,
        kicked: false,
        submittedChoice: choiceIdx,
        aheadGap: null,
      },
    };

    return NextResponse.json({ ok: true, submittedChoice: choiceIdx, state });
  } catch (err) {
    console.error("POST /api/rooms/[pin]/answer error:", err);
    return NextResponse.json(
      { error: "Failed to submit answer." },
      { status: 500 }
    );
  }
}
