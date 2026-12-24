import { NextResponse } from "next/server";
import { getEventAdminSession } from "@/lib/event-auth";
import { getEventOverviewPayload } from "@/lib/event-db";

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
    const payload = await getEventOverviewPayload(session);
    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err) {
    console.error("GET /api/event/admin/overview error:", err);
    return NextResponse.json(
      { error: "Failed to load event overview." },
      { status: 500 }
    );
  }
}
