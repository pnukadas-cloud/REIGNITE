import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";
import { getEventOverviewPayload } from "@/lib/event-db";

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
    const body = (await req.json().catch(() => ({}))) as {
      reshuffle?: boolean;
    };
    const reshuffle = Boolean(body.reshuffle);

    await ensureEventDatabase();
    const sql = getSql();

    const rows = await sql`
      SELECT assigned_count, skipped_full_count, remaining_unassigned
      FROM form_teams_for_present_atomic(${reshuffle})
    `;

    const result = rows[0] ?? {
      assigned_count: 0,
      skipped_full_count: 0,
      remaining_unassigned: 0,
    };

    const overview = await getEventOverviewPayload(session);
    return NextResponse.json({
      ok: true,
      reshuffle,
      assignedCount: Number(result.assigned_count ?? 0),
      skippedFullCount: Number(result.skipped_full_count ?? 0),
      remainingUnassigned: Number(result.remaining_unassigned ?? 0),
      overview,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("NO_TEAMS_CONFIGURED")) {
      return NextResponse.json(
        { error: "Configure at least one team before forming teams." },
        { status: 409 }
      );
    }
    console.error("POST /api/event/admin/form-teams error:", err);
    return NextResponse.json(
      { error: "Failed to form teams." },
      { status: 500 }
    );
  }
}
