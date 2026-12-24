"use client";

import {
  ArrowRight,
  CheckCircle2,
  Trophy,
  Zap,
} from "lucide-react";
import { PlayerAvatar } from "../PlayerAvatar";
import { OPTION_STYLES } from "@/lib/options-theme";
import type { SendControl } from "./control";
import type { SafeQuestionView } from "@/lib/types";
import type { RoomStatePayload } from "@/lib/types";

export function HostQuestion({
  state,
  q,
  busy,
  secondsLeft,
  sendControl,
}: {
  state: RoomStatePayload;
  q: SafeQuestionView;
  busy: boolean;
  secondsLeft: number;
  sendControl: SendControl;
}) {
  const maxVote = Math.max(1, ...(state.optionCounts ?? []));
  return (
          <div className="flex-1 flex flex-col justify-between gap-5 animate-fade-up">
            <div className="space-y-3">
              <div className="flex items-center gap-1.5" aria-label={`Round ${q.orderIndex + 1} of ${q.totalQuestions}`}>
                {Array.from({ length: Math.min(q.totalQuestions, 24) }).map((_, seg) => {
                  const done = seg < q.orderIndex;
                  const active = seg === q.orderIndex;
                  return (
                    <span
                      key={seg}
                      className={`h-1.5 flex-1 rounded-full transition-all ${
                        active
                          ? "bg-champagne shadow-[0_0_10px_rgba(209,164,80,0.85)]"
                          : done
                          ? "bg-gold/65"
                          : "bg-ivory/10"
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="px-4 py-1.5 rounded-xl bg-card border border-ivory/10 font-display font-bold text-sm text-gold">
                    Round <span className="font-tech">{q.orderIndex + 1}/{q.totalQuestions}</span>
                  </span>
                  {q.doublePoints ? (
                    <span className="px-4 py-1.5 rounded-xl bg-gold/18 border border-gold font-mono text-xs font-bold uppercase tracking-wider text-gold inline-flex items-center gap-1.5 shadow-[0_0_20px_-6px_rgba(209,164,80,0.6)]">
                      <Zap className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Double points
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-4">
                  <div className="px-4 py-2 rounded-xl bg-card border border-ivory/10 text-sm flex items-center gap-2">
                    <span className="font-tech font-bold text-ivory tabular-nums">
                      {state.answeredCount} / {state.playerCount}
                    </span>
                    <span className="font-mono text-champagne text-xs">
                      answered
                    </span>
                  </div>

                  {state.status === "question" ? (
                    <div
                      className={`score-cell w-20 h-16 rounded-lg flex items-center justify-center text-3xl transition-colors ${
                        secondsLeft <= 5
                          ? "text-no border-no/60"
                          : "text-champagne border-ivory/15"
                      }`}
                    >
                      {secondsLeft}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {state.status === "question" ? (
              <div className="w-full h-2.5 rounded-full bg-card border border-ivory/10 overflow-hidden p-0.5">
                <div
                  className={`h-full w-full origin-left transition-[transform,background-color] duration-300 rounded-full ${secondsLeft <= 5 ? "bg-no" : "bg-gold"
                    }`}
                  style={{
                    transform: `scaleX(${Math.min(1, Math.max(0, secondsLeft / q.timeLimitSec))})`,
                  }}
                />
              </div>
            ) : null}

            <div className="rounded-2xl surface-glass border border-ivory/10 p-8 sm:p-10 text-center">
              <h2 className="font-display text-2xl sm:text-4xl lg:text-[42px] font-medium text-ivory leading-[1.18] tracking-tight">
                {q.prompt}
              </h2>
            </div>

            {state.status === "reveal" && state.optionCounts ? (
              <div className="rounded-2xl surface-glass border border-ivory/8 p-5 sm:p-6 space-y-5 animate-fade-up">
                {state.fastestPlayer ? (
                  <div className="flex items-center justify-center">
                    <span className="inline-flex items-center gap-2 pl-2 pr-4 py-1.5 rounded-lg bg-edge border border-ivory/10 text-xs sm:text-sm font-medium text-ivory">
                      <PlayerAvatar avatar={state.fastestPlayer.avatar} size="sm" />
                      <Zap className="w-4 h-4 text-gold" strokeWidth={1.5} />
                      Fastest right answer:{" "}
                      <span className="text-ivory">{state.fastestPlayer.nickname}</span>
                      <span className="text-gold tabular-nums">
                        ({(state.fastestPlayer.responseMs / 1000).toFixed(2)}s)
                      </span>
                    </span>
                  </div>
                ) : null}

                <div
                  className={`grid gap-4 items-end h-36 ${q.options.length === 2 ? "grid-cols-2 max-w-xl mx-auto" : "grid-cols-4"
                    }`}
                >
                  {q.options.map((_opt, idx) => {
                    const count = state.optionCounts?.[idx] ?? 0;
                    const pct = Math.max(8, Math.round((count / maxVote) * 100));
                    const isRight = idx === q.correctIndex;
                    const st = OPTION_STYLES[idx % OPTION_STYLES.length];
                    return (
                      <div key={idx} className="flex flex-col items-center h-full justify-end gap-2">
                        <span className="font-display text-lg font-medium text-ivory flex items-center gap-1.5 tabular-nums">
                          {count}
                          {isRight ? (
                            <CheckCircle2 className="w-4 h-4 text-ok" strokeWidth={1.5} />
                          ) : null}
                        </span>
                        <div className="w-full max-w-[96px] bg-card rounded-t-xl h-24 flex items-end overflow-hidden border border-ivory/8 p-1">
                          <div
                            className={`w-full h-full origin-bottom rounded-t-lg transition-[transform,opacity] duration-500 ${st.barBg} ${isRight ? "opacity-100" : "opacity-40"
                              }`}
                            style={{ transform: `scaleY(${(count === 0 ? 5 : pct) / 100})` }}
                          />
                        </div>
                        <span className={`text-xs font-medium ${isRight ? "text-ok" : "text-champagne"}`}>
                          {st.symbol} {st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {q.explanation ? (
                  <p className="pt-4 border-t border-ivory/8 text-sm sm:text-base text-ivory text-center max-w-3xl mx-auto leading-relaxed">
                    {q.explanation}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
              {q.options.map((opt, idx) => {
                const st = OPTION_STYLES[idx % OPTION_STYLES.length];
                const isRevealed = state.status === "reveal";
                const isCorrect = idx === q.correctIndex;
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border-2 border-b-4 p-5 sm:p-6 flex items-center gap-4 transition-[opacity,background-color,border-color,box-shadow] duration-300 ${isRevealed
                      ? isCorrect
                        ? "bg-ok border-ok border-b-ok"
                        : "bg-well border-ivory/8 opacity-40"
                      : `${st.bg} ${st.border} ${st.glow}`
                      }`}
                  >
                    <span
                      className={`w-12 h-12 rounded-xl shrink-0 font-display font-bold text-lg flex items-center justify-center ${st.badgeBg}`}
                    >
                      {st.symbol}
                    </span>
                    <span className={`font-display text-lg sm:text-2xl font-semibold flex-1 leading-snug ${isRevealed && isCorrect ? "text-ink" : "text-ivory"}`}>
                      {opt}
                    </span>
                    {isRevealed && isCorrect ? (
                      <CheckCircle2 className="w-7 h-7 text-ink shrink-0" strokeWidth={1.75} />
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              {state.status === "question" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendControl("reveal")}
                  className="tactile-pad h-12 px-6 rounded-xl bg-card border border-gold/35 border-b-copper hover:border-gold text-ivory font-display font-bold text-sm transition-colors cursor-pointer"
                >
                  Reveal answer
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendControl("leaderboard")}
                  className="btn-shimmer btn-amber-pill tactile-pad border border-champagne/30 border-b-copper h-14 px-8 rounded-xl font-display font-bold tracking-wide text-base inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trophy className="w-5 h-5" strokeWidth={1.75} />
                  <span>Show the standings</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
  );
}
