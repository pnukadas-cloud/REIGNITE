import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";
import { getEventOverviewPayload } from "@/lib/event-db";

export const dynamic = "force-dynamic";

type AttendanceAction = "present" | "absent" | "pending" | "approve_all";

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
      attendeeId?: string;
      action?: AttendanceAction;
    };

    const action = body.action;
    if (
      action !== "present" &&
      action !== "absent" &&
      action !== "pending" &&
      action !== "approve_all"
    ) {
      return NextResponse.json(
        { error: "Invalid attendance action." },
        { status: 400 }
      );
    }

    await ensureEventDatabase();
    const sql = getSql();

    if (action === "approve_all") {
      const pendingRows = await sql`
        SELECT id
        FROM attendees
        WHERE attendance_status = 'pending'
        ORDER BY created_at ASC
      `;

      let approvedCount = 0;
      let stoppedFull = false;

      for (const row of pendingRows) {
        try {
          await sql`SELECT * FROM mark_attendee_present_atomic(${String(row.id)})`;
          approvedCount += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes("ALL_TEAMS_FULL")) {
            stoppedFull = true;
            break;
          }
          if (msg.includes("NO_TEAMS_CONFIGURED")) {
            return NextResponse.json(
              { error: "Configure at least one team before marking attendance." },
              { status: 409 }
            );
          }
          throw err;
        }
      }

      const overview = await getEventOverviewPayload(session);
      return NextResponse.json({
        ok: true,
        approvedCount,
        stoppedFull,
        overview,
      });
    }

    const attendeeId = String(body.attendeeId ?? "").trim();
    if (!attendeeId) {
      return NextResponse.json(
        { error: "Attendee ID is required." },
        { status: 400 }
      );
    }

    if (action === "present") {
      const rows = await sql`
        SELECT * FROM mark_attendee_present_atomic(${attendeeId})
      `;
      const overview = await getEventOverviewPayload(session);
      return NextResponse.json({
        ok: true,
        assignedTeam: rows[0]
          ? {
              id: String(rows[0].team_id),
              name: String(rows[0].team_name),
              colorName: String(rows[0].team_color_name),
              colorHex: String(rows[0].team_color_hex),
              tableLocation: String(rows[0].team_table_location ?? ""),
            }
          : null,
        overview,
      });
    }

    if (action === "absent") {
      const updated = await sql`
        UPDATE attendees
        SET attendance_status = 'absent', team_id = NULL, marked_present_at = NULL
        WHERE id = ${attendeeId}
        RETURNING id
      `;
      if (updated.length === 0) {
        return NextResponse.json(
          { error: "Attendee not found." },
          { status: 404 }
        );
      }
      const overview = await getEventOverviewPayload(session);
      return NextResponse.json({ ok: true, overview });
    }

    // action === "pending"
    const updated = await sql`
      UPDATE attendees
      SET attendance_status = 'pending', team_id = NULL, marked_present_at = NULL
      WHERE id = ${attendeeId}
      RETURNING id
    `;
    if (updated.length === 0) {
      return NextResponse.json(
        { error: "Attendee not found." },
        { status: 404 }
      );
    }
    const overview = await getEventOverviewPayload(session);
    return NextResponse.json({ ok: true, overview });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("ALL_TEAMS_FULL")) {
      return NextResponse.json(
        {
          error:
            "All teams are full (reached max team size). Add a new team or increase Max Team Size in Settings & QR.",
        },
        { status: 409 }
      );
    }
    if (msg.includes("NO_TEAMS_CONFIGURED")) {
      return NextResponse.json(
        { error: "Configure at least one team before marking attendance." },
        { status: 409 }
      );
    }
    if (msg.includes("ATTENDEE_NOT_FOUND")) {
      return NextResponse.json(
        { error: "Attendee not found." },
        { status: 404 }
      );
    }
    console.error("POST /api/event/admin/attendance error:", err);
    return NextResponse.json(
      { error: "Failed to update attendance." },
      { status: 500 }
    );
  }
}
