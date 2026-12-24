"use client";

import type { Dispatch, SetStateAction } from "react";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Edit3,
  FileSpreadsheet,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { QuizBannerSlot } from "../QuizBannerSlot";
import { iconBtn, quietBtn } from "./buttons";
import type { QuizSummary } from "@/lib/types";

export function HostConsole({
  quizzes,
  setQuizzes,
  refreshing,
  refreshQuizzes,
  onSessionExpired,
}: {
  quizzes: QuizSummary[];
  setQuizzes: Dispatch<SetStateAction<QuizSummary[]>>;
  refreshing: boolean;
  refreshQuizzes: () => void;
  onSessionExpired: () => void;
}) {
  const router = useRouter();
  const [pickedQuizId, setSelectedQuizId] = useState(quizzes[0]?.id ?? "");
  const selectedQuizId = quizzes.some((q) => q.id === pickedQuizId)
    ? pickedQuizId
    : (quizzes[0]?.id ?? "");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showMascot, setShowMascot] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [hostError, setHostError] = useState("");
  const [hostNotice, setHostNotice] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function handleResetLineup(mode: "end_live_rooms" | "restore_defaults") {
    setResetting(true);
    setHostError("");
    setHostNotice("");
    try {
      const res = await fetch("/api/quizzes/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const data = (await res.json()) as {
        error?: string;
        endedRoomsCount?: number;
        quizzes?: QuizSummary[];
      };
      if (!res.ok) {
        if (res.status === 401) onSessionExpired();
        throw new Error(data.error || "Could not reset lineup.");
      }
      if (Array.isArray(data.quizzes)) {
        setQuizzes(data.quizzes);
      }
      router.refresh();
      setResetOpen(false);
      setHostNotice(
        mode === "restore_defaults"
          ? "Lineup reset to default starter quizzes."
          : `Closed ${data.endedRoomsCount ?? 0} active room(s). Lineup reset.`
      );
    } catch (err) {
      setHostError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setResetting(false);
    }
  }

  async function handleLaunchHost() {
    if (!selectedQuizId) {
      setHostError("Select or create a quiz first.");
      return;
    }
    setLaunching(true);
    setHostError("");
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quizId: selectedQuizId, showMascot }),
      });
      const data = (await res.json()) as {
        pin?: string;
        hostSecret?: string;
        error?: string;
      };
      if (!res.ok || !data.pin || !data.hostSecret) {
        if (res.status === 401) onSessionExpired();
        throw new Error(data.error || "Could not launch room.");
      }
      sessionStorage.setItem(`reignite_host_${data.pin}`, data.hostSecret);
      router.push(`/host/${data.pin}`);
    } catch (err) {
      setHostError(err instanceof Error ? err.message : "Failed to start room.");
      setLaunching(false);
    }
  }

  async function handleDeleteQuiz(id: string) {
    setDeletingId(id);
    setHostError("");
    try {
      const res = await fetch(`/api/quizzes/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const d = (await res.json()) as { error?: string };
        throw new Error(d.error || "Could not delete quiz.");
      }
      setQuizzes((prev) => prev.filter((q) => q.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setHostError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
                <div>
                  <p className="font-mono text-xs text-ok">
                    Signed in as organiser
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-ivory mt-1">
                    Launch a quiz
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setHostError("");
                      setHostNotice("");
                      setResetOpen(true);
                    }}
                    className={quietBtn}
                    title="Reset lineup"
                  >
                    <RotateCcw className="w-4 h-4 text-gold" strokeWidth={1.5} />
                    <span>Reset lineup</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshQuizzes()}
                    className={quietBtn}
                    title="Refresh quizzes"
                  >
                    <RefreshCw
                      className={`w-4 h-4 text-gold ${refreshing ? "animate-spin" : ""}`}
                      strokeWidth={1.5}
                    />
                    <span className="hidden sm:inline">Refresh</span>
                  </button>
                  <Link href="/builder?import=1" className={quietBtn}>
                    <FileSpreadsheet className="w-4 h-4 text-gold" strokeWidth={1.5} />
                    <span>Import .xlsx</span>
                  </Link>
                  <Link href="/builder" className={quietBtn}>
                    <Plus className="w-4 h-4 text-gold" strokeWidth={1.5} />
                    <span>New quiz</span>
                  </Link>
                </div>
              </div>

              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {quizzes.map((qz) => {
                  const active = qz.id === selectedQuizId;
                  const estMinutes = Math.max(1, Math.ceil((qz.questionCount * 22) / 60));
                  const isConfirming = confirmDeleteId === qz.id;
                  return (
                    <div
                      key={qz.id}
                      onClick={() => setSelectedQuizId(qz.id)}
                      className={`tech-scan-card rounded-xl p-3 sm:p-3.5 border cursor-pointer flex items-center justify-between gap-4 ${active
                        ? "bg-gradient-to-r from-ink/95 via-card to-well border-gold shadow-[inset_3px_0_0_#D1A450,0_0_24px_-10px_rgba(209,164,80,0.55)]"
                        : "bg-well/90 border-ivory/10 hover:border-gold/45"
                        }`}
                    >
                      <QuizBannerSlot
                        quizId={qz.id}
                        quizTitle={qz.title}
                        bannerUrl={qz.bannerUrl}
                        active={active}
                        editable
                        onBannerSaved={(nextUrl) => {
                          setQuizzes((prev) =>
                            prev.map((item) =>
                              item.id === qz.id ? { ...item, bannerUrl: nextUrl } : item
                            )
                          );
                          setHostError("");
                        }}
                        onError={(msg) => setHostError(msg)}
                      />

                      <div className="min-w-0 flex-1">
                        <h3 className="font-display font-medium text-ivory text-base sm:text-lg truncate">
                          {qz.title}
                        </h3>
                        <p className="mt-1 font-mono text-xs text-champagne/60 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>{qz.category}</span>
                          <span>{qz.questionCount} questions</span>
                          <span>~{estMinutes} min</span>
                          {qz.isLive ? (
                            <span className="inline-flex items-center gap-1.5 text-ok">
                              <span className="w-1.5 h-1.5 rounded-full bg-ok" />
                              Live now
                            </span>
                          ) : null}
                        </p>
                        {qz.description ? (
                          <p className="text-sm text-champagne line-clamp-1 mt-1">
                            {qz.description}
                          </p>
                        ) : null}
                      </div>

                      <div
                        className="shrink-0 flex items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link
                          href={`/builder?id=${encodeURIComponent(qz.id)}`}
                          className={iconBtn}
                          title="Edit quiz"
                        >
                          <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                        </Link>

                        {isConfirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === qz.id}
                              onClick={() => void handleDeleteQuiz(qz.id)}
                              className="h-9 px-3 rounded-lg bg-no text-ink text-sm cursor-pointer"
                            >
                              {deletingId === qz.id ? "Deleting" : "Delete"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-9 px-3 rounded-lg text-champagne hover:text-ivory text-sm cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(qz.id)}
                            className={`${iconBtn} hover:text-no`}
                            title="Delete quiz"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 pt-5 border-t border-ivory/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showMascot}
                    onChange={(e) => setShowMascot(e.target.checked)}
                    className="sr-only peer"
                  />
                  <span className="w-9 h-5 bg-edge border border-ivory/10 rounded-full peer-checked:bg-gold peer-checked:border-gold relative transition-colors shrink-0 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-3.5 after:h-3.5 after:rounded-full after:bg-ivory peer-checked:after:translate-x-4 peer-checked:after:bg-well after:transition-transform peer-focus-visible:outline-2 peer-focus-visible:outline-gold" />
                  <span>
                    <span className="block text-sm text-ivory">Show the fox</span>
                    <span className="block text-xs text-champagne/60">
                      {showMascot
                        ? "Mascot appears on the projector and podium"
                        : "Hidden until the keynote reveal on slide 11"}
                    </span>
                  </span>
                </label>

                <button
                  type="button"
                  disabled={launching || !selectedQuizId}
                  onClick={() => void handleLaunchHost()}
                  className="btn-shimmer btn-amber-pill h-11 px-6 rounded-xl disabled:opacity-50 font-display font-bold tracking-wide text-sm inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 active:scale-[0.98]"
                >
                  <Play className="w-4 h-4 fill-current" strokeWidth={1.5} />
                  <span>{launching ? "Creating room" : "Launch host stage"}</span>
                </button>
              </div>

  { hostNotice ? <p className="mt-3 text-sm text-ok">{hostNotice}</p> : null }
  { hostError ? <p className="mt-3 text-sm text-no">{hostError}</p> : null }

  {resetOpen ? (
    <div
      className="fixed inset-0 z-50 bg-void/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={() => !resetting && setResetOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-2xl glass-amber-card border border-ivory/15 p-6 space-y-4 animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-gold/18 border border-gold/45 text-gold flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display font-bold text-lg text-ivory">
              Reset quiz lineup
            </h3>
            <p className="text-sm text-champagne/80 mt-1 leading-relaxed">
              Choose whether to only close stuck live rooms or restore the default starter quizzes.
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleResetLineup("end_live_rooms")}
            className="w-full h-11 px-4 rounded-xl btn-amber-pill text-well text-sm font-display font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {resetting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
            <span>End live rooms &amp; reset status</span>
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleResetLineup("restore_defaults")}
            className="w-full h-11 px-4 rounded-xl bg-no/12 border border-no/45 hover:bg-no/22 text-no text-sm font-display font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {resetting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            <span>Clear custom quizzes &amp; restore defaults</span>
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={() => setResetOpen(false)}
            className="w-full h-10 px-4 rounded-xl bg-void border border-ivory/15 text-champagne hover:text-ivory text-sm font-display font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  ) : null}
            </>
  );
}
