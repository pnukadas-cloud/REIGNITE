"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Download,
  LogOut,
  Play,
  Save,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { StageBackdrop } from "./StageBackdrop";

import { parseQuizSpreadsheet } from "@/lib/xlsx-quiz";
import type { QuizDetail, QuizQuestion } from "@/lib/types";
import { blankMcq } from "./builder/blank-question";
import { ImportZone } from "./builder/ImportZone";
import { QuizDetailsCard } from "./builder/QuizDetailsCard";
import { QuestionList } from "./builder/QuestionList";


export function QuizBuilder({
  hostEmail,
  onLogout,
}: {
  hostEmail?: string | null;
  onLogout?: () => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");
  const highlightImport = searchParams.get("import") === "1";

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("IEEE CS GITAM");
  const [bannerUrl, setBannerUrl] = useState("");
  const [questions, setQuestions] = useState<QuizQuestion[]>([blankMcq(0)]);
  const [appendOnImport, setAppendOnImport] = useState(false);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(Boolean(editId));
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!editId) return;
    setLoading(true);
    void fetch(`/api/quizzes/${encodeURIComponent(editId)}`, {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((d: { quiz?: QuizDetail; error?: string }) => {
        if (d.quiz) {
          setTitle(d.quiz.title);
          setDescription(d.quiz.description);
          setCategory(d.quiz.category);
          setBannerUrl(d.quiz.bannerUrl || "");
          setQuestions(
            d.quiz.questions.length > 0 ? d.quiz.questions : [blankMcq(0)]
          );
        } else {
          setErrorMsg(d.error || "Quiz not found.");
        }
      })
      .catch(() => setErrorMsg("Failed to load quiz."))
      .finally(() => setLoading(false));
  }, [editId]);





  async function importSpreadsheetFile(file: File) {
    setErrorMsg("");
    setStatusMsg("");
    setImportWarnings([]);

    try {
      const buf = await file.arrayBuffer();
      const parsed = await parseQuizSpreadsheet(buf);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.(xlsx|xls|csv)$/i, ""));
      }

      if (appendOnImport) {
        const hasRealExisting = questions.some((q) => q.prompt.trim().length > 0);
        const base = hasRealExisting ? questions : [];
        const merged = [...base, ...parsed.questions].map((q, i) => ({
          ...q,
          orderIndex: i,
        }));
        setQuestions(merged);
      } else {
        setQuestions(parsed.questions);
      }

      setImportWarnings(parsed.warnings);
      setStatusMsg(
        `Imported ${parsed.questions.length} questions from ${file.name} (${parsed.detectedFormat}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to parse spreadsheet file."
      );
    }
  }



  function handleExportJson() {
    const payload = { title, description, category, questions };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(title || "reignite-quiz")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<QuizDetail>;
        if (parsed.title) setTitle(parsed.title);
        if (parsed.description) setDescription(parsed.description);
        if (parsed.category) setCategory(parsed.category);
        if (typeof parsed.bannerUrl === "string") {
          setBannerUrl(parsed.bannerUrl);
        }
        if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
          setQuestions(
            parsed.questions.map((q, i) => ({
              orderIndex: i,
              prompt: String(q.prompt ?? ""),
              questionType: q.questionType === "tf" ? "tf" : "mcq",
              options: Array.isArray(q.options) ? q.options : ["", "", "", ""],
              correctIndex: Number(q.correctIndex ?? 0),
              timeLimitSec: Number(q.timeLimitSec ?? 20),
              points: Number(q.points ?? 1000),
              doublePoints: Boolean(q.doublePoints),
              explanation: String(q.explanation ?? ""),
            }))
          );
        }
        setImportWarnings([]);
        setStatusMsg("Imported JSON quiz cleanly.");
        setErrorMsg("");
      } catch {
        setErrorMsg("Invalid JSON file format.");
      }
    };
    reader.readAsText(file);
  }

  async function saveQuiz(andLaunch = false) {
    setSaving(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const endpoint = editId
        ? `/api/quizzes/${encodeURIComponent(editId)}`
        : "/api/quizzes";
      const method = editId ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          category,
          bannerUrl,
          questions,
        }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not save quiz.");
      }
      const savedId = editId || data.id;
      if (andLaunch && savedId) {
        const roomRes = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quizId: savedId, showMascot: false }),
        });
        const roomData = (await roomRes.json()) as {
          pin?: string;
          hostSecret?: string;
          error?: string;
        };
        if (!roomRes.ok || !roomData.pin || !roomData.hostSecret) {
          throw new Error(
            roomData.error || "Saved quiz, but failed to launch room."
          );
        }
        sessionStorage.setItem(
          `reignite_host_${roomData.pin}`,
          roomData.hostSecret
        );
        router.push(`/host/${roomData.pin}`);
        return;
      }

      setStatusMsg("Quiz saved");
      if (!editId && savedId) {
        router.replace(`/builder?id=${encodeURIComponent(savedId)}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save quiz.");
    } finally {
      setSaving(false);
    }
  }

  const totalSec = questions.reduce((acc, q) => acc + (q.timeLimitSec || 20), 0);
  const estMinutes = Math.max(1, Math.ceil(totalSec / 60));

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-deep text-champagne">
        Loading quiz studio
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-deep text-ivory relative isolate overflow-hidden">
      <StageBackdrop compact waves="mesh" />

      <header className="relative z-20 border-b border-ivory/10 bg-deep/80 sticky top-0 px-4 sm:px-8 h-18 flex items-center justify-between gap-3">
        <BrandMark compact />

        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-raised border border-edge text-xs text-champagne mr-1">
            <span className="font-medium text-ivory tabular-nums">{questions.length}</span>
            <span>questions</span>
            <span className="text-champagne/60">·</span>
            <Clock className="w-3.5 h-3.5 text-gold" />
            <span className="tabular-nums">~{estMinutes}m</span>
          </div>

          <label className="px-3 py-2 rounded-xl bg-raised border border-edge hover:border-gold/70 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors">
            <Upload className="w-3.5 h-3.5 text-gold" />
            <span className="hidden md:inline">JSON</span>
            <input
              type="file"
              accept="application/json"
              onChange={handleImportJson}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3 py-2 rounded-xl bg-raised border border-edge hover:border-gold/70 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-gold" />
            <span className="hidden md:inline">Export</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveQuiz(false)}
            className="px-4 py-2 rounded-xl bg-raised border border-edge hover:border-gold text-xs sm:text-sm font-display font-medium text-ivory inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Save className="w-4 h-4 text-gold" />
            <span>{saving ? "Saving" : "Save"}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveQuiz(true)}
            className="btn-shimmer btn-amber-pill px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-display font-bold tracking-wide inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Save &amp; Host</span>
          </button>
          {hostEmail ? (
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                onLogout?.();
                router.refresh();
              }}
              className="p-2 rounded-xl bg-raised border border-edge hover:border-no/70 text-champagne hover:text-no transition-colors cursor-pointer"
              title={`Sign out (${hostEmail})`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          ) : null}
        </div>
      </header>

      <main className="relative z-10 page-wrap py-8 space-y-6 animate-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
                REIGNITE Quiz Studio
              </p>
              {hostEmail ? (
                <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] font-medium text-ok">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{hostEmail}</span>
                </span>
              ) : null}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-ivory mt-1">
              {editId ? "Edit quiz" : "New quiz"}
            </h1>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-card border border-edge hover:border-ivory/20 text-xs font-medium text-champagne hover:text-ivory transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Launchpad</span>
          </Link>
        </div>

        <ImportZone
          highlightImport={highlightImport}
          appendOnImport={appendOnImport}
          setAppendOnImport={setAppendOnImport}
          onFile={importSpreadsheetFile}
          onError={setErrorMsg}
        />

        {statusMsg ? (
          <div className="animate-pop-in rounded-2xl bg-ok border border-ok px-4 py-3 text-sm font-semibold text-ink">
            {statusMsg}
          </div>
        ) : null}
        {importWarnings.length > 0 ? (
          <div className="animate-pop-in rounded-2xl bg-edge border border-ivory/10 px-4 py-3 text-xs text-ivory space-y-1">
            <div className="font-medium flex items-center gap-1.5 text-gold">
              <AlertTriangle className="w-4 h-4" />
              <span>Import Notes</span>
            </div>
            {importWarnings.map((w, i) => (
              <p key={i}>• {w}</p>
            ))}
          </div>
        ) : null}
        {errorMsg ? (
          <div className="animate-pop-in rounded-2xl bg-no border border-no px-4 py-3 text-sm font-medium text-ink">
            {errorMsg}
          </div>
        ) : null}

        <QuizDetailsCard
          title={title}
          setTitle={setTitle}
          description={description}
          setDescription={setDescription}
          category={category}
          setCategory={setCategory}
          bannerUrl={bannerUrl}
          setBannerUrl={setBannerUrl}
          setErrorMsg={setErrorMsg}
          setStatusMsg={setStatusMsg}
        />

        <QuestionList questions={questions} setQuestions={setQuestions} />
      </main>
    </div>
  );
}
