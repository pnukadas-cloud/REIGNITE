import type { QuizQuestion } from "./types";

export interface XlsxParseResult {
  questions: QuizQuestion[];
  warnings: string[];
  detectedFormat: string;
}

function norm(v: unknown): string {
  return String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function normHeader(v: unknown): string {
  return norm(v).toLowerCase();
}

function parseCorrectIndex(rawCorrect: unknown, options: string[]): number | null {
  const s = norm(rawCorrect);
  if (!s) return null;

  // Handle Kahoot comma-separated multiple numbers like "1,2" -> take first valid 1-based index
  const firstToken = s.split(/[,\s/]+/)[0]?.trim() ?? s;

  // Numeric 1-based (Kahoot standard: 1, 2, 3, 4)
  if (/^[1-4]$/.test(firstToken)) {
    const idx = Number(firstToken) - 1;
    return idx >= 0 && idx < options.length ? idx : null;
  }

  // Letter A, B, C, D
  const letterMap: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };
  const low = firstToken.toLowerCase();
  if (low in letterMap) {
    const idx = letterMap[low];
    return idx < options.length ? idx : null;
  }

  // True / False text match
  if (low === "true" || low === "t") {
    const tIdx = options.findIndex((o) => o.toLowerCase() === "true");
    if (tIdx >= 0) return tIdx;
  }
  if (low === "false" || low === "f") {
    const fIdx = options.findIndex((o) => o.toLowerCase() === "false");
    if (fIdx >= 0) return fIdx;
  }

  // Exact option string match fallback
  const exactIdx = options.findIndex((o) => o.toLowerCase() === s.toLowerCase());
  return exactIdx >= 0 ? exactIdx : null;
}

function parseBool(v: unknown): boolean {
  const low = norm(v).toLowerCase();
  return ["true", "yes", "y", "1", "2x", "double", "on"].includes(low);
}

/**
 * Parses Kahoot-official .xlsx templates (with instruction rows 1..7) OR flat Excel/CSV tables.
 */
