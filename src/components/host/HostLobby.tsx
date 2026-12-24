"use client";

import {
  Check,
  Copy,
  Flame,
  Play,
  Rocket,
  ThumbsUp,
  Users,
  X,
  Zap,
} from "lucide-react";
import { PlayerAvatar } from "../PlayerAvatar";
import type { SparkKind } from "@/lib/types";
import type { SendControl } from "./control";
import type { RoomStatePayload } from "@/lib/types";

function SparkIcon({ kind }: { kind: SparkKind }) {
  const cls = "w-3.5 h-3.5 text-champagne";
  if (kind === "bolt") return <Zap className={cls} strokeWidth={1.5} />;
  if (kind === "flame") return <Flame className={cls} strokeWidth={1.5} />;
  if (kind === "rocket") return <Rocket className={cls} strokeWidth={1.5} />;
  return <ThumbsUp className={cls} strokeWidth={1.5} />;
}

export function HostLobby({
  state,
  busy,
  sendControl,
  copied,
  formattedPin,
  joinUrl,
  qrDataUrl,
  handleCopyLink,
}: {
  state: RoomStatePayload;
  busy: boolean;
  sendControl: SendControl;
  copied: boolean;
  formattedPin: string;
  joinUrl: string;
  qrDataUrl: string;
  handleCopyLink: () => void;
}) {
  return (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch animate-fade-up">
            <div className="lg:col-span-5 rounded-2xl surface-gold-card border border-ivory/10 p-8 text-center flex flex-col justify-center gap-8">
              <div>
                <p className="text-sm text-champagne">
                  Scan to join, or enter the PIN at the REIGNITE site
                </p>

                <div className="mt-5 relative inline-block p-4 rounded-2xl bg-ivory shadow-[0_20px_48px_-14px_rgba(209,164,80,0.4)]">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR code to join room ${state.pin}`}
                      className="w-56 h-56 sm:w-60 sm:h-60 rounded-xl"
                    />
                  ) : (
                    <div className="w-56 h-56 bg-champagne rounded-xl" />
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-champagne mb-2">
                    Game PIN
                  </p>
                  <div className="grid grid-cols-6 gap-2" aria-label={`Game PIN ${formattedPin}`}>
                    {state.pin.split("").map((d, i) => (
                      <span
                        key={i}
                        className="score-cell h-18 sm:h-20 rounded-lg flex items-center justify-center text-3xl sm:text-4xl text-champagne border-gold/45 shadow-[0_0_20px_-8px_rgba(209,164,80,0.65)]"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full py-3 px-4 rounded-2xl bg-card border border-gold/25 hover:border-gold/70 text-xs font-medium text-ivory inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-ok" strokeWidth={1.5} />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-gold" strokeWidth={1.5} />
                  )}
                  <span className="truncate">
                    {copied ? "Join link copied" : joinUrl || "Copy join link"}
                  </span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="font-mono-tech text-xs uppercase tracking-[0.16em] text-gold">
                    {state.totalQuestions} questions ready
                  </span>
                  <h1 className="font-poster font-extrabold uppercase leading-[0.88] text-4xl sm:text-5xl lg:text-[68px] text-ivory mt-3">
                    {state.quizTitle}
                  </h1>
                </div>
                {state.showMascot ? (
                  <img
                    src="/brand/mascot.png"
                    alt="REIGNITE Mascot"
                    className="w-24 h-24 sm:w-28 sm:h-28 object-contain shrink-0"
                  />
                ) : null}
              </div>

              <div className="flex-1 rounded-2xl surface-glass border border-ivory/8 p-6 min-h-[290px] flex flex-col">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-ivory/8">
                  <h2 className="font-display text-lg font-medium text-ivory flex items-center gap-2">
                    <Users className="w-5 h-5 text-gold" strokeWidth={1.5} />
                    <span>
                      In the lobby{" "}
                      <span className="font-mono text-champagne">{state.playerCount}</span>
                    </span>
                  </h2>
                  {state.locked ? (
                    <span className="px-2.5 py-1 rounded-lg bg-no border border-no text-[11px] font-medium text-ink">
                      Room locked
                    </span>
                  ) : (
                    <span className="text-xs text-champagne">
                      Click × on a name to moderate
                    </span>
                  )}
                </div>

                {state.players.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-3">
                    <p className="font-display text-2xl sm:text-3xl text-ivory">
                      Waiting for the first player
                    </p>
                    <p className="text-sm text-champagne max-w-md">
                      Phones join with the QR code or the 6-digit PIN. Names show up here as they arrive.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 content-start overflow-y-auto max-h-[280px] pr-1">
                    {state.players.map((p) => (
                      <div
                        key={p.id}
                        className="animate-pop-in tech-scan-card group inline-flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-xl bg-gradient-to-r from-raised to-well border border-gold/25 hover:border-gold/70 text-sm font-semibold text-ivory transition-all shadow-[0_4px_16px_-6px_rgba(0,0,0,0.75)]"
                      >
                        <PlayerAvatar avatar={p.avatar} size="sm" />
                        <span>{p.nickname}</span>
                        <button
                          type="button"
                          onClick={() => void sendControl("kickPlayer", p.id)}
                          className="text-champagne/60 hover:text-no cursor-pointer ml-0.5"
                          title={`Remove ${p.nickname}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {state.sparks.length > 0 ? (
                  <div className="mt-auto pt-4 border-t border-ivory/8 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-champagne mr-1">
                      Sparks
                    </span>
                    {state.sparks.slice(0, 8).map((sp) => (
                      <span
                        key={sp.id}
                        className="animate-pop-in inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-lg bg-raised border border-ivory/8 text-xs font-medium text-ivory"
                      >
                        <PlayerAvatar avatar={sp.avatar} size="xs" />
                        <SparkIcon kind={sp.kind} />
                        <span>{sp.nickname}</span>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-end gap-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendControl("start")}
                  className="btn-shimmer btn-amber-pill h-14 px-9 rounded-xl disabled:opacity-50 font-display font-bold tracking-wide text-lg inline-flex items-center gap-3 cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" strokeWidth={1.5} />
                  <span>Start quiz</span>
                </button>
              </div>
            </div>
          </div>
  );
}
