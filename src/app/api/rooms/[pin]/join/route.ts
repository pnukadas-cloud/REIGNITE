import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { sanitizeAvatarId } from "@/lib/avatars";
import { ensureDatabase, getSql } from "@/lib/db";
import { getRoomState, sanitizeNickname } from "@/lib/game";
import { invalidateRoomCache } from "@/lib/room-cache";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ pin: string }> }
) {
  try {
    await ensureDatabase();
    const { pin } = await ctx.params;
    const body = (await req.json()) as {
      nickname?: string;
      avatar?: string;
      existingPlayerId?: string;
      regNumber?: string;
    };
    const normalizedReg =
      typeof body.regNumber === "string"
        ? body.regNumber.trim().replace(/\s+/g, "").toUpperCase().slice(0, 32) || null
        : null;

    const sql = getSql();
    const roomRows = await sql`
      SELECT pin, locked, status FROM rooms WHERE pin = ${pin}
    `;
    if (roomRows.length === 0) {
      return NextResponse.json(
        { error: "Game PIN not found. Check the code on screen." },
        { status: 404 }
      );
    }

    const room = roomRows[0];
    if (room.status === "finished") {
      return NextResponse.json(
        { error: "This quiz session has already concluded." },
        { status: 409 }
      );
    }

    // Allow reconnect if valid non-kicked existingPlayerId belongs to this room
    if (body.existingPlayerId) {
      const existing = await sql`
        SELECT id, nickname, avatar, kicked, left_at
        FROM players
        WHERE id = ${body.existingPlayerId} AND room_pin = ${pin}
      `;
      if (existing.length > 0) {
        if (existing[0].kicked) {
          return NextResponse.json(
            { error: "You were removed from this room by the host." },
            { status: 403 }
          );
        }
        await sql`
          UPDATE players
          SET
            left_at = NULL,
            last_seen_at = NOW(),
            reg_number = COALESCE(${normalizedReg}::text, reg_number)
          WHERE id = ${body.existingPlayerId} AND room_pin = ${pin}
        `;
        if (existing[0].left_at) {
          await sql`
            UPDATE rooms SET version = version + 1, updated_at = NOW() WHERE pin = ${pin}
          `;
          invalidateRoomCache(pin);
        }
        const state = await getRoomState(pin, {
          playerId: String(existing[0].id),
          bypassCache: true,
        });
        return NextResponse.json({
          playerId: String(existing[0].id),
          nickname: String(existing[0].nickname),
          avatar: sanitizeAvatarId(existing[0].avatar),
          state,
        });
      }
    }

    if (room.locked) {
      return NextResponse.json(
        { error: "Room is currently locked by the host." },
        { status: 403 }
      );
    }

    const nickname = sanitizeNickname(body.nickname ?? "");
    if (nickname.length < 2) {
      return NextResponse.json(
        { error: "Please enter a nickname (at least 2 characters)." },
        { status: 400 }
      );
    }

    const avatar = sanitizeAvatarId(body.avatar);
    const existingByName = await sql`
      SELECT
        id, kicked,
        (left_at IS NULL AND last_seen_at > NOW() - INTERVAL '25 seconds') AS is_active
      FROM players
      WHERE room_pin = ${pin} AND LOWER(nickname) = LOWER(${nickname})
    `;

    let playerId: string;
    if (existingByName.length > 0) {
      const row = existingByName[0];
      if (row.kicked) {
        return NextResponse.json(
          { error: "You were removed from this room by the host." },
          { status: 403 }
        );
      }
      if (row.is_active) {
        return NextResponse.json(
          { error: "That nickname is already active in this room. Try another!" },
          { status: 409 }
        );
      }
      // Former player who left or disconnected — let them rejoin seamlessly
      playerId = String(row.id);
      await sql`
        UPDATE players
        SET
          nickname = ${nickname},
          avatar = ${avatar},
          left_at = NULL,
          last_seen_at = NOW(),
          reg_number = COALESCE(${normalizedReg}::text, reg_number)
        WHERE id = ${playerId} AND room_pin = ${pin}
      `;
    } else {
      playerId = `p-${crypto.randomBytes(6).toString("hex")}`;
      await sql`
        INSERT INTO players (id, room_pin, nickname, avatar, reg_number, left_at, last_seen_at)
        VALUES (${playerId}, ${pin}, ${nickname}, ${avatar}, ${normalizedReg}, NULL, NOW())
      `;
    }

    await sql`
      UPDATE rooms SET version = version + 1, updated_at = NOW() WHERE pin = ${pin}
    `;
    invalidateRoomCache(pin);

    const state = await getRoomState(pin, { playerId, bypassCache: true });
    return NextResponse.json({ playerId, nickname, avatar, state }, { status: 201 });
  } catch (err) {
    console.error("POST /api/rooms/[pin]/join error:", err);
    return NextResponse.json(
      { error: "Failed to join game room." },
      { status: 500 }
    );
  }
}

