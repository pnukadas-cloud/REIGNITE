import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";
import { getEventOverviewPayload } from "@/lib/event-db";
import { isValidHexColor } from "@/lib/event-types";

export const dynamic = "force-dynamic";

interface IncomingTeam {
  id?: string;
  name?: string;
  colorName?: string;
  colorHex?: string;
  tableLocation?: string;
  sortOrder?: number;
}

export async function PUT(req: Request) {
  const session = await getEventAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Organiser sign-in required." },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as { teams?: IncomingTeam[] };
    const incoming = body.teams;

    if (!Array.isArray(incoming) || incoming.length < 2 || incoming.length > 32) {
      return NextResponse.json(
        { error: "Configure between 2 and 32 teams." },
        { status: 400 }
      );
    }

    const sanitized = incoming.map((t, idx) => {
      const id = (t.id ?? "").trim() || `team-${crypto.randomBytes(4).toString("hex")}`;
      const name = String(t.name ?? "").trim();
      const colorName = String(t.colorName ?? "").trim();
      const colorHex = String(t.colorHex ?? "").trim().toUpperCase();
      const tableLocation = String(t.tableLocation ?? "").trim();
      return {
        id,
        name,
        colorName,
        colorHex,
        tableLocation,
        sortOrder: idx,
      };
    });

    for (const t of sanitized) {
      if (t.name.length < 1 || t.name.length > 48) {
        return NextResponse.json(
          { error: "Every team must have a name (1–48 characters)." },
          { status: 400 }
        );
      }
      if (t.colorName.length < 1 || t.colorName.length > 24) {
        return NextResponse.json(
          { error: `Team "${t.name}" needs a colour label (e.g. Blue).` },
          { status: 400 }
        );
      }
      if (!isValidHexColor(t.colorHex)) {
        return NextResponse.json(
          { error: `Team "${t.name}" has an invalid hex colour (${t.colorHex}).` },
          { status: 400 }
        );
      }
    }

    const idSet = new Set(sanitized.map((t) => t.id));
    if (idSet.size !== sanitized.length) {
      return NextResponse.json(
        { error: "Duplicate team IDs detected." },
        { status: 400 }
      );
    }

    await ensureEventDatabase();
    const sql = getSql();

    // Prevent deleting any team that still has checked-in attendees
    const existingRows = await sql`
      SELECT
        t.id, t.name,
        COUNT(a.id)::int AS member_count
      FROM teams t
      LEFT JOIN attendees a ON a.team_id = t.id
      GROUP BY t.id
    `;

    const toDelete: string[] = [];
    for (const row of existingRows) {
      const existingId = String(row.id);
      if (!idSet.has(existingId)) {
        const count = Number(row.member_count ?? 0);
        if (count > 0) {
          return NextResponse.json(
            {
              error: `Cannot remove "${String(row.name)}" because it still has ${count} attendee${count === 1 ? "" : "s"}. Reassign them first or reset test data.`,
            },
            { status: 409 }
          );
        }
        toDelete.push(existingId);
      }
    }

    for (const delId of toDelete) {
      await sql`DELETE FROM teams WHERE id = ${delId}`;
    }

    for (const t of sanitized) {
      await sql`
        INSERT INTO teams (id, name, color_name, color_hex, table_location, score, sort_order)
        VALUES (${t.id}, ${t.name}, ${t.colorName}, ${t.colorHex}, ${t.tableLocation}, 0, ${t.sortOrder})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          color_name = EXCLUDED.color_name,
          color_hex = EXCLUDED.color_hex,
          table_location = EXCLUDED.table_location,
          sort_order = EXCLUDED.sort_order
      `;
    }

    const overview = await getEventOverviewPayload(session);
    return NextResponse.json(overview);
  } catch (err) {
    console.error("PUT /api/event/admin/teams error:", err);
    return NextResponse.json(
      { error: "Failed to save team settings." },
      { status: 500 }
    );
  }
}
