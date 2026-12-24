import { NextResponse } from "next/server";
import { getHostSession } from "@/lib/auth";
import { ensureDatabase, getSql } from "@/lib/db";
import { getRoomState } from "@/lib/game";
import { invalidateQuizzesListCache, invalidateRoomCache } from "@/lib/room-cache";

type ControlAction =
  | "start"
  | "reveal"
  | "leaderboard"
  | "next"
  | "finish"
  | "toggleLock"
  | "toggleMascot"
  | "kickPlayer";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ pin: string }> }
) {
  try {
    await ensureDatabase();
    const { pin } = await ctx.params;
    const body = (await req.json()) as {
      hostSecret?: string;
      action?: ControlAction;
      playerId?: string;
    };

    const sql = getSql();
    const rows = await sql`
      SELECT
        r.pin, r.quiz_id, r.host_secret, r.status, r.current_q_idx, r.locked, r.show_mascot,
        (SELECT COUNT(*)::int FROM questions q WHERE q.quiz_id = r.quiz_id) AS total_q
      FROM rooms r
      WHERE r.pin = ${pin}
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }
    const room = rows[0];
    const hasSecret = Boolean(body.hostSecret && String(room.host_secret) === body.hostSecret);
    const hasSession = hasSecret ? false : Boolean(await getHostSession());
    if (!hasSecret && !hasSession) {
      return NextResponse.json({ error: "Unauthorized host action." }, { status: 403 });
    }

    const totalQ = Number(room.total_q);
    const curIdx = Number(room.current_q_idx);
    const action = body.action;

    if (action === "start") {
      if (totalQ === 0) {
        return NextResponse.json({ error: "Quiz has no questions." }, { status: 400 });
      }
      await sql`
        UPDATE players
        SET last_delta = 0, last_correct = NULL, last_response_ms = NULL, prev_rank = 0
        WHERE room_pin = ${pin}
      `;
      await sql`
        UPDATE rooms
        SET
          status = 'question',
          current_q_idx = 0,
          question_started_at = NOW(),
          version = version + 1,
          updated_at = NOW()
        WHERE pin = ${pin}
      `;
    } else if (action === "reveal") {
      // Reset streak & last_delta for players who did NOT answer the current question
      await sql`
        UPDATE players p
        SET streak = 0, last_delta = 0, last_correct = FALSE, last_response_ms = NULL
        WHERE p.room_pin = ${pin}
          AND p.kicked = FALSE
          AND p.left_at IS NULL
          AND NOT EXISTS (
            SELECT 1 FROM answers a
            WHERE a.room_pin = ${pin} AND a.q_idx = ${curIdx} AND a.player_id = p.id
          )
      `;
      await sql`
        UPDATE rooms
        SET status = 'reveal', version = version + 1, updated_at = NOW()
        WHERE pin = ${pin}
      `;
    } else if (action === "leaderboard") {
      await sql`
        UPDATE rooms
        SET status = 'leaderboard', version = version + 1, updated_at = NOW()
        WHERE pin = ${pin}
      `;
    } else if (action === "next") {
      const nextIdx = curIdx + 1;
      if (nextIdx >= totalQ) {
        await sql`
          UPDATE rooms
          SET status = 'finished', version = version + 1, updated_at = NOW()
          WHERE pin = ${pin}
        `;
      } else {
        // Snapshot each player's rank prior to the upcoming round so rank climb badges work
        await sql`
          WITH ranked AS (
            SELECT
              id,
              ROW_NUMBER() OVER (
                ORDER BY score DESC, last_answered_at ASC NULLS LAST, joined_at ASC
              )::int AS rn
            FROM players
            WHERE room_pin = ${pin} AND kicked = FALSE AND left_at IS NULL
          )
          UPDATE players p
          SET
            prev_rank = ranked.rn,
            last_delta = 0,
            last_correct = NULL,
            last_response_ms = NULL
          FROM ranked
          WHERE p.id = ranked.id
        `;
        await sql`
          UPDATE rooms
          SET
            status = 'question',
            current_q_idx = ${nextIdx},
            question_started_at = NOW(),
            version = version + 1,
            updated_at = NOW()
          WHERE pin = ${pin}
        `;
      }
    } else if (action === "finish") {
      await sql`
        UPDATE rooms
        SET status = 'finished', version = version + 1, updated_at = NOW()
        WHERE pin = ${pin}
      `;
    } else if (action === "toggleLock") {
      await sql`
        UPDATE rooms
        SET locked = NOT locked, version = version + 1, updated_at = NOW()
        WHERE pin = ${pin}
      `;
    } else if (action === "toggleMascot") {
      await sql`
        UPDATE rooms
        SET show_mascot = NOT show_mascot, version = version + 1, updated_at = NOW()
        WHERE pin = ${pin}
      `;
    } else if (action === "kickPlayer" && body.playerId) {
      await sql`
        UPDATE players
        SET kicked = TRUE
        WHERE id = ${body.playerId} AND room_pin = ${pin}
      `;
      await sql`
        UPDATE rooms
        SET version = version + 1, updated_at = NOW()
        WHERE pin = ${pin}
      `;
    } else {
      return NextResponse.json({ error: "Unsupported host action." }, { status: 400 });
    }

    invalidateRoomCache(pin);
    if (action === "finish") {
      invalidateQuizzesListCache();
    }
    const state = await getRoomState(pin, { isHost: true, bypassCache: true });
    return NextResponse.json({ ok: true, state });
  } catch (err) {
    console.error("POST /api/rooms/[pin]/control error:", err);
    const message = err instanceof Error ? err.message : "";
    if (message.includes("DATABASE_URL is missing")) {
      return NextResponse.json(
        {
          error:
            "Database is not configured (DATABASE_URL is missing in Vercel environment variables). Connect Neon Postgres and redeploy.",
        },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { error: "Failed to execute host action." },
      { status: 500 }
    );
  }
}

