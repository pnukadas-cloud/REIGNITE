import { isEventPinEnabled } from "@/lib/event-auth";
import { getPublicQuizzes } from "@/lib/game";
import { getRoleSession } from "@/lib/rbac-server";
import { HomePortal } from "@/components/HomePortal";
import type { QuizSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const roleSession = await getRoleSession();
  const pinEnabled = isEventPinEnabled();
  let initialQuizzes: QuizSummary[] = [];

  try {
    initialQuizzes = await getPublicQuizzes();
  } catch (err) {
    console.error("Failed loading initial quizzes on HomePage:", err);
  }

  return (
    <HomePortal
      initialQuizzes={initialQuizzes}
      initialRoleSession={roleSession}
      pinEnabled={pinEnabled}
    />
  );
}
