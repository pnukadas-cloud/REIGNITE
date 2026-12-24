import type { Metadata } from "next";
import { isEventPinEnabled } from "@/lib/event-auth";
import { getRoleSession } from "@/lib/rbac-server";
import { CheckinPortal } from "@/components/event/CheckinPortal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Event Check-in · REIGNITE · IEEE CS GITAM",
  description:
    "Scan to check in for REIGNITE and get automatically assigned to a balanced event team.",
};

export default async function CheckinPage() {
  const roleSession = await getRoleSession();
  const pinEnabled = isEventPinEnabled();
  return (
    <CheckinPortal
      initialRoleSession={roleSession}
      pinEnabled={pinEnabled}
    />
  );
}
