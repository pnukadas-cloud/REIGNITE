import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";
import { getEventOverviewPayload } from "@/lib/event-db";

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  const session = await getEventAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Organiser sign-in required." },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      maxTeamSize?: number;
      requireAdminAttendance?: boolean;
    };

    const maxTeamSize = Number(body.maxTeamSize);
    if (
      !Number.isInteger(maxTeamSize) ||
      maxTeamSize < 2 ||
      maxTeamSize > 200
    ) {
      return NextResponse.json(
        { error: "Max team size must be a whole number between 2 and 200." },
        { status: 400 }
      );
    }

    const requireAdminAttendance = Boolean(body.requireAdminAttendance);

    await ensureEventDatabase();
    const sql = getSql();

    await sql`
      INSERT INTO event_settings (id, max_team_size, require_admin_attendance, updated_at)
      VALUES (1, ${maxTeamSize}, ${requireAdminAttendance}, NOW())
      ON CONFLICT (id) DO UPDATE SET
        max_team_size = EXCLUDED.max_team_size,
        require_admin_attendance = EXCLUDED.require_admin_attendance,
        updated_at = NOW()
    `;

    const overview = await getEventOverviewPayload(session);
    return NextResponse.json(overview);
  } catch (err) {
    console.error("PUT /api/event/admin/settings error:", err);
    return NextResponse.json(
      { error: "Failed to save event settings." },
      { status: 500 }
    );
  }
}
