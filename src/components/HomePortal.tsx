"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { HostLoginForm } from "./HostLoginForm";
import { Masthead } from "./Masthead";
import { RoleHeader } from "./RoleHeader";
import { StageBackdrop } from "./StageBackdrop";
import { SiteFooter } from "./SiteFooter";
import { JoinCard } from "./home/JoinCard";
import { HostConsole } from "./home/HostConsole";
import { PublicLineup } from "./home/PublicLineup";
import { focusPinInput, scrollToLineup } from "./home/dom";
import { iconBtn } from "./home/buttons";
import {
  STUDENT_SESSION,
  hasPermission,
  isAdminRole,
  type RoleSession,
} from "@/lib/rbac";
import type { QuizSummary } from "@/lib/types";

export function HomePortal({
  initialQuizzes,
  initialRoleSession = STUDENT_SESSION,
  pinEnabled = false,
}: {
  initialQuizzes: QuizSummary[];
  initialRoleSession?: RoleSession;
  pinEnabled?: boolean;
}) {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<QuizSummary[]>(initialQuizzes);
  const [roleSession, setRoleSession] =
    useState<RoleSession>(initialRoleSession);
  const [loginOpen, setLoginOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setQuizzes(initialQuizzes);
  }, [initialQuizzes]);

  useEffect(() => {
    setRoleSession(initialRoleSession);
  }, [initialRoleSession]);

  const isAdmin = isAdminRole(roleSession);
  const canHostQuizzes = hasPermission(roleSession, "room:host");

  async function refreshQuizzes() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/quizzes", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { quizzes: QuizSummary[] };
        setQuizzes(data.quizzes);
      }
    } catch {
      // ignore transient refresh failure
    } finally {
      setTimeout(() => setRefreshing(false), 300);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-hall relative isolate">
      <StageBackdrop waves="hero" />

      <RoleHeader
        session={roleSession}
        pinEnabled={pinEnabled}
        onJoinClick={focusPinInput}
        onLineupClick={scrollToLineup}
        onAuthChange={(nextRole) => {
          if (nextRole === "student") {
            setRoleSession(STUDENT_SESSION);
          }
          router.refresh();
        }}
      />

      <main
        id="top"
        className="flex-1 page-wrap pb-16 flex flex-col gap-16 sm:gap-24"
      >
        <div className="flex flex-col gap-12 sm:gap-16">
          <Masthead />
          <JoinCard
            isHost={canHostQuizzes}
            onHostLogin={() => setLoginOpen(true)}
          />
        </div>

        {/* Lineup (students & event-PIN admins) or full host console (organiser admins) */}
        <section
          id="scheduled-lineup"
          className="rounded-2xl glass-amber-card border border-ivory/10 p-5 sm:p-7 animate-fade-up"
        >
          {canHostQuizzes ? (
            <HostConsole
              quizzes={quizzes}
              setQuizzes={setQuizzes}
              refreshing={refreshing}
              refreshQuizzes={() => void refreshQuizzes()}
              onSessionExpired={() => {
                setRoleSession(STUDENT_SESSION);
                setLoginOpen(true);
              }}
            />
          ) : (
            <PublicLineup
              quizzes={quizzes}
              refreshing={refreshing}
              refreshQuizzes={() => void refreshQuizzes()}
            />
          )}
        </section>
      </main>

      <SiteFooter isHost={isAdmin} canManageQuizzes={canHostQuizzes} />

      {loginOpen ? (
        <div
          className="fixed inset-0 z-50 bg-void/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLoginOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl glass-amber-card border border-ivory/12 p-6 sm:p-8 space-y-6 shadow-[0_24px_64px_rgba(0,0,0,0.75)] animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-ivory">
                  Organiser sign in
                </h2>
                <p className="text-sm text-champagne mt-2">
                  Use an authorised IEEE CS GITAM email to open the quiz studio and host controls.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLoginOpen(false)}
                className={iconBtn}
                aria-label="Close sign in"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <HostLoginForm
              onSuccess={() => {
                setLoginOpen(false);
                router.refresh();
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
