import { NextResponse } from "next/server";
import { ensureDatabase, getSql } from "@/lib/db";
import { invalidateRoomCache } from "@/lib/room-cache";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ pin: string }> }
) {
  try {
    await ensureDatabase();
    const { pin } = await ctx.params;

    let playerId = "";
    try {
      const raw = await req.text();
      if (raw) {
        const parsed = JSON.parse(raw) as { playerId?: string };
        playerId = String(parsed.playerId ?? "").trim();
      }
    } catch {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    if (!playerId) {
      return NextResponse.json(
        { error: "playerId is required." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const updated = await sql`
      UPDATE players
      SET left_at = NOW()
      WHERE id = ${playerId} AND room_pin = ${pin} AND left_at IS NULL
      RETURNING id
    `;

    if (updated.length > 0) {
      await sql`
        UPDATE rooms
        SET version = version + 1, updated_at = NOW()
        WHERE pin = ${pin}
      `;
      invalidateRoomCache(pin);
    }

    return NextResponse.json({ ok: true, left: updated.length > 0 });
  } catch (err) {
    console.error("POST /api/rooms/[pin]/leave error:", err);
    return NextResponse.json(
      { error: "Failed to leave room." },
      { status: 500 }
    );
  }
}

