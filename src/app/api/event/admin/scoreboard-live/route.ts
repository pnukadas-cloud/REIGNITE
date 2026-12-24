import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";
import { getEventOverviewPayload, getScoreboardPayload } from "@/lib/event-db";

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
    const body = (await req.json()) as { live?: boolean };
    const live = Boolean(body.live);

    await ensureEventDatabase();
    const sql = getSql();

    await sql`
      INSERT INTO event_settings (id, max_team_size, require_admin_attendance, scoreboard_live, updated_at)
      VALUES (1, 8, FALSE, ${live}, NOW())
      ON CONFLICT (id) DO UPDATE SET
        scoreboard_live = EXCLUDED.scoreboard_live,
        updated_at = NOW()
    `;

    const [scoreboard, overview] = await Promise.all([
      getScoreboardPayload(),
      getEventOverviewPayload(session),
    ]);

    return NextResponse.json({
      ok: true,
      scoreboardLive: live,
      scoreboard,
      overview,
    });
  } catch (err) {
    console.error("POST /api/event/admin/scoreboard-live error:", err);
    return NextResponse.json(
      { error: "Failed to toggle scoreboard." },
      { status: 500 }
    );
  }
}
