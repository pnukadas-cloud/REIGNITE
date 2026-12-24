import { useEffect, useEffectEvent } from "react";
import type { RoomStatePayload } from "./types";

export function useRoomStream(
  url: string | null,
  onState: (state: RoomStatePayload) => void,
  onNotFound: () => void
) {
  const handleState = useEffectEvent(onState);
  const handleNotFound = useEffectEvent(onNotFound);

  useEffect(() => {
    if (!url) return;
    let closed = false;
    const es = new EventSource(url);
    es.addEventListener("state", (evt) => {
      if (closed) return;
      let next: RoomStatePayload;
      try {
        next = JSON.parse((evt as MessageEvent).data) as RoomStatePayload;
      } catch {
        return;
      }
      handleState(next);
    });
    es.addEventListener("not_found", () => {
      if (!closed) handleNotFound();
    });
    return () => {
      closed = true;
      es.close();
    };
  }, [url]);
}
