import type ExcelJS from "exceljs";
import { FIVE_REP_MAX_LIFTS, MOBILITY_TESTS } from "@/lib/intake";
import { loadTemplate } from "./template";

/**
 * Reads a filled-in Oak programming spreadsheet: the template's Overview tab
 * (summary, intro assessment, mobility, 5-rep maxes) and Program tab (day
 * blocks of 12 rows from row 7, four columns per week from B). The same layout
 * the Excel export writes, so an exported file can be edited and re-imported.
 * Labels are found by their text, not fixed cells, so small layout shifts
 * still work.
 */

export type ImportedIntake = {
  assessed_on: string | null;
  primary_goal: string | null;
  injuries_considerations: string | null;
  program_thoughts: string | null;
  summary: string | null;
  body_composition_notes: string | null;
  mobility_summary: string | null;
  mobility_results: Record<string, string>;
  five_rep_maxes: Record<string, string>;
};

export type ImportedProgram = {
  name: string;
  weeks: number;
  live_from: string | null;
  injuries: string | null;
  goals_notes: string | null;
  days: {
    label: string;
    exercises: {
      name: string;
      entries: { week: number; sets_reps: string | null; performance: string | null; notes: string | null; done_on: string | null }[];
    }[];
  }[];
};

export type ImportResult = {
  intake: ImportedIntake | null;
  program: ImportedProgram | null;
  warnings: string[];
};

/** A cell's text whatever it holds (text, number, rich text, formula result, date). */
function text(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("").trim();
    if ("result" in v) return v.result == null ? "" : v.result instanceof Date ? v.result.toISOString().slice(0, 10) : String(v.result).trim();
    if ("text" in v) return String(v.text).trim();
    return "";
  }
  return String(v).trim();
}

/** "- one\n- two" (the template's bullet style) → "one\ntwo"; empty → null. */
function undash(s: string): string | null {
  const lines = s
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-•]\s*/, "").trim())
    .filter(Boolean);
  return lines.length ? lines.join("\n") : null;
}

/** A date from a Date cell, an ISO string or text like "Oct 27, 2026". */
function toDate(cell: ExcelJS.Cell): string | null {
  const v = cell.value;
  const d = v instanceof Date ? v : (typeof v === "object" && v && "result" in v && v.result instanceof Date ? v.result : null);
  if (d) return d.toISOString().slice(0, 10);
  if (typeof v === "number" && v > 30000 && v < 80000) {
    return new Date(Date.UTC(1899, 11, 30) + v * 86_400_000).toISOString().slice(0, 10);
  }
  const s = text(cell);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = Date.parse(`${s} 12:00 UTC`);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : null;
}

function readOverview(ws: ExcelJS.Worksheet): ImportedIntake {
  // Every label cell, in reading order.
  const labels: { text: string; row: number; col: number }[] = [];
  ws.eachRow((row, r) =>
    row.eachCell((cell, c) => {
      // A merged range repeats its text in every cell it covers; read it once.
      if (cell.isMerged && cell.master.address !== cell.address) return;
      const t = text(cell);
      // Answers are written "- …"; only label cells count as labels.
      if (t && !t.startsWith("-")) labels.push({ text: t.toLowerCase().replace(/\s+/g, " "), row: r, col: c });
    }),
  );
  const find = (label: string, nth = 1) => labels.filter((l) => l.text.startsWith(label.toLowerCase()))[nth - 1];
  /** The answer sits on the line under its label, from column D. */
  const under = (label: string, nth = 1) => {
    const hit = find(label, nth);
    if (!hit) return null;
    return undash(text(ws.getCell(hit.row + 1, Math.max(hit.col, 4))));
  };
  const dateUnder = (nth: number) => {
    const hit = find("date:", nth);
    return hit ? toDate(ws.getCell(hit.row + 1, hit.col)) : null;
  };
  const count = (label: string) => labels.filter((l) => l.text.startsWith(label.toLowerCase())).length;

  const mobility: Record<string, string> = {};
  for (const test of [...MOBILITY_TESTS.passive, ...MOBILITY_TESTS.active]) {
    // "Squat" is both a mobility test and a 5-rep max lift; the first one is mobility.
    const v = under(test, 1);
    if (v) mobility[test] = v;
  }
  const maxes: Record<string, string> = {};
  for (const lift of FIVE_REP_MAX_LIFTS) {
    const v = under(lift, count(lift));
    if (v && !(lift === "Squat" && count("Squat") < 2)) maxes[lift] = v.replace(/\s*x\s*5$/i, "");
  }

  return {
    assessed_on: dateUnder(2) ?? dateUnder(1),
    primary_goal: under("Primary Client Goal"),
    injuries_considerations: under("Injuries / Conditions"),
    program_thoughts: under("Program Thoughts"),
    summary: under("Summary:", 1),
    body_composition_notes: under("Body Composition"),
    mobility_summary: under("Summary:", 2),
    mobility_results: mobility,
    five_rep_maxes: maxes,
  };
}

