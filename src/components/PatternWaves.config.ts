import type { CSSProperties, HTMLAttributes } from "react";
import type { RenderTarget } from "ogl";

export type PatternWavesPreset =
  | "silk"
  | "ocean"
  | "pond"
  | "lines"
  | "terminal"
  | "mesh";
export type PatternWavesPattern = "dot" | "square" | "plus" | "line" | "glyph";
export type PatternWavesWave = "silk" | "swell" | "ripple";
export type PatternWavesFade = "edges" | "center" | "bottom" | "top" | "none";

export interface PatternWavesProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "style"> {
  preset?: PatternWavesPreset;
  pattern?: PatternWavesPattern;
  wave?: PatternWavesWave;
  spacing?: number;
  markSize?: number;
  depth?: number;
  light?: number;
  shine?: number;
  contrast?: number;
  speed?: number;
  scale?: number;
  direction?: number;
  color?: string;
  backgroundColor?: string;
  opacity?: number;
  fade?: PatternWavesFade;
  fadeSize?: number;
  characters?: string;
  interactive?: boolean;
  cursorSize?: number;
  cursorStrength?: number;
  intro?: boolean;
  paused?: boolean;
  className?: string;
  style?: CSSProperties;
}

export interface PresetConfig {
  pattern: PatternWavesPattern;
  wave: PatternWavesWave;
  spacing: number;
  markSize: number;
  depth: number;
  light: number;
  shine: number;
  contrast: number;
  speed: number;
  scale: number;
  direction: number;
}

export const SURFACE_PRESETS: Record<PatternWavesPreset, PresetConfig> = {
  silk: {
    pattern: "dot",
    wave: "silk",
    spacing: 9,
    markSize: 0.95,
    depth: 0.95,
    light: 0,
    shine: 0.8,
    contrast: 1.2,
    speed: 0.35,
    scale: 1,
    direction: 20,
  },
  ocean: {
    pattern: "dot",
    wave: "swell",
    spacing: 10,
    markSize: 0.9,
    depth: 0.42,
    light: 0,
    shine: 1,
    contrast: 1.2,
    speed: 0.5,
    scale: 1,
    direction: 100,
  },
  pond: {
    pattern: "dot",
    wave: "ripple",
    spacing: 10,
    markSize: 0.9,
    depth: 0.55,
    light: 0,
    shine: 1.2,
    contrast: 1.2,
    speed: 0.5,
    scale: 1,
    direction: 35,
  },
  lines: {
    pattern: "line",
    wave: "silk",
    spacing: 12,
    markSize: 0.42,
    depth: 0.9,
    light: 0,
    shine: 0.6,
    contrast: 1.2,
    speed: 0.3,
    scale: 1,
    direction: 20,
  },
  terminal: {
    pattern: "glyph",
    wave: "ripple",
    spacing: 13,
    markSize: 0.95,
    depth: 0.75,
    light: 0,
    shine: 0.9,
    contrast: 1.4,
    speed: 0.3,
    scale: 1.1,
    direction: 200,
  },
  mesh: {
    pattern: "plus",
    wave: "silk",
    spacing: 14,
    markSize: 0.8,
    depth: 0.95,
    light: 0,
    shine: 1,
    contrast: 1.45,
    speed: 0.4,
    scale: 1.1,
    direction: 325,
  },
};

export const PATTERNS: Record<PatternWavesPattern, number> = {
  dot: 0,
  square: 1,
  plus: 2,
  line: 3,
  glyph: 4,
};
export const WAVES: Record<PatternWavesWave, number> = {
  silk: 0,
  swell: 1,
  ripple: 2,
};
export const FADES: Record<PatternWavesFade, number> = {
  none: 0,
  edges: 1,
  center: 2,
  bottom: 3,
  top: 4,
};
export const DEFAULT_CHARACTERS = ".:-=+*#%@";
export const GLYPH_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
export const ATLAS_TILE = 128;
export const WAVE_UNIT = 520;
export const RIPPLE_CELL = 8;
export const RIPPLE_RATE = 60;
export const PIXEL_BUDGET = 4.5e6;
export const INTRO_SECONDS = 2;

export type RgbaTuple = [number, number, number, number];

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export const luminance = (rgba: RgbaTuple) =>
  0.2126 * rgba[0] + 0.7152 * rgba[1] + 0.0722 * rgba[2];

export const parseColor = (value: string, fallback: RgbaTuple): RgbaTuple => {
  try {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return fallback;
    ctx.fillStyle = "#000000";
    ctx.fillStyle = value;
    const resolved = ctx.fillStyle;
    if (resolved.startsWith("#")) {
      const n = parseInt(resolved.slice(1), 16);
      return [
        ((n >> 16) & 255) / 255,
        ((n >> 8) & 255) / 255,
        (n & 255) / 255,
        1,
      ];
    }
    const parts = resolved.match(/[\d.]+/g);
    if (!parts || parts.length < 3) return fallback;
    return [
      Number(parts[0]) / 255,
      Number(parts[1]) / 255,
      Number(parts[2]) / 255,
      parts[3] ? Number(parts[3]) : 1,
    ];
  } catch {
    return fallback;
  }
};

export const buildAtlas = (characters: string) => {
  const glyphs = Array.from(
    characters && characters.length ? characters : DEFAULT_CHARACTERS
  );
  const columns = Math.ceil(Math.sqrt(glyphs.length));
  const lines = Math.ceil(glyphs.length / columns);
  const canvas = document.createElement("canvas");
  canvas.width = columns * ATLAS_TILE;
  canvas.height = lines * ATLAS_TILE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `500 ${Math.round(ATLAS_TILE * 0.86)}px ${GLYPH_FONT}`;
  glyphs.forEach((glyph, index) => {
    const x = (index % columns) * ATLAS_TILE + ATLAS_TILE / 2;
    const y = Math.floor(index / columns) * ATLAS_TILE + ATLAS_TILE / 2;
    ctx.fillText(glyph, x, y);
  });
  return { canvas, columns, lines, count: glyphs.length };
};

export interface ResolvedSettings extends PresetConfig {
  color: RgbaTuple;
  background: RgbaTuple;
  opacity: number;
  fade: PatternWavesFade;
  fadeSize: number;
  characters: string;
  interactive: boolean;
  cursorSize: number;
  cursorStrength: number;
  intro: boolean;
  paused: boolean;
}

export interface RippleField {
  width: number;
  height: number;
  read: RenderTarget;
  write: RenderTarget;
}
