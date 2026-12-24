"use client";

import FluxLines from "./FluxLines";
import type { FluxLinesProps } from "./FluxLines";
import PatternWaves from "./PatternWaves";
import type { PatternWavesProps } from "./PatternWaves.config";
import { PALETTE } from "@/lib/palette";

type FluxPreset = "hero" | "stage" | "subtle";
type WavesPreset = "hero" | "mesh" | "subtle";

const FLUX_PRESETS: Record<FluxPreset, Partial<FluxLinesProps>> = {
  hero: {
    colors: [PALETTE.ivory, PALETTE.gold, PALETTE.gold],
    speed: 0.42,
    scale: 1.55,
    turbulence: 1,
    fluidity: 0.12,
    rimWidth: 0.2,
    sharpness: 2.5,
    shimmer: 1.45,
    glow: 1.85,
    lineWidth: 1,
    flowDirection: "down",
    opacity: 0.42,
    mouseInteraction: true,
    mouseStrength: 1,
    mouseRadius: 0.35,
    mouseDampening: 0.15,
    clickSwirl: true,
    dpr: 1.5,
  },
  stage: {
    colors: [PALETTE.ivory, PALETTE.gold, PALETTE.gold],
    speed: 0.32,
    scale: 1.68,
    turbulence: 0.95,
    fluidity: 0.12,
    rimWidth: 0.2,
    sharpness: 2.6,
    shimmer: 1.45,
    glow: 1.6,
    lineWidth: 0.9,
    flowDirection: "down",
    opacity: 0.34,
    mouseInteraction: true,
    mouseStrength: 0.9,
    mouseRadius: 0.35,
    mouseDampening: 0.15,
    clickSwirl: true,
    dpr: 1.5,
  },
  subtle: {
    colors: [PALETTE.ivory, PALETTE.gold, PALETTE.gold],
    speed: 0.26,
    scale: 1.8,
    turbulence: 0.9,
    fluidity: 0.12,
    rimWidth: 0.2,
    sharpness: 2.6,
    shimmer: 1.5,
    glow: 1.4,
    lineWidth: 0.9,
    flowDirection: "down",
    opacity: 0.28,
    mouseInteraction: true,
    mouseStrength: 0.8,
    mouseRadius: 0.35,
    mouseDampening: 0.15,
    clickSwirl: true,
    dpr: 1.25,
  },
};

const WAVES_PRESETS: Record<WavesPreset, Partial<PatternWavesProps>> = {
  hero: {
    preset: "silk",
    color: PALETTE.gold,
    backgroundColor: "transparent",
    fade: "edges",
    fadeSize: 0.55,
    opacity: 0.46,
    speed: 0.32,
    interactive: true,
    cursorSize: 50,
    cursorStrength: 0.6,
  },
  mesh: {
    preset: "mesh",
    color: PALETTE.gold,
    backgroundColor: "transparent",
    fade: "edges",
    fadeSize: 0.6,
    opacity: 0.22,
    speed: 0.22,
    interactive: true,
    cursorSize: 44,
    cursorStrength: 0.45,
  },
  subtle: {
    preset: "silk",
    color: PALETTE.gold,
    backgroundColor: "transparent",
    fade: "edges",
    fadeSize: 0.55,
    opacity: 0.3,
    speed: 0.25,
    interactive: true,
    cursorSize: 42,
    cursorStrength: 0.45,
  },
};

export function StageBackdrop({
  compact = false,
  flux = false,
  waves = false,
}: {
  compact?: boolean;
  flux?: FluxPreset | false;
  waves?: WavesPreset | false;
}) {
  const wavesProps = waves ? WAVES_PRESETS[waves] : null;
  const fluxProps = !wavesProps && flux ? FLUX_PRESETS[flux] : null;

  return (
    <div
      aria-hidden
      className={`hall-backdrop ${compact ? "hall-backdrop--compact" : ""}`}
    >
      <span className="hall-light" />
      {!fluxProps && !wavesProps ? (
        <span className="bg-stage-grid opacity-80" />
      ) : null}

      {wavesProps ? (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            maskImage:
              "radial-gradient(ellipse 94% 88% at 54% 42%, #000 35%, transparent 98%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 94% 88% at 54% 42%, #000 35%, transparent 98%)",
          }}
        >
          <PatternWaves {...wavesProps} />
        </div>
      ) : null}

      {fluxProps ? (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            maskImage:
              "radial-gradient(ellipse 92% 86% at 54% 40%, #000 32%, transparent 98%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 92% 86% at 54% 40%, #000 32%, transparent 98%)",
          }}
        >
          <FluxLines {...fluxProps} transparent mixBlendMode="screen" />
        </div>
      ) : null}

      <span className="hall-grain" />
      <span className="hall-vignette" />
    </div>
  );
}
