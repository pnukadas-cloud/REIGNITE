import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";

export const dynamic = "force-dynamic";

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

    // Atomic undo: delete the log row and revert its exact delta in one statement
    const rows = await sql`
      WITH del AS (
        DELETE FROM score_logs
        WHERE id = ${id}
        RETURNING id, team_id, delta
      ),
      upd AS (
        UPDATE teams t
        SET score = t.score - del.delta
        FROM del
        WHERE t.id = del.team_id
        RETURNING t.id, t.score
      )
      SELECT
        del.id AS log_id,
        del.team_id,
        del.delta,
        upd.score AS team_score
      FROM del
      JOIN upd ON upd.id = del.team_id
    `;

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Score log entry not found or already undone." },
        { status: 404 }
      );
    }

    const row = rows[0];
    return NextResponse.json({
      ok: true,
      undoneLogId: String(row.log_id),
      team: {
        id: String(row.team_id),
        score: Number(row.team_score ?? 0),
      },
    });
  } catch (err) {
    console.error("DELETE /api/event/admin/scores/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to undo score entry." },
      { status: 500 }
    );
  }
}
