import { PlayerArena } from "@/components/PlayerArena";

export default async function PlayRoomPage({
  params,
}: {
  params: Promise<{ pin: string }>;
}) {
  const { pin } = await params;
  return <PlayerArena pin={pin} />;
}