export async function parseQuizSpreadsheet(
  buffer: ArrayBuffer
): Promise<XlsxParseResult> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buffer, { type: "array" });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("No worksheet found inside this Excel file.");
  }

  const sheet = wb.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    blankrows: false,
    defval: "",
  });

  if (rows.length === 0) {
    throw new Error("The uploaded spreadsheet is empty.");
  }

  // Locate header row across first 15 rows (handles Kahoot's official offset template)
  let headerRowIdx = -1;
  let colMap = {
    question: -1,
    ans1: -1,
    ans2: -1,
    ans3: -1,
    ans4: -1,
    time: -1,
    correct: -1,
    doublePoints: -1,
    explanation: -1,
  };

  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const cells = (rows[r] ?? []).map(normHeader);
    const qCol = cells.findIndex(
      (c) =>
        c === "question" ||
        c.startsWith("question -") ||
        c.startsWith("question ") ||
        c === "prompt"
    );
    const a1Col = cells.findIndex(
      (c) =>
        c === "answer 1" ||
        c.startsWith("answer 1 -") ||
        c === "option 1" ||
        c === "option a" ||
        c === "a"
    );
    const a2Col = cells.findIndex(
      (c) =>
        c === "answer 2" ||
        c.startsWith("answer 2 -") ||
        c === "option 2" ||
        c === "option b" ||
        c === "b"
    );

    if (qCol >= 0 && a1Col >= 0 && a2Col >= 0) {
      headerRowIdx = r;
      colMap = {
        question: qCol,
        ans1: a1Col,
        ans2: a2Col,
        ans3: cells.findIndex(
          (c) =>
            c === "answer 3" ||
            c.startsWith("answer 3 -") ||
            c === "option 3" ||
            c === "option c" ||
            c === "c"
        ),
        ans4: cells.findIndex(
          (c) =>
            c === "answer 4" ||
            c.startsWith("answer 4 -") ||
            c === "option 4" ||
            c === "option d" ||
            c === "d"
        ),
        time: cells.findIndex(
          (c) =>
            c.includes("time limit") ||
            c === "time" ||
            c === "timer" ||
            c === "seconds"
        ),
        correct: cells.findIndex(
          (c) =>
            c.includes("correct answer") ||
            c === "correct" ||
            c === "answer" ||
            c === "key"
        ),
        doublePoints: cells.findIndex(
          (c) => c.includes("double") || c === "2x" || c === "multiplier"
        ),
        explanation: cells.findIndex(
          (c) =>
            c.includes("explanation") ||
            c.includes("reason") ||
            c.includes("note")
        ),
      };
      break;
    }
  }

  let detectedFormat = "Kahoot / Standard Excel Table";
  let dataStartRow = headerRowIdx + 1;

  // Positional fallback if user uploaded headerless columns: [Question, A1, A2, A3, A4, Time, Correct]
  if (headerRowIdx === -1) {
    detectedFormat = "Positional Columns (Question, Ans1–4, Time, Correct)";
    dataStartRow = 0;
    colMap = {
      question: 0,
      ans1: 1,
      ans2: 2,
      ans3: 3,
      ans4: 4,
      time: 5,
      correct: 6,
      doublePoints: 7,
      explanation: 8,
    };
  }

  const questions: QuizQuestion[] = [];
  const warnings: string[] = [];

  for (let r = dataStartRow; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const prompt = norm(row[colMap.question]);
    if (!prompt) continue;

    // Skip template example placeholder header lines if someone kept Kahoot subtitle text
    if (prompt.toLowerCase().startsWith("add question")) continue;

    const a1 = norm(row[colMap.ans1]);
    const a2 = norm(row[colMap.ans2]);
    const a3 = colMap.ans3 >= 0 ? norm(row[colMap.ans3]) : "";
    const a4 = colMap.ans4 >= 0 ? norm(row[colMap.ans4]) : "";

    if (!a1 || !a2) {
      warnings.push(`Row ${r + 1}: Skipped "${prompt.slice(0, 32)}..." (needs at least Answer 1 and Answer 2).`);
      continue;
    }

    const isTwoChoice = !a3 && !a4;
    const options = isTwoChoice ? [a1, a2] : [a1, a2, a3 || "Option 3", a4 || "Option 4"];

    const rawCorrect = colMap.correct >= 0 ? row[colMap.correct] : 1;
    let correctIndex = parseCorrectIndex(rawCorrect, options);
    if (correctIndex === null) {
      correctIndex = 0;
      warnings.push(
        `Row ${r + 1}: Unrecognized correct answer "${norm(rawCorrect)}" — defaulted to Option 1.`
      );
    }

    const rawTime = colMap.time >= 0 ? Number(row[colMap.time]) : 20;
    const timeLimitSec =
      Number.isFinite(rawTime) && rawTime >= 5 && rawTime <= 120
        ? Math.round(rawTime)
        : 20;

    const doublePoints =
      colMap.doublePoints >= 0 ? parseBool(row[colMap.doublePoints]) : false;
    const explanation =
      colMap.explanation >= 0 ? norm(row[colMap.explanation]) : "";

    questions.push({
      orderIndex: questions.length,
      prompt,
      questionType: isTwoChoice ? "tf" : "mcq",
      options,
      correctIndex,
      timeLimitSec,
      points: 1000,
      doublePoints,
      explanation,
    });
  }

  if (questions.length === 0) {
    throw new Error(
      "Could not extract any valid questions. Download our Kahoot-compatible .xlsx template to see exact column names."
    );
  }

  return { questions, warnings, detectedFormat };
}

/**
 * Generates and downloads a ready-to-fill Kahoot-compatible .xlsx template.
 */
export async function downloadKahootTemplateXlsx(): Promise<void> {
  const XLSX = await import("xlsx");
  const aoa: (string | number)[][] = [
    ["REIGNITE — IEEE CS GITAM · Kahoot-Compatible Quiz Import Template"],
    [
      "Fill rows starting at Row 5. Leave Answer 3 & Answer 4 blank for True/False questions. Correct answer(s): enter 1, 2, 3, or 4 (or A/B/C/D).",
    ],
    [],
    [
      "Question - max 120 characters",
      "Answer 1 - max 75 characters",
      "Answer 2 - max 75 characters",
      "Answer 3 - max 75 characters",
      "Answer 4 - max 75 characters",
      "Time limit (sec)",
      "Correct answer(s)",
      "Double Points (Yes/No)",
      "Explanation (optional)",
    ],
    [
      "Which protocol secures web traffic with TLS encryption over HTTP?",
      "HTTPS",
      "FTP",
      "Telnet",
      "ICMP",
      20,
      1,
      "No",
      "HTTPS layers HTTP over TLS so payloads are encrypted in transit.",
    ],
    [
      "True or False: Binary search requires the input list to be sorted.",
      "True",
      "False",
      "",
      "",
      15,
      1,
      "Yes",
      "Each step eliminates half of the search space assuming sorted order.",
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [
    { wch: 46 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 16 },
    { wch: 18 },
    { wch: 20 },
    { wch: 42 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "REIGNITE Quiz");
  XLSX.writeFile(wb, "REIGNITE_Kahoot_Quiz_Template.xlsx");
}

