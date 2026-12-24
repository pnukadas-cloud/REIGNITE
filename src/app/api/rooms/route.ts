import { NextResponse } from "next/server";
import { getHostSession } from "@/lib/auth";
import { ensureDatabase, getSql } from "@/lib/db";
import { generatePin, generateSecret, getRoomState } from "@/lib/game";
import { invalidateQuizzesListCache } from "@/lib/room-cache";

export async function POST(req: Request) {
  try {
    const session = await getHostSession();
    if (!session) {
      return NextResponse.json(
        { error: "Organiser login required to launch a live quiz stage." },
        { status: 401 }
      );
    }

    await ensureDatabase();
    const body = (await req.json()) as {
      quizId?: string;
      showMascot?: boolean;
    };

    const quizId = (body.quizId ?? "").trim();
    if (!quizId) {
      return NextResponse.json(
        { error: "quizId is required." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const qz = await sql`SELECT id FROM quizzes WHERE id = ${quizId}`;
    if (qz.length === 0) {
      return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
    }

    let pin = generatePin();
    for (let attempt = 0; attempt < 6; attempt++) {
      const exists = await sql`SELECT pin FROM rooms WHERE pin = ${pin}`;
      if (exists.length === 0) break;
      pin = generatePin();
    }

    const hostSecret = generateSecret();
    await sql`
      INSERT INTO rooms (pin, quiz_id, host_secret, status, current_q_idx, locked, show_mascot, version, host_version)
      VALUES (${pin}, ${quizId}, ${hostSecret}, 'lobby', -1, FALSE, ${Boolean(body.showMascot)}, 1, 1)
    `;

    invalidateQuizzesListCache();
    const state = await getRoomState(pin, { isHost: true, bypassCache: true });
    return NextResponse.json({ pin, hostSecret, state }, { status: 201 });
  } catch (err) {
    console.error("POST /api/rooms error:", err);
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
      { error: "Failed to launch live room." },
      { status: 500 }
    );
  }
}

