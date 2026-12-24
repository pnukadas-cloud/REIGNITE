import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import {
  normalizeRegNumber,
  type AttendanceStatus,
  type CheckinResult,
} from "@/lib/event-types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const rawReg = url.searchParams.get("regNumber") ?? "";
    const regNumber = normalizeRegNumber(rawReg);

    if (!regNumber || regNumber.length < 4) {
      return NextResponse.json(
        { error: "Valid registration number required." },
        { status: 400 }
      );
    }

    await ensureEventDatabase();
    const sql = getSql();

    const rows = await sql`
      SELECT
        a.id AS attendee_id,
        a.name AS attendee_name,
        a.reg_number AS attendee_reg_number,
        a.year AS attendee_year,
        a.branch AS attendee_branch,
        a.attendance_status AS attendee_status,
        a.created_at AS attendee_created_at,
        a.marked_present_at AS attendee_marked_present_at,
        t.id AS team_id,
        t.name AS team_name,
        t.color_name AS team_color_name,
        t.color_hex AS team_color_hex,
        t.table_location AS team_table_location,
        t.score AS team_score,
        t.sort_order AS team_sort_order
      FROM attendees a
      LEFT JOIN teams t ON t.id = a.team_id
      WHERE a.reg_number = ${regNumber}
      LIMIT 1
    `;

    const row = rows[0];
    if (!row) {
      return NextResponse.json(
        { error: "Registration not found." },
        { status: 404 }
      );
    }

    const rawStatus = String(row.attendee_status ?? "pending");
    const attendanceStatus: AttendanceStatus =
      rawStatus === "present" || rawStatus === "absent" ? rawStatus : "pending";

    const result: CheckinResult = {
      isDuplicate: true,
      attendee: {
        id: String(row.attendee_id),
        name: String(row.attendee_name),
        regNumber: String(row.attendee_reg_number),
        year: String(row.attendee_year),
        branch: String(row.attendee_branch),
        attendanceStatus,
        teamId: row.team_id ? String(row.team_id) : null,
        createdAt: new Date(String(row.attendee_created_at)).toISOString(),
        markedPresentAt: row.attendee_marked_present_at
          ? new Date(String(row.attendee_marked_present_at)).toISOString()
          : null,
      },
      team: row.team_id
        ? {
            id: String(row.team_id),
            name: String(row.team_name),
            colorName: String(row.team_color_name),
            colorHex: String(row.team_color_hex),
            tableLocation: String(row.team_table_location ?? ""),
            score: Number(row.team_score ?? 0),
            sortOrder: Number(row.team_sort_order ?? 0),
          }
        : null,
    };

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  } catch (err) {
    console.error("GET /api/event/status error:", err);
    return NextResponse.json(
      { error: "Could not check status." },
      { status: 500 }
    );
  }
}
