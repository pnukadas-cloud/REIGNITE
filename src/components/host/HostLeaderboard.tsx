"use client";

import {
  ArrowRight,
  Flame,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { PlayerAvatar } from "../PlayerAvatar";
import type { SendControl } from "./control";
import type { RoomStatePayload } from "@/lib/types";

export function HostLeaderboard({
  state,
  busy,
  sendControl,
}: {
  state: RoomStatePayload;
  busy: boolean;
  sendControl: SendControl;
}) {
  return (
          <div className="flex-1 flex flex-col justify-between gap-6 max-w-4xl w-full mx-auto animate-fade-up">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-mono-tech text-xs uppercase tracking-[0.18em] text-gold">
                  After question {state.currentQIdx + 1} of {state.totalQuestions}
                </p>
                <h1 className="font-poster font-extrabold uppercase leading-[0.85] text-6xl sm:text-[88px] text-ivory mt-3">
                  Standings<span className="text-gold">.</span>
                </h1>
              </div>
              {state.showMascot ? (
                <img
                  src="/brand/mascot.png"
                  alt="REIGNITE Mascot"
                  className="w-20 h-20 object-contain"
                />
              ) : null}
            </div>

            <div className="space-y-3 flex-1">
              {state.leaderboard.slice(0, 10).map((entry, idx) => {
                const topScore = Math.max(1, state.leaderboard[0]?.score ?? 1);
                const barPct = Math.max(5, Math.round((entry.score / topScore) * 100));
                return (
                  <div
                    key={entry.playerId}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className={`animate-fade-up tech-scan-card relative isolate overflow-hidden rounded-2xl px-5 py-4 border flex items-center justify-between gap-4 transition ${entry.rank === 1
                      ? "bg-gradient-to-r from-ink via-raised to-well border-gold shadow-[inset_3px_0_0_#D1A450,0_0_28px_-10px_rgba(209,164,80,0.55)]"
                      : entry.rank <= 3
                        ? "bg-raised border-gold/25"
                        : "bg-well border-ivory/10"
                      }`}
                  >
                    <div
                      className="pointer-events-none absolute inset-0 origin-left bg-gradient-to-r from-gold/14 to-transparent transition-transform duration-700"
                      style={{ transform: `scaleX(${barPct / 100})` }}
                    />
                    <div className="relative z-10 flex items-center gap-4 min-w-0">
                      <span
                        className={`w-10 font-tech font-extrabold text-3xl leading-none text-center shrink-0 ${entry.rank === 1 ? "text-champagne" : "text-champagne/60"
                          }`}
                      >
                        {entry.rank}
                      </span>
                      <PlayerAvatar avatar={entry.avatar} size="md" />
                      <span className="font-display font-bold text-lg text-ivory truncate">
                        {entry.nickname}
                      </span>
                      {entry.rankDelta > 0 ? (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-ok border border-ok text-[11px] font-medium text-ink">
                          <TrendingUp className="w-3 h-3" strokeWidth={1.5} />+{entry.rankDelta}
                        </span>
                      ) : entry.rankDelta < 0 ? (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-no border border-no text-[11px] font-medium text-ink">
                          <TrendingDown className="w-3 h-3" strokeWidth={1.5} />
                          {entry.rankDelta}
                        </span>
                      ) : null}
                      {entry.streak >= 2 ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-gold/15 border border-gold/35 font-mono-tech text-xs font-bold text-gold">
                          <Flame className="w-3.5 h-3.5" strokeWidth={1.5} />
                          {entry.streak}x
                        </span>
                      ) : null}
                    </div>

                    <div className="relative z-10 flex items-center gap-4 shrink-0">
                      {entry.lastDelta > 0 ? (
                        <span className="font-mono-tech text-xs sm:text-sm font-bold text-ok tabular-nums">
                          +{entry.lastDelta}
                        </span>
                      ) : null}
                      <span className="score-cell h-12 px-4 rounded-lg inline-flex items-center text-2xl sm:text-3xl text-champagne">
                        {entry.score.toLocaleString("en-US")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendControl("next")}
                className="btn-shimmer btn-amber-pill tactile-pad border border-champagne/30 border-b-copper h-14 px-8 rounded-xl font-display font-bold tracking-wide text-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <span>
                  {state.currentQIdx + 1 >= state.totalQuestions
                    ? "Reveal the podium"
                    : "Next question"}
                </span>
                <ArrowRight className="w-5 h-5" strokeWidth={2} />
              </button>
            </div>
          </div>
  );
}
