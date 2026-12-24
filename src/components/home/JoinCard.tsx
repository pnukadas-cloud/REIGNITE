"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import SlideCommit from "../SlideCommit";
import { PALETTE } from "@/lib/palette";
import { focusPinInput, scrollToLineup } from "./dom";

export function JoinCard({
  isHost,
  onHostLogin,
}: {
  isHost: boolean;
  onHostLogin: () => void;
}) {
  const router = useRouter();
  const [pinInput, setPinInput] = useState("");
  const [pinFocused, setPinFocused] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [pinSliderError, setPinSliderError] = useState("Check 6-digit PIN");
  const [joinSignal, setJoinSignal] = useState(0);
  const pendingPinRef = useRef("");

  async function handlePinSlideConfirm() {
    const cleaned = pinInput.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      const msg = "Enter the 6-digit PIN shown on the projector";
      setPinSliderError("Enter 6-digit PIN");
      setJoinError(msg);
      focusPinInput();
      throw new Error(msg);
    }
    setJoinError("");
    const res = await fetch(`/api/rooms/${cleaned}/state`, { cache: "no-store" });
    if (!res.ok) {
      const msg =
        res.status === 404
          ? "Game PIN not found. Check the code on screen."
          : "Unable to verify that Game PIN.";
      setPinSliderError(res.status === 404 ? "PIN not found" : "Join failed");
      setJoinError(msg);
      throw new Error(msg);
    }
    pendingPinRef.current = cleaned;
  }

  function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setJoinSignal((n) => n + 1);
  }

  return (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end">
          <div className="lg:col-span-6">
            <div className="w-fit max-w-full">
              <h2 className="font-display font-bold text-[30px] leading-[1.1] sm:text-[40px] tracking-tight text-ivory sm:whitespace-nowrap">
                Got the PIN?<br className="max-sm:hidden" />{" "}
                <span className="text-gold-gradient">Join from your phone</span>
              </h2>
              {/* w-0 + min-w-full: the paragraph takes the heading's width, never its own */}
              <p className="mt-4 w-0 min-w-full text-base sm:text-lg leading-7 text-champagne text-justify hyphens-auto">
                Type the six digits shown on the projector and pick an avatar. A right answer scores more the faster you tap it.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
              <form
                id="join-console"
                onSubmit={handleJoinSubmit}
                className="w-full rounded-2xl glass-amber-card border border-ivory/10 p-4 sm:p-6"
              >
                <div className="flex items-baseline justify-between mb-2.5">
                  <label
                    htmlFor="pin-input"
                    className="font-mono text-xs uppercase tracking-[0.14em] text-champagne"
                  >
                    Game PIN
                  </label>
                  <span
                    className={`font-mono text-xs px-2 py-0.5 rounded-md border ${pinInput.length === 6
                      ? "bg-gold/18 border-gold/50 text-champagne"
                      : "bg-card border-ivory/10 text-champagne"
                      }`}
                  >
                    {pinInput.length}/6
                  </span>
                </div>

                <div className="flex flex-col gap-3.5">
                  {/* Scoreboard: six tactile digit wells over one invisible input */}
                  <div
                    className={`relative w-full rounded-xl p-1.5 bg-void border transition-colors ${
                      pinFocused
                        ? "border-gold"
                        : "border-ivory/10 hover:border-ivory/20"
                    }`}
                  >
                    <div className="grid grid-cols-6 gap-1.5 pointer-events-none">
                      {[0, 1, 2, 3, 4, 5].map((slot) => {
                        const char = pinInput[slot] ?? "";
                        const isCursor = pinFocused && pinInput.length === slot;
                        return (
                          <div
                            key={slot}
                            className={`score-cell h-14 sm:h-18 rounded-lg flex items-center justify-center text-[28px] sm:text-[40px] leading-none transition-all ${
                              char
                                ? "border-gold/75 text-champagne shadow-[0_0_16px_-6px_rgba(209,164,80,0.65)]"
                                : isCursor
                                ? "border-gold/55 text-ivory"
                                : "text-umber"
                            }`}
                          >
                            {char ? (
                              char
                            ) : isCursor ? (
                              <span className="w-4 h-0.5 mt-6 bg-gold animate-pulse" />
                            ) : (
                              "0"
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Interactive 6-step ready bar */}
                    <div className="grid grid-cols-6 gap-1.5 mt-1.5 px-0.5 pointer-events-none">
                      {[0, 1, 2, 3, 4, 5].map((slot) => (
                        <span
                          key={slot}
                          className={`h-1 rounded-full transition-all duration-150 ${
                            pinInput.length > slot
                              ? "bg-gold shadow-[0_0_8px_rgba(209,164,80,0.65)]"
                              : "bg-ivory/8"
                          }`}
                        />
                      ))}
                    </div>

                    <input
                      id="pin-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      aria-label="Enter 6-digit Game PIN"
                      value={pinInput}
                      onFocus={() => setPinFocused(true)}
                      onBlur={() => setPinFocused(false)}
                      onChange={(e) => {
                        setPinInput(e.target.value.replace(/\D/g, "").slice(0, 6));
                        if (joinError) setJoinError("");
                      }}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-text"
                    />
                  </div>

                  <SlideCommit
                    fluid
                    submitSignal={joinSignal}
                    label={
                      pinInput.replace(/\D/g, "").length === 6
                        ? "Slide to enter room"
                        : "Enter 6-digit PIN & slide"
                    }
                    doneLabel="Entering room"
                    errorLabel={pinSliderError}
                    onConfirm={handlePinSlideConfirm}
                    onDone={() => {
                      const target =
                        pendingPinRef.current || pinInput.replace(/\D/g, "");
                      if (target.length === 6) {
                        setTimeout(() => router.push(`/play/${target}`), 360);
                      }
                    }}
                    trackColor={PALETTE.deep}
                    handleColor={PALETTE.gold}
                    successColor={PALETTE.ok}
                    dangerColor={PALETTE.no}
                    height={56}
                    radius={14}
                    holdMs={1200}
                  />
                </div>

                {joinError ? (
                  <p className="mt-3 text-sm text-no">{joinError}</p>
                ) : null}

                <p className="mt-5 text-sm text-champagne/60">
                  Running the event?{" "}
                  <button
                    type="button"
                    onClick={() => (isHost ? scrollToLineup() : onHostLogin())}
                    className="text-champagne underline decoration-gold/40 underline-offset-4 hover:text-ivory hover:decoration-gold transition-colors cursor-pointer"
                  >
                    {isHost ? "Open the host stage" : "Host a quiz"}
                  </button>
                </p>
              </form>
            </div>
          </section>
  );
}
