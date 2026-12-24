import type { Metadata } from "next";
import { getEventAdminSession, isEventPinEnabled } from "@/lib/event-auth";
import { getScoreboardPayload } from "@/lib/event-db";
import { LiveScoreboard } from "@/components/event/LiveScoreboard";
import type { ScoreboardPayload } from "@/lib/event-types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Live Scoreboard · REIGNITE · IEEE CS GITAM",
  description:
    "Projector-ready live team scoreboard with real-time updates for REIGNITE.",
};

export default async function ScoreboardPage() {
  const session = await getEventAdminSession();
  const pinEnabled = isEventPinEnabled();

  let initialData: ScoreboardPayload = {
    teams: [],
    recentLogs: [],
    totalAttendees: 0,
    updatedAt: new Date().toISOString(),
  };

  try {
    initialData = await getScoreboardPayload();
  } catch (err) {
    console.error("Failed loading initial scoreboard:", err);
  }

  return (
    <LiveScoreboard
      initialData={initialData}
      initialAuthorized={Boolean(session)}
      pinEnabled={pinEnabled}
    />
  );
}
