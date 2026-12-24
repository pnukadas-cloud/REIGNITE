"use client";

import {
  CheckCircle2,
  TrendingUp,
  XCircle,
  Zap,
} from "lucide-react";
import type { RoomStatePayload, SafeQuestionView } from "@/lib/types";

export function PlayerReveal({
  me,
  q,
  chosen,
}: {
  me: RoomStatePayload["me"];
  q: SafeQuestionView;
  chosen: number | null;
}) {
  return (
          <div
            className={`animate-pop-in rounded-2xl bg-raised border border-ivory/8 border-t-4 p-8 text-center space-y-5 ${me?.lastCorrect ? "border-t-ok" : "border-t-no"
              }`}
          >
            <div className="flex justify-center">
              {me?.lastCorrect ? (
                <div className="w-16 h-16 rounded-2xl bg-ok border border-ok flex items-center justify-center">
                  <CheckCircle2 className="w-10 h-10 text-ink" strokeWidth={1.5} />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-no border border-no flex items-center justify-center">
                  <XCircle className="w-10 h-10 text-ink" strokeWidth={1.5} />
                </div>
              )}
            </div>

            <div>
              <h2 className="font-display text-3xl font-bold text-ivory">
                {me?.lastCorrect
                  ? "Spot on"
                  : chosen === null
                    ? "Time's up"
                    : "Not quite"}
              </h2>
              {me?.lastCorrect ? (
                <div className="space-y-1.5 mt-2">
                  <p className="font-burst font-extrabold text-5xl sm:text-6xl leading-none text-gold-shimmer pt-2 tabular-nums">
                    +{me.lastDelta.toLocaleString("en-US")}
                  </p>
                  <p className="font-mono text-xs text-champagne">points</p>
                  {me.lastResponseMs ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-ok border border-ok text-xs text-ink font-medium tabular-nums">
                      <Zap className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Answered in {(me.lastResponseMs / 1000).toFixed(2)}s
                    </span>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-ivory mt-2">
                  Correct answer:{" "}
                  <strong className="text-ok">
                    {q.correctIndex !== undefined
                      ? q.options[q.correctIndex]
                      : ""}
                  </strong>
                </p>
              )}
            </div>

            {me && me.rankDelta > 0 ? (
              <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-ok border border-ok text-xs font-medium text-ink">
                <TrendingUp className="w-3.5 h-3.5" strokeWidth={1.5} />
                Climbed {me.rankDelta} {me.rankDelta === 1 ? "spot" : "spots"}
              </div>
            ) : null}

            {q.explanation ? (
              <p className="text-xs sm:text-sm text-ivory bg-deep/65 rounded-2xl p-4 border border-ivory/8 leading-relaxed">
                {q.explanation}
              </p>
            ) : null}

            <div className="pt-2 flex items-center justify-center gap-6 rounded-2xl bg-deep/65 py-4 px-4 border border-gold/20">
              <div>
                <span className="block font-mono-tech text-[10px] uppercase tracking-[0.16em] text-champagne">
                  Your rank
                </span>
                <span className="font-tech font-bold text-2xl text-ivory tabular-nums">
                  #{me?.rank ?? "-"}
                </span>
              </div>
              <div className="h-8 w-px bg-gold/20" />
              <div>
                <span className="block font-mono-tech text-[10px] uppercase tracking-[0.16em] text-champagne">
                  Total score
                </span>
                <span className="font-tech font-bold text-2xl text-gold tabular-nums">
                  {(me?.score ?? 0).toLocaleString()}
                </span>
              </div>
            </div>

            {me?.aheadGap ? (
              <p className="text-xs text-ivory bg-raised/80 border border-ivory/8 rounded-xl py-2 px-3">
                Only{" "}
                <strong className="text-gold">
                  {me.aheadGap.pointsBehind.toLocaleString()} pts
                </strong>{" "}
                behind <strong>{me.aheadGap.nickname}</strong> (#{me.aheadGap.rank})
              </p>
            ) : null}
          </div>
  );
}
