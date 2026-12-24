"use client";

import { useState } from "react";
import { ChevronRight, RefreshCw } from "lucide-react";
import { QuizBannerSlot } from "../QuizBannerSlot";
import type { QuizSummary } from "@/lib/types";
import { focusPinInput } from "./dom";
import { quietBtn } from "./buttons";

export function PublicLineup({
  quizzes,
  refreshing,
  refreshQuizzes,
}: {
  quizzes: QuizSummary[];
  refreshing: boolean;
  refreshQuizzes: () => void;
}) {
  const [scheduleNotice, setScheduleNotice] = useState("");
  const [showAllSchedule, setShowAllSchedule] = useState(false);
  const displayedPublicQuizzes =
    showAllSchedule || quizzes.length <= 3 ? quizzes : quizzes.slice(0, 3);

  function handleParticipantQuizTap(qz: QuizSummary) {
    setScheduleNotice(
      qz.isLive
        ? `${qz.title} is live. Enter the 6-digit PIN from the projector to join.`
        : `${qz.title} has ${qz.questionCount} questions. The PIN shows up on the projector when the host opens the stage.`
    );
    focusPinInput();
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div>
          <p className="font-mono text-xs text-gold">
            Tonight&apos;s lineup
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-ivory mt-1">
            Quizzes from IEEE CS GITAM
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshQuizzes()}
            className={quietBtn}
          >
            <RefreshCw
              className={`w-4 h-4 text-gold ${refreshing ? "animate-spin" : ""}`}
              strokeWidth={1.5}
            />
            <span>Refresh</span>
          </button>
          {quizzes.length > 3 ? (
            <button
              type="button"
              onClick={() => setShowAllSchedule((s) => !s)}
              className={quietBtn}
            >
              <span>{showAllSchedule ? "Show fewer" : "Show all"}</span>
              <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          ) : null}
        </div>
      </div>

      {scheduleNotice ? (
        <p className="mb-4 rounded-xl bg-raised border border-gold/40 px-4 py-3 text-sm text-champagne animate-pop-in">
          {scheduleNotice}
        </p>
      ) : null}

      <div className="ruled border-y border-ivory/10 max-h-[400px] overflow-y-auto">
        {displayedPublicQuizzes.length === 0 ? (
          <p className="py-12 text-center text-sm text-champagne">
            Nothing scheduled yet. Check back closer to the event
          </p>
        ) : (
          displayedPublicQuizzes.map((qz) => {
            const estMinutes = Math.max(1, Math.ceil((qz.questionCount * 22) / 60));
            return (
              <button
                key={qz.id}
                type="button"
                onClick={() => handleParticipantQuizTap(qz)}
                className="tech-scan-card group w-full text-left py-4 px-2 sm:px-3 rounded-xl hover:bg-raised/90 transition-colors flex items-center justify-between gap-4 sm:gap-6 cursor-pointer"
              >
                <QuizBannerSlot
                  quizId={qz.id}
                  quizTitle={qz.title}
                  bannerUrl={qz.bannerUrl}
                  active={Boolean(qz.isLive)}
                />

                <div className="min-w-0 flex-1">
                  <h3 className="font-display font-bold text-ivory group-hover:text-ivory text-lg sm:text-xl truncate transition-colors">
                    {qz.title}
                  </h3>
                  <p className="mt-2 font-mono text-xs text-champagne/60 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="px-2 py-0.5 rounded bg-raised border border-gold/30 text-gold text-[10px] font-semibold uppercase tracking-wider">
                      {qz.category}
                    </span>
                    <span>
                      {qz.questionCount} {qz.questionCount === 1 ? "round" : "rounds"}
                    </span>
                    <span>~{estMinutes} min</span>
                  </p>
                  {qz.description ? (
                    <p className="text-sm text-champagne line-clamp-1 mt-1">
                      {qz.description}
                    </p>
                  ) : null}
                </div>

                <span className="shrink-0 hidden sm:inline-flex items-center gap-2 font-mono text-xs">
                  {qz.isLive ? (
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-ok border border-ok text-ink font-semibold">
                      <span className="w-2 h-2 rounded-full bg-ink animate-pulse" />
                      Live now
                    </span>
                  ) : (
                    <span className="text-champagne/60 group-hover:text-champagne transition-colors inline-flex items-center gap-1.5">
                      Scheduled
                      <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                    </span>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>

      <p className="mt-4 text-sm text-champagne/60">
        Questions unlock on your phone the moment the host opens a round.
      </p>
    </>
  );
}
