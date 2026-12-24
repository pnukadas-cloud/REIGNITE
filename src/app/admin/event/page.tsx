import type { Metadata } from "next";
import { getEventAdminSession, isEventPinEnabled } from "@/lib/event-auth";
import { getEventOverviewPayload } from "@/lib/event-db";
import { getRoleSession } from "@/lib/rbac-server";
import { EventAdminAccessGate } from "@/components/event/EventAdminAccessGate";
import type { EventOverviewPayload } from "@/lib/event-types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Event Admin · REIGNITE · IEEE CS GITAM",
  description:
    "Manage event teams, attendance approvals, manual reassignments, CSV exports, and live scoreboard controls.",
};

export default async function EventAdminPage() {
  const session = await getEventAdminSession();
  const roleSession = await getRoleSession();
  const pinEnabled = isEventPinEnabled();
  let initialOverview: EventOverviewPayload | null = null;

  if (session) {
    try {
      initialOverview = await getEventOverviewPayload(session);
    } catch (err) {
      console.error("Failed loading initial event overview:", err);
    }
  }

  return (
    <EventAdminAccessGate
      initialSession={session}
      initialRoleSession={roleSession}
      initialOverview={initialOverview}
      pinEnabled={pinEnabled}
    />
  );
}
