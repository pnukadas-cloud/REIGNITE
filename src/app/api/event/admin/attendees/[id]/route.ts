import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const session = await getEventAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Organiser sign-in required." },
      { status: 401 }
    );
  }

  try {
    const { id } = await ctx.params;
    const body = (await req.json()) as { teamId?: string };
    const teamId = String(body.teamId ?? "").trim();

    if (!teamId) {
      return NextResponse.json(
        { error: "Target team ID is required." },
        { status: 400 }
      );
    }

    await ensureEventDatabase();
    const sql = getSql();

    const teamCheck = await sql`SELECT id, name, color_name, color_hex, table_location FROM teams WHERE id = ${teamId}`;
    if (teamCheck.length === 0) {
      return NextResponse.json({ error: "Target team not found." }, { status: 404 });
    }

    const updated = await sql`
      UPDATE attendees
      SET
        team_id = ${teamId},
        attendance_status = 'present',
        marked_present_at = COALESCE(marked_present_at, NOW())
      WHERE id = ${id}
      RETURNING id, name, reg_number, year, branch, attendance_status, team_id, created_at, marked_present_at
    `;

    if (updated.length === 0) {
      return NextResponse.json({ error: "Attendee not found." }, { status: 404 });
    }

    const row = updated[0];
    const team = teamCheck[0];
    return NextResponse.json({
      ok: true,
      attendee: {
        id: String(row.id),
        name: String(row.name),
        regNumber: String(row.reg_number),
        year: String(row.year),
        branch: String(row.branch),
        attendanceStatus: "present",
        teamId: String(team.id),
        teamName: String(team.name),
        teamColorName: String(team.color_name),
        teamColorHex: String(team.color_hex),
        tableLocation: String(team.table_location ?? ""),
        createdAt: new Date(String(row.created_at)).toISOString(),
        markedPresentAt: row.marked_present_at
          ? new Date(String(row.marked_present_at)).toISOString()
          : null,
      },
    });
  } catch (err) {
    console.error("PATCH /api/event/admin/attendees/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to reassign attendee." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const session = await getEventAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Organiser sign-in required." },
      { status: 401 }
    );
  }

  try {
    const { id } = await ctx.params;
    await ensureEventDatabase();
    const sql = getSql();

    const deleted = await sql`
      DELETE FROM attendees
      WHERE id = ${id}
      RETURNING id
    `;

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Attendee not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: String(deleted[0].id) });
  } catch (err) {
    console.error("DELETE /api/event/admin/attendees/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to remove attendee." },
      { status: 500 }
    );
  }
}
