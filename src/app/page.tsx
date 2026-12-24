import { getHostSession } from "@/lib/auth";
import { getPublicQuizzes } from "@/lib/game";
import { HomePortal } from "@/components/HomePortal";
import type { QuizSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getHostSession();
  let initialQuizzes: QuizSummary[] = [];

  try {
    initialQuizzes = await getPublicQuizzes();
  } catch (err) {
    console.error("Failed loading initial quizzes on HomePage:", err);
  }

  return (
    <HomePortal
      initialQuizzes={initialQuizzes}
      initialHostEmail={session?.email ?? null}
    />
  );
}
