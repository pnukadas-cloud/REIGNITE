"use client";

import type { Dispatch, SetStateAction } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Plus,
  Zap,
  Trash2,
} from "lucide-react";
import { OPTION_STYLES } from "@/lib/options-theme";
import type { QuestionType, QuizQuestion } from "@/lib/types";
import { blankMcq } from "./blank-question";

export function QuestionList({
  questions,
  setQuestions,
}: {
  questions: QuizQuestion[];
  setQuestions: Dispatch<SetStateAction<QuizQuestion[]>>;
}) {
  function updateQuestion(idx: number, patch: Partial<QuizQuestion>) {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );
  }

  function switchType(idx: number, qType: QuestionType) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== idx) return q;
        if (qType === "tf") {
          return {
            ...q,
            questionType: "tf",
            options: ["True", "False"],
            correctIndex: q.correctIndex <= 1 ? q.correctIndex : 0,
          };
        }
        return {
          ...q,
          questionType: "mcq",
          options:
            q.options.length === 4
              ? q.options
              : [q.options[0] || "", q.options[1] || "", "", ""],
        };
      })
    );
  }

  function moveQuestion(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next.map((q, i) => ({ ...q, orderIndex: i }));
    });
  }

  function removeQuestion(idx: number) {
    if (questions.length <= 1) return;
    setQuestions((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((q, i) => ({ ...q, orderIndex: i }))
    );
  }

  return (
        <section className="space-y-5">
          {questions.map((q, idx) => (
            <div
              key={idx}
              className="rounded-2xl surface-glass border border-edge hover:border-edge p-6 space-y-4 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="px-3 py-1 rounded-xl bg-gold/15 border border-ivory/10 font-display font-medium text-xs text-gold">
                    Q{idx + 1}
                  </span>
                  <div className="inline-flex rounded-xl bg-deep border border-edge p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => switchType(idx, "mcq")}
                      className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${q.questionType === "mcq"
                        ? "bg-gold text-well font-medium"
                        : "text-champagne hover:text-ivory"
                        }`}
                    >
                      4-Choice MCQ
                    </button>
                    <button
                      type="button"
                      onClick={() => switchType(idx, "tf")}
                      className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${q.questionType === "tf"
                        ? "bg-gold text-well font-medium"
                        : "text-champagne hover:text-ivory"
                        }`}
                    >
                      True / False
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={q.timeLimitSec}
                    onChange={(e) =>
                      updateQuestion(idx, {
                        timeLimitSec: Number(e.target.value),
                      })
                    }
                    className="h-8 px-2.5 rounded-xl bg-deep border border-edge text-xs font-medium text-ivory cursor-pointer"
                  >
                    {[10, 15, 20, 30, 45, 60].map((s) => (
                      <option key={s} value={s}>
                        {s}s timer
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      updateQuestion(idx, { doublePoints: !q.doublePoints })
                    }
                    className={`h-8 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition ${q.doublePoints
                      ? "bg-gold/20 border-gold text-gold"
                      : "bg-deep border-edge text-champagne hover:text-ivory"
                      }`}
                  >
                    <Zap className="w-3 h-3" strokeWidth={1.5} />
                    2×
                  </button>

                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, -1)}
                    className="p-1.5 rounded-xl bg-deep border border-edge text-champagne hover:text-ivory cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveQuestion(idx, 1)}
                    className="p-1.5 rounded-xl bg-deep border border-edge text-champagne hover:text-ivory cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeQuestion(idx)}
                    disabled={questions.length <= 1}
                    className="p-1.5 rounded-xl bg-deep border border-edge text-champagne hover:text-no disabled:opacity-40 cursor-pointer"
                    title="Delete question"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <input
                type="text"
                placeholder="Question"
                value={q.prompt}
                onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                className="w-full h-12 px-4 rounded-2xl bg-deep border border-edge focus:border-gold focus:outline-none font-display font-medium text-base text-ivory transition-colors"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {q.options.map((opt, oIdx) => {
                  const isCorrect = q.correctIndex === oIdx;
                  const st = OPTION_STYLES[oIdx % OPTION_STYLES.length];
                  return (
                    <div
                      key={oIdx}
                      className={`flex items-center gap-2.5 p-2.5 rounded-2xl border transition ${isCorrect
                        ? "bg-ink border-ok"
                        : "bg-deep border-edge focus-within:border-edge"
                        }`}
                    >
                      <button
                        type="button"
                        onClick={() => updateQuestion(idx, { correctIndex: oIdx })}
                        className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center border cursor-pointer transition-colors ${isCorrect
                          ? "bg-ok border-ok text-well"
                          : "bg-raised border-edge text-transparent hover:border-ok"
                          }`}
                        title="Mark as correct answer"
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </button>

                      <span
                        className={`w-6 h-6 rounded-lg shrink-0 font-display font-medium text-[11px] flex items-center justify-center ${st.badgeBg}`}
                      >
                        {st.symbol}
                      </span>

                      <input
                        type="text"
                        placeholder={`Option ${oIdx + 1}`}
                        value={opt}
                        readOnly={q.questionType === "tf"}
                        onChange={(e) => {
                          const nextOpts = [...q.options];
                          nextOpts[oIdx] = e.target.value;
                          updateQuestion(idx, { options: nextOpts });
                        }}
                        className="flex-1 min-w-0 bg-transparent text-sm text-ivory focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>

              <input
                type="text"
                placeholder="Explanation shown at the reveal (optional)"
                value={q.explanation}
                onChange={(e) =>
                  updateQuestion(idx, { explanation: e.target.value })
                }
                className="w-full h-10 px-4 rounded-xl bg-card border border-edge focus:border-ivory/10 focus:outline-none text-xs text-ivory transition-colors"
              />
            </div>
          ))}

          <button
            type="button"
            onClick={() =>
              setQuestions((prev) => [...prev, blankMcq(prev.length)])
            }
            className="w-full h-14 rounded-2xl border-2 border-dashed border-edge hover:border-gold hover:bg-raised text-sm font-display font-medium text-gold inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Question</span>
          </button>
        </section>
  );
}
