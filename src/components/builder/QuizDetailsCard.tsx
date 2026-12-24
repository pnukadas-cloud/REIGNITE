"use client";

import { QuizBannerSlot } from "../QuizBannerSlot";
import { Save } from "lucide-react";

export function QuizDetailsCard({
  title,
  setTitle,
  description,
  setDescription,
  category,
  setCategory,
  bannerUrl,
  setBannerUrl,
  setErrorMsg,
  setStatusMsg,
}: {
  title: string;
  setTitle: (value: string) => void;
  description: string;
  setDescription: (value: string) => void;
  category: string;
  setCategory: (value: string) => void;
  bannerUrl: string;
  setBannerUrl: (value: string) => void;
  setErrorMsg: (message: string) => void;
  setStatusMsg: (message: string) => void;
}) {
  return (
        <section className="rounded-2xl surface-glass hud-corners border border-gold/25 p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-champagne mb-1.5">
                Quiz title
              </label>
              <input
                type="text"
                placeholder="e.g. 404: Brain Not Found — Round 1"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-11 px-4 rounded-xl bg-deep border border-edge focus:border-gold focus:outline-none text-ivory font-display font-medium transition-colors"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-champagne mb-1.5">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-11 px-4 rounded-xl bg-deep border border-edge focus:border-gold focus:outline-none text-ivory text-sm transition-colors"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-champagne mb-1.5">
              Description
            </label>
            <input
              type="text"
              placeholder="Short summary shown in the host launcher"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full h-11 px-4 rounded-xl bg-deep border border-edge focus:border-gold focus:outline-none text-sm text-ivory transition-colors"
            />
          </div>

          <div className="pt-1 border-t border-ivory/10">
            <label className="block text-[11px] font-medium text-champagne mb-2">
              Event Banner (Optional)
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <QuizBannerSlot
                quizTitle={title || "Quiz event"}
                bannerUrl={bannerUrl}
                active={Boolean(bannerUrl)}
                editable
                size="studio"
                onBannerSaved={(nextUrl) => {
                  setBannerUrl(nextUrl);
                  setErrorMsg("");
                  setStatusMsg(
                    nextUrl
                      ? "Event banner ready — click Save Quiz to publish it."
                      : "Event banner removed — save quiz to apply."
                  );
                }}
                onError={(msg) => {
                  if (msg) setErrorMsg(msg);
                }}
              />
              <div className="space-y-1.5 text-xs text-champagne">
                <p className="text-ivory font-medium">
                  Shown on Quiz Cards in Host Console & Participant Lineup
                </p>
                <p>
                  Tap the preview card to upload or swap any poster image (PNG,
                  JPG, WebP). Automatically optimized for phones & laptops.
                </p>
                {bannerUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      setBannerUrl("");
                      setStatusMsg("Event banner cleared — save quiz to apply.");
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-no hover:bg-no/85 border border-no text-ink font-medium transition-colors cursor-pointer"
                  >
                    Remove banner
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </section>
  );
}
