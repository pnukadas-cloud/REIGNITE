"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Database,
  Download,
  EyeOff,
  Loader2,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Undo2,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";
import { RoleHeader } from "@/components/RoleHeader";
import { StageBackdrop } from "@/components/StageBackdrop";
import {
  DEFAULT_MAX_TEAM_SIZE,
  TEAM_COLOR_PRESETS,
  type AttendanceStatus,
  type EventOverviewPayload,
} from "@/lib/event-types";
import {
  HOST_ADMIN_PERMISSIONS,
  PIN_ADMIN_PERMISSIONS,
  type RoleSession,
} from "@/lib/rbac";

type TabId = "attendance" | "teams" | "scores" | "settings";
type StatusFilter = "all" | AttendanceStatus | "ready";
type ResetAction =
  | "clear_attendees"
  | "reset_scores"
  | "clear_all"
  | "seed_sample";

interface EditableTeam {
  id: string;
  name: string;
  colorName: string;
  colorHex: string;
  tableLocation: string;
}

const RESET_META: Record<
  ResetAction,
  { title: string; description: string; confirmLabel: string; danger: boolean }
> = {
  seed_sample: {
    title: "Seed 16 sample registrations?",
    description:
      "Adds 16 demo students across Years and Branches into the Attendance section as Pending so you can test Mark Present → Form Teams end to end.",
    confirmLabel: "Seed 16 students",
    danger: false,
  },
  clear_attendees: {
    title: "Clear all registrations?",
    description:
      "Permanently deletes every student record. Team names, colours, and scores stay intact.",
    confirmLabel: "Clear all",
    danger: true,
  },
  reset_scores: {
    title: "Reset all team scores?",
    description:
      "Sets every team score back to 0 and clears the score history log. Attendance & teams stay intact.",
    confirmLabel: "Reset scores",
    danger: true,
  },
  clear_all: {
    title: "Full event data reset?",
    description:
      "Clears every student record, deletes all score logs, and resets every team score to 0. Team configuration stays intact.",
    confirmLabel: "Reset everything",
    danger: true,
  },
};

