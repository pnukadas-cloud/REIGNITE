import { NextResponse } from "next/server";
import { getHostSession } from "@/lib/auth";
import { ensureDatabase, getSql } from "@/lib/db";
import { getRoomState } from "@/lib/game";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ pin: string }> }
) {
  try {
    await ensureDatabase();
    const { pin } = await ctx.params;
    const url = new URL(req.url);
    const playerId = url.searchParams.get("playerId");
    const hostSecret = req.headers.get("x-host-secret") ?? url.searchParams.get("hostSecret");

    let isHost = false;
    if (hostSecret) {
      const sql = getSql();
      const rows = await sql`SELECT host_secret FROM rooms WHERE pin = ${pin}`;
      if (rows.length > 0 && String(rows[0].host_secret) === hostSecret) {
        isHost = true;
      }
    } else if (!playerId && (await getHostSession())) {
      isHost = true;
    }

    const state = await getRoomState(pin, { playerId, isHost, bypassCache: true });
    if (!state) {
      return NextResponse.json({ error: "Game PIN not found." }, { status: 404 });
    }
    return NextResponse.json({ state });
  } catch (err) {
    console.error("GET /api/rooms/[pin]/state error:", err);
    return NextResponse.json(
      { error: "Failed to fetch room state." },
      { status: 500 }
    );
  }
}

