"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { RoleHeader } from "@/components/RoleHeader";
import { HostLoginForm } from "@/components/HostLoginForm";
import { StageBackdrop } from "@/components/StageBackdrop";
import { EventPinLoginForm } from "./EventPinLoginForm";
import { EventAdminDashboard } from "./EventAdminDashboard";
import {
  HOST_ADMIN_PERMISSIONS,
  PIN_ADMIN_PERMISSIONS,
  STUDENT_SESSION,
  type RoleSession,
} from "@/lib/rbac";
import type { EventOverviewPayload } from "@/lib/event-types";

export function EventAdminAccessGate({
  initialSession,
  initialRoleSession = STUDENT_SESSION,
  initialOverview,
  pinEnabled,
}: {
  initialSession: { mode: "host" | "pin"; email: string | null } | null;
  initialRoleSession?: RoleSession;
  initialOverview: EventOverviewPayload | null;
  pinEnabled: boolean;
}) {
  const router = useRouter();
  const [roleSession, setRoleSession] = useState<RoleSession>(
    initialSession ? initialRoleSession : STUDENT_SESSION
  );
  const authorized = roleSession.role === "admin";
  const [authTab, setAuthTab] = useState<"host" | "pin">("host");

  if (!authorized) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-deep relative isolate overflow-hidden">
        <StageBackdrop compact waves="hero" />

        <RoleHeader
          session={STUDENT_SESSION}
          pinEnabled={pinEnabled}
          compact
        />

        <div className="relative z-10 px-4 sm:px-5 py-6 flex-1 flex items-center justify-center">
        <div className="max-w-md w-full mx-auto rounded-2xl glass-amber-card border border-ivory/10 p-6 sm:p-8 space-y-5 animate-fade-up">
          <div className="text-center space-y-2">
            <div className="w-11 h-11 rounded-xl bg-gold/14 border border-gold/40 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5 text-gold" />
            </div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-gold pt-1">
              Event Dashboard
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-ivory">
              Organiser sign-in needed
            </h1>
            <p className="text-xs sm:text-sm text-champagne">
              Manage teams, check-ins, manual reassignments, CSV exports, and live scores.
            </p>
          </div>

          {pinEnabled ? (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-void border border-gold/20">
              <button
                type="button"
                onClick={() => setAuthTab("host")}
                className={`h-9 rounded-lg font-display text-xs font-semibold transition-colors cursor-pointer ${
                  authTab === "host"
                    ? "bg-gold/20 text-ivory border border-gold/40"
                    : "text-champagne/70 hover:text-ivory"
                }`}
              >
                Organiser login
              </button>
              <button
                type="button"
                onClick={() => setAuthTab("pin")}
                className={`h-9 rounded-lg font-display text-xs font-semibold transition-colors cursor-pointer ${
                  authTab === "pin"
                    ? "bg-gold/20 text-ivory border border-gold/40"
                    : "text-champagne/70 hover:text-ivory"
                }`}
              >
                Admin PIN
              </button>
            </div>
          ) : null}

          {authTab === "pin" && pinEnabled ? (
            <EventPinLoginForm
              submitLabel="Open event dashboard"
              onSuccess={() => {
                setRoleSession({
                  role: "admin",
                  authMethod: "pin",
                  email: null,
                  permissions: PIN_ADMIN_PERMISSIONS,
                });
                router.refresh();
              }}
            />
          ) : (
            <HostLoginForm
              submitLabel="Open event dashboard"
              onSuccess={(email) => {
                setRoleSession({
                  role: "admin",
                  authMethod: "host",
                  email,
                  permissions: HOST_ADMIN_PERMISSIONS,
                });
                router.refresh();
              }}
            />
          )}
        </div>
        </div>

        <footer className="relative z-10 text-center font-mono text-xs text-champagne/60 pb-6">
          REIGNITE · IEEE Computer Society × GITAM School of CSE
        </footer>
      </div>
    );
  }

  return (
    <EventAdminDashboard
      initialOverview={initialOverview}
      roleSession={roleSession}
      pinEnabled={pinEnabled}
      onLogout={() => {
        setRoleSession(STUDENT_SESSION);
        router.refresh();
      }}
    />
  );
}
