"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  Crown,
  EyeOff,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Trophy,
  Undo2,
  X,
} from "lucide-react";
import { RoleHeader } from "@/components/RoleHeader";
import { HostLoginForm } from "@/components/HostLoginForm";
import { StageBackdrop } from "@/components/StageBackdrop";
import { EventPinLoginForm } from "./EventPinLoginForm";
import {
  STUDENT_SESSION,
  hasPermission,
  type RoleSession,
} from "@/lib/rbac";
import type { ScoreboardPayload } from "@/lib/event-types";

const POLL_MS = 3000;

export function LiveScoreboard({
  initialData,
  initialRoleSession = STUDENT_SESSION,
  pinEnabled,
}: {
  initialData: ScoreboardPayload;
  initialRoleSession?: RoleSession;
  pinEnabled: boolean;
}) {
  const [data, setData] = useState<ScoreboardPayload>(initialData);
  const [roleSession, setRoleSession] =
    useState<RoleSession>(initialRoleSession);
  const authorized = hasPermission(roleSession, "scores:manage");
  const [authTab, setAuthTab] = useState<"pin" | "host">(
    pinEnabled ? "pin" : "host"
  );

  useEffect(() => {
    setRoleSession(initialRoleSession);
  }, [initialRoleSession]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastError, setLastError] = useState("");
  const [scoreReason, setScoreReason] = useState("");
  const [customDeltas, setCustomDeltas] = useState<Record<string, string>>({});
  const [scoringTeamId, setScoringTeamId] = useState<string | null>(null);
  const [undoingLogId, setUndoingLogId] = useState<string | null>(null);
  const [togglingLive, setTogglingLive] = useState(false);
  const [drawerMsg, setDrawerMsg] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleToggleScoreboardLive(nextLive: boolean) {
    setTogglingLive(true);
    setLastError("");
    try {
      const res = await fetch("/api/event/admin/scoreboard-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ live: nextLive }),
      });
      if (res.status === 401) {
        setRoleSession(STUDENT_SESSION);
        setLastError("Session expired. Please sign in again.");
        return;
      }
      const json = (await res.json()) as {
        error?: string;
        scoreboard?: ScoreboardPayload;
      };
      if (!res.ok) throw new Error(json.error || "Failed to update scoreboard.");
      if (json.scoreboard) {
        setData(json.scoreboard);
      } else {
        await fetchScoreboard(true);
      }
    } catch (err) {
      setLastError(
        err instanceof Error ? err.message : "Could not toggle scoreboard."
      );
    } finally {
      setTogglingLive(false);
    }
  }

  // Track recent score deltas for subtle pop badge animations
  const prevScoresRef = useRef<Map<string, number>>(
    new Map(initialData.teams.map((t) => [t.id, t.score]))
  );
  const [flashes, setFlashes] = useState<Record<string, number>>({});

  const fetchScoreboard = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await fetch("/api/event/scoreboard", { cache: "no-store" });
      if (!res.ok) throw new Error("Could not refresh scoreboard.");
      const next = (await res.json()) as ScoreboardPayload;

      // Detect deltas to show transient pop badges
      const nextFlashes: Record<string, number> = {};
      for (const team of next.teams) {
        const prev = prevScoresRef.current.get(team.id);
        if (prev !== undefined && prev !== team.score) {
          nextFlashes[team.id] = team.score - prev;
        }
        prevScoresRef.current.set(team.id, team.score);
      }

      if (Object.keys(nextFlashes).length > 0) {
        setFlashes((curr) => ({ ...curr, ...nextFlashes }));
        window.setTimeout(() => {
          setFlashes((curr) => {
            const copy = { ...curr };
            for (const k of Object.keys(nextFlashes)) {
              delete copy[k];
            }
            return copy;
          });
        }, 2600);
      }

      setData(next);
      setLastError("");
    } catch {
      if (manual) setLastError("Unable to reach server. Retrying...");
    } finally {
      if (manual) setRefreshing(false);
    }
  }, []);

  // Clean 3-second polling (pauses when tab is hidden)
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer) clearInterval(timer);
      timer = setInterval(() => {
        if (!document.hidden) {
          void fetchScoreboard(false);
        }
      }, POLL_MS);
    };

    const handleVis = () => {
      if (!document.hidden) {
        void fetchScoreboard(false);
      }
    };

    start();
    document.addEventListener("visibilitychange", handleVis);
    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVis);
    };
  }, [fetchScoreboard]);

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
      // ignore unsupported fullscreen API
    }
  }

  async function handleScoreDelta(teamId: string, delta: number) {
    if (!Number.isInteger(delta) || delta === 0) {
      setDrawerMsg({
        kind: "error",
        text: "Enter a non-zero integer point value.",
      });
      return;
    }
    setScoringTeamId(teamId);
    setDrawerMsg(null);
    try {
      const res = await fetch("/api/event/admin/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId,
          delta,
          reason: scoreReason.trim(),
        }),
      });
      if (res.status === 401) {
        setRoleSession(STUDENT_SESSION);
        setDrawerMsg({ kind: "error", text: "Session expired. Please sign in again." });
        return;
      }
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Score update failed.");
      setCustomDeltas((prev) => ({ ...prev, [teamId]: "" }));
      await fetchScoreboard(false);
      setDrawerMsg({
        kind: "ok",
        text: `Applied ${delta > 0 ? `+${delta}` : delta} points.`,
      });
    } catch (err) {
      setDrawerMsg({
        kind: "error",
        text: err instanceof Error ? err.message : "Score update failed.",
      });
    } finally {
      setScoringTeamId(null);
    }
  }

  async function handleUndo(logId: string) {
    setUndoingLogId(logId);
    setDrawerMsg(null);
    try {
      const res = await fetch(`/api/event/admin/scores/${logId}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        setRoleSession(STUDENT_SESSION);
        setDrawerMsg({ kind: "error", text: "Session expired. Please sign in again." });
        return;
      }
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Undo failed.");
      await fetchScoreboard(false);
      setDrawerMsg({ kind: "ok", text: "Score change undone." });
    } catch (err) {
      setDrawerMsg({
        kind: "error",
        text: err instanceof Error ? err.message : "Undo failed.",
      });
    } finally {
      setUndoingLogId(null);
    }
  }

  const maxScore = Math.max(1, ...data.teams.map((t) => Math.max(0, t.score)));

  return (
    <div className="min-h-screen flex flex-col bg-hall relative isolate overflow-x-clip">
      <StageBackdrop waves="mesh" />

      <RoleHeader
        session={roleSession}
        pinEnabled={pinEnabled}
        compact
        onAuthChange={(nextRole) => {
          if (nextRole === "student") {
            setRoleSession(STUDENT_SESSION);
            setDrawerOpen(false);
          }
        }}
        rightActions={
          <div className="flex items-center gap-1.5">
            {data.scoreboardLive ? (
              <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ok/12 border border-ok/35 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ok">
                <span className="w-1.5 h-1.5 rounded-full bg-ok animate-pulse" />
                Live
              </span>
            ) : (
              <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-card border border-gold/25 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-champagne/75">
                Standby
              </span>
            )}
            <button
              type="button"
              onClick={() => void fetchScoreboard(true)}
              disabled={refreshing}
              className="h-9 w-9 rounded-lg bg-card border border-gold/22 hover:border-gold text-champagne hover:text-ivory inline-flex items-center justify-center transition-colors cursor-pointer"
              title="Refresh scoreboard"
              aria-label="Refresh scoreboard"
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? "animate-spin text-gold" : ""}`}
              />
            </button>
            {authorized ? (
              <>
                <button
                  type="button"
                  disabled={togglingLive}
                  onClick={() =>
                    void handleToggleScoreboardLive(!data.scoreboardLive)
                  }
                  className={`h-9 px-3 rounded-lg text-xs font-display font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                    data.scoreboardLive
                      ? "bg-card border border-no/40 text-no hover:bg-no/12"
                      : "btn-amber-pill text-well"
                  }`}
                >
                  {togglingLive ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : data.scoreboardLive ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span className="hidden sm:inline">
                    {data.scoreboardLive ? "Hide" : "Start Scoreboard"}
                  </span>
                </button>
                {data.scoreboardLive ? (
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    className="h-9 px-3 rounded-lg bg-card border border-gold/35 hover:border-gold text-ivory text-xs font-display font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-gold" />
                    <span className="hidden sm:inline">Scorekeeper</span>
                  </button>
                ) : null}
              </>
            ) : null}
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="h-9 w-9 rounded-lg bg-card border border-gold/22 hover:border-gold text-champagne hover:text-ivory inline-flex items-center justify-center transition-colors cursor-pointer"
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen projector mode"}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen mode"}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        }
      />

      {/* Main Projector Board */}
      <main className="relative z-10 flex-1 page-wrap py-8 sm:py-12 flex flex-col justify-center gap-8 max-w-6xl mx-auto w-full">
        {!data.scoreboardLive ? (
          <div className="max-w-xl mx-auto w-full rounded-3xl glass-amber-card border border-gold/30 p-8 sm:p-12 text-center space-y-5 animate-fade-up">
            <div className="w-16 h-16 rounded-2xl bg-gold/14 border border-gold/40 flex items-center justify-center mx-auto">
              <Trophy className="w-8 h-8 text-gold" />
            </div>
            <div className="space-y-2">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-gold">
                Scoreboard Standby
              </p>
              <h1 className="font-poster uppercase text-3xl sm:text-5xl font-extrabold text-ivory leading-tight">
                Not started yet
              </h1>
              <p className="text-sm sm:text-base text-champagne/80 leading-relaxed">
                {authorized
                  ? "The scoreboard is hidden before the quiz starts. Click below when you're ready to display live team rankings."
                  : "Rankings will appear here live once the host starts the scoreboard."}
              </p>
            </div>
            {lastError ? (
              <p className="font-mono text-xs text-no">{lastError}</p>
            ) : null}
            {authorized ? (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={togglingLive}
                  onClick={() => void handleToggleScoreboardLive(true)}
                  className="btn-shimmer h-12 px-7 rounded-xl btn-amber-pill text-well font-display font-extrabold text-base inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {togglingLive ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Play className="w-5 h-5 fill-current" />
                  )}
                  <span>Start Scoreboard</span>
                </button>
                <Link
                  href="/admin/event"
                  className="h-12 px-5 rounded-xl bg-void border border-gold/30 hover:border-gold text-champagne hover:text-ivory font-display font-semibold text-sm inline-flex items-center"
                >
                  Event Admin
                </Link>
              </div>
            ) : (
              <p className="font-mono text-[11px] text-champagne/55">
                Auto-checking every 3 seconds...
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="text-center space-y-2">
              <p className="font-mono text-xs sm:text-sm font-semibold uppercase tracking-[0.22em] text-gold">
                REIGNITE Live Standings
              </p>
              <h1 className="font-poster uppercase text-4xl sm:text-6xl lg:text-7xl font-extrabold text-ivory tracking-tight leading-none">
                Team Scoreboard
              </h1>
              {lastError ? (
                <p className="font-mono text-xs text-no">{lastError}</p>
              ) : null}
              {data.unrankedTeamCount > 0 ? (
                <p className="font-mono text-[11px] text-champagne/55">
                  {data.unrankedTeamCount} empty team
                  {data.unrankedTeamCount === 1 ? "" : "s"} unranked &amp; hidden
                </p>
              ) : null}
            </div>

            {data.teams.length === 0 ? (
              <div className="rounded-3xl glass-amber-card border border-ivory/10 p-12 text-center text-champagne">
                {authorized ? (
                  <>
                    No ranked teams yet — teams with 0 members are unranked and hidden. Open{" "}
                    <Link href="/admin/event" className="text-gold underline">
                      Event Admin
                    </Link>{" "}
                    to mark attendance and form teams.
                  </>
                ) : (
                  "No ranked teams to display yet."
                )}
              </div>
            ) : (
              <div className="space-y-4">
            {data.teams.map((team, index) => {
              const rank = index + 1;
              const isLeader = rank === 1 && team.score > 0;
              const flashDelta = flashes[team.id];
              const barPct =
                team.score > 0
                  ? Math.max(4, Math.round((team.score / maxScore) * 100))
                  : 0;

              return (
                <motion.div
                  key={team.id}
                  layout
                  transition={{ type: "spring", stiffness: 280, damping: 28 }}
                  className={`relative rounded-2xl sm:rounded-3xl glass-amber-card overflow-hidden border transition-colors ${
                    isLeader
                      ? "border-gold/70 shadow-[0_0_50px_-16px_rgba(209,164,80,0.45)]"
                      : "border-ivory/12"
                  }`}
                >
                  {/* Subtle proportional progress bar tinted by team colour */}
                  <div
                    className="absolute inset-y-0 left-0 opacity-[0.14] pointer-events-none transition-[width] duration-700 ease-out"
                    style={{
                      width: `${barPct}%`,
                      background: `linear-gradient(90deg, ${team.colorHex}, transparent)`,
                    }}
                  />

                  {/* Crisp left colour accent bar */}
                  <div
                    className="absolute inset-y-0 left-0 w-2.5 sm:w-3.5"
                    style={{ backgroundColor: team.colorHex }}
                  />

                  <div className="relative pl-6 sm:pl-9 pr-5 sm:pr-8 py-5 sm:py-6 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 sm:gap-6 min-w-0">
                      {/* Rank Badge */}
                      <div
                        className={`w-12 h-12 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center font-burst font-extrabold text-xl sm:text-3xl shrink-0 border ${
                          isLeader
                            ? "bg-gold/20 border-gold text-gold"
                            : "bg-void/80 border-ivory/15 text-champagne"
                        }`}
                      >
                        {isLeader ? (
                          <Crown className="w-6 h-6 sm:w-8 sm:h-8" />
                        ) : (
                          rank
                        )}
                      </div>

                      {/* Team Identity */}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
                          <span
                            className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full shrink-0 border border-ivory/25"
                            style={{ backgroundColor: team.colorHex }}
                          />
                          <h2 className="font-display font-extrabold text-2xl sm:text-4xl lg:text-5xl text-ivory truncate leading-tight">
                            {team.name}
                          </h2>
                        </div>
                        <p className="font-mono text-xs sm:text-sm text-champagne/75 mt-1 flex items-center gap-2 flex-wrap">
                          <span>{team.colorName}</span>
                          {team.tableLocation ? (
                            <>
                              <span className="opacity-40">·</span>
                              <span>{team.tableLocation}</span>
                            </>
                          ) : null}
                          <span className="opacity-40">·</span>
                          <span>
                            {team.memberCount}/{data.maxTeamSize} member
                            {team.memberCount === 1 ? "" : "s"}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Score Display */}
                    <div className="relative flex items-center gap-3 shrink-0">
                      <AnimatePresence>
                        {flashDelta !== undefined ? (
                          <motion.span
                            key={`${team.id}-${flashDelta}-${team.score}`}
                            initial={{ opacity: 0, y: 12, scale: 0.85 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -18, scale: 0.9 }}
                            transition={{ duration: 0.25 }}
                            className={`font-mono text-sm sm:text-lg font-extrabold px-2.5 py-1 rounded-full border ${
                              flashDelta > 0
                                ? "bg-ok/20 border-ok/60 text-ok"
                                : "bg-no/20 border-no/60 text-no"
                            }`}
                          >
                            {flashDelta > 0 ? `+${flashDelta}` : flashDelta}
                          </motion.span>
                        ) : null}
                      </AnimatePresence>

                      <div className="score-cell rounded-2xl px-4 sm:px-7 py-2.5 sm:py-3 text-3xl sm:text-5xl lg:text-6xl text-ivory min-w-[92px] sm:min-w-[140px] text-right">
                        {team.score}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Recent Activity Ticker */}
        {data.recentLogs.length > 0 ? (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {data.recentLogs.slice(0, 4).map((log) => (
              <span
                key={log.id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-card/80 border border-ivory/10 font-mono text-xs text-champagne/80"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: log.teamColorHex }}
                />
                <span className="text-ivory font-semibold">{log.teamName}</span>
                <span
                  className={
                    log.delta > 0 ? "text-ok font-bold" : "text-no font-bold"
                  }
                >
                  {log.delta > 0 ? `+${log.delta}` : log.delta}
                </span>
                {log.reason ? (
                  <span className="opacity-65 max-w-[140px] truncate">
                    · {log.reason}
                  </span>
                ) : null}
              </span>
            ))}
          </div>
        ) : null}
          </>
        )}
      </main>

      <footer className="relative z-10 page-wrap pb-5 flex items-center justify-between gap-3 font-mono text-[11px] text-champagne/55">
        <span>Auto-sync every 3s · REIGNITE · IEEE CS GITAM</span>
        <span>
          Updated{" "}
          {new Date(data.updatedAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </span>
      </footer>

      {/* Scorekeeper Drawer (Admin Only) */}
      <AnimatePresence>
        {drawerOpen && authorized ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-void/70 backdrop-blur-sm flex justify-end"
            onClick={() => setDrawerOpen(false)}
          >
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-full bg-deep border-l border-gold/25 shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="h-16 px-5 border-b border-ivory/10 flex items-center justify-between shrink-0">
                <div>
                  <h2 className="font-display font-bold text-lg text-ivory">
                    Scorekeeper Controls
                  </h2>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-gold">
                    {authorized ? "Unlocked" : "Admin protected"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="h-9 w-9 rounded-lg bg-card border border-ivory/12 hover:border-gold text-champagne hover:text-ivory inline-flex items-center justify-center cursor-pointer"
                  aria-label="Close scorekeeper drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!authorized ? (
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  <div className="rounded-2xl bg-card border border-gold/20 p-4 flex items-start gap-3">
                    <Lock className="w-5 h-5 text-gold shrink-0 mt-0.5" />
                    <p className="text-xs text-champagne/85 leading-relaxed">
                      Enter the event admin PIN or sign in with an authorised IEEE CS organiser email to adjust scores.
                    </p>
                  </div>

                  {pinEnabled ? (
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-void border border-gold/20">
                      <button
                        type="button"
                        onClick={() => setAuthTab("pin")}
                        className={`h-9 rounded-lg font-display text-xs font-semibold cursor-pointer ${
                          authTab === "pin"
                            ? "bg-gold/20 text-ivory border border-gold/40"
                            : "text-champagne/70 hover:text-ivory"
                        }`}
                      >
                        Admin PIN
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthTab("host")}
                        className={`h-9 rounded-lg font-display text-xs font-semibold cursor-pointer ${
                          authTab === "host"
                            ? "bg-gold/20 text-ivory border border-gold/40"
                            : "text-champagne/70 hover:text-ivory"
                        }`}
                      >
                        Organiser login
                      </button>
                    </div>
                  ) : null}

                  {pinEnabled && authTab === "pin" ? (
                    <EventPinLoginForm
                      submitLabel="Unlock scorekeeper"
                      onSuccess={() => {
                        setRoleSession({
                          role: "admin",
                          authMethod: "pin",
                          email: null,
                          permissions: [
                            "student:checkin",
                            "student:play",
                            "scoreboard:view",
                            "event:manage",
                            "scores:manage",
                          ],
                        });
                        setDrawerMsg(null);
                      }}
                    />
                  ) : (
                    <HostLoginForm
                      submitLabel="Unlock scorekeeper"
                      onSuccess={(email) => {
                        setRoleSession({
                          role: "admin",
                          authMethod: "host",
                          email,
                          permissions: [
                            "student:checkin",
                            "student:play",
                            "scoreboard:view",
                            "event:manage",
                            "scores:manage",
                            "quiz:manage",
                            "room:host",
                          ],
                        });
                        setDrawerMsg(null);
                      }}
                    />
                  )}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  {drawerMsg ? (
                    <div
                      className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                        drawerMsg.kind === "ok"
                          ? "bg-ok/12 border-ok/40 text-ivory"
                          : "bg-no/14 border-no/50 text-ivory"
                      }`}
                    >
                      {drawerMsg.text}
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="drawer-score-reason"
                      className="block font-mono text-[10px] uppercase tracking-[0.14em] text-champagne/75 mb-1.5"
                    >
                      Round / Reason (optional)
                    </label>
                    <input
                      id="drawer-score-reason"
                      type="text"
                      placeholder="e.g. Round 1 Winner"
                      value={scoreReason}
                      onChange={(e) => setScoreReason(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-void border border-gold/25 focus:border-gold focus:outline-none text-sm text-ivory placeholder:text-champagne/45"
                    />
                  </div>

                  <div className="space-y-3">
                    {data.teams.map((team) => {
                      const busy = scoringTeamId === team.id;
                      const customVal = customDeltas[team.id] ?? "";
                      return (
                        <div
                          key={team.id}
                          className="rounded-xl bg-card border border-ivory/10 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: team.colorHex }}
                              />
                              <span className="font-display font-bold text-base text-ivory truncate">
                                {team.name}
                              </span>
                            </div>
                            <span className="font-mono text-lg font-extrabold text-gold">
                              {team.score}
                            </span>
                          </div>

                          <div className="grid grid-cols-5 gap-1.5">
                            {[10, 5, 1, -5, -10].map((d) => (
                              <button
                                key={d}
                                type="button"
                                disabled={busy}
                                onClick={() => void handleScoreDelta(team.id, d)}
                                className={`h-9 rounded-lg font-mono text-xs font-bold border cursor-pointer disabled:opacity-50 ${
                                  d > 0
                                    ? "bg-ok/12 border-ok/35 text-ok hover:bg-ok/22"
                                    : "bg-no/12 border-no/35 text-no hover:bg-no/22"
                                }`}
                              >
                                {d > 0 ? `+${d}` : d}
                              </button>
                            ))}
                          </div>

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const n = parseInt(customVal, 10);
                              void handleScoreDelta(team.id, n);
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="number"
                              step={1}
                              placeholder="Custom pts"
                              value={customVal}
                              onChange={(e) =>
                                setCustomDeltas((prev) => ({
                                  ...prev,
                                  [team.id]: e.target.value,
                                }))
                              }
                              className="flex-1 h-9 px-3 rounded-lg bg-void border border-gold/20 focus:border-gold focus:outline-none font-mono text-xs text-ivory placeholder:text-champagne/40"
                            />
                            <button
                              type="submit"
                              disabled={busy || !customVal.trim()}
                              className="h-9 px-3 rounded-lg btn-amber-pill text-well font-display font-bold text-xs cursor-pointer disabled:opacity-45"
                            >
                              {busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                "Add"
                              )}
                            </button>
                          </form>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-ivory/10">
                    <div className="flex items-center justify-between">
                      <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-champagne">
                        Recent History
                      </h3>
                      <Link
                        href="/admin/event"
                        className="text-xs font-mono text-gold hover:underline"
                      >
                        Full dashboard →
                      </Link>
                    </div>
                    {data.recentLogs.length === 0 ? (
                      <p className="text-xs text-champagne/55 py-2">
                        No score changes yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {data.recentLogs.slice(0, 10).map((log) => (
                          <div
                            key={log.id}
                            className="rounded-lg bg-void/70 border border-ivory/8 px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: log.teamColorHex }}
                                />
                                <span className="font-semibold text-ivory truncate">
                                  {log.teamName}
                                </span>
                                <span
                                  className={`font-mono font-bold ${
                                    log.delta > 0 ? "text-ok" : "text-no"
                                  }`}
                                >
                                  {log.delta > 0 ? `+${log.delta}` : log.delta}
                                </span>
                              </div>
                              {log.reason ? (
                                <p className="text-[11px] text-champagne/60 truncate">
                                  {log.reason}
                                </p>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              disabled={undoingLogId === log.id}
                              onClick={() => void handleUndo(log.id)}
                              className="h-7 px-2 rounded-md bg-card border border-gold/25 hover:border-gold text-champagne hover:text-ivory text-[11px] font-mono inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-45"
                            >
                              {undoingLogId === log.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Undo2 className="w-3 h-3" />
                              )}
                              Undo
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
