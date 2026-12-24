import { NextResponse } from "next/server";
import { getHostSession } from "@/lib/auth";
import { ensureDatabase, getSql } from "@/lib/db";
import { getPublicQuizzes } from "@/lib/game";
import {
  invalidateQuizQuestionsCache,
  invalidateQuizzesListCache,
  invalidateRoomCache,
} from "@/lib/room-cache";
import { SEED_QUIZZES } from "@/lib/seed-data";

export const dynamic = "force-dynamic";

type ResetMode = "end_live_rooms" | "restore_defaults";

export async function POST(req: Request) {
  try {
    const session = await getHostSession();
    if (!session) {
      return NextResponse.json(
        { error: "Organiser login required to reset the lineup." },
        { status: 401 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as { mode?: ResetMode };
    const mode: ResetMode =
      body.mode === "restore_defaults" ? "restore_defaults" : "end_live_rooms";

    await ensureDatabase();
    const sql = getSql();

    // Always close active/stuck live rooms so lineup resets cleanly
    const endedRooms = await sql`
      UPDATE rooms
      SET status = 'finished', version = version + 1, updated_at = NOW()
      WHERE status <> 'finished'
      RETURNING pin
    `;
    for (const row of endedRooms) {
      invalidateRoomCache(String(row.pin));
    }

    if (mode === "restore_defaults") {
      // Remove all existing quizzes (and cascade rooms/questions/answers/players)
      // then re-seed the starter quizzes cleanly.
      const existing = await sql`SELECT id FROM quizzes`;
      await sql`DELETE FROM quizzes`;
      for (const row of existing) {
        invalidateQuizQuestionsCache(String(row.id));
      }

      for (const qz of SEED_QUIZZES) {
        await sql`
          INSERT INTO quizzes (id, title, description, category, is_default)
          VALUES (${qz.id}, ${qz.title}, ${qz.description}, ${qz.category}, ${qz.isDefault})
          ON CONFLICT (id) DO NOTHING
        `;
        for (const q of qz.questions) {
          const qId = `${qz.id}-q${q.orderIndex}`;
          await sql`
            INSERT INTO questions (
              id, quiz_id, order_idx, prompt, question_type,
              options_json, correct_index, time_limit_sec, points,
              double_points, explanation
            )
            VALUES (
              ${qId}, ${qz.id}, ${q.orderIndex}, ${q.prompt}, ${q.questionType},
              ${JSON.stringify(q.options)}::jsonb, ${q.correctIndex}, ${q.timeLimitSec},
              ${q.points}, ${q.doublePoints}, ${q.explanation}
            )
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }
    }

    invalidateQuizzesListCache();
    const quizzes = await getPublicQuizzes();
    return NextResponse.json({
      ok: true,
      mode,
      endedRoomsCount: endedRooms.length,
      quizzes,
    });
  } catch (err) {
    console.error("POST /api/quizzes/reset error:", err);
    const message = err instanceof Error ? err.message : "";
    if (message.includes("DATABASE_URL is missing")) {
      return NextResponse.json(
        {
          error:
            "Database is not configured (DATABASE_URL is missing in Vercel environment variables).",
        },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { error: "Failed to reset lineup." },
      { status: 500 }
    );
  }
}
