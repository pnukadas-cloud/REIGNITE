import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ensureEventDatabase, getSql } from "@/lib/db";
import { getEventAdminSession } from "@/lib/event-auth";
import { getEventOverviewPayload } from "@/lib/event-db";

export const dynamic = "force-dynamic";

type ResetAction = "clear_attendees" | "reset_scores" | "clear_all" | "seed_sample";

const SAMPLE_ATTENDEES = [
  { name: "Aarav Sharma", reg: "2024CS101", year: "1st Year", branch: "CSE" },
  { name: "Ananya Reddy", reg: "2024CS102", year: "1st Year", branch: "CSE" },
  { name: "Rohan Verma", reg: "2023AI201", year: "2nd Year", branch: "CSE (AI & ML)" },
  { name: "Meera Nair", reg: "2023AI202", year: "2nd Year", branch: "CSE (AI & ML)" },
  { name: "Karthik Rao", reg: "2022DS301", year: "3rd Year", branch: "CSE (Data Science)" },
  { name: "Sneha Patel", reg: "2022DS302", year: "3rd Year", branch: "CSE (Data Science)" },
  { name: "Vikram Iyer", reg: "2021EC401", year: "4th Year", branch: "ECE" },
  { name: "Divya Menon", reg: "2021EC402", year: "4th Year", branch: "ECE" },
  { name: "Ishaan Kulkarni", reg: "2024IT103", year: "1st Year", branch: "IT" },
  { name: "Priya Das", reg: "2023CS204", year: "2nd Year", branch: "CSE" },
  { name: "Siddharth Bose", reg: "2022CS305", year: "3rd Year", branch: "CSE" },
  { name: "Neha Gupta", reg: "2024CY104", year: "1st Year", branch: "CSE (Cyber Security)" },
];

export async function POST(req: Request) {
  const session = await getEventAdminSession();
  if (!session) {
    return NextResponse.json(
      { error: "Organiser sign-in required." },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as { action?: ResetAction };
    const action = body.action;

    await ensureEventDatabase();
    const sql = getSql();

    if (action === "clear_attendees") {
      await sql`DELETE FROM attendees`;
    } else if (action === "reset_scores") {
      await sql`DELETE FROM score_logs`;
      await sql`UPDATE teams SET score = 0`;
    } else if (action === "clear_all") {
      await sql`DELETE FROM attendees`;
      await sql`DELETE FROM score_logs`;
      await sql`UPDATE teams SET score = 0`;
    } else if (action === "seed_sample") {
      const teamCheck = await sql`SELECT COUNT(*)::int AS cnt FROM teams`;
      if (Number(teamCheck[0]?.cnt ?? 0) === 0) {
        return NextResponse.json(
          { error: "Configure at least one team before seeding sample attendees." },
          { status: 409 }
        );
      }
      for (const s of SAMPLE_ATTENDEES) {
        const id = `att-demo-${crypto.randomBytes(4).toString("hex")}`;
        const regRows = await sql`
          SELECT * FROM register_attendee_atomic(
            ${id},
            ${s.name},
            ${s.reg},
            ${s.year},
            ${s.branch}
          )
        `;
        const regRow = regRows[0];
        if (regRow && String(regRow.attendee_status) === "pending") {
          try {
            await sql`SELECT * FROM mark_attendee_present_atomic(${String(regRow.attendee_id)})`;
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes("ALL_TEAMS_FULL")) break;
            throw err;
          }
        }
      }
    } else {
      return NextResponse.json(
        { error: "Invalid reset action." },
        { status: 400 }
      );
    }

    const overview = await getEventOverviewPayload(session);
    return NextResponse.json({ ok: true, action, overview });
  } catch (err) {
    console.error("POST /api/event/admin/reset error:", err);
    return NextResponse.json(
      { error: "Failed to run reset utility." },
      { status: 500 }
    );
  }
}
