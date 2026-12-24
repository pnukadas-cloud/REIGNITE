"use client";

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === "suspended") {
    void ctx.resume();
  }
  return ctx;
}

function tone(freq: number, durSec: number, type: OscillatorType = "sine", vol = 0.08, delay = 0) {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + durSec + 0.02);
}

export function playJoinChime(enabled: boolean) {
  if (!enabled) return;
  tone(587.33, 0.14, "triangle", 0.06, 0);
  tone(880, 0.2, "triangle", 0.06, 0.08);
}

export function playQuestionStart(enabled: boolean) {
  if (!enabled) return;
  tone(440, 0.14, "sine", 0.07, 0);
  tone(659.25, 0.24, "sine", 0.08, 0.1);
}

export function playTick(enabled: boolean, urgent = false) {
  if (!enabled) return;
  tone(urgent ? 987.77 : 740, 0.08, "sine", urgent ? 0.07 : 0.04, 0);
}

export function playRevealChime(enabled: boolean) {
  if (!enabled) return;
  tone(523.25, 0.16, "triangle", 0.07, 0);
  tone(659.25, 0.16, "triangle", 0.07, 0.09);
  tone(783.99, 0.28, "triangle", 0.08, 0.18);
}

export function playPodiumFanfare(enabled: boolean) {
  if (!enabled) return;
  tone(523.25, 0.18, "triangle", 0.08, 0);
  tone(659.25, 0.18, "triangle", 0.08, 0.12);
  tone(783.99, 0.18, "triangle", 0.08, 0.24);
  tone(1046.5, 0.45, "triangle", 0.09, 0.36);
}

