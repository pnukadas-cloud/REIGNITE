import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import {
  BRANCH_OPTIONS,
  YEAR_OPTIONS,
  normalizeRegNumber,
  type AttendanceStatus,
  type CheckinResult,
} from "@/lib/event-types";

export const dynamic = "force-dynamic";

const VALID_YEARS = new Set<string>(YEAR_OPTIONS);
const VALID_BRANCHES = new Set<string>(BRANCH_OPTIONS);

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: string;
      regNumber?: string;
      year?: string;
      branch?: string;
    };

    const name = String(body.name ?? "").trim().replace(/\s+/g, " ");
    const regNumber = normalizeRegNumber(String(body.regNumber ?? ""));
    const year = String(body.year ?? "").trim();
    const branch = String(body.branch ?? "").trim();

    if (name.length < 2 || name.length > 100) {
      return NextResponse.json(
        { error: "Please enter your full name (2–100 characters)." },
        { status: 400 }
      );
    }

    if (
      regNumber.length < 4 ||
      regNumber.length > 32 ||
      !/^[A-Z0-9/_-]+$/.test(regNumber)
    ) {
      return NextResponse.json(
        {
          error:
            "Enter a valid registration number (4–32 letters, numbers, or - / _).",
        },
        { status: 400 }
      );
    }

    if (!VALID_YEARS.has(year)) {
      return NextResponse.json(
        { error: "Please select your year of study." },
        { status: 400 }
      );
    }

    if (!VALID_BRANCHES.has(branch)) {
      return NextResponse.json(
        { error: "Please select your branch." },
        { status: 400 }
      );
    }

    await ensureEventDatabase();
    const sql = getSql();
    const attendeeId = `att-${crypto.randomBytes(6).toString("hex")}`;

    const rows = await sql`
      SELECT *
      FROM register_attendee_atomic(
        ${attendeeId},
        ${name},
        ${regNumber},
        ${year},
        ${branch}
      )
    `;

    const row = rows[0];
    if (!row) {
      return NextResponse.json(
        { error: "Could not complete check-in right now. Please try again." },
        { status: 500 }
      );
    }

    const rawStatus = String(row.attendee_status ?? "pending");
    const attendanceStatus: AttendanceStatus =
      rawStatus === "present" || rawStatus === "absent" ? rawStatus : "pending";

    const result: CheckinResult = {
      isDuplicate: Boolean(row.is_duplicate),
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
      status: result.isDuplicate ? 200 : 201,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("NO_TEAMS_CONFIGURED")) {
      return NextResponse.json(
        {
          error:
            "Teams have not been configured yet. Please check with an organiser.",
        },
        { status: 409 }
      );
    }
    if (msg.includes("ALL_TEAMS_FULL")) {
      return NextResponse.json(
        {
          error:
            "All teams have reached the maximum size. Please notify the registration desk.",
        },
        { status: 409 }
      );
    }
    if (msg.includes("DATABASE_URL is missing")) {
      return NextResponse.json(
        {
          error:
            "Database is not configured (DATABASE_URL missing). Please notify an organiser.",
        },
        { status: 500 }
      );
    }
    console.error("POST /api/event/checkin error:", err);
    return NextResponse.json(
      { error: "Check-in failed. Please try again in a moment." },
      { status: 500 }
    );
  }
}
