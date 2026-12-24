"use client";

import { useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";

export function EventPinLoginForm({
  onSuccess,
  submitLabel = "Unlock with Admin PIN",
}: {
  onSuccess: () => void;
  submitLabel?: string;
}) {
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/event/auth/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Invalid PIN.");
      }
      setPin("");
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "PIN check failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="event-admin-pin"
          className="block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-champagne mb-1.5"
        >
          Event Admin PIN
        </label>
        <input
          id="event-admin-pin"
          type="password"
          inputMode="numeric"
          required
          autoComplete="off"
          placeholder="Enter PIN"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            if (error) setError("");
          }}
          className="w-full h-12 px-4 rounded-xl bg-void border border-gold/25 focus:border-gold focus:outline-none font-mono text-base tracking-[0.2em] text-ivory placeholder:text-champagne/50 placeholder:tracking-normal transition-colors"
        />
      </div>

      {error ? (
        <p className="text-xs sm:text-sm text-ink bg-no border border-no rounded-xl px-3.5 py-2.5 leading-snug">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={loading}
        className="btn-shimmer w-full h-12 rounded-xl btn-amber-pill hover:brightness-105 disabled:opacity-50 text-well font-display font-bold tracking-wide text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <KeyRound className="w-4 h-4" />
        )}
        <span>{loading ? "Checking..." : submitLabel}</span>
      </button>
    </form>
  );
}
