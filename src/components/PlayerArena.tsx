"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Crown,
  Dices,
  Flame,
  Loader2,
  LogOut,
  Trophy,
  XCircle,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { PlayerAvatar } from "./PlayerAvatar";
import SlideCommit from "./SlideCommit";
import { StageBackdrop } from "./StageBackdrop";
import { AVATARS, getAvatarPreset } from "@/lib/avatars";

import type { RoomStatePayload, SparkKind } from "@/lib/types";
import { useRoomStream } from "@/lib/use-room-stream";
import { PlayerLobby } from "./player/PlayerLobby";
import { PlayerQuestion } from "./player/PlayerQuestion";
import { PlayerReveal } from "./player/PlayerReveal";
import { PALETTE } from "@/lib/palette";

const SAMPLE_HANDLES = [
  "KernelZero",
  "PixelFox",
  "StackMaster",
  "QuantumBit",
  "CacheWizard",
  "LambdaPrime",
  "Rustacean",
  "ByteRunner",
  "AsyncNinja",
  "NeuralSpark",
];

const CHECKIN_STORAGE_KEY = "reignite_event_checkin_v1";

function readStoredRegNumber(): string | undefined {
  try {
    const raw = window.localStorage.getItem(CHECKIN_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { attendee?: { regNumber?: string } };
    const reg = parsed?.attendee?.regNumber?.trim();
    return reg ? reg.toUpperCase() : undefined;
  } catch {
    return undefined;
  }
}

export function PlayerArena({ pin }: { pin: string }) {
  const [playerId, setPlayerId] = useState<string>("");
  const [nickname, setNickname] = useState<string>("");
  const [avatar, setAvatar] = useState<string>("bot");
  const [joinSignal, setJoinSignal] = useState(0);
  const [joinSliderError, setJoinSliderError] = useState("Check nickname");
  const pendingJoinRef = useRef<{
    playerId: string;
    nickname: string;
    avatar: string;
    state: RoomStatePayload;
  } | null>(null);
  const [checkingSaved, setCheckingSaved] = useState(true);
  const [error, setError] = useState("");
  const [state, setState] = useState<RoomStatePayload | null>(null);
  const [submittingChoice, setSubmittingChoice] = useState<number | null>(null);
  const [localChoice, setLocalChoice] = useState<number | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [sparkCooldown, setSparkCooldown] = useState(false);
  const [lastSparkLabel, setLastSparkLabel] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [leftNotice, setLeftNotice] = useState(false);
  const intentionalLeaveRef = useRef(false);

  useEffect(() => {
    const savedId = sessionStorage.getItem(`reignite_player_${pin}`);
    if (!savedId) {
      setCheckingSaved(false);
      return;
    }

    void fetch(`/api/rooms/${pin}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        existingPlayerId: savedId,
        regNumber: readStoredRegNumber(),
      }),
    })
      .then(async (r) => {
        const d = (await r.json()) as {
          playerId?: string;
          nickname?: string;
          avatar?: string;
          state?: RoomStatePayload;
          error?: string;
        };
        if (r.ok && d.playerId && d.state) {
          setPlayerId(d.playerId);
          setNickname(d.nickname ?? "");
          if (d.avatar) setAvatar(d.avatar);
          setState(d.state);
          setClockOffsetMs(d.state.serverNowMs - Date.now());
        } else {
          sessionStorage.removeItem(`reignite_player_${pin}`);
        }
      })
      .catch(() => { })
      .finally(() => setCheckingSaved(false));
  }, [pin]);

  const applyState = useCallback((next: RoomStatePayload) => {
    setClockOffsetMs(next.serverNowMs - Date.now());
    setState(next);
    if (
      next.me?.submittedChoice !== undefined &&
      next.me?.submittedChoice !== null
    ) {
      setLocalChoice(next.me.submittedChoice);
    } else if (next.status === "question") {
      setLocalChoice(null);
    }
  }, []);

  useRoomStream(
    playerId ? `/api/rooms/${pin}/stream?playerId=${encodeURIComponent(playerId)}` : null,
    (next) => {
      applyState(next);
      setError("");
    },
    () => setError("This quiz room no longer exists.")
  );

  useEffect(() => {
    if (!playerId) return;
    const notifyLeave = () => {
      if (intentionalLeaveRef.current) return;
      const payload = JSON.stringify({ playerId });
      const url = `/api/rooms/${pin}/leave`;
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon(
          url,
          new Blob([payload], { type: "application/json" })
        );
      } else {
        void fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        });
      }
    };
    window.addEventListener("pagehide", notifyLeave);
    return () => window.removeEventListener("pagehide", notifyLeave);
  }, [pin, playerId]);

  useEffect(() => {
    if (!state || state.status !== "question" || !state.questionEndsAtMs) return;
    const endsAt = state.questionEndsAtMs;
    const update = () => {
      const rem = Math.max(0, endsAt - (Date.now() + clockOffsetMs));
      setSecondsLeft(Math.ceil(rem / 1000));
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [state, clockOffsetMs]);

  function pickRandomHandle() {
    const pick =
      SAMPLE_HANDLES[Math.floor(Math.random() * SAMPLE_HANDLES.length)];
    const num = Math.floor(10 + Math.random() * 89);
    setNickname(`${pick}_${num}`);
    if (error) setError("");
  }

  async function commitJoin() {
    const trimmed = nickname.trim();
    if (trimmed.length < 2) {
      const msg = "Enter a nickname of at least 2 characters.";
      setJoinSliderError("Need 2+ chars");
      setError(msg);
      throw new Error(msg);
    }
    intentionalLeaveRef.current = false;
    setError("");
    setLeftNotice(false);
    const res = await fetch(`/api/rooms/${pin}/join`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nickname: trimmed,
        avatar,
        regNumber: readStoredRegNumber(),
      }),
    });
    const data = (await res.json()) as {
      playerId?: string;
      nickname?: string;
      avatar?: string;
      state?: RoomStatePayload;
      error?: string;
    };
    if (!res.ok || !data.playerId || !data.state) {
      const msg = data.error || "Unable to join room.";
      setJoinSliderError(
        res.status === 409
          ? "Nickname taken"
          : res.status === 403
            ? "Room locked"
            : "Join failed"
      );
      setError(msg);
      throw new Error(msg);
    }
    sessionStorage.setItem(`reignite_player_${pin}`, data.playerId);
    pendingJoinRef.current = {
      playerId: data.playerId,
      nickname: data.nickname ?? trimmed,
      avatar: data.avatar ?? avatar,
      state: data.state,
    };
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setJoinSignal((n) => n + 1);
  }

  async function handleSubmitChoice(choiceIdx: number) {
    if (!state || !playerId || state.status !== "question") return;
    if (localChoice !== null || submittingChoice !== null) return;

    setSubmittingChoice(choiceIdx);
    setError("");
    try {
      const res = await fetch(`/api/rooms/${pin}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId,
          qIdx: state.currentQIdx,
          choiceIdx,
        }),
      });
      const data = (await res.json()) as {
        submittedChoice?: number;
        state?: RoomStatePayload;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not record answer.");
      }
      setLocalChoice(choiceIdx);
      if (data.state) applyState(data.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmittingChoice(null);
    }
  }

  async function handleLeaveQuiz() {
    if (!playerId || leaving) return;
    setLeaving(true);
    intentionalLeaveRef.current = true;
    sessionStorage.removeItem(`reignite_player_${pin}`);
    try {
      await fetch(`/api/rooms/${pin}/leave`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId }),
      });
    } catch {
      // still exit locally even if network hiccups
    } finally {
      setPlayerId("");
      setState(null);
      setLocalChoice(null);
      setLeftNotice(true);
      setLeaving(false);
    }
  }

  async function sendSpark(kind: SparkKind, label: string) {
    if (!playerId || sparkCooldown) return;
    setSparkCooldown(true);
    setLastSparkLabel(`${label} sent to the big screen`);
    setTimeout(() => setSparkCooldown(false), 1400);
    setTimeout(() => setLastSparkLabel(""), 2000);
    try {
      await fetch(`/api/rooms/${pin}/spark`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId, kind }),
      });
    } catch {
      // ignore non-critical spark failure
    }
  }

  if (checkingSaved) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-3 px-6 bg-deep">
        <Loader2 className="w-8 h-8 text-gold animate-spin" strokeWidth={1.5} />
        <p className="text-sm text-champagne">Reconnecting</p>
      </div>
    );
  }

  if (state?.me?.kicked) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 text-center gap-5 bg-deep relative isolate overflow-hidden">
        <StageBackdrop compact waves="hero" />
        <BrandMark compact />
        <div className="relative z-10 max-w-sm rounded-2xl glass-amber-card border border-no/50 p-8 space-y-4">
          <XCircle className="w-11 h-11 text-no mx-auto" strokeWidth={1.5} />
          <h1 className="font-display text-xl font-medium text-ivory">
            Removed from the lobby
          </h1>
          <p className="text-sm text-champagne">
            The host removed this nickname from room {pin}.
          </p>
          <Link
            href="/"
            className="inline-block px-6 py-3 rounded-xl btn-amber-pill text-well font-display font-medium text-sm"
          >
            Back to home
          </Link>
        </div>
      </div>
    );
  }

  if (!playerId || !state) {
    return (
      <div className="min-h-dvh flex flex-col justify-between bg-deep px-4 sm:px-5 py-6 sm:py-8 relative isolate overflow-hidden">
        <StageBackdrop compact waves="hero" />

        <div className="relative z-10 max-w-md w-full mx-auto flex justify-center">
          <BrandMark compact />
        </div>

        <div className="relative z-10 max-w-md w-full mx-auto rounded-2xl glass-amber-card border border-ivory/10 p-5 sm:p-8 space-y-5 animate-fade-up my-4">
          <div className="text-center">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-card border border-ivory/10 font-mono text-xs text-champagne">
              <span className="w-1.5 h-1.5 rounded-full bg-ok animate-pulse" />
              Room <span className="text-gold font-bold">{pin}</span>
            </span>
            <div className="mt-4 flex flex-col items-center gap-2">
              <PlayerAvatar avatar={avatar} size="xl" />
              <span className="px-3 py-0.5 rounded-full bg-ivory/5 border border-ivory/10 font-mono text-[11px] font-medium text-ivory">
                {getAvatarPreset(avatar).name}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-ivory mt-3">
              Pick a nickname
            </h1>
            <p className="text-xs sm:text-sm text-champagne mt-1">
              Your avatar and name show up on the projector as soon as you join
            </p>
            {leftNotice ? (
              <p className="mt-3 text-xs text-ivory bg-raised border border-ivory/8 rounded-xl px-4 py-2">
                You left room {pin}. Pick an avatar and tap Join to get back in
              </p>
            ) : null}
          </div>

          <form onSubmit={handleJoin} className="space-y-4">
            <div className="relative">
              <input
                type="text"
                maxLength={22}
                autoFocus
                placeholder="e.g. Ada_CSE or Roll_404"
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  if (error) setError("");
                }}
                className="w-full h-14 pl-4 pr-12 rounded-xl bg-deep border border-ivory/8 focus:border-gold focus:outline-none text-center font-display text-xl font-medium text-ivory placeholder:text-champagne/60 transition-colors"
              />
              <button
                type="button"
                onClick={pickRandomHandle}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-xl bg-raised border border-ivory/8 hover:border-gold text-champagne hover:text-gold transition-colors cursor-pointer"
                title="Generate random tech handle"
              >
                <Dices className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div>
              <p className="text-[11px] font-medium text-champagne mb-2.5 text-center">
                Pick an avatar
              </p>
              <div className="grid grid-cols-5 gap-2">
                {AVATARS.map((av) => {
                  const selected = avatar === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => setAvatar(av.id)}
                      className={`p-1.5 rounded-2xl flex items-center justify-center transition-[color,background-color,border-color,box-shadow,transform,opacity] cursor-pointer ${selected
                        ? `bg-ink border-2 ${av.ring} ${av.glow} scale-105`
                        : "bg-card border border-ivory/8 hover:bg-raised opacity-80 hover:opacity-100"
                        }`}
                      title={av.name}
                    >
                      <PlayerAvatar avatar={av.id} size="md" />
                    </button>
                  );
                })}
              </div>
            </div>

            {error ? (
              <p className="text-xs sm:text-sm text-ink text-center font-medium bg-no border border-no rounded-xl py-2 px-3">
                {error}
              </p>
            ) : null}

            <SlideCommit
              fluid
              submitSignal={joinSignal}
              label={leftNotice ? "Slide to rejoin room" : "Slide to enter room"}
              doneLabel="Joined"
              errorLabel={joinSliderError}
              onConfirm={commitJoin}
              onDone={() => {
                const joined = pendingJoinRef.current;
                if (!joined) return;
                setTimeout(() => {
                  setPlayerId(joined.playerId);
                  setNickname(joined.nickname);
                  setAvatar(joined.avatar);
                  applyState(joined.state);
                  pendingJoinRef.current = null;
                }, 380);
              }}
              trackColor={PALETTE.deep}
              handleColor={PALETTE.gold}
              successColor={PALETTE.ok}
              dangerColor={PALETTE.no}
              height={56}
              radius={14}
              holdMs={1200}
            />
          </form>
        </div>

        <div className="relative z-10 text-center text-xs text-champagne/60">
          <Link href="/" className="inline-flex items-center gap-2 hover:text-ivory transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
            Change game PIN
          </Link>
        </div>
      </div>
    );
  }

  const me = state.me;
  const q = state.currentQuestion;
  const chosen = me?.submittedChoice ?? localChoice;

  return (
    <div className="min-h-dvh flex flex-col bg-deep text-ivory relative isolate overflow-hidden">
      <StageBackdrop compact />

      <header className="relative z-20 border-b border-gold/18 bg-hall/85 backdrop-blur-xl px-4 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <PlayerAvatar avatar={me?.avatar ?? avatar} size="sm" />
          <span className="font-display font-bold text-sm sm:text-base text-ivory truncate">
            {me?.nickname || nickname}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {me && me.streak >= 2 ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-gold/18 border border-gold/45 font-mono-tech text-xs font-bold text-champagne shadow-[0_0_16px_-4px_rgba(209,164,80,0.65)]">
              <Flame className="w-3.5 h-3.5 text-gold" strokeWidth={1.75} />
              {me.streak}x
            </span>
          ) : null}
          <span className="px-3.5 py-1.5 rounded-xl bg-card border border-gold/35 font-tech font-bold text-sm text-champagne tabular-nums shadow-[inset_0_1px_4px_rgba(0,0,0,0.7)]">
            {(me?.score ?? 0).toLocaleString()} <span className="text-[10px] font-mono text-champagne">PTS</span>
          </span>
          <button
            type="button"
            disabled={leaving}
            onClick={() => void handleLeaveQuiz()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-card border border-ivory/10 hover:border-no/70 text-xs font-medium text-champagne hover:text-no transition-colors cursor-pointer"
            title="Leave quiz room"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">{leaving ? "Leaving" : "Leave"}</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-xl w-full mx-auto px-4 py-6 flex flex-col justify-center">
        {state.status === "lobby" ? (
          <PlayerLobby
            state={state}
            me={me}
            avatar={avatar}
            sparkCooldown={sparkCooldown}
            lastSparkLabel={lastSparkLabel}
            sendSpark={(kind, label) => void sendSpark(kind, label)}
          />
        ) : null}

        {state.status === "question" && q ? (
          <PlayerQuestion
            q={q}
            chosen={chosen}
            error={error}
            secondsLeft={secondsLeft}
            submittingChoice={submittingChoice}
            handleSubmitChoice={(idx) => void handleSubmitChoice(idx)}
          />
        ) : null}

        {state.status === "reveal" && q ? (
          <PlayerReveal me={me} q={q} chosen={chosen} />
        ) : null}

        {(state.status === "leaderboard" || state.status === "finished") && (
          <div className="rounded-2xl surface-gold-card border border-ivory/10 p-8 text-center space-y-5 animate-fade-up">
            <div className="w-16 h-16 rounded-2xl bg-gold/15 border border-gold/40 flex items-center justify-center mx-auto">
              {me?.rank === 1 ? (
                <Crown className="w-8 h-8 text-gold" strokeWidth={1.5} />
              ) : (
                <Trophy className="w-8 h-8 text-gold" strokeWidth={1.5} />
              )}
            </div>

            <div>
              <p className="font-mono text-xs text-gold">
                {state.status === "finished"
                  ? "Final standings"
                  : "Current standing"}
              </p>
              <h1 className="font-burst font-extrabold text-6xl sm:text-7xl leading-none text-gold-shimmer mt-2 tabular-nums">
                #{me?.rank ?? "-"}
              </h1>
              <p className="text-sm text-champagne mt-1.5">
                out of {state.playerCount}{" "}
                {state.playerCount === 1 ? "player" : "players"} ·{" "}
                <strong className="text-gold tabular-nums">
                  {(me?.score ?? 0).toLocaleString()} pts
                </strong>
              </p>
              {me?.aheadGap && state.status !== "finished" ? (
                <p className="text-xs text-ivory mt-3 bg-card border border-ivory/8 rounded-xl py-2 px-3 inline-block">
                  Just{" "}
                  <strong className="text-gold">
                    {me.aheadGap.pointsBehind.toLocaleString()} pts
                  </strong>{" "}
                  behind {me.aheadGap.nickname} (#{me.aheadGap.rank})
                </p>
              ) : null}
            </div>

            {me && me.bestStreak >= 2 ? (
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-gold/15 border border-ivory/10 text-xs font-medium text-gold">
                <Flame className="w-4 h-4" strokeWidth={1.5} />
                Best streak: {me.bestStreak} in a row
              </div>
            ) : null}

            <div className="text-left space-y-2 pt-4 border-t border-ivory/8">
              <p className="text-[11px] font-medium text-champagne mb-2">
                Top 5
              </p>
              {state.leaderboard.slice(0, 5).map((entry) => {
                const isMe = entry.playerId === playerId;
                return (
                  <div
                    key={entry.playerId}
                    className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-sm ${isMe
                      ? "bg-edge border border-gold/70 text-ivory"
                      : "bg-card border border-ivory/8 text-ivory"
                      }`}
                  >
                    <span className="truncate font-medium inline-flex items-center gap-2 min-w-0">
                      <strong className="text-gold tabular-nums shrink-0">
                        #{entry.rank}
                      </strong>
                      <PlayerAvatar avatar={entry.avatar} size="xs" />
                      <span className="truncate">{entry.nickname}</span>
                      {isMe ? (
                        <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-gold text-well shrink-0">
                          You
                        </span>
                      ) : null}
                    </span>
                    <span className="font-display font-medium tabular-nums">
                      {entry.score.toLocaleString()}
                    </span>
                  </div>
                );
              })}
            </div>

            {state.status === "finished" ? (
              <Link
                href="/"
                className="inline-flex items-center justify-center w-full h-12 rounded-xl bg-gold text-well font-display font-medium text-sm"
              >
                Play another quiz
              </Link>
            ) : (
              <p className="text-xs text-champagne">
                Eyes on the big screen. Next question coming up
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
