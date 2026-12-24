"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import confetti from "canvas-confetti";
import { ArrowRight, Crown, Download } from "lucide-react";
import { PlayerAvatar } from "../PlayerAvatar";
import { PALETTE } from "@/lib/palette";
import type { LeaderboardEntry, RoomStatePayload } from "@/lib/types";

const TOWER_MS = 800;
const WINNER_LANDS_MS = 1700 + TOWER_MS;

const STEPS = [
  { place: 2, delay: 900, tower: "h-40 podium-silver border border-champagne/25", digit: "text-5xl sm:text-6xl text-champagne" },
  { place: 1, delay: 1700, tower: "h-56 podium-gold border-2 border-gold", digit: "text-6xl sm:text-8xl text-gold-shimmer" },
  { place: 3, delay: 200, tower: "h-28 podium-bronze border border-copper/30", digit: "text-4xl sm:text-5xl text-gold" },
] as const;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useCountUp(target: number, delayMs: number) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(target);
      return;
    }
    let frame = 0;
    const startAt = performance.now() + delayMs;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - startAt) / 900));
      setValue(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, delayMs]);
  return value;
}

function exportResultsCsv(state: RoomStatePayload) {
  const rows = [
    ["Rank", "Nickname", "Score", "Current Streak", "Best Streak"],
    ...state.leaderboard.map((e) => [
      String(e.rank),
      `"${e.nickname.replace(/"/g, '""')}"`,
      String(e.score),
      String(e.streak),
      String(e.bestStreak),
    ]),
  ];
  const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `reignite-quiz-${state.pin}-results.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function PodiumStep({
  entry,
  step,
}: {
  entry: LeaderboardEntry | undefined;
  step: (typeof STEPS)[number];
}) {
  const score = useCountUp(entry?.score ?? 0, step.delay + TOWER_MS * 0.6);
  const isWinner = step.place === 1;
  const timing = {
    "--rise-delay": `${step.delay}ms`,
    "--arrive-delay": `${step.delay + TOWER_MS * 0.6}ms`,
  } as CSSProperties;

  return (
    <div className="relative flex flex-col items-center" style={timing}>
      {isWinner ? <span aria-hidden className="podium-spotlight" /> : null}
      {entry ? (
        <div className="podium-arrive relative flex flex-col items-center w-full">
          {isWinner ? (
            <div className="podium-crown clip-chamfer w-11 h-11 bg-gold/20 border border-gold/60 flex items-center justify-center mb-2 shadow-[0_0_24px_-4px_rgba(209,164,80,0.75)]">
              <Crown className="w-5 h-5 text-champagne" strokeWidth={1.75} />
            </div>
          ) : null}
          <PlayerAvatar avatar={entry.avatar} size={isWinner ? "xl" : "lg"} className="mb-2" />
          <p
            className={`font-display font-bold text-center truncate max-w-full mb-1 ${isWinner ? "text-2xl sm:text-3xl text-champagne" : "text-lg sm:text-xl text-ivory"}`}
          >
            {entry.nickname}
          </p>
          <p
            className={`font-mono tabular-nums mb-3 ${isWinner ? "text-base font-bold text-ivory" : "text-sm text-champagne"}`}
          >
            {score.toLocaleString()} pts
          </p>
        </div>
      ) : null}
      <div
        className={`podium-rise w-full rounded-t-2xl flex flex-col items-center justify-center ${step.tower}`}
      >
        <span className={`podium-arrive font-burst font-extrabold ${step.digit}`}>
          {step.place}
        </span>
      </div>
    </div>
  );
}

export function HostPodium({ state }: { state: RoomStatePayload }) {
  const podium = state.leaderboard.slice(0, 3);

  useEffect(() => {
    const t = setTimeout(() => {
      void confetti({
        particleCount: 140,
        spread: 75,
        startVelocity: 42,
        origin: { y: 0.5 },
        colors: [PALETTE.gold, PALETTE.champagne, PALETTE.ivory, PALETTE.copper],
        disableForReducedMotion: true,
      });
    }, WINNER_LANDS_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="flex-1 flex flex-col items-center justify-between gap-8 py-4 animate-fade-up">
      <div className="text-center space-y-2">
        <span className="font-mono text-xs text-champagne">
          Final results · {state.quizTitle}
        </span>
        <h1 className="font-poster font-extrabold uppercase leading-[0.85] text-6xl sm:text-[108px] text-ivory pt-2">
          The podium<span className="text-gold">.</span>
        </h1>
      </div>

      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
        <div
          className={`${state.showMascot ? "md:col-span-9" : "md:col-span-12"} grid grid-cols-3 gap-4 items-end`}
        >
          {STEPS.map((step) => (
            <PodiumStep key={step.place} entry={podium[step.place - 1]} step={step} />
          ))}
        </div>

        {state.showMascot ? (
          <div className="md:col-span-3 flex justify-center">
            <img
              src="/brand/mascot.png"
              alt="REIGNITE Mascot"
              className="w-44 h-44 object-contain"
            />
          </div>
        ) : null}
      </div>

      {state.leaderboard.length > 3 ? (
        <div
          className="podium-arrive w-full max-w-3xl rounded-2xl surface-glass hud-corners border border-gold/25 p-5 space-y-2"
          style={{ "--arrive-delay": `${WINNER_LANDS_MS + 300}ms` } as CSSProperties}
        >
          {state.leaderboard.slice(3, 10).map((entry) => (
            <div
              key={entry.playerId}
              className="flex items-center justify-between text-sm py-2 px-3 rounded-xl hover:bg-raised transition-colors"
            >
              <span className="text-ivory font-medium inline-flex items-center gap-2">
                <strong className="font-tech text-gold tabular-nums">#{entry.rank}</strong>
                <PlayerAvatar avatar={entry.avatar} size="xs" />
                <span>{entry.nickname}</span>
              </span>
              <span className="font-tech font-bold text-ivory tabular-nums">
                {entry.score.toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => exportResultsCsv(state)}
          className="tactile-pad h-12 px-5 rounded-xl bg-card border border-gold/35 border-b-copper hover:border-gold text-ivory font-display font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 text-gold" strokeWidth={1.5} />
          <span>Download results (.csv)</span>
        </button>
        <Link
          href="/"
          className="btn-shimmer btn-amber-pill tactile-pad border border-champagne/30 border-b-copper h-12 px-6 rounded-xl font-display font-bold text-sm inline-flex items-center gap-2"
        >
          <span>Back to home</span>
          <ArrowRight className="w-4 h-4" strokeWidth={2} />
        </Link>
      </div>
    </div>
  );
}
