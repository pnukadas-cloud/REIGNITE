"use client";

import {
  Flame,
  Rocket,
  ThumbsUp,
  Zap,
} from "lucide-react";
import { PlayerAvatar } from "../PlayerAvatar";
import { getAvatarPreset } from "@/lib/avatars";
import type { RoomStatePayload, SparkKind } from "@/lib/types";

export function PlayerLobby({
  state,
  me,
  avatar,
  sparkCooldown,
  lastSparkLabel,
  sendSpark,
}: {
  state: RoomStatePayload;
  me: RoomStatePayload["me"];
  avatar: string;
  sparkCooldown: boolean;
  lastSparkLabel: string;
  sendSpark: (kind: SparkKind, label: string) => void;
}) {
  return (
          <div className="rounded-2xl surface-gold-card border border-ivory/10 p-7 sm:p-8 text-center space-y-6 animate-fade-up">
            {state.showMascot ? (
              <img
                src="/brand/mascot.png"
                alt="REIGNITE Mascot"
                className="w-28 h-28 object-contain mx-auto"
              />
            ) : (
              <div className="flex flex-col items-center gap-2">
                <PlayerAvatar
                  avatar={me?.avatar ?? avatar}
                  size="xl"
                  className="mx-auto"
                />
                <span className="font-mono text-[11px] text-champagne">
                  {getAvatarPreset(me?.avatar ?? avatar).name}
                </span>
              </div>
            )}

            <div>
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-card border border-ivory/10 font-mono text-xs text-champagne">
                <span className="w-1.5 h-1.5 rounded-full bg-ok animate-pulse" />
                Room {state.pin}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-ivory mt-3">
                Look for your name on the big screen
              </h1>
              <p className="text-sm text-champagne mt-2">
                <strong className="font-tech text-champagne">{state.playerCount}</strong>{" "}
                {state.playerCount === 1 ? "challenger" : "challengers"} ready in
                the hall
              </p>
            </div>

            <div className="pt-4 border-t border-ivory/10 space-y-3">
              <p className="font-mono text-[11px] text-champagne/60">
                Send a reaction to the screen
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ["bolt", "Spark", Zap, "text-champagne", "border-gold/35 border-b-copper hover:border-gold bg-raised"],
                    ["flame", "Fire", Flame, "text-gold", "border-gold/35 border-b-copper hover:border-gold bg-card"],
                    ["rocket", "Launch", Rocket, "text-champagne", "border-copper/35 border-b-copper hover:border-copper bg-raised"],
                    ["clap", "Cheer", ThumbsUp, "text-ivory", "border-ivory/30 border-b-gold hover:border-ivory bg-raised"],
                  ] as const
                ).map(([kind, label, Icon, tint, toneCls]) => (
                  <button
                    key={kind}
                    type="button"
                    disabled={sparkCooldown}
                    onClick={() => void sendSpark(kind, label)}
                    className={`tactile-pad py-3 px-2 rounded-2xl border disabled:opacity-50 flex flex-col items-center gap-1.5 cursor-pointer ${toneCls}`}
                  >
                    <Icon className={`w-5 h-5 ${tint}`} strokeWidth={1.75} />
                    <span className="font-display text-[11px] font-bold text-ivory">
                      {label}
                    </span>
                  </button>
                ))}
              </div>
              {lastSparkLabel ? (
                <p className="font-mono text-xs font-medium text-champagne animate-pop-in">
                  {lastSparkLabel}
                </p>
              ) : null}
            </div>
          </div>
  );
}