export function EventAdminDashboard({
  initialOverview,
  roleSession,
  pinEnabled = false,
  onLogout,
}: {
  initialOverview: EventOverviewPayload | null;
  roleSession?: RoleSession;
  pinEnabled?: boolean;
  onLogout: () => void;
}) {
  const effectiveSession: RoleSession = roleSession ?? {
    role: "admin",
    authMethod: initialOverview?.authMode ?? "host",
    email: initialOverview?.hostEmail ?? null,
    permissions:
      initialOverview?.authMode === "pin"
        ? PIN_ADMIN_PERMISSIONS
        : HOST_ADMIN_PERMISSIONS,
  };

  const [overview, setOverview] = useState<EventOverviewPayload | null>(
    initialOverview
  );
  const [tab, setTab] = useState<TabId>("attendance");
  const [loading, setLoading] = useState(!initialOverview);
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  // Attendance & team actions
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [approvingAll, setApprovingAll] = useState(false);
  const [formingTeams, setFormingTeams] = useState(false);
  const [confirmReshuffle, setConfirmReshuffle] = useState(false);
  const [reassigningId, setReassigningId] = useState<string | null>(null);
  const [deletingAttendeeId, setDeletingAttendeeId] = useState<string | null>(
    null
  );

  // Scorekeeper state
  const [scoreReason, setScoreReason] = useState("");
  const [customDeltas, setCustomDeltas] = useState<Record<string, string>>({});
  const [scoringTeamId, setScoringTeamId] = useState<string | null>(null);
  const [undoingLogId, setUndoingLogId] = useState<string | null>(null);
  const [togglingScoreboard, setTogglingScoreboard] = useState(false);

  async function handleToggleScoreboardLive(nextLive: boolean) {
    setTogglingScoreboard(true);
    setBanner(null);
    try {
      const res = await fetch("/api/event/admin/scoreboard-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ live: nextLive }),
      });
      const data = (await res.json()) as {
        error?: string;
        overview?: EventOverviewPayload;
      };
      if (!res.ok) throw new Error(data.error || "Could not update scoreboard.");
      if (data.overview) setOverview(data.overview);
      else await loadOverview(true);
      showToast(
        "ok",
        nextLive
          ? "Scoreboard is now LIVE on /scoreboard (only teams with members are ranked & shown)."
          : "Scoreboard hidden (Standby mode)."
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to toggle scoreboard."
      );
    } finally {
      setTogglingScoreboard(false);
    }
  }

  // Settings state
  const [draftMaxSize, setDraftMaxSize] = useState<number>(
    initialOverview?.settings.maxTeamSize ?? DEFAULT_MAX_TEAM_SIZE
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const [draftTeams, setDraftTeams] = useState<EditableTeam[]>(() =>
    (initialOverview?.teams ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      colorName: t.colorName,
      colorHex: t.colorHex,
      tableLocation: t.tableLocation,
    }))
  );
  const [savingTeams, setSavingTeams] = useState(false);

  // QR code state
  const [checkinUrl, setCheckinUrl] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Reset confirmation modal
  const [pendingReset, setPendingReset] = useState<ResetAction | null>(null);
  const [runningReset, setRunningReset] = useState(false);

  const showToast = useCallback((kind: "ok" | "error", text: string) => {
    setBanner({ kind, text });
  }, []);

  const loadOverview = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetch("/api/event/admin/overview", {
          cache: "no-store",
        });
        if (res.status === 401) {
          onLogout();
          return;
        }
        const data = (await res.json()) as EventOverviewPayload & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Failed to load dashboard.");
        }
        setOverview(data);
        setDraftMaxSize(data.settings.maxTeamSize);
        setDraftTeams((prev) =>
          prev.length === 0
            ? data.teams.map((t) => ({
                id: t.id,
                name: t.name,
                colorName: t.colorName,
                colorHex: t.colorHex,
                tableLocation: t.tableLocation,
              }))
            : prev
        );
      } catch (err) {
        showToast(
          "error",
          err instanceof Error ? err.message : "Failed to load dashboard."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onLogout, showToast]
  );

  useEffect(() => {
    if (!initialOverview) {
      void loadOverview(false);
    }
  }, [initialOverview, loadOverview]);

  // Live poll every 6s so new student registrations project automatically in Attendance
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden && !markingId && !formingTeams && !approvingAll) {
        void loadOverview(true);
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [loadOverview, markingId, formingTeams, approvingAll]);

  useEffect(() => {
    const url = `${window.location.origin}/checkin`;
    setCheckinUrl(url);
    void QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      color: { dark: "#120A02", light: "#FFF5E1" },
    })
      .then((dataUrl) => setQrDataUrl(dataUrl))
      .catch(() => setQrDataUrl(""));
  }, []);

  const filteredAttendees = useMemo(() => {
    const list = overview?.attendees ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((a) => {
      if (statusFilter === "ready") {
        if (!(a.attendanceStatus === "present" && !a.teamId)) return false;
      } else if (statusFilter !== "all" && a.attendanceStatus !== statusFilter) {
        return false;
      }
      if (teamFilter !== "all" && a.teamId !== teamFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.regNumber.toLowerCase().includes(q) ||
        a.year.toLowerCase().includes(q) ||
        a.branch.toLowerCase().includes(q) ||
        (a.teamName ?? "").toLowerCase().includes(q)
      );
    });
  }, [overview?.attendees, search, statusFilter, teamFilter]);

  async function handleAttendanceAction(
    attendeeId: string,
    attendeeName: string,
    action: "present" | "absent" | "pending"
  ) {
    setMarkingId(attendeeId);
    setBanner(null);
    try {
      const res = await fetch("/api/event/admin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendeeId, action }),
      });
      const data = (await res.json()) as {
        error?: string;
        overview?: EventOverviewPayload;
      };
      if (!res.ok) throw new Error(data.error || "Could not update attendance.");
      if (data.overview) setOverview(data.overview);
      else await loadOverview(true);

      if (action === "present") {
        showToast(
          "ok",
          `${attendeeName} marked Present. Click "Form Teams" when attendance is complete.`
        );
      } else if (action === "absent") {
        showToast("ok", `${attendeeName} marked Absent (excluded from teams).`);
      } else {
        showToast("ok", `${attendeeName} moved back to Pending.`);
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Attendance update failed."
      );
    } finally {
      setMarkingId(null);
    }
  }

  async function handleApproveAllPending() {
    setApprovingAll(true);
    setBanner(null);
    try {
      const res = await fetch("/api/event/admin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve_all" }),
      });
      const data = (await res.json()) as {
        error?: string;
        approvedCount?: number;
        overview?: EventOverviewPayload;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not mark everyone present.");
      }
      if (data.overview) setOverview(data.overview);
      else await loadOverview(true);

      showToast(
        "ok",
        `Marked ${data.approvedCount ?? 0} student${data.approvedCount === 1 ? "" : "s"} Present. Click "Form Teams" to allot teams.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Bulk attendance update failed."
      );
    } finally {
      setApprovingAll(false);
    }
  }

  async function handleFormTeams(reshuffle = false) {
    setFormingTeams(true);
    setBanner(null);
    try {
      const res = await fetch("/api/event/admin/form-teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reshuffle }),
      });
      const data = (await res.json()) as {
        error?: string;
        assignedCount?: number;
        skippedFullCount?: number;
        remainingUnassigned?: number;
        overview?: EventOverviewPayload;
      };
      if (!res.ok) throw new Error(data.error || "Failed to form teams.");
      if (data.overview) setOverview(data.overview);
      else await loadOverview(true);

      setConfirmReshuffle(false);
      setTab("teams");

      if ((data.skippedFullCount ?? 0) > 0) {
        showToast(
          "error",
          `Allotted ${data.assignedCount ?? 0} students, but ${data.skippedFullCount} present student(s) could not fit because all teams reached max size (${overview?.settings.maxTeamSize ?? 8}). Add a team or increase Max Team Size in Settings & QR.`
        );
      } else if ((data.assignedCount ?? 0) === 0) {
        showToast(
          "error",
          "No unassigned Present students to allot. Mark students Present in the Attendance tab first."
        );
      } else {
        showToast(
          "ok",
          `${reshuffle ? "Re-formed teams and" : "Teams formed!"} Allotted ${data.assignedCount} Present student${data.assignedCount === 1 ? "" : "s"} evenly across teams.`
        );
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to form teams."
      );
    } finally {
      setFormingTeams(false);
    }
  }

  async function handleReassign(attendeeId: string, nextTeamId: string) {
    setReassigningId(attendeeId);
    setBanner(null);
    try {
      const res = await fetch(`/api/event/admin/attendees/${attendeeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: nextTeamId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not reassign attendee.");
      await loadOverview(true);
      showToast("ok", "Member moved and team counts updated.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Reassignment failed."
      );
    } finally {
      setReassigningId(null);
    }
  }

  async function handleDeleteAttendee(attendeeId: string, attendeeName: string) {
    setDeletingAttendeeId(attendeeId);
    setBanner(null);
    try {
      const res = await fetch(`/api/event/admin/attendees/${attendeeId}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not remove attendee.");
      await loadOverview(true);
      showToast("ok", `Removed ${attendeeName}.`);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Delete failed."
      );
    } finally {
      setDeletingAttendeeId(null);
    }
  }

  async function handleScoreDelta(teamId: string, delta: number) {
    if (!Number.isInteger(delta) || delta === 0) {
      showToast("error", "Enter a non-zero whole number of points.");
      return;
    }
    setScoringTeamId(teamId);
    setBanner(null);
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
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not update score.");
      setCustomDeltas((prev) => ({ ...prev, [teamId]: "" }));
      await loadOverview(true);
      showToast(
        "ok",
        `Updated score (${delta > 0 ? `+${delta}` : delta}). Live scoreboard synced.`
      );
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Score update failed."
      );
    } finally {
      setScoringTeamId(null);
    }
  }

  async function handleUndoScore(logId: string) {
    setUndoingLogId(logId);
    setBanner(null);
    try {
      const res = await fetch(`/api/event/admin/scores/${logId}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not undo score entry.");
      await loadOverview(true);
      showToast("ok", "Score change undone.");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Undo failed.");
    } finally {
      setUndoingLogId(null);
    }
  }

  async function handleSaveMaxSize() {
    setSavingSettings(true);
    setBanner(null);
    try {
      const res = await fetch("/api/event/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxTeamSize: draftMaxSize,
          requireAdminAttendance: true,
        }),
      });
      const data = (await res.json()) as EventOverviewPayload & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not save team capacity.");
      }
      setOverview(data);
      setDraftMaxSize(data.settings.maxTeamSize);
      showToast("ok", "Max team size saved.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to save settings."
      );
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveTeams() {
    setSavingTeams(true);
    setBanner(null);
    try {
      const res = await fetch("/api/event/admin/teams", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teams: draftTeams }),
      });
      const data = (await res.json()) as EventOverviewPayload & {
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Could not save teams.");
      setOverview(data);
      setDraftTeams(
        data.teams.map((t) => ({
          id: t.id,
          name: t.name,
          colorName: t.colorName,
          colorHex: t.colorHex,
          tableLocation: t.tableLocation,
        }))
      );
      showToast("ok", "Team settings saved.");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Failed to save teams."
      );
    } finally {
      setSavingTeams(false);
    }
  }

  function addDraftTeam() {
    if (draftTeams.length >= 32) return;
    const idx = draftTeams.length;
    const preset = TEAM_COLOR_PRESETS[idx % TEAM_COLOR_PRESETS.length];
    const id = `team-${Date.now().toString(36)}-${idx}`;
    setDraftTeams((prev) => [
      ...prev,
      {
        id,
        name: `Team ${idx + 1}`,
        colorName: preset.name,
        colorHex: preset.hex,
        tableLocation: `Table ${String.fromCharCode(65 + (idx % 26))}`,
      },
    ]);
  }

  function removeDraftTeam(idx: number) {
    if (draftTeams.length <= 2) {
      showToast("error", "You need at least 2 teams.");
      return;
    }
    setDraftTeams((prev) => prev.filter((_, i) => i !== idx));
  }

  function setDraftTeamCount(targetCount: number) {
    const clamped = Math.max(2, Math.min(32, Math.round(targetCount)));
    setDraftTeams((prev) => {
      if (clamped === prev.length) return prev;
      if (clamped < prev.length) return prev.slice(0, clamped);
      const next = [...prev];
      while (next.length < clamped) {
        const idx = next.length;
        const preset = TEAM_COLOR_PRESETS[idx % TEAM_COLOR_PRESETS.length];
        next.push({
          id: `team-${Date.now().toString(36)}-${idx}`,
          name: `Team ${idx + 1}`,
          colorName: preset.name,
          colorHex: preset.hex,
          tableLocation: `Table ${String.fromCharCode(65 + (idx % 26))}`,
        });
      }
      return next;
    });
  }

  async function confirmResetAction() {
    if (!pendingReset) return;
    setRunningReset(true);
    setBanner(null);
    try {
      const res = await fetch("/api/event/admin/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: pendingReset }),
      });
      const data = (await res.json()) as {
        error?: string;
        overview?: EventOverviewPayload;
      };
      if (!res.ok) throw new Error(data.error || "Reset failed.");
      if (data.overview) setOverview(data.overview);
      else await loadOverview(true);
      showToast(
        "ok",
        pendingReset === "seed_sample"
          ? "Seeded 16 sample registrations in the Attendance section."
          : "Reset completed successfully."
      );
      setPendingReset(null);
      if (pendingReset === "seed_sample") setTab("attendance");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setRunningReset(false);
    }
  }

  async function handleCopyUrl() {
    if (!checkinUrl) return;
    try {
      await navigator.clipboard.writeText(checkinUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      showToast("error", "Could not copy link.");
    }
  }

  const teams = overview?.teams ?? [];
  const counts = overview?.counts ?? {
    total: 0,
    pending: 0,
    present: 0,
    presentUnassigned: 0,
    assigned: 0,
    absent: 0,
  };
  const maxTeamSize = overview?.settings.maxTeamSize ?? DEFAULT_MAX_TEAM_SIZE;
  const totalCapacity = teams.length * maxTeamSize;

  return (
    <div className="min-h-screen flex flex-col bg-hall relative isolate overflow-x-clip">
      <StageBackdrop compact waves="subtle" />

      <RoleHeader
        session={effectiveSession}
        pinEnabled={pinEnabled}
        compact
        onAuthChange={(nextRole) => {
          if (nextRole === "student") onLogout();
        }}
        rightActions={
          <div className="flex items-center gap-1.5">
            <a
              href="/api/event/admin/export"
              className="h-9 px-3 rounded-lg btn-amber-pill text-well text-xs font-display font-bold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export CSV</span>
            </a>
            <button
              type="button"
              onClick={() => void loadOverview(true)}
              disabled={refreshing}
              className="h-9 w-9 rounded-lg bg-card border border-gold/22 hover:border-gold text-champagne hover:text-ivory inline-flex items-center justify-center transition-colors cursor-pointer"
              title="Refresh data"
              aria-label="Refresh data"
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? "animate-spin text-gold" : ""}`}
              />
            </button>
          </div>
        }
      />

      <main className="relative z-10 flex-1 page-wrap py-6 sm:py-8 space-y-6">
        {/* Top Summary + 4 Dedicated Tabs */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-gold">
              REIGNITE Event Control · 3-Step Workflow
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ivory mt-1">
              Register → Mark Attendance → Form Teams
            </h1>
            <p className="text-sm text-champagne/75 mt-1">
              {teams.length} teams configured · {totalCapacity} total seats ({maxTeamSize}/team) · auto-syncing registrations every 6s
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-card border border-gold/20 self-start">
            <button
              type="button"
              onClick={() => setTab("attendance")}
              className={`h-9 px-3.5 rounded-lg font-display text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                tab === "attendance"
                  ? "bg-gold/20 text-ivory border border-gold/40"
                  : "text-champagne/75 hover:text-ivory"
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Attendance</span>
              {counts.pending > 0 ? (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-gold text-well font-mono text-[10px] font-bold leading-none">
                  {counts.pending}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setTab("teams")}
              className={`h-9 px-3.5 rounded-lg font-display text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                tab === "teams"
                  ? "bg-gold/20 text-ivory border border-gold/40"
                  : "text-champagne/75 hover:text-ivory"
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Teams ({teams.length})</span>
              {counts.presentUnassigned > 0 ? (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-ok text-well font-mono text-[10px] font-bold leading-none">
                  {counts.presentUnassigned}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setTab("scores")}
              className={`h-9 px-3.5 rounded-lg font-display text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                tab === "scores"
                  ? "bg-gold/20 text-ivory border border-gold/40"
                  : "text-champagne/75 hover:text-ivory"
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>Scorekeeper</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("settings")}
              className={`h-9 px-3.5 rounded-lg font-display text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                tab === "settings"
                  ? "bg-gold/20 text-ivory border border-gold/40"
                  : "text-champagne/75 hover:text-ivory"
              }`}
            >
              <Settings2 className="w-4 h-4" />
              <span>Settings &amp; QR</span>
            </button>
          </div>
        </div>

        {/* Live 3-Step Pipeline Counters */}
        <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="rounded-xl glass-amber-card border border-ivory/10 p-3.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-champagne/60">
              1. Registered
            </p>
            <p className="font-mono text-2xl font-extrabold text-ivory mt-1">
              {counts.total}
            </p>
          </div>
          <div className="rounded-xl glass-amber-card border border-gold/25 p-3.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-gold">
              Pending Check
            </p>
            <p className="font-mono text-2xl font-extrabold text-gold mt-1">
              {counts.pending}
            </p>
          </div>
          <div className="rounded-xl glass-amber-card border border-ok/30 p-3.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-ok">
              2. Present (Ready)
            </p>
            <p className="font-mono text-2xl font-extrabold text-ok mt-1">
              {counts.presentUnassigned}
              <span className="text-xs font-medium text-champagne/55 ml-1">
                / {counts.present}
              </span>
            </p>
          </div>
          <div className="rounded-xl glass-amber-card border border-ivory/15 p-3.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-champagne/75">
              3. Allotted Teams
            </p>
            <p className="font-mono text-2xl font-extrabold text-ivory mt-1">
              {counts.assigned}
            </p>
          </div>
          <div className="rounded-xl glass-amber-card border border-no/25 p-3.5 col-span-2 md:col-span-1">
            <p className="font-mono text-[10px] uppercase tracking-wider text-no">
              Absent
            </p>
            <p className="font-mono text-2xl font-extrabold text-no mt-1">
              {counts.absent}
            </p>
          </div>
        </section>

        {/* Toast Banner */}
        {banner ? (
          <div
            role="status"
            className={`rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-3 border animate-pop-in ${
              banner.kind === "ok"
                ? "bg-ok/12 border-ok/45 text-ivory"
                : "bg-no/14 border-no/55 text-ivory"
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-2xl glass-amber-card border border-ivory/10 p-12 flex flex-col items-center gap-3 text-champagne">
            <Loader2 className="w-6 h-6 text-gold animate-spin" />
            <p className="font-mono text-sm">Loading event data...</p>
          </div>
        ) : tab === "attendance" ? (
          <section className="space-y-4">
            {/* Step 2 → Step 3 Action Bar */}
            <div className="rounded-2xl bg-gold/10 border border-gold/40 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-display font-bold text-lg text-ivory">
                  Separate Attendance Section
                </h2>
                <p className="text-xs sm:text-sm text-champagne/85 mt-0.5">
                  Everyone who registers appears below. Only students marked{" "}
                  <strong className="text-ok">Present</strong> are allowed into teams when you click{" "}
                  <strong className="text-ivory">Form Teams</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={approvingAll || counts.pending === 0}
                  onClick={() => void handleApproveAllPending()}
                  className="h-10 px-4 rounded-xl bg-void border border-ok/45 hover:bg-ok/15 text-ok text-xs sm:text-sm font-display font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  {approvingAll ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Mark all present ({counts.pending})</span>
                </button>
                <button
                  type="button"
                  disabled={formingTeams || counts.presentUnassigned === 0}
                  onClick={() => void handleFormTeams(false)}
                  className="btn-shimmer h-10 px-5 rounded-xl btn-amber-pill text-well text-xs sm:text-sm font-display font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  {formingTeams ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>Form Teams ({counts.presentUnassigned} ready)</span>
                </button>
              </div>
            </div>

            {/* Attendance Sheet Table */}
            <div className="rounded-2xl glass-amber-card border border-ivory/10 overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-ivory/10 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ["all", `All (${counts.total})`],
                        ["pending", `Pending (${counts.pending})`],
                        ["ready", `Present · Ready (${counts.presentUnassigned})`],
                        ["present", `All Present (${counts.present})`],
                        ["absent", `Absent (${counts.absent})`],
                      ] as Array<[StatusFilter, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setStatusFilter(id)}
                        className={`h-8 px-3 rounded-lg font-mono text-[11px] font-semibold border transition-colors cursor-pointer ${
                          statusFilter === id
                            ? "bg-gold/20 border-gold/50 text-ivory"
                            : "bg-void border-ivory/12 text-champagne/70 hover:text-ivory"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-champagne/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search name, reg no, branch..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="h-9 pl-9 pr-3 w-full rounded-xl bg-void border border-gold/22 focus:border-gold focus:outline-none text-sm text-ivory placeholder:text-champagne/45"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="border-b border-ivory/10 bg-void/50 font-mono text-[10px] uppercase tracking-[0.14em] text-champagne/65">
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Reg No.</th>
                      <th className="py-3 px-4">Year / Branch</th>
                      <th className="py-3 px-4">Registered</th>
                      <th className="py-3 px-4">Attendance Status</th>
                      <th className="py-3 px-4">Team</th>
                      <th className="py-3 px-4 text-right">Mark Attendance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ivory/8 text-sm">
                    {filteredAttendees.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-12 text-center text-champagne/60"
                        >
                          {counts.total === 0
                            ? "No registrations yet. Share the /checkin QR code or seed 16 sample students from Settings & QR."
                            : "No registrations match your filter."}
                        </td>
                      </tr>
                    ) : (
                      filteredAttendees.map((att) => {
                        const busyMark = markingId === att.id;
                        return (
                          <tr
                            key={att.id}
                            className={`transition-colors ${
                              att.attendanceStatus === "pending"
                                ? "bg-gold/[0.04] hover:bg-gold/[0.08]"
                                : "hover:bg-ivory/[0.03]"
                            }`}
                          >
                            <td className="py-3 px-4 font-semibold text-ivory">
                              {att.name}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-champagne">
                              {att.regNumber}
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <span className="text-ivory font-medium">
                                {att.branch}
                              </span>
                              <span className="block text-champagne/60">
                                {att.year}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-champagne/65">
                              {new Date(att.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                            <td className="py-3 px-4">
                              {att.attendanceStatus === "present" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-ok/14 border border-ok/40 font-mono text-[11px] font-bold text-ok">
                                  <UserCheck className="w-3 h-3" />
                                  Present
                                </span>
                              ) : att.attendanceStatus === "pending" ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gold/15 border border-gold/40 font-mono text-[11px] font-bold text-gold">
                                  <Clock className="w-3 h-3" />
                                  Pending
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-no/14 border border-no/40 font-mono text-[11px] font-bold text-no">
                                  <UserX className="w-3 h-3" />
                                  Absent
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              {att.teamName ? (
                                <span
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-[11px] font-bold text-ivory"
                                  style={{
                                    backgroundColor: `${att.teamColorHex ?? "#D1A450"}24`,
                                    borderColor: `${att.teamColorHex ?? "#D1A450"}77`,
                                  }}
                                >
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{
                                      backgroundColor:
                                        att.teamColorHex ?? "#D1A450",
                                    }}
                                  />
                                  <span>{att.teamName}</span>
                                </span>
                              ) : att.attendanceStatus === "present" ? (
                                <span className="font-mono text-[11px] text-champagne/65">
                                  Ready for teams
                                </span>
                              ) : (
                                <span className="font-mono text-[11px] text-champagne/35">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center justify-end gap-1.5">
                                {att.attendanceStatus !== "present" ? (
                                  <button
                                    type="button"
                                    disabled={busyMark}
                                    onClick={() =>
                                      void handleAttendanceAction(
                                        att.id,
                                        att.name,
                                        "present"
                                      )
                                    }
                                    className="h-8 px-2.5 rounded-lg bg-ok text-well font-display font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 hover:brightness-110"
                                  >
                                    {busyMark ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Check className="w-3 h-3" />
                                    )}
                                    <span>Present</span>
                                  </button>
                                ) : null}
                                {att.attendanceStatus !== "absent" ? (
                                  <button
                                    type="button"
                                    disabled={busyMark}
                                    onClick={() =>
                                      void handleAttendanceAction(
                                        att.id,
                                        att.name,
                                        "absent"
                                      )
                                    }
                                    className="h-8 px-2 rounded-lg bg-void border border-ivory/15 hover:border-no/60 text-champagne/75 hover:text-no font-mono text-[11px] cursor-pointer disabled:opacity-45"
                                  >
                                    Absent
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleDeleteAttendee(att.id, att.name)
                                  }
                                  disabled={deletingAttendeeId === att.id}
                                  className="h-8 w-8 rounded-lg border border-ivory/10 hover:border-no/60 text-champagne/55 hover:text-no inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                                  title={`Remove ${att.name}`}
                                  aria-label={`Remove ${att.name}`}
                                >
                                  {deletingAttendeeId === att.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        ) : tab === "teams" ? (
          <div className="space-y-6">
            {/* Teams Formation Control Bar */}
            <div className="rounded-2xl glass-amber-card border border-gold/35 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-display font-bold text-lg text-ivory">
                  Formed Teams ({teams.length} Teams · Max {maxTeamSize}/Team)
                </h2>
                <p className="text-xs sm:text-sm text-champagne/80 mt-0.5">
                  {counts.assigned} assigned · {counts.presentUnassigned} present student(s) waiting to be allotted. Move anyone manually anytime.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={formingTeams || counts.present === 0}
                  onClick={() => setConfirmReshuffle(true)}
                  className="h-10 px-3.5 rounded-xl bg-void border border-gold/30 hover:border-gold text-champagne hover:text-ivory text-xs font-display font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Shuffle className="w-3.5 h-3.5 text-gold" />
                  <span>Re-form all teams</span>
                </button>
                <button
                  type="button"
                  disabled={formingTeams || counts.presentUnassigned === 0}
                  onClick={() => void handleFormTeams(false)}
                  className="btn-shimmer h-10 px-5 rounded-xl btn-amber-pill text-well text-xs sm:text-sm font-display font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  {formingTeams ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>Form Teams ({counts.presentUnassigned} ready)</span>
                </button>
              </div>
            </div>

            {/* Side-by-side Cards for All Teams (8 default!) */}
            <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {teams.map((team) => {
                const yearEntries = Object.entries(team.yearBreakdown).sort();
                const branchEntries = Object.entries(team.branchBreakdown).sort(
                  (a, b) => b[1] - a[1]
                );
                const teamMembers = (overview?.attendees ?? []).filter(
                  (a) =>
                    a.teamId === team.id && a.attendanceStatus === "present"
                );
                const isFull = team.memberCount >= maxTeamSize;
                return (
                  <div
                    key={team.id}
                    className={`rounded-2xl glass-amber-card overflow-hidden flex flex-col border ${
                      isFull ? "border-gold/55" : "border-ivory/10"
                    }`}
                  >
                    <div
                      className="h-2.5 w-full"
                      style={{ backgroundColor: team.colorHex }}
                    />
                    <div className="p-4 sm:p-5 flex-1 flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: team.colorHex }}
                            />
                            <h3 className="font-display font-bold text-lg text-ivory truncate">
                              {team.name}
                            </h3>
                          </div>
                          <p className="text-xs text-champagne/70 mt-0.5 truncate">
                            {team.colorName}
                            {team.tableLocation
                              ? ` · ${team.tableLocation}`
                              : ""}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`font-mono text-xl font-extrabold leading-none ${
                              isFull ? "text-gold" : "text-ivory"
                            }`}
                          >
                            {team.memberCount}
                            <span className="text-xs font-medium text-champagne/55">
                              /{maxTeamSize}
                            </span>
                          </p>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-champagne/60">
                            {isFull ? "full" : "members"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-void/70 border border-ivory/6">
                        <span className="font-mono uppercase tracking-wider text-champagne/65">
                          Score
                        </span>
                        <span className="font-mono font-bold text-gold text-sm">
                          {team.score}
                        </span>
                      </div>

                      {branchEntries.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {branchEntries.map(([br, cnt]) => (
                            <span
                              key={br}
                              className="px-1.5 py-0.5 rounded bg-card border border-gold/18 font-mono text-[10px] text-champagne"
                            >
                              {br}: <strong className="text-ivory">{cnt}</strong>
                            </span>
                          ))}
                          {yearEntries.map(([yr, cnt]) => (
                            <span
                              key={yr}
                              className="px-1.5 py-0.5 rounded bg-card border border-ivory/10 font-mono text-[10px] text-champagne"
                            >
                              {yr.replace(" Year", "")}:{" "}
                              <strong className="text-ivory">{cnt}</strong>
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {/* Inline Member List with Quick Move */}
                      <div className="pt-2 border-t border-ivory/8 space-y-1.5 flex-1">
                        {teamMembers.length === 0 ? (
                          <p className="text-xs text-champagne/40 italic py-2">
                            No members allotted yet
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                            {teamMembers.map((m) => (
                              <div
                                key={m.id}
                                className="rounded-lg bg-void/65 border border-ivory/8 px-2.5 py-1.5 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-ivory truncate">
                                    {m.name}
                                  </p>
                                  <p className="font-mono text-[10px] text-champagne/60 truncate">
                                    {m.regNumber} · {m.year.replace(" Year", "")} · {m.branch}
                                  </p>
                                </div>
                                <select
                                  aria-label={`Move ${m.name} to another team`}
                                  value={m.teamId ?? team.id}
                                  disabled={reassigningId === m.id}
                                  onChange={(e) => {
                                    if (
                                      e.target.value &&
                                      e.target.value !== m.teamId
                                    ) {
                                      void handleReassign(m.id, e.target.value);
                                    }
                                  }}
                                  className="h-7 px-1.5 rounded-md bg-card border border-gold/25 hover:border-gold text-[10px] font-mono text-ivory shrink-0 cursor-pointer disabled:opacity-50"
                                >
                                  {teams.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Filterable Assigned Roster */}
            <div className="rounded-2xl glass-amber-card border border-ivory/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-champagne/75">
                Quick filter team roster in Attendance sheet:
              </p>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter by team"
                  value={teamFilter}
                  onChange={(e) => {
                    setTeamFilter(e.target.value);
                    setStatusFilter("present");
                    setTab("attendance");
                  }}
                  className="h-9 px-3 rounded-xl bg-void border border-gold/22 focus:border-gold focus:outline-none text-xs text-ivory"
                >
                  <option value="all">View full Attendance sheet</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      Filter: {t.name} ({t.memberCount}/{maxTeamSize})
                    </option>
                  ))}
                </select>
                <a
                  href="/api/event/admin/export"
                  className="h-9 px-3 rounded-xl btn-amber-pill text-well text-xs font-display font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </a>
              </div>
            </div>
          </div>
        ) : tab === "scores" ? (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 space-y-4">
              {/* Manual Start / Hide Scoreboard Bar */}
              <div
                className={`rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
                  overview?.settings.scoreboardLive
                    ? "bg-ok/10 border-ok/40"
                    : "bg-gold/10 border-gold/40"
                }`}
              >
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-champagne">
                    {overview?.settings.scoreboardLive
                      ? "Scoreboard is LIVE"
                      : "Scoreboard is in Standby (Hidden)"}
                  </p>
                  <p className="text-xs sm:text-sm text-ivory/90 mt-0.5">
                    {overview?.settings.scoreboardLive
                      ? "Teams with 0 members are automatically marked Unranked and hidden on /scoreboard."
                      : "Hidden before the quiz starts. Click Start Scoreboard when you are ready to show live rankings."}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={togglingScoreboard}
                  onClick={() =>
                    void handleToggleScoreboardLive(
                      !(overview?.settings.scoreboardLive ?? false)
                    )
                  }
                  className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-display font-extrabold inline-flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 ${
                    overview?.settings.scoreboardLive
                      ? "bg-void border border-no/45 text-no hover:bg-no/12"
                      : "btn-amber-pill text-well"
                  }`}
                >
                  {togglingScoreboard ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : overview?.settings.scoreboardLive ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  <span>
                    {overview?.settings.scoreboardLive
                      ? "Hide Scoreboard"
                      : "Start Scoreboard"}
                  </span>
                </button>
              </div>

              <div className="rounded-2xl glass-amber-card border border-ivory/10 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <label
                  htmlFor="admin-score-reason"
                  className="font-mono text-[11px] uppercase tracking-[0.14em] text-champagne shrink-0"
                >
                  Round / Reason (optional)
                </label>
                <input
                  id="admin-score-reason"
                  type="text"
                  placeholder="e.g. Round 2 · Rapid Fire"
                  value={scoreReason}
                  onChange={(e) => setScoreReason(e.target.value)}
                  maxLength={120}
                  className="flex-1 h-10 px-3 rounded-xl bg-void border border-gold/25 focus:border-gold focus:outline-none text-sm text-ivory placeholder:text-champagne/45"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {teams.map((team) => {
                  const busy = scoringTeamId === team.id;
                  const customVal = customDeltas[team.id] ?? "";
                  return (
                    <div
                      key={team.id}
                      className="rounded-2xl glass-amber-card border border-ivory/10 overflow-hidden"
                    >
                      <div
                        className="h-2 w-full"
                        style={{ backgroundColor: team.colorHex }}
                      />
                      <div className="p-5 space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display font-bold text-xl text-ivory">
                              {team.name}
                            </h3>
                            <p className="text-xs text-champagne/70">
                              {team.colorName}
                              {team.tableLocation
                                ? ` · ${team.tableLocation}`
                                : ""}
                              {team.memberCount === 0 ? (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-card border border-ivory/15 font-mono text-[10px] text-champagne/65">
                                  Unranked · hidden
                                </span>
                              ) : null}
                            </p>
                          </div>
                          <div className="score-cell rounded-xl px-3.5 py-2 text-2xl text-gold">
                            {team.score}
                          </div>
                        </div>

                        <div className="grid grid-cols-5 gap-1.5">
                          {[10, 5, 1, -5, -10].map((d) => (
                            <button
                              key={d}
                              type="button"
                              disabled={busy}
                              onClick={() => void handleScoreDelta(team.id, d)}
                              className={`h-10 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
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
                            placeholder="Custom (e.g. 25 or -15)"
                            value={customVal}
                            onChange={(e) =>
                              setCustomDeltas((prev) => ({
                                ...prev,
                                [team.id]: e.target.value,
                              }))
                            }
                            className="flex-1 h-10 px-3 rounded-xl bg-void border border-gold/22 focus:border-gold focus:outline-none font-mono text-sm text-ivory placeholder:text-champagne/40"
                          />
                          <button
                            type="submit"
                            disabled={busy || !customVal.trim()}
                            className="h-10 px-4 rounded-xl btn-amber-pill text-well font-display font-bold text-xs cursor-pointer disabled:opacity-45"
                          >
                            {busy ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              "Apply"
                            )}
                          </button>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <aside className="rounded-2xl glass-amber-card border border-ivory/10 flex flex-col max-h-[680px]">
              <div className="p-4 border-b border-ivory/10 flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-ivory">
                  Score History
                </h2>
                <span className="font-mono text-[11px] text-champagne/60">
                  {overview?.scoreLogs.length ?? 0} recent
                </span>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-ivory/8">
                {(overview?.scoreLogs ?? []).length === 0 ? (
                  <p className="p-6 text-sm text-center text-champagne/55">
                    No score changes recorded yet.
                  </p>
                ) : (
                  (overview?.scoreLogs ?? []).map((log) => (
                    <div
                      key={log.id}
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: log.teamColorHex }}
                          />
                          <span className="text-sm font-semibold text-ivory truncate">
                            {log.teamName}
                          </span>
                          <span
                            className={`font-mono text-xs font-bold ${
                              log.delta > 0 ? "text-ok" : "text-no"
                            }`}
                          >
                            {log.delta > 0 ? `+${log.delta}` : log.delta}
                          </span>
                        </div>
                        <p className="text-xs text-champagne/65 truncate mt-0.5">
                          {log.reason || "Score adjustment"} ·{" "}
                          {new Date(log.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={undoingLogId === log.id}
                        onClick={() => void handleUndoScore(log.id)}
                        className="h-8 px-2.5 rounded-lg bg-void border border-gold/25 hover:border-gold text-champagne hover:text-ivory text-xs font-mono inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-45"
                      >
                        {undoingLogId === log.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Undo2 className="w-3.5 h-3.5" />
                        )}
                        <span>Undo</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </aside>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 space-y-6">
              {/* Team Capacity Rule */}
              <section className="rounded-2xl glass-amber-card border border-ivory/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <label
                    htmlFor="max-team-size"
                    className="block font-mono text-[10px] uppercase tracking-wider text-gold"
                  >
                    Max Team Size
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      id="max-team-size"
                      type="number"
                      min={2}
                      max={200}
                      value={draftMaxSize}
                      onChange={(e) =>
                        setDraftMaxSize(
                          Math.max(2, Math.min(200, Number(e.target.value) || 8))
                        )
                      }
                      className="w-28 h-10 px-3 rounded-lg bg-void border border-gold/25 focus:border-gold focus:outline-none font-mono text-base text-ivory"
                    />
                    <span className="text-xs text-champagne/75">
                      Total capacity:{" "}
                      <strong className="text-ivory">
                        {draftTeams.length * draftMaxSize}
                      </strong>{" "}
                      students ({draftTeams.length} teams × {draftMaxSize})
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSaveMaxSize()}
                  disabled={savingSettings}
                  className="h-10 px-4 rounded-xl btn-amber-pill text-well text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingSettings ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Save capacity</span>
                </button>
              </section>

              {/* Editable Teams (8 default + 12 colours) */}
              <section className="rounded-2xl glass-amber-card border border-ivory/10 p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-xl text-ivory">
                      Team Settings ({draftTeams.length} Teams)
                    </h2>
                    <p className="text-xs text-champagne/70 mt-0.5">
                      8 default teams &amp; 12 colour presets included. Edit count (2–32), names, colours, and table locations anytime.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl bg-void border border-gold/25 text-xs font-mono text-champagne">
                      <span>Teams:</span>
                      <input
                        type="number"
                        min={2}
                        max={32}
                        value={draftTeams.length}
                        onChange={(e) =>
                          setDraftTeamCount(Number(e.target.value) || 2)
                        }
                        className="w-12 bg-transparent text-ivory font-bold text-center focus:outline-none"
                        aria-label="Number of teams"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={addDraftTeam}
                      disabled={draftTeams.length >= 32}
                      className="h-9 px-3 rounded-xl bg-void border border-gold/30 hover:border-gold text-champagne hover:text-ivory text-xs font-display font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add team</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveTeams()}
                      disabled={savingTeams}
                      className="h-9 px-4 rounded-xl btn-amber-pill text-well text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {savingTeams ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>Save teams</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {draftTeams.map((t, idx) => (
                    <div
                      key={t.id}
                      className="rounded-xl bg-void/75 border border-ivory/10 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-4 h-4 rounded-full border border-ivory/25"
                            style={{ backgroundColor: t.colorHex }}
                          />
                          <span className="font-mono text-xs font-semibold text-gold">
                            Team #{idx + 1}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeDraftTeam(idx)}
                          className="h-8 px-2 rounded-lg text-champagne/55 hover:text-no text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block font-mono text-[10px] uppercase tracking-wider text-champagne/60 mb-1">
                            Team Name
                          </label>
                          <input
                            type="text"
                            value={t.name}
                            onChange={(e) =>
                              setDraftTeams((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, name: e.target.value }
                                    : item
                                )
                              )
                            }
                            className="w-full h-10 px-3 rounded-lg bg-card border border-gold/22 focus:border-gold focus:outline-none text-sm text-ivory"
                          />
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] uppercase tracking-wider text-champagne/60 mb-1">
                            Colour Label
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Blue"
                            value={t.colorName}
                            onChange={(e) =>
                              setDraftTeams((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, colorName: e.target.value }
                                    : item
                                )
                              )
                            }
                            className="w-full h-10 px-3 rounded-lg bg-card border border-gold/22 focus:border-gold focus:outline-none text-sm text-ivory"
                          />
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] uppercase tracking-wider text-champagne/60 mb-1">
                            Colour Hex
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={t.colorHex}
                              onChange={(e) =>
                                setDraftTeams((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          colorHex:
                                            e.target.value.toUpperCase(),
                                        }
                                      : item
                                  )
                                )
                              }
                              className="h-10 w-10 rounded-lg bg-card border border-gold/22 p-0.5 cursor-pointer shrink-0"
                              aria-label={`Pick colour for ${t.name}`}
                            />
                            <input
                              type="text"
                              value={t.colorHex}
                              onChange={(e) =>
                                setDraftTeams((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          colorHex:
                                            e.target.value.toUpperCase(),
                                        }
                                      : item
                                  )
                                )
                              }
                              className="w-full h-10 px-2.5 rounded-lg bg-card border border-gold/22 focus:border-gold focus:outline-none font-mono text-xs text-ivory"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-mono text-[10px] uppercase tracking-wider text-champagne/60 mb-1">
                            Table / Location
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Table A · Left"
                            value={t.tableLocation}
                            onChange={(e) =>
                              setDraftTeams((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        tableLocation: e.target.value,
                                      }
                                    : item
                                )
                              )
                            }
                            className="w-full h-10 px-3 rounded-lg bg-card border border-gold/22 focus:border-gold focus:outline-none text-sm text-ivory"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-champagne/50 mr-1">
                          Colours:
                        </span>
                        {TEAM_COLOR_PRESETS.map((p) => (
                          <button
                            key={p.hex}
                            type="button"
                            onClick={() =>
                              setDraftTeams((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        colorName: p.name,
                                        colorHex: p.hex,
                                      }
                                    : item
                                )
                              )
                            }
                            className={`h-6 px-2 rounded-full border inline-flex items-center gap-1 text-[10px] font-mono cursor-pointer transition-colors ${
                              t.colorHex.toUpperCase() === p.hex.toUpperCase()
                                ? "border-ivory text-ivory bg-card"
                                : "border-ivory/15 hover:border-ivory/50 text-champagne"
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: p.hex }}
                            />
                            {p.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="space-y-6">
              <section className="rounded-2xl glass-amber-card border border-ivory/10 p-5 space-y-4">
                <div>
                  <h2 className="font-display font-bold text-lg text-ivory flex items-center gap-2">
                    <QrCode className="w-5 h-5 text-gold" />
                    <span>Registration QR Code</span>
                  </h2>
                  <p className="text-xs text-champagne/70 mt-1">
                    Students scan this to register into the Attendance section.
                  </p>
                </div>

                {qrDataUrl ? (
                  <div className="bg-ivory rounded-2xl p-3 max-w-[230px] mx-auto">
                    <img
                      src={qrDataUrl}
                      alt="QR code for event registration"
                      className="w-full h-auto rounded-lg"
                    />
                  </div>
                ) : (
                  <div className="h-44 rounded-2xl bg-void/60 border border-ivory/10 flex items-center justify-center">
                    <Loader2 className="w-5 h-5 text-gold animate-spin" />
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={checkinUrl}
                    className="flex-1 h-9 px-3 rounded-lg bg-void border border-gold/20 font-mono text-[11px] text-champagne truncate"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="h-9 px-3 rounded-lg bg-card border border-gold/25 hover:border-gold text-ivory text-xs font-mono inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedUrl ? (
                      <Check className="w-3.5 h-3.5 text-ok" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedUrl ? "Copied" : "Copy"}</span>
                  </button>
                </div>

                {qrDataUrl ? (
                  <a
                    href={qrDataUrl}
                    download="reignite-registration-qr.png"
                    className="w-full h-10 rounded-xl bg-void border border-gold/30 hover:border-gold text-champagne hover:text-ivory text-xs font-display font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-gold" />
                    <span>Download QR PNG</span>
                  </a>
                ) : null}
              </section>

              <section className="rounded-2xl glass-amber-card border border-ivory/10 p-5 space-y-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-ivory flex items-center gap-2">
                    <Database className="w-5 h-5 text-gold" />
                    <span>Seed &amp; Reset Utility</span>
                  </h2>
                  <p className="text-xs text-champagne/70 mt-1">
                    Test the full flow with 16 sample students or wipe test data before doors open.
                  </p>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setPendingReset("seed_sample")}
                    className="w-full h-10 px-3 rounded-xl bg-gold/12 border border-gold/35 hover:bg-gold/20 text-ivory text-xs font-display font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-gold" />
                    <span>Seed 16 sample registrations</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingReset("clear_attendees")}
                    className="w-full h-10 px-3 rounded-xl bg-void border border-no/30 hover:border-no text-champagne hover:text-no text-xs font-display font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Clear registrations only</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingReset("reset_scores")}
                    className="w-full h-10 px-3 rounded-xl bg-void border border-no/30 hover:border-no text-champagne hover:text-no text-xs font-display font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset scores &amp; logs only</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingReset("clear_all")}
                    className="w-full h-10 px-3 rounded-xl bg-no/12 border border-no/45 hover:bg-no/22 text-no text-xs font-display font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Full pre-event reset</span>
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Reshuffle Confirmation Modal */}
      {confirmReshuffle ? (
        <div
          className="fixed inset-0 z-50 bg-void/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => !formingTeams && setConfirmReshuffle(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl glass-amber-card border border-ivory/15 p-6 space-y-4 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-gold/18 border border-gold/45 text-gold flex items-center justify-center shrink-0">
                <Shuffle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-lg text-ivory">
                  Re-form all teams from scratch?
                </h3>
                <p className="text-sm text-champagne/80 mt-1 leading-relaxed">
                  Clears current assignments for all {counts.present} Present students and re-allots them evenly across the {teams.length} teams by size &amp; Year/Branch mix. Absent and Pending students remain excluded.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={formingTeams}
                onClick={() => setConfirmReshuffle(false)}
                className="h-10 px-4 rounded-xl bg-void border border-ivory/15 text-champagne hover:text-ivory text-sm font-display font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={formingTeams}
                onClick={() => void handleFormTeams(true)}
                className="h-10 px-4 rounded-xl btn-amber-pill text-well text-sm font-display font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {formingTeams ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Shuffle className="w-4 h-4" />
                )}
                <span>Re-form teams</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Reset / Seed Confirmation Modal */}
      {pendingReset ? (
        <div
          className="fixed inset-0 z-50 bg-void/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => !runningReset && setPendingReset(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl glass-amber-card border border-ivory/15 p-6 space-y-4 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  RESET_META[pendingReset].danger
                    ? "bg-no/18 border border-no/45 text-no"
                    : "bg-gold/18 border border-gold/45 text-gold"
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-lg text-ivory">
                  {RESET_META[pendingReset].title}
                </h3>
                <p className="text-sm text-champagne/80 mt-1 leading-relaxed">
                  {RESET_META[pendingReset].description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={runningReset}
                onClick={() => setPendingReset(null)}
                className="h-10 px-4 rounded-xl bg-void border border-ivory/15 text-champagne hover:text-ivory text-sm font-display font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={runningReset}
                onClick={() => void confirmResetAction()}
                className={`h-10 px-4 rounded-xl text-sm font-display font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                  RESET_META[pendingReset].danger
                    ? "bg-no text-ivory hover:brightness-110"
                    : "btn-amber-pill text-well"
                }`}
              >
                {runningReset ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : null}
                <span>{RESET_META[pendingReset].confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
