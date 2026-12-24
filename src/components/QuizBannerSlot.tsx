"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { compressEventBannerFile } from "@/lib/banner-image";
import { PALETTE } from "@/lib/palette";

type QuizBannerSlotProps = {
  quizId?: string;
  quizTitle: string;
  bannerUrl?: string;
  active?: boolean;
  editable?: boolean;
  size?: "card" | "studio";
  onBannerSaved?: (nextBannerUrl: string) => void;
  onError?: (message: string) => void;
};

/**
 * Displays a quiz deck's uploaded event banner (or molten wave fallback) on
 * both phone and laptop, with optional inline upload/replace/remove controls.
 */
export function QuizBannerSlot({
  quizId,
  quizTitle,
  bannerUrl = "",
  active = false,
  editable = false,
  size = "card",
  onBannerSaved,
  onError,
}: QuizBannerSlotProps) {
  const router = useRouter();
  const inputId = useId();
  const [localBanner, setLocalBanner] = useState(bannerUrl);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLocalBanner(bannerUrl);
  }, [bannerUrl]);

  async function persistBanner(nextUrl: string) {
    if (!quizId) {
      setLocalBanner(nextUrl);
      onBannerSaved?.(nextUrl);
      return;
    }

    const res = await fetch(`/api/quizzes/${encodeURIComponent(quizId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bannerUrl: nextUrl }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      bannerUrl?: string;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || "Could not save event banner.");
    }

    const saved = typeof data.bannerUrl === "string" ? data.bannerUrl : nextUrl;
    setLocalBanner(saved);
    onBannerSaved?.(saved);
    router.refresh();
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || busy) return;

    onError?.("");
    setBusy(true);
    try {
      const compressed = await compressEventBannerFile(file);
      await persistBanner(compressed);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to upload event banner.";
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;

    onError?.("");
    setBusy(true);
    try {
      await persistBanner("");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to remove event banner.";
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  }

  const hasCustomBanner = Boolean(localBanner && localBanner.trim().length > 0);
  const frameSizeClass =
    size === "studio"
      ? "w-full sm:w-52 h-32 rounded-2xl"
      : "w-20 h-14 sm:w-28 sm:h-[72px] rounded-xl";

  const borderClass = active
    ? "border-gold/70"
    : editable && !hasCustomBanner
    ? "border-dashed border-ivory/10 hover:border-gold"
    : "border-edge";

  const content = (
    <div
      className={`relative shrink-0 overflow-hidden border bg-card flex items-center justify-center select-none transition ${frameSizeClass} ${borderClass}`}
    >
      {hasCustomBanner ? (
        <>
          {/* Uploaded host event banner */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={localBanner}
            alt={`${quizTitle || "Quiz"} event banner`}
            className="w-full h-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-ivory/10" />
        </>
      ) : (
        <>
          {/* Ambient molten wave fallback when no custom banner is uploaded */}
          <div
            className="absolute inset-0 opacity-85"
            style={{
              background: active
                ? "radial-gradient(circle at 60% 40%, rgba(209,164,80,0.42), rgba(166,107,46,0.18) 55%, rgba(15,9,2,0.95) 85%)"
                : "radial-gradient(circle at 60% 45%, rgba(166,107,46,0.28), rgba(15,9,2,0.95) 80%)",
            }}
          />
          <svg
            viewBox="0 0 120 72"
            aria-hidden="true"
            className="relative w-full h-full opacity-90"
          >
            <path
              d="M-8 50 Q 25 22, 58 46 T 128 32"
              fill="none"
              stroke={active ? PALETTE.gold : PALETTE.copper}
              strokeWidth="2.4"
            />
            <path
              d="M-10 60 Q 32 34, 65 54 T 130 42"
              fill="none"
              stroke={active ? PALETTE.copper : PALETTE.umber}
              strokeWidth="1.6"
              opacity="0.85"
            />
            <path
              d="M-5 36 Q 38 42, 74 28 T 126 18"
              fill="none"
              stroke={PALETTE.champagne}
              strokeWidth="1"
              opacity={active ? "0.65" : "0.3"}
            />
          </svg>
        </>
      )}

      {editable && !busy ? (
        <span
          className={`pointer-events-none absolute bottom-1 right-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] sm:text-[10px] font-medium border transition-colors ${
            hasCustomBanner
              ? "bg-card/80 border-ivory/15 text-ivory"
              : "bg-raised/90 border-ivory/10 text-gold"
          }`}
        >
          {hasCustomBanner ? (
            <Upload className="w-2.5 h-2.5 text-gold" />
          ) : (
            <>
              <ImagePlus className="w-2.5 h-2.5 text-gold" />
              <span>Banner</span>
            </>
          )}
        </span>
      ) : null}

      {editable && hasCustomBanner && !busy ? (
        <button
          type="button"
          onClick={handleRemove}
          aria-label="Remove event banner"
          title="Remove event banner"
          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-deep/85 hover:bg-no border border-ivory/15 hover:border-no text-ivory hover:text-ink flex items-center justify-center transition-colors cursor-pointer z-10"
        >
          <Trash2 className="w-2.5 h-2.5" />
        </button>
      ) : null}

      {busy ? (
        <div className="absolute inset-0 bg-deep/80 flex items-center justify-center z-20">
          <Loader2 className="w-4 h-4 text-gold animate-spin" />
        </div>
      ) : null}
    </div>
  );

  if (!editable) {
    return content;
  }

  return (
    <div
      className={size === "studio" ? "w-full sm:w-auto shrink-0" : "shrink-0"}
      onClick={(e) => e.stopPropagation()}
    >
      <label
        htmlFor={inputId}
        title={
          hasCustomBanner
            ? "Replace event banner image"
            : "Upload event banner image"
        }
        className="block cursor-pointer group focus-within:ring-2 focus-within:ring-gold/60 rounded-xl"
      >
        {content}
        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileSelect}
          disabled={busy}
          className="sr-only"
        />
      </label>
    </div>
  );
}

