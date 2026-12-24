"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Loader2,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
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
  HOST_ADMIN_PERMISSIONS,
  PIN_ADMIN_PERMISSIONS,
  type RoleSession,
} from "@/lib/rbac";
import {
  DEFAULT_MAX_TEAM_SIZE,
  TEAM_COLOR_PRESETS,
  type AttendanceStatus,
  type EventOverviewPayload,
} from "@/lib/event-types";

type TabId = "teams" | "scores" | "settings";
type StatusFilter = "all" | AttendanceStatus;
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
    title: "Seed 12 sample attendees?",
    description:
      "Adds 12 demo students across Years and Branches and assigns them using the diversity-first random engine (respecting max team size).",
    confirmLabel: "Seed sample data",
    danger: false,
  },
  clear_attendees: {
    title: "Clear all attendees?",
    description:
      "Permanently deletes every checked-in student record. Team names, colours, and scores stay intact.",
    confirmLabel: "Clear attendees",
    danger: true,
  },
  reset_scores: {
    title: "Reset all team scores?",
    description:
      "Sets every team score back to 0 and clears the score history log. Checked-in attendees stay intact.",
    confirmLabel: "Reset scores",
    danger: true,
  },
  clear_all: {
    title: "Full event data reset?",
    description:
      "Clears every attendee, deletes all score logs, and resets every team score to 0. Team configuration stays intact.",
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
  const [tab, setTab] = useState<TabId>("teams");
  const [loading, setLoading] = useState(!initialOverview);
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  // Attendee filters & actions
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [approvingAll, setApprovingAll] = useState(false);
  const [reassigningId, setReassigningId] = useState<string | null>(null);
  const [deletingAttendeeId, setDeletingAttendeeId] = useState<string | null>(
    null
  );

  // Scorekeeper state
  const [scoreReason, setScoreReason] = useState("");
  const [customDeltas, setCustomDeltas] = useState<Record<string, string>>({});
  const [scoringTeamId, setScoringTeamId] = useState<string | null>(null);
  const [undoingLogId, setUndoingLogId] = useState<string | null>(null);

  // Workflow settings state
  const [draftMaxSize, setDraftMaxSize] = useState<number>(
    initialOverview?.settings.maxTeamSize ?? DEFAULT_MAX_TEAM_SIZE
  );
  const [draftRequireAdmin, setDraftRequireAdmin] = useState<boolean>(
    initialOverview?.settings.requireAdminAttendance ?? false
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Team settings state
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
        setDraftRequireAdmin(data.settings.requireAdminAttendance);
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

  // Generate QR code for /checkin using current browser origin
  useEffect(() => {
    const url = `${window.location.origin}/checkin`;
    setCheckinUrl(url);
    void QRCode.toDataURL(url, {
      width: 512,
      margin: 2,
      color: {
        dark: "#120A02",
        light: "#FFF5E1",
      },
    })
      .then((dataUrl) => setQrDataUrl(dataUrl))
      .catch(() => setQrDataUrl(""));
  }, []);

  const filteredAttendees = useMemo(() => {
    const list = overview?.attendees ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((a) => {
      if (statusFilter !== "all" && a.attendanceStatus !== statusFilter) {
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
        assignedTeam?: { name: string; colorName: string } | null;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not update attendance.");
      }
      if (data.overview) setOverview(data.overview);
      else await loadOverview(true);

      if (action === "present" && data.assignedTeam) {
        showToast(
          "ok",
          `${attendeeName} marked Present → assigned to ${data.assignedTeam.name} (${data.assignedTeam.colorName}).`
        );
      } else if (action === "absent") {
        showToast("ok", `${attendeeName} marked Absent.`);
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
        stoppedFull?: boolean;
        overview?: EventOverviewPayload;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not approve pending attendees.");
      }
      if (data.overview) setOverview(data.overview);
      else await loadOverview(true);

      if (data.stoppedFull) {
        showToast(
          "error",
          `Marked ${data.approvedCount ?? 0} present, then stopped because all teams reached max size (${overview?.settings.maxTeamSize ?? 8}). Add a team or raise Max Team Size in Settings & QR.`
        );
      } else {
        showToast(
          "ok",
          `Marked ${data.approvedCount ?? 0} pending student${data.approvedCount === 1 ? "" : "s"} Present and assigned diverse teams.`
        );
      }
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Bulk approval failed."
      );
    } finally {
      setApprovingAll(false);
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
      showToast("ok", "Attendee moved and team counts updated.");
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
      showToast(
        "error",
        err instanceof Error ? err.message : "Undo failed."
      );
    } finally {
      setUndoingLogId(null);
    }
  }

  async function handleSaveWorkflowSettings() {
    setSavingSettings(true);
    setBanner(null);
    try {
      const res = await fetch("/api/event/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxTeamSize: draftMaxSize,
          requireAdminAttendance: draftRequireAdmin,
        }),
      });
      const data = (await res.json()) as EventOverviewPayload & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not save workflow settings.");
      }
      setOverview(data);
      setDraftMaxSize(data.settings.maxTeamSize);
      setDraftRequireAdmin(data.settings.requireAdminAttendance);
      showToast("ok", "Event workflow settings saved.");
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
      if (!res.ok) {
        throw new Error(data.error || "Could not save teams.");
      }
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
      if (clamped < prev.length) {
        return prev.slice(0, clamped);
      }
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
      if (data.overview) {
        setOverview(data.overview);
      } else {
        await loadOverview(true);
      }
      showToast(
        "ok",
        pendingReset === "seed_sample"
          ? "Seeded sample attendees with diverse random team assignment."
          : "Reset completed successfully."
      );
      setPendingReset(null);
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Reset failed."
      );
    } finally {
      setRunningReset(false);
    }
  }

  async function handleSignOut() {
    const scope = overview?.authMode === "host" ? "all" : "pin";
    await fetch(`/api/event/auth/logout?scope=${scope}`, { method: "POST" });
    onLogout();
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
    absent: 0,
  };
  const maxTeamSize = overview?.settings.maxTeamSize ?? DEFAULT_MAX_TEAM_SIZE;
  const requireAdmin = overview?.settings.requireAdminAttendance ?? false;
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
        {/* Top Summary + Tabs */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-gold">
              REIGNITE Event Control
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ivory mt-1">
              Attendance, Teams &amp; Scoreboard
            </h1>
            <p className="text-sm text-champagne/75 mt-1 flex flex-wrap items-center gap-2">
              <span>
                <strong className="text-gold">{counts.pending}</strong> pending
              </span>
              <span className="opacity-40">·</span>
              <span>
                <strong className="text-ok">{counts.present}</strong> present
              </span>
              <span className="opacity-40">·</span>
              <span>
                <strong className="text-no">{counts.absent}</strong> absent
              </span>
              <span className="opacity-40">·</span>
              <span>
                {teams.length} teams · {totalCapacity} cap ({maxTeamSize}/team)
              </span>
              <span className="opacity-40">·</span>
              <span>
                {requireAdmin ? "Admin approval gate ON" : "Instant rotation ON"}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-card border border-gold/20 self-start">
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
              <span>Attendance &amp; Teams</span>
              {counts.pending > 0 ? (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-gold text-well font-mono text-[10px] font-bold leading-none">
                  {counts.pending}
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
        ) : tab === "teams" ? (
          <div className="space-y-6">
            {/* Pending Attendance Approval Bar */}
            {counts.pending > 0 ? (
              <section className="rounded-2xl bg-gold/10 border border-gold/45 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gold/20 border border-gold/40 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5 text-gold" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-base sm:text-lg text-ivory">
                      {counts.pending} student{counts.pending === 1 ? "" : "s"} waiting for attendance
                    </h2>
                    <p className="text-xs text-champagne/85 mt-0.5">
                      Marking someone <strong className="text-ivory">Present</strong> automatically assigns a random diverse team (max {maxTeamSize} members).
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setStatusFilter("pending")}
                    className="h-10 px-3 rounded-xl bg-void border border-gold/30 hover:border-gold text-champagne hover:text-ivory text-xs font-display font-semibold cursor-pointer"
                  >
                    View pending
                  </button>
                  <button
                    type="button"
                    disabled={approvingAll}
                    onClick={() => void handleApproveAllPending()}
                    className="h-10 px-4 rounded-xl btn-amber-pill text-well text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {approvingAll ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Mark all present</span>
                  </button>
                </div>
              </section>
            ) : null}

            {/* Side-by-side Team Breakdown & Members Cards */}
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
                      className="h-2 w-full"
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
                            <h2 className="font-display font-bold text-lg text-ivory truncate">
                              {team.name}
                            </h2>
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

                      <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-void/70 border border-ivory/6">
                        <span className="font-mono uppercase tracking-wider text-champagne/65">
                          Score
                        </span>
                        <span className="font-mono font-bold text-gold text-sm">
                          {team.score}
                        </span>
                      </div>

                      {/* Department / Branch mix */}
                      <div className="space-y-1">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-champagne/55">
                          By Branch
                        </p>
                        {branchEntries.length === 0 ? (
                          <p className="text-xs text-champagne/40">No members yet</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {branchEntries.map(([br, cnt]) => (
                              <span
                                key={br}
                                className="px-2 py-0.5 rounded-md bg-card border border-gold/18 font-mono text-[11px] text-champagne"
                              >
                                {br}:{" "}
                                <strong className="text-ivory">{cnt}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Year mix */}
                      <div className="space-y-1">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-champagne/55">
                          By Year
                        </p>
                        {yearEntries.length === 0 ? (
                          <p className="text-xs text-champagne/40">—</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {yearEntries.map(([yr, cnt]) => (
                              <span
                                key={yr}
                                className="px-2 py-0.5 rounded-md bg-card border border-ivory/10 font-mono text-[11px] text-champagne"
                              >
                                {yr.replace(" Year", "")}:{" "}
                                <strong className="text-ivory">{cnt}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Inline Team Members List with Quick Move */}
                      <div className="pt-2 border-t border-ivory/8 space-y-1.5 flex-1">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-champagne/55">
                          Members ({teamMembers.length})
                        </p>
                        {teamMembers.length === 0 ? (
                          <p className="text-xs text-champagne/40 italic">
                            Waiting for check-ins
                          </p>
                        ) : (
                          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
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
                                    if (e.target.value && e.target.value !== m.teamId) {
                                      void handleReassign(m.id, e.target.value);
                                    }
                                  }}
                                  className="h-7 px-1.5 rounded-md bg-card border border-gold/25 hover:border-gold text-[10px] font-mono text-ivory shrink-0 cursor-pointer disabled:opacity-50"
                                  title="Move member"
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

            {/* Attendance & Attendee List with Mark Present + Manual Reassignment */}
            <section className="rounded-2xl glass-amber-card border border-ivory/10 overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-ivory/10 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-lg text-ivory">
                      Attendance Sheet &amp; Team Assignments
                    </h2>
                    <p className="text-xs text-champagne/65">
                      Showing {filteredAttendees.length} of {counts.total} registrations
                    </p>
                  </div>

                  {/* Status Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ["all", `All (${counts.total})`],
                        ["pending", `Pending (${counts.pending})`],
                        ["present", `Present (${counts.present})`],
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
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-champagne/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search name, reg no, branch, team..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="h-10 pl-9 pr-3 w-full rounded-xl bg-void border border-gold/22 focus:border-gold focus:outline-none text-sm text-ivory placeholder:text-champagne/45"
                    />
                  </div>
                  <select
                    aria-label="Filter by team"
                    value={teamFilter}
                    onChange={(e) => setTeamFilter(e.target.value)}
                    className="h-10 px-3 rounded-xl bg-void border border-gold/22 focus:border-gold focus:outline-none text-sm text-ivory sm:w-56"
                  >
                    <option value="all">All teams</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.memberCount}/{maxTeamSize})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[880px]">
                  <thead>
                    <tr className="border-b border-ivory/10 bg-void/50 font-mono text-[10px] uppercase tracking-[0.14em] text-champagne/65">
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Reg No.</th>
                      <th className="py-3 px-4">Year / Branch</th>
                      <th className="py-3 px-4">Attendance</th>
                      <th className="py-3 px-4">Assigned Team</th>
                      <th className="py-3 px-4">Registered</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ivory/8 text-sm">
                    {filteredAttendees.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-10 text-center text-champagne/60"
                        >
                          {counts.total === 0
                            ? "No students have checked in yet. Share the /checkin QR code or seed sample data from Settings & QR."
                            : "No attendees match your current filters."}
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
                            <td className="py-3 px-4 font-medium text-ivory">
                              {att.name}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-champagne">
                              {att.regNumber}
                            </td>
                            <td className="py-3 px-4 text-champagne/85 text-xs">
                              <span className="text-ivory font-medium">
                                {att.branch}
                              </span>
                              <span className="block text-champagne/60">
                                {att.year}
                              </span>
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
                              <div className="inline-flex items-center gap-2">
                                {att.teamColorHex ? (
                                  <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: att.teamColorHex,
                                    }}
                                  />
                                ) : null}
                                <select
                                  aria-label={`Assign or move ${att.name}`}
                                  value={att.teamId ?? ""}
                                  disabled={reassigningId === att.id}
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      void handleReassign(
                                        att.id,
                                        e.target.value
                                      );
                                    }
                                  }}
                                  className="h-8 px-2 rounded-lg bg-void border border-gold/25 hover:border-gold focus:border-gold focus:outline-none text-xs text-ivory disabled:opacity-50 cursor-pointer"
                                >
                                  {!att.teamId ? (
                                    <option value="">Unassigned</option>
                                  ) : null}
                                  {teams.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name} ({t.colorName}) · {t.memberCount}
                                      /{maxTeamSize}
                                    </option>
                                  ))}
                                </select>
                                {reassigningId === att.id ? (
                                  <Loader2 className="w-3.5 h-3.5 text-gold animate-spin" />
                                ) : null}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-champagne/65">
                              {new Date(att.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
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
                                    className="h-8 px-2.5 rounded-lg btn-amber-pill text-well font-display font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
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
                                    className="h-8 px-2 rounded-lg bg-void border border-ivory/15 hover:border-no/60 text-champagne/70 hover:text-no font-mono text-[11px] cursor-pointer disabled:opacity-45"
                                    title="Mark absent"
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
            </section>
          </div>
        ) : tab === "scores" ? (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 space-y-4">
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

            {/* Score History Log with Undo */}
            <aside className="rounded-2xl glass-amber-card border border-ivory/10 flex flex-col max-h-[640px]">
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
                        title="Undo this score entry"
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
            {/* Left 2 Columns: Workflow Rules + Editable Team Settings */}
            <div className="xl:col-span-2 space-y-6">
              {/* Workflow & Team Cap Settings */}
              <section className="rounded-2xl glass-amber-card border border-ivory/10 p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-xl text-ivory">
                      Assignment Rules &amp; Workflow
                    </h2>
                    <p className="text-xs text-champagne/70 mt-0.5">
                      Control the attendance gate, max team size, and cross-department diversity.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveWorkflowSettings()}
                    disabled={savingSettings}
                    className="h-9 px-4 rounded-xl btn-amber-pill text-well text-xs font-display font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
                  >
                    {savingSettings ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save rules</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-void/75 border border-ivory/10 p-4 space-y-2">
                    <label
                      htmlFor="max-team-size"
                      className="block font-mono text-[10px] uppercase tracking-wider text-champagne/75"
                    >
                      Max Team Size
                    </label>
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
                      className="w-full h-10 px-3 rounded-lg bg-card border border-gold/25 focus:border-gold focus:outline-none font-mono text-base text-ivory"
                    />
                    <p className="text-[11px] text-champagne/60">
                      Total capacity: <strong className="text-ivory">{draftTeams.length * draftMaxSize}</strong> students ({draftTeams.length} teams × {draftMaxSize}). Rotation keeps teams balanced within ±1 and mixes Year/Branch.
                    </p>
                  </div>

                  <div className="rounded-xl bg-void/75 border border-ivory/10 p-4 space-y-2">
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-champagne/75">
                      Assignment Timing
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftRequireAdmin((v) => !v)}
                      className={`w-full h-10 px-3 rounded-lg border font-display text-sm font-semibold inline-flex items-center justify-between cursor-pointer transition-colors ${
                        !draftRequireAdmin
                          ? "bg-ok/14 border-ok/45 text-ivory"
                          : "bg-gold/18 border-gold/55 text-ivory"
                      }`}
                    >
                      <span>
                        {draftRequireAdmin
                          ? "Admin gate ON · approve first"
                          : "Instant assign on scan (Default)"}
                      </span>
                      <span
                        className={`w-3 h-3 rounded-full ${
                          !draftRequireAdmin ? "bg-ok" : "bg-gold"
                        }`}
                      />
                    </button>
                    <p className="text-[11px] text-champagne/60">
                      When instant assign is ON, students see their team &amp; colour table right after submitting. No duplicates in either mode.
                    </p>
                  </div>
                </div>
              </section>

              {/* Organiser Team Configuration */}
              <section className="rounded-2xl glass-amber-card border border-ivory/10 p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-xl text-ivory">
                      Team Settings (Editable)
                    </h2>
                    <p className="text-xs text-champagne/70 mt-0.5">
                      Configure team count (2–32), names, colours, and table locations anytime.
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

                      {/* Quick colour swatches */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-champagne/50 mr-1">
                          Presets:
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
                            className="h-6 px-2 rounded-full border border-ivory/15 hover:border-ivory/50 inline-flex items-center gap-1 text-[10px] font-mono text-champagne cursor-pointer"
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

            {/* Right Column: Check-in QR Code + Reset/Seed Utilities */}
            <div className="space-y-6">
              <section className="rounded-2xl glass-amber-card border border-ivory/10 p-5 space-y-4">
                <div>
                  <h2 className="font-display font-bold text-lg text-ivory flex items-center gap-2">
                    <QrCode className="w-5 h-5 text-gold" />
                    <span>Check-in QR Code</span>
                  </h2>
                  <p className="text-xs text-champagne/70 mt-1">
                    Project this at the entrance or download it for standees.
                  </p>
                </div>

                {qrDataUrl ? (
                  <div className="bg-ivory rounded-2xl p-3 max-w-[230px] mx-auto">
                    <img
                      src={qrDataUrl}
                      alt="QR code for event check-in"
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
                    download="reignite-checkin-qr.png"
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
                    Test balancing with sample students, or wipe test data before doors open.
                  </p>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setPendingReset("seed_sample")}
                    className="w-full h-10 px-3 rounded-xl bg-gold/12 border border-gold/35 hover:bg-gold/20 text-ivory text-xs font-display font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-gold" />
                    <span>Seed 12 sample attendees</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingReset("clear_attendees")}
                    className="w-full h-10 px-3 rounded-xl bg-void border border-no/30 hover:border-no text-champagne hover:text-no text-xs font-display font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Clear attendees only</span>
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

      {/* Confirmation Modal */}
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
