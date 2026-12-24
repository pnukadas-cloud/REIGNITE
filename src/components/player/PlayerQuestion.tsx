"use client";

import { Loader2 } from "lucide-react";
import { OPTION_STYLES } from "@/lib/options-theme";
import type { SafeQuestionView } from "@/lib/types";

export function PlayerQuestion({
  q,
  chosen,
  error,
  secondsLeft,
  submittingChoice,
  handleSubmitChoice,
}: {
  q: SafeQuestionView;
  chosen: number | null;
  error: string;
  secondsLeft: number;
  submittingChoice: number | null;
  handleSubmitChoice: (choiceIdx: number) => void;
}) {
  return (
          <div className="flex-1 flex flex-col justify-between gap-4 animate-fade-up">
            <div className="space-y-2.5">
              <div className="flex items-center gap-1" aria-label={`Round ${q.orderIndex + 1} of ${q.totalQuestions}`}>
                {Array.from({ length: Math.min(q.totalQuestions, 20) }).map((_, seg) => {
                  const done = seg < q.orderIndex;
                  const active = seg === q.orderIndex;
                  return (
                    <span
                      key={seg}
                      className={`h-1.5 flex-1 rounded-full transition-all ${active
                        ? "bg-champagne shadow-[0_0_10px_rgba(209,164,80,0.85)]"
                        : done
                          ? "bg-gold/60"
                          : "bg-ivory/10"
                        }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs font-medium">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-xl bg-card border border-ivory/10 font-tech font-bold text-gold">
                    Round {q.orderIndex + 1} / {q.totalQuestions}
                  </span>
                  {q.doublePoints ? (
                    <span className="px-2.5 py-1 rounded-xl bg-gold/18 border border-gold font-mono font-bold uppercase text-champagne">
                      2x Points
                    </span>
                  ) : null}
                </div>
                <span
                  className={`score-cell px-4 py-1 rounded-xl border text-base tabular-nums ${secondsLeft <= 5
                    ? "bg-no border-no text-ink"
                    : "border-ivory/15 text-champagne"
                    }`}
                >
                  {secondsLeft}s
                </span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-card border border-ivory/10 overflow-hidden p-0.5">
                <div
                  className={`h-full w-full origin-left transition-[transform,background-color] duration-300 rounded-full ${secondsLeft <= 5
                    ? "bg-no"
                    : "bg-gradient-to-r from-copper via-gold to-champagne"
                    }`}
                  style={{
                    transform: `scaleX(${Math.min(1, Math.max(0, secondsLeft / q.timeLimitSec))})`,
                  }}
                />
              </div>
            </div>

            <div className="rounded-2xl surface-glass border border-ivory/10 p-5">
              <p className="font-display text-lg sm:text-xl font-bold text-ivory leading-snug">
                {q.prompt}
              </p>
            </div>

            {error ? (
              <p className="text-sm text-ink text-center bg-no border border-no rounded-xl py-2 px-3">
                {error}
              </p>
            ) : null}

            {chosen !== null ? (
              <div className="flex-1 rounded-2xl surface-gold-card border border-ivory/10 p-8 flex flex-col items-center justify-center text-center gap-4 animate-pop-in">
                <div className="w-16 h-16 rounded-2xl bg-gold/16 border border-gold/45 flex items-center justify-center animate-pulse-gold">
                  <Loader2 className="w-7 h-7 text-champagne animate-spin" strokeWidth={1.75} />
                </div>
                <h2 className="font-display text-2xl font-bold text-ivory">
                  Answer locked in
                </h2>
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-ivory/10 text-sm font-medium text-ivory">
                  <span
                    className={`w-6 h-6 rounded-md font-bold text-xs flex items-center justify-center ${OPTION_STYLES[chosen % OPTION_STYLES.length].badgeBg
                      }`}
                  >
                    {OPTION_STYLES[chosen % OPTION_STYLES.length].symbol}
                  </span>
                  <span>{q.options[chosen]}</span>
                </div>
                <p className="font-mono text-xs text-champagne/60">
                  Waiting for reveal
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 flex-1 content-start">
                {q.options.map((opt, idx) => {
                  const st = OPTION_STYLES[idx % OPTION_STYLES.length];
                  const isBusy = submittingChoice === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={submittingChoice !== null}
                      onClick={() => void handleSubmitChoice(idx)}
                      className={`tactile-pad w-full min-h-[78px] rounded-2xl border-2 px-4 py-4 flex items-center gap-4 text-left disabled:opacity-60 cursor-pointer ${st.bg} ${st.border} ${st.glow}`}
                    >
                      <span
                        className={`w-11 h-11 rounded-xl shrink-0 font-display font-bold text-base flex items-center justify-center ${st.badgeBg}`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.75} />
                        ) : (
                          st.symbol
                        )}
                      </span>
                      <span className="font-display font-bold text-base sm:text-lg text-ivory leading-tight">
                        {opt}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
  );
}
