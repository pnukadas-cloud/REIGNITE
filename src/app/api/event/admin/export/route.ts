import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";
import { escapeCsvCell } from "@/lib/event-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getEventAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Organiser sign-in required." },
      { status: 401 }
    );
  }

  try {
    await ensureEventDatabase();
    const sql = getSql();

    const rows = await sql`
      SELECT
        a.name,
        a.reg_number,
        a.year,
        a.branch,
        a.attendance_status,
        t.name AS team_name,
        t.color_name AS team_color_name,
        a.created_at
      FROM attendees a
      LEFT JOIN teams t ON t.id = a.team_id
      ORDER BY a.created_at ASC
    `;

    const header = [
      "Name",
      "Registration Number",
      "Year",
      "Branch",
      "Attendance Status",
      "Assigned Team",
      "Colour",
      "Check-in Timestamp",
    ]
      .map(escapeCsvCell)
      .join(",");

    const lines = rows.map((row) =>
      [
        String(row.name ?? ""),
        String(row.reg_number ?? ""),
        String(row.year ?? ""),
        String(row.branch ?? ""),
        String(row.attendance_status ?? "pending").toUpperCase(),
        String(row.team_name ?? ""),
        String(row.team_color_name ?? ""),
        new Date(String(row.created_at)).toISOString(),
      ]
        .map(escapeCsvCell)
        .join(",")
    );

    const csv = [header, ...lines].join("\r\n");
    const dateStamp = new Date().toISOString().slice(0, 10);

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="reignite-attendance-${dateStamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/event/admin/export error:", err);
    return NextResponse.json(
      { error: "Failed to export CSV." },
      { status: 500 }
    );
  }
}
