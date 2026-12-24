import { getHostSession } from "@/lib/auth";
import { HostStage } from "@/components/HostStage";

export const dynamic = "force-dynamic";

export default async function HostRoomPage({
  params,
}: {
  params: Promise<{ pin: string }>;
}) {
  const { pin } = await params;
  const session = await getHostSession();
  return (
    <HostStage pin={pin} isAuthenticatedHost={Boolean(session)} />
  );
}