function readProgram(ws: ExcelJS.Worksheet, warnings: string[]): ImportedProgram | null {
  const BLOCK = 12;
  const FIRST = 7;
  const strip = (s: string, prefix: RegExp) => undash(s.replace(prefix, ""));

  const title = text(ws.getCell("A1"));
  // "Program: Jordan M. · Offseason · Block 1" → "Offseason · Block 1" (drop the client's name).
  const parts = title.replace(/^program\s*:\s*/i, "").split(/\s+·\s+/);
  const name = (parts.length > 1 ? parts.slice(1).join(" · ") : parts[0]).trim() || "Imported program";
  let weeks = 0;
  for (let w = 1; w <= 10; w++) if (/week/i.test(text(ws.getCell(5, 3 + 4 * (w - 1))))) weeks = w;
  weeks ||= 10;

  const days: ImportedProgram["days"] = [];
  for (let b = 0; b < 20; b++) {
    const hr = FIRST + BLOCK * b;
    const label = text(ws.getCell(hr, 1));
    if (!label) {
      if (b >= 4) break; // past the template's four blocks and nothing more
      continue;
    }
    const exercises: ImportedProgram["days"][number]["exercises"] = [];
    for (let j = 1; j < BLOCK; j++) {
      const r = hr + j;
      const exName = text(ws.getCell(r, 1));
      if (!exName || /^\+\d+ more/i.test(exName)) continue;
      const entries = [];
      for (let w = 1; w <= weeks; w++) {
        const col = 2 + 4 * (w - 1);
        const sets_reps = text(ws.getCell(r, col + 1)) || null;
        const performance = text(ws.getCell(r, col + 2)) || null;
        const notes = text(ws.getCell(r, col + 3)) || null;
        const done_on = performance ? toDate(ws.getCell(hr, col)) : null;
        if (sets_reps || performance || notes) entries.push({ week: w, sets_reps, performance, notes, done_on });
      }
      exercises.push({ name: exName, entries });
    }
    days.push({ label, exercises });
  }
  if (!days.length) {
    warnings.push("The Program tab has no training days (nothing in column A at rows 7, 19, 31, 43…).");
    return null;
  }
  const firstDate = toDate(ws.getCell(FIRST, 2));
  return {
    name,
    weeks,
    live_from: firstDate,
    injuries: strip(text(ws.getCell("A2")), /^injuries\s*:\s*/i),
    goals_notes: strip(text(ws.getCell("A3")), /^goals\s*\/?\s*notes\s*:\s*/i),
    days,
  };
}

export async function readProgramWorkbook(file: Buffer): Promise<ImportResult> {
  const warnings: string[] = [];
  let wb: ExcelJS.Workbook;
  try {
    wb = await loadTemplate(file);
  } catch {
    return { intake: null, program: null, warnings: ["That file couldn't be opened. Upload an Excel .xlsx file (not .xls, CSV or PDF)."] };
  }
  const overview = wb.worksheets.find((w) => /^overview/i.test(w.name.trim()));
  const program = wb.worksheets.find((w) => /^program$/i.test(w.name.trim()));
  if (!overview) warnings.push("No Overview tab found, so no assessment was imported.");
  if (!program) warnings.push("No Program tab found, so no program was imported.");
  const intake = overview ? readOverview(overview) : null;
  const hasIntake =
    intake &&
    (Object.entries(intake).some(([k, v]) => k !== "assessed_on" && typeof v === "string" && v) ||
      Object.keys(intake.mobility_results).length ||
      Object.keys(intake.five_rep_maxes).length);
  if (overview && !hasIntake) warnings.push("The Overview tab is empty, so no assessment was imported.");
  return { intake: hasIntake ? intake : null, program: program ? readProgram(program, warnings) : null, warnings };
}
