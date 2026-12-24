"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from "lucide-react";

export function HostLoginForm({
  onSuccess,
  submitLabel = "Unlock Host & Studio Console",
}: {
  onSuccess: (email: string) => void;
  submitLabel?: string;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        email?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.email) {
        throw new Error(data.error || "Invalid credentials.");
      }
      onSuccess(data.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="host-login-email"
          className="block font-mono-tech text-[10px] font-semibold uppercase tracking-[0.16em] text-champagne mb-1.5"
        >
          Authorised email
        </label>
        <input
          id="host-login-email"
          type="email"
          required
          autoComplete="email"
          placeholder="e.g. ieeecs_vzg@gitam.in"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError("");
          }}
          className="w-full h-12 px-4 rounded-xl bg-void border border-gold/25 focus:border-gold focus:outline-none text-sm text-ivory placeholder:text-champagne/60 transition-colors"
        />
      </div>

      <div>
        <label
          htmlFor="host-login-password"
          className="block font-mono-tech text-[10px] font-semibold uppercase tracking-[0.16em] text-champagne mb-1.5"
        >
          Organiser passkey
        </label>
        <div className="relative">
          <input
            id="host-login-password"
            type={showPw ? "text" : "password"}
            required
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError("");
            }}
            className="w-full h-12 pl-4 pr-11 rounded-xl bg-void border border-gold/25 focus:border-gold focus:outline-none text-sm text-ivory placeholder:text-champagne/60 transition-colors"
          />
          <button
            type="button"
            onClick={() => setShowPw((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-champagne/60 hover:text-gold cursor-pointer"
            aria-label={showPw ? "Hide password" : "Show password"}
          >
            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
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
        <span>{loading ? "Checking" : submitLabel}</span>
      </button>

      <p className="text-[11px] text-champagne/60 flex items-center justify-center gap-1.5 pt-1">
        <ShieldCheck className="w-3.5 h-3.5 text-gold" />
        <span>Only IEEE CS GITAM organisers can sign in</span>
      </p>
    </form>
  );
}

