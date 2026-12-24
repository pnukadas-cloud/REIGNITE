"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  Unlock,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { HostLobby } from "./host/HostLobby";
import { HostQuestion } from "./host/HostQuestion";
import { HostLeaderboard } from "./host/HostLeaderboard";
import { HostPodium } from "./host/HostPodium";
import type { HostAction } from "./host/control";
import { StageBackdrop } from "./StageBackdrop";
import {
  playJoinChime,
  playPodiumFanfare,
  playQuestionStart,
  playRevealChime,
  playTick,
} from "@/lib/audio";
import type { RoomStatePayload } from "@/lib/types";
import { useRoomStream } from "@/lib/use-room-stream";
import { PALETTE } from "@/lib/palette";

export function HostStage({
  pin,
  isAuthenticatedHost = false,
}: {
  pin: string;
  isAuthenticatedHost?: boolean;
}) {
  const [hostSecret, setHostSecret] = useState<string>("");
  const [secretChecked, setSecretChecked] = useState(false);
  const [state, setState] = useState<RoomStatePayload | null>(null);
  const [error, setError] = useState<string>("");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [joinUrl, setJoinUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const prevCountRef = useRef<number>(0);
  const prevStatusRef = useRef<string>("");
  const lastBeepSecRef = useRef<number>(-1);
  const autoRevealedQRef = useRef<number>(-1);

  useEffect(() => {
    const saved = sessionStorage.getItem(`reignite_host_${pin}`) ?? "";
    setHostSecret(saved);
    setSecretChecked(true);
    const targetUrl = `${window.location.origin}/play/${pin}`;
    setJoinUrl(targetUrl);
    void QRCode.toDataURL(targetUrl, {
      width: 380,
      margin: 2,
      color: { dark: PALETTE.void, light: PALETTE.ivory },
    }).then(setQrDataUrl);
  }, [pin]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if browser blocks fullscreen
    }
  }

  const applyNewState = useCallback(
    (next: RoomStatePayload) => {
      setClockOffsetMs(next.serverNowMs - Date.now());
      setState(next);

      if (
        next.status === "lobby" &&
        next.playerCount > prevCountRef.current &&
        prevCountRef.current > 0
      ) {
        playJoinChime(soundOn);
      }
      prevCountRef.current = next.playerCount;

      if (next.status !== prevStatusRef.current) {
        if (next.status === "question") playQuestionStart(soundOn);
        if (next.status === "reveal") playRevealChime(soundOn);
        if (next.status === "finished") {
          playPodiumFanfare(soundOn);
        }
        prevStatusRef.current = next.status;
      }
    },
    [soundOn]
  );

  const canControl = Boolean(hostSecret || isAuthenticatedHost);

  const streamUrl =
    secretChecked && canControl
      ? hostSecret
        ? `/api/rooms/${pin}/stream?hostSecret=${encodeURIComponent(hostSecret)}`
        : `/api/rooms/${pin}/stream`
      : null;
  useRoomStream(
    streamUrl,
    (next) => {
      applyNewState(next);
      setError("");
    },
    () => setError("Game room not found or expired.")
  );

  useEffect(() => {
    if (!secretChecked || !canControl) return;
    const headers: Record<string, string> = {};
    if (hostSecret) headers["x-host-secret"] = hostSecret;
    void fetch(`/api/rooms/${pin}/state`, {
      headers,
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((d: { state?: RoomStatePayload; error?: string }) => {
        if (d.state) applyNewState(d.state);
        else if (d.error) setError(d.error);
      })
      .catch(() => { });
  }, [pin, hostSecret, secretChecked, canControl, applyNewState]);

  const sendControl = useCallback(
    async (
      action: HostAction,
      playerId?: string
    ) => {
      if (!canControl) return;
      setBusy(true);
      setError("");
      try {
        const res = await fetch(`/api/rooms/${pin}/control`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hostSecret: hostSecret || undefined,
            action,
            playerId,
          }),
        });
        const data = (await res.json()) as {
          state?: RoomStatePayload;
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || "Host command failed.");
        } else if (data.state) {
          applyNewState(data.state);
        }
      } catch {
        setError("Network error communicating with quiz room.");
      } finally {
        setBusy(false);
      }
    },
    [pin, hostSecret, canControl, applyNewState]
  );

  useEffect(() => {
    if (!state || state.status !== "question" || !state.questionEndsAtMs) {
      lastBeepSecRef.current = -1;
      return;
    }

    const qIdx = state.currentQIdx;
    const endsAt = state.questionEndsAtMs;

    const tick = () => {
      const serverNow = Date.now() + clockOffsetMs;
      const remMs = Math.max(0, endsAt - serverNow);
      const sec = Math.ceil(remMs / 1000);
      setSecondsLeft(sec);

      if (sec <= 5 && sec >= 1 && sec !== lastBeepSecRef.current) {
        lastBeepSecRef.current = sec;
        playTick(soundOn, sec <= 3);
      }

      if (remMs <= 0 && autoRevealedQRef.current !== qIdx) {
        autoRevealedQRef.current = qIdx;
        void sendControl("reveal");
      }
    };

    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [state, clockOffsetMs, soundOn, sendControl]);

  useEffect(() => {
    if (
      state &&
      state.status === "question" &&
      state.playerCount > 0 &&
      state.answeredCount >= state.playerCount &&
      autoRevealedQRef.current !== state.currentQIdx
    ) {
      autoRevealedQRef.current = state.currentQIdx;
      const t = setTimeout(() => {
        void sendControl("reveal");
      }, 650);
      return () => clearTimeout(t);
    }
  }, [state, sendControl]);

  function handleCopyLink() {
    if (!joinUrl) return;
    void navigator.clipboard.writeText(joinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (secretChecked && !canControl) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-6 relative isolate bg-deep overflow-hidden">
        <StageBackdrop compact waves="hero" />
        <BrandMark />
        <div className="relative z-10 max-w-md rounded-2xl glass-amber-card hud-corners border border-gold/35 p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-ivory">
            Organiser sign-in needed
          </h1>
          <p className="text-sm text-champagne leading-relaxed">
            Sign in with an authorised IEEE CS GITAM email on the home page to run room{" "}
            <span className="text-gold font-medium">{pin}</span>. Players join from their phones.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href={`/play/${pin}`}
              className="btn-shimmer inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl btn-amber-pill text-well font-display font-bold text-sm"
            >
              Join as player
            </Link>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-raised border border-ivory/10 text-ivory font-display font-medium text-sm"
            >
              Back to home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-5 relative isolate bg-deep overflow-hidden">
        <StageBackdrop compact waves="hero" />
        <BrandMark />
        <div className="relative z-10 flex items-center gap-3 px-5 py-3 rounded-lg glass-amber-card border border-ivory/10 text-sm text-ivory">
          <RefreshCw className="w-4 h-4 text-champagne animate-spin" strokeWidth={1.5} />
          <span>{error || "Connecting to the stage"}</span>
        </div>
      </div>
    );
  }

  const q = state.currentQuestion;
  const formattedPin = `${state.pin.slice(0, 3)} ${state.pin.slice(3)}`;

  return (
    <div className="min-h-screen flex flex-col bg-hall text-ivory relative isolate overflow-hidden">
      <StageBackdrop flux="stage" />

      <header className="relative z-20 border-b border-ivory/10 bg-deep/80 px-4 sm:px-8 h-18 flex items-center justify-between gap-4">
        <BrandMark compact />

        <div className="flex items-center gap-2 sm:gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="hidden md:flex items-center gap-2 px-4 py-1.5 rounded-xl bg-raised border border-ivory/8 hover:border-gold transition-colors cursor-pointer"
            title="Copy player join link"
          >
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-champagne">
              PIN
            </span>
            <span className="font-tech font-bold text-base tracking-[0.12em] text-gold">
              {state.pin}
            </span>
            {copied ? (
              <Check className="w-3.5 h-3.5 text-ok" strokeWidth={1.5} />
            ) : (
              <Copy className="w-3 h-3 text-champagne" strokeWidth={1.5} />
            )}
          </button>

          <div className="flex items-center gap-2 px-4 py-1.5 rounded-xl bg-raised border border-ivory/8 text-sm font-medium tabular-nums">
            <span className="w-2 h-2 rounded-full bg-ok" />
            <Users className="w-4 h-4 text-gold" strokeWidth={1.5} />
            <span className="text-ivory">{state.playerCount}</span>
          </div>

          <button
            type="button"
            onClick={() => void sendControl("toggleMascot")}
            className={`px-4 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${state.showMascot
              ? "bg-gold/18 border-gold text-gold"
              : "bg-raised border-ivory/8 text-champagne hover:text-ivory"
              }`}
            title="Toggle post-reveal mascot visibility"
          >
            {state.showMascot ? "Fox on" : "Fox off"}
          </button>

          <button
            type="button"
            onClick={() => void sendControl("toggleLock")}
            className={`p-2 rounded-xl border transition-colors cursor-pointer ${state.locked
              ? "bg-no border-no text-ink"
              : "bg-raised border-ivory/8 text-champagne hover:text-ivory"
              }`}
            title={state.locked ? "Unlock room" : "Lock room"}
          >
            {state.locked ? <Lock className="w-4 h-4" strokeWidth={1.5} /> : <Unlock className="w-4 h-4" strokeWidth={1.5} />}
          </button>

          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className="p-2 rounded-xl bg-raised border border-ivory/8 text-champagne hover:text-ivory cursor-pointer"
            title={soundOn ? "Mute chimes" : "Enable chimes"}
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-gold" strokeWidth={1.5} /> : <VolumeX className="w-4 h-4" strokeWidth={1.5} />}
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="hidden sm:flex p-2 rounded-xl bg-raised border border-ivory/8 text-champagne hover:text-ivory cursor-pointer"
            title={isFullscreen ? "Exit fullscreen" : "Projector fullscreen"}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" strokeWidth={1.5} /> : <Maximize2 className="w-4 h-4" strokeWidth={1.5} />}
          </button>
        </div>
      </header>

      {error ? (
        <div className="relative z-20 bg-no border-b border-no px-6 py-2.5 text-sm text-ink text-center font-medium">
          {error}
        </div>
      ) : null}

      <main className="relative z-10 flex-1 page-wrap py-8 flex flex-col">
        {state.status === "lobby" ? (
          <HostLobby
            state={state}
            busy={busy}
            sendControl={sendControl}
            copied={copied}
            formattedPin={formattedPin}
            joinUrl={joinUrl}
            qrDataUrl={qrDataUrl}
            handleCopyLink={handleCopyLink}
          />
        ) : null}

        {(state.status === "question" || state.status === "reveal") && q ? (
          <HostQuestion
            state={state}
            q={q}
            busy={busy}
            secondsLeft={secondsLeft}
            sendControl={sendControl}
          />
        ) : null}

        {(state.status === "question" || state.status === "reveal") && !q ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center">
            <div className="max-w-md rounded-2xl glass-amber-card border border-no/45 p-6 space-y-3">
              <p className="font-display text-xl font-bold text-ivory">
                Question could not be loaded
              </p>
              <p className="text-sm text-champagne/80">
                This quiz may have no saved questions or the question index is out of range.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void sendControl("finish")}
                  className="h-10 px-4 rounded-xl bg-card border border-gold/30 text-ivory text-xs font-display font-semibold cursor-pointer"
                >
                  End room
                </button>
                <Link
                  href="/builder"
                  className="h-10 px-4 rounded-xl btn-amber-pill text-well text-xs font-display font-bold inline-flex items-center"
                >
                  Open quiz studio
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        {state.status === "leaderboard" ? (
          <HostLeaderboard state={state} busy={busy} sendControl={sendControl} />
        ) : null}

        {state.status === "finished" ? (
          <HostPodium state={state} />
        ) : null}
      </main>
    </div>
  );
}
