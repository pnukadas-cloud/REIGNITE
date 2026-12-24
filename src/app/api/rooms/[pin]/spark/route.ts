import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { sanitizeAvatarId } from "@/lib/avatars";
import { ensureDatabase, getSql } from "@/lib/db";
import { invalidateRoomCache } from "@/lib/room-cache";
import type { SparkKind } from "@/lib/types";

const ALLOWED_SPARKS = new Set<SparkKind>(["bolt", "flame", "rocket", "clap"]);

export async function POST(
  req: Request,
  ctx: { params: Promise<{ pin: string }> }
) {
  try {
    await ensureDatabase();
    const { pin } = await ctx.params;
    const body = (await req.json()) as {
      playerId?: string;
      kind?: SparkKind;
    };

    const playerId = (body.playerId ?? "").trim();
    const kind = body.kind;
    if (!playerId || !kind || !ALLOWED_SPARKS.has(kind)) {
      return NextResponse.json({ error: "Invalid spark." }, { status: 400 });
    }

    const sql = getSql();
    const pRows = await sql`
      UPDATE players
      SET left_at = NULL, last_seen_at = NOW()
      WHERE id = ${playerId} AND room_pin = ${pin} AND kicked = FALSE
      RETURNING id, nickname, avatar
    `;
    if (pRows.length === 0) {
      return NextResponse.json({ error: "Player not in room." }, { status: 403 });
    }

    const id = `sp-${crypto.randomBytes(5).toString("hex")}`;
    const nickname = String(pRows[0].nickname);
    const avatar = sanitizeAvatarId(pRows[0].avatar);

    // Rate-guard duplicate floods (<700ms per player) & bump host_version only so
    // only the projector updates sparks while 100 student phones remain undisturbed.
    const writeRows = await sql`
      WITH ins AS (
        INSERT INTO sparks (id, room_pin, nickname, avatar, kind)
        SELECT ${id}, ${pin}, ${nickname}, ${avatar}, ${kind}
        WHERE NOT EXISTS (
          SELECT 1 FROM sparks
          WHERE room_pin = ${pin}
            AND nickname = ${nickname}
            AND created_at > NOW() - INTERVAL '700 milliseconds'
        )
        RETURNING id
      ),
      upd_r AS (
        UPDATE rooms
        SET host_version = COALESCE(host_version, 1) + 1, updated_at = NOW()
        WHERE pin = ${pin} AND EXISTS (SELECT 1 FROM ins)
        RETURNING host_version
      )
      SELECT (SELECT id FROM ins) AS inserted_id
    `;

    const insertedId = writeRows[0]?.inserted_id;
    if (insertedId) {
      invalidateRoomCache(pin);
    }

    return NextResponse.json({
      ok: true,
      id: insertedId ? String(insertedId) : id,
      throttled: !insertedId,
    });
  } catch (err) {
    console.error("POST /api/rooms/[pin]/spark error:", err);
    return NextResponse.json({ error: "Failed to send spark." }, { status: 500 });
  }
}
