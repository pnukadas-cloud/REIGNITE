import { NextResponse } from "next/server";
import { getScoreboardPayload } from "@/lib/event-db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = await getScoreboardPayload();
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err) {
    console.error("GET /api/event/scoreboard error:", err);
    return NextResponse.json(
      { error: "Failed to load scoreboard." },
      { status: 500 }
    );
  }
}
