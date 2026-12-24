"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { HostLoginForm } from "@/components/HostLoginForm";
import { StageBackdrop } from "@/components/StageBackdrop";
import { EventPinLoginForm } from "./EventPinLoginForm";
import { EventAdminDashboard } from "./EventAdminDashboard";
import type { EventOverviewPayload } from "@/lib/event-types";

export function EventAdminAccessGate({
  initialSession,
  initialOverview,
  pinEnabled,
}: {
  initialSession: { mode: "host" | "pin"; email: string | null } | null;
  initialOverview: EventOverviewPayload | null;
  pinEnabled: boolean;
}) {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(Boolean(initialSession));
  const [authTab, setAuthTab] = useState<"host" | "pin">("host");

  if (!authorized) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-deep px-4 sm:px-5 py-8 relative isolate overflow-hidden">
        <StageBackdrop compact waves="hero" />

        <div className="relative z-10 page-wrap flex items-center justify-between">
          <BrandMark compact />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium text-champagne hover:text-ivory transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to home</span>
          </Link>
        </div>

        <div className="relative z-10 max-w-md w-full mx-auto rounded-2xl glass-amber-card border border-ivory/10 p-6 sm:p-8 space-y-5 animate-fade-up my-6">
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
                setAuthorized(true);
                router.refresh();
              }}
            />
          ) : (
            <HostLoginForm
              submitLabel="Open event dashboard"
              onSuccess={() => {
                setAuthorized(true);
                router.refresh();
              }}
            />
          )}
        </div>

        <footer className="relative z-10 text-center font-mono text-xs text-champagne/60">
          REIGNITE · IEEE Computer Society × GITAM School of CSE
        </footer>
      </div>
    );
  }

  return (
    <EventAdminDashboard
      initialOverview={initialOverview}
      onLogout={() => {
        setAuthorized(false);
        router.refresh();
      }}
    />
  );
}
