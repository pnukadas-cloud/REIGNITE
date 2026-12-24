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

    // Step 2 ONLY marks attendance — teams are formed later via POST /api/event/admin/form-teams.
    if (action === "approve_all") {
      const updated = await sql`
        UPDATE attendees
        SET
          attendance_status = 'present',
          marked_present_at = COALESCE(marked_present_at, NOW())
        WHERE attendance_status = 'pending'
        RETURNING id
      `;
      const overview = await getEventOverviewPayload(session);
      return NextResponse.json({
        ok: true,
        approvedCount: updated.length,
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
      const updated = await sql`
        UPDATE attendees
        SET
          attendance_status = 'present',
          marked_present_at = COALESCE(marked_present_at, NOW())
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
    console.error("POST /api/event/admin/attendance error:", err);
    return NextResponse.json(
      { error: "Failed to update attendance." },
      { status: 500 }
    );
  }
}
