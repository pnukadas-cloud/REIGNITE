import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await getEventAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Organiser sign-in required." },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      teamId?: string;
      delta?: number;
      reason?: string;
    };

    const teamId = String(body.teamId ?? "").trim();
    const delta = Number(body.delta);
    const reason = String(body.reason ?? "").trim().slice(0, 120);

    if (!teamId) {
      return NextResponse.json({ error: "Team ID is required." }, { status: 400 });
    }

    if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10000) {
      return NextResponse.json(
        { error: "Points must be a non-zero integer between -10000 and 10000." },
        { status: 400 }
      );
    }

    await ensureEventDatabase();
    const sql = getSql();
    const logId = `sl-${crypto.randomBytes(6).toString("hex")}`;

    // Single atomic CTE updates team score and records the log together
    const rows = await sql`
      WITH upd AS (
        UPDATE teams
        SET score = score + ${delta}
        WHERE id = ${teamId}
        RETURNING id, name, color_name, color_hex, table_location, score, sort_order
      ),
      ins AS (
        INSERT INTO score_logs (id, team_id, delta, reason)
        SELECT ${logId}, upd.id, ${delta}, ${reason}
        FROM upd
        RETURNING id, team_id, delta, reason, created_at
      )
      SELECT
        upd.id AS team_id,
        upd.name AS team_name,
        upd.color_name AS team_color_name,
        upd.color_hex AS team_color_hex,
        upd.score AS team_score,
        ins.id AS log_id,
        ins.delta,
        ins.reason,
        ins.created_at
      FROM upd
      JOIN ins ON ins.team_id = upd.id
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: "Team not found." }, { status: 404 });
    }

    const row = rows[0];
    return NextResponse.json(
      {
        ok: true,
        team: {
          id: String(row.team_id),
          score: Number(row.team_score ?? 0),
        },
        log: {
          id: String(row.log_id),
          teamId: String(row.team_id),
          teamName: String(row.team_name),
          teamColorName: String(row.team_color_name),
          teamColorHex: String(row.team_color_hex),
          delta: Number(row.delta ?? 0),
          reason: String(row.reason ?? ""),
          createdAt: new Date(String(row.created_at)).toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/event/admin/scores error:", err);
    return NextResponse.json(
      { error: "Failed to update score." },
      { status: 500 }
    );
  }
}
