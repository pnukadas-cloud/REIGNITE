"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import confetti from "canvas-confetti";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Trophy,
  UserCheck,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { StageBackdrop } from "@/components/StageBackdrop";
import {
  BRANCH_OPTIONS,
  YEAR_OPTIONS,
  getContrastTextColor,
  normalizeRegNumber,
  type CheckinResult,
} from "@/lib/event-types";

const STORAGE_KEY = "reignite_event_checkin_v1";

function safeReadStored(): CheckinResult | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckinResult;
    if (
      parsed?.attendee?.regNumber &&
      parsed?.team?.name &&
      parsed?.team?.colorHex
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function safeSaveStored(result: CheckinResult | null) {
  try {
    if (!result) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
    }
  } catch {
    // ignore storage quota or privacy-mode failures
  }
}

export function CheckinPortal() {
  const [name, setName] = useState("");
  const [regNumber, setRegNumber] = useState("");
  const [year, setYear] = useState("");
  const [branch, setBranch] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CheckinResult | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const saved = safeReadStored();
    if (saved) {
      setResult(saved);
    }
    setHydrated(true);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError("");

    const cleanName = name.trim().replace(/\s+/g, " ");
    const cleanReg = normalizeRegNumber(regNumber);

    if (cleanName.length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (cleanReg.length < 4 || !/^[A-Z0-9/_-]+$/.test(cleanReg)) {
      setError(
        "Enter a valid registration number (letters, numbers, - / _ only)."
      );
      return;
    }
    if (!year) {
      setError("Please select your year of study.");
      return;
    }
    if (!branch) {
      setError("Please select your branch.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/event/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          regNumber: cleanReg,
          year,
          branch,
        }),
      });
      const data = (await res.json()) as CheckinResult & { error?: string };
      if (!res.ok || !data.team || !data.attendee) {
        throw new Error(data.error || "Check-in failed. Please try again.");
      }

      setResult(data);
      safeSaveStored(data);

      if (!data.isDuplicate) {
        try {
          void confetti({
            particleCount: 55,
            spread: 68,
            origin: { y: 0.55 },
            colors: [data.team.colorHex, "#F2D7A4", "#FFF5E1", "#D1A450"],
          });
        } catch {
          // ignore confetti errors on older devices
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error. Please check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleCheckAnother() {
    setResult(null);
    setError("");
    setName("");
    setRegNumber("");
    setYear("");
    setBranch("");
    safeSaveStored(null);
  }

  const fgColor = result ? getContrastTextColor(result.team.colorHex) : "#FFF8EB";
  const isDarkFg = fgColor === "#120A02";
  const subtlePillBg = isDarkFg ? "rgba(18, 10, 2, 0.14)" : "rgba(255, 248, 235, 0.18)";
  const subtleRule = isDarkFg ? "rgba(18, 10, 2, 0.22)" : "rgba(255, 248, 235, 0.26)";

  return (
    <div className="min-h-screen flex flex-col bg-hall relative isolate overflow-x-clip">
      <StageBackdrop compact waves="subtle" />

      <header className="relative z-10 border-b border-gold/15 bg-hall/80 backdrop-blur-xl">
        <div className="max-w-lg mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <BrandMark compact />
          <Link
            href="/scoreboard"
            className="h-9 px-3 rounded-lg bg-card border border-gold/28 hover:border-gold text-champagne hover:text-ivory text-xs font-display font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <Trophy className="w-3.5 h-3.5 text-gold" />
            <span>Scoreboard</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-lg mx-auto px-4 py-7 sm:py-10 flex flex-col justify-center">
        {!hydrated ? (
          <div className="rounded-2xl glass-amber-card border border-ivory/10 p-8 flex flex-col items-center gap-3 text-champagne/80">
            <Loader2 className="w-6 h-6 text-gold animate-spin" />
            <p className="text-sm font-mono">Loading check-in...</p>
          </div>
        ) : result ? (
          <div className="space-y-5 animate-pop-in">
            {/* High-contrast team assignment card */}
            <section
              className="rounded-3xl p-6 sm:p-8 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85)] border-2 transition-colors"
              style={{
                backgroundColor: result.team.colorHex,
                borderColor: subtleRule,
                color: fgColor,
              }}
            >
              <div className="flex items-center justify-between gap-3 mb-6">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold uppercase tracking-[0.14em]"
                  style={{ backgroundColor: subtlePillBg }}
                >
                  {result.isDuplicate ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Already checked in</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Check-in confirmed</span>
                    </>
                  )}
                </span>
                <span
                  className="font-mono text-xs font-bold opacity-85"
                >
                  {result.attendee.regNumber}
                </span>
              </div>

              <p className="text-sm sm:text-base font-medium opacity-90 mb-2">
                {result.isDuplicate
                  ? `Welcome back, ${result.attendee.name}. Your team is already locked in:`
                  : `Welcome, ${result.attendee.name}!`}
              </p>

              <h1 className="font-burst text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                You&apos;re on {result.team.name}
              </h1>

              <p className="text-lg sm:text-xl font-display font-bold mt-3 leading-snug">
                Go to the{" "}
                <span className="underline decoration-2 underline-offset-4">
                  {result.team.colorName}
                </span>{" "}
                table.
              </p>

              {result.team.tableLocation ? (
                <div
                  className="mt-5 rounded-2xl px-4 py-3.5 flex items-center gap-3"
                  style={{ backgroundColor: subtlePillBg }}
                >
                  <MapPin className="w-5 h-5 shrink-0" />
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-[0.12em] opacity-80">
                      Assigned location
                    </p>
                    <p className="font-display font-bold text-base">
                      {result.team.tableLocation}
                    </p>
                  </div>
                </div>
              ) : null}

              <div
                className="mt-6 pt-4 grid grid-cols-2 gap-3 text-xs"
                style={{ borderTop: `1px solid ${subtleRule}` }}
              >
                <div>
                  <span className="block font-mono uppercase tracking-[0.1em] opacity-75">
                    Year
                  </span>
                  <span className="font-display font-bold text-sm">
                    {result.attendee.year}
                  </span>
                </div>
                <div>
                  <span className="block font-mono uppercase tracking-[0.1em] opacity-75">
                    Branch
                  </span>
                  <span className="font-display font-bold text-sm">
                    {result.attendee.branch}
                  </span>
                </div>
              </div>
            </section>

            <div className="rounded-2xl glass-amber-card border border-ivory/10 p-4 space-y-3">
              <p className="text-xs text-champagne/80 text-center">
                This assignment is saved on your phone. Refreshing keeps this card visible.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Link
                  href="/scoreboard"
                  className="h-11 rounded-xl btn-amber-pill text-well font-display font-bold text-sm inline-flex items-center justify-center gap-2"
                >
                  <Trophy className="w-4 h-4" />
                  <span>Live scoreboard</span>
                </Link>
                <button
                  type="button"
                  onClick={handleCheckAnother}
                  className="h-11 rounded-xl bg-void border border-gold/25 hover:border-gold text-champagne hover:text-ivory font-display font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Check in another</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-5 animate-fade-up">
            <div className="text-center space-y-2 px-1">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
                Event Check-In
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-ivory leading-tight">
                Claim your team
              </h1>
              <p className="text-sm text-champagne/85">
                Enter your details once to mark attendance and get automatically balanced into a team.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="rounded-2xl glass-amber-card border border-ivory/12 p-5 sm:p-6 space-y-4"
              noValidate
            >
              <div>
                <label
                  htmlFor="checkin-name"
                  className="block font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-champagne mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="checkin-name"
                  type="text"
                  required
                  disabled={submitting}
                  autoComplete="name"
                  placeholder="e.g. Aarav Sharma"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError("");
                  }}
                  className="w-full h-12 px-4 rounded-xl bg-void border border-gold/28 focus:border-gold focus:outline-none text-base text-ivory placeholder:text-champagne/45 disabled:opacity-60 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="checkin-reg"
                  className="block font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-champagne mb-1.5"
                >
                  Registration Number
                </label>
                <input
                  id="checkin-reg"
                  type="text"
                  required
                  disabled={submitting}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="e.g. VU22CSEN0100123"
                  value={regNumber}
                  onChange={(e) => {
                    setRegNumber(e.target.value.toUpperCase());
                    if (error) setError("");
                  }}
                  className="w-full h-12 px-4 rounded-xl bg-void border border-gold/28 focus:border-gold focus:outline-none font-mono text-base uppercase tracking-wide text-ivory placeholder:text-champagne/45 placeholder:normal-case placeholder:tracking-normal disabled:opacity-60 transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="checkin-year"
                    className="block font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-champagne mb-1.5"
                  >
                    Year of Study
                  </label>
                  <select
                    id="checkin-year"
                    required
                    disabled={submitting}
                    value={year}
                    onChange={(e) => {
                      setYear(e.target.value);
                      if (error) setError("");
                    }}
                    className="w-full h-12 px-3.5 rounded-xl bg-void border border-gold/28 focus:border-gold focus:outline-none text-base text-ivory disabled:opacity-60 transition-colors"
                  >
                    <option value="" className="bg-void text-champagne/60">
                      Select year
                    </option>
                    {YEAR_OPTIONS.map((y) => (
                      <option key={y} value={y} className="bg-void text-ivory">
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="checkin-branch"
                    className="block font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-champagne mb-1.5"
                  >
                    Branch
                  </label>
                  <select
                    id="checkin-branch"
                    required
                    disabled={submitting}
                    value={branch}
                    onChange={(e) => {
                      setBranch(e.target.value);
                      if (error) setError("");
                    }}
                    className="w-full h-12 px-3.5 rounded-xl bg-void border border-gold/28 focus:border-gold focus:outline-none text-base text-ivory disabled:opacity-60 transition-colors"
                  >
                    <option value="" className="bg-void text-champagne/60">
                      Select branch
                    </option>
                    {BRANCH_OPTIONS.map((b) => (
                      <option key={b} value={b} className="bg-void text-ivory">
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="text-sm font-medium text-ink bg-no border border-no rounded-xl px-4 py-3 leading-snug"
                >
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="btn-shimmer tactile-pad w-full h-13 rounded-xl btn-amber-pill border-copper disabled:opacity-60 disabled:cursor-not-allowed text-well font-display font-extrabold tracking-wide text-base inline-flex items-center justify-center gap-2 cursor-pointer mt-1"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Assigning your team...</span>
                  </>
                ) : (
                  <>
                    <span>Check In &amp; Get My Team</span>
                    <ArrowRight className="w-5 h-5" />
                  </>
                )}
              </button>

              <p className="text-[11px] text-champagne/65 flex items-center justify-center gap-1.5 pt-1 text-center">
                <ShieldCheck className="w-3.5 h-3.5 text-gold shrink-0" />
                <span>Already registered? Re-entering your number recalls your team.</span>
              </p>
            </form>
          </div>
        )}
      </main>

      <footer className="relative z-10 text-center font-mono text-[11px] text-champagne/55 pb-6 px-4">
        REIGNITE · IEEE Computer Society × GITAM School of CSE
      </footer>
    </div>
  );
}
