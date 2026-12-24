"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { downloadKahootTemplateXlsx } from "@/lib/xlsx-quiz";

export function ImportZone({
  highlightImport,
  appendOnImport,
  setAppendOnImport,
  onFile,
  onError,
}: {
  highlightImport: boolean;
  appendOnImport: boolean;
  setAppendOnImport: (value: boolean) => void;
  onFile: (file: File) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [dragActive, setDragActive] = useState(false);

  async function handleImportSpreadsheet(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await onFile(file);
  }

  async function handleDropSpreadsheet(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      onError("Drop a valid .xlsx, .xls, or .csv quiz spreadsheet.");
      return;
    }
    await onFile(file);
  }

  return (
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => void handleDropSpreadsheet(e)}
          className={`rounded-2xl surface-gold-card border-2 border-dashed p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 transition ${dragActive
            ? "border-gold ring-2 ring-gold/40 bg-edge/75 scale-[1.005]"
            : highlightImport
              ? "border-gold ring-1 ring-gold/35"
              : "border-edge/80 hover:border-gold/80"
            }`}
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-gold">
              <FileSpreadsheet className="w-4 h-4" />
              <span>Kahoot-Compatible Excel Import · Drag &amp; Drop</span>
            </div>
            <p className="text-sm text-ivory leading-relaxed">
              Drop or upload any <code className="text-gold">.xlsx</code>,{" "}
              <code className="text-gold">.xls</code>, or{" "}
              <code className="text-gold">.csv</code> quiz sheet—supports official Kahoot templates and flat columns.
            </p>
            <label className="inline-flex items-center gap-2 text-xs text-champagne cursor-pointer pt-1 select-none">
              <input
                type="checkbox"
                checked={appendOnImport}
                onChange={(e) => setAppendOnImport(e.target.checked)}
                className="accent-gold"
              />
              <span>Append to existing questions instead of replacing</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void downloadKahootTemplateXlsx()}
              className="h-11 px-4 rounded-xl bg-raised border border-edge hover:border-gold text-xs font-medium text-ivory inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .XLSX Template</span>
            </button>
            <label className="btn-shimmer h-11 px-4 rounded-xl bg-gold text-xs font-display font-medium text-well inline-flex items-center gap-2 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import .XLSX / .CSV</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handleImportSpreadsheet(e)}
                className="hidden"
              />
            </label>
          </div>
        </section>
  );
}
