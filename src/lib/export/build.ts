import type ExcelJS from "exceljs";
import { FIVE_REP_MAX_LIFTS, MOBILITY_TESTS, scanSummary } from "@/lib/intake";
import { dayTotals, sortMeals, weekDate, type DayType, type Food, type Meal } from "@/lib/plans";
import { finalizeXlsx, loadTemplate } from "./template";

/**
 * The client export, laid out as SPEC.md's "Excel export" section and
 * reference/build_export.py:
 *   Overview, Start Here, Program  – filled into the template's own tabs
 *   Diet Plan, Meal Examples, Food List, Check-ins, Food Macros – written here
 * Totals, calories, percentages, portions and weight changes are live
 * formulas. Each formula also carries its value, so phone previews (which
 * don't recalculate) show the right numbers.
 */

export type ExportData = {
  client: { name: string; initialGoals: string | null; injuries: string | null; dietEnabled: boolean };
  intake: {
    assessed_on: string;
    primary_goal: string | null;
    injuries_considerations: string | null;
    program_thoughts: string | null;
    summary: string | null;
    body_composition_notes: string | null;
    mobility_summary: string | null;
    mobility_results: Record<string, string>;
    five_rep_maxes: Record<string, string>;
    body_scan?: Record<string, number>;
  } | null;
  diet: {
    name: string;
    live_from: string | null;
    body_weight: number | null;
    est_body_fat: number | null;
    notes: Record<DayType, string | null>;
    meals: Meal[];
  } | null;
  foods: Food[];
  foodList: { name: string; list_category: string; food_group: string }[];
  program: {
    name: string;
    weeks: number;
    live_from: string | null;
    injuries: string | null;
    goals_notes: string | null;
    days: {
      label: string;
      exercises: { name: string; entries: { week: number; sets_reps: string | null; performance: string | null; notes: string | null; done_on: string | null }[] }[];
    }[];
  } | null;
  checkIns: {
    week: number;
    sent_at: string;
    current_weight: number | null;
    previous_weight: number | null;
    current_goals: string | null;
    goal_changes: string | null;
    strength_energy: string | null;
    supplements: string | null;
    has_deviations: boolean;
    deviations: string | null;
    additional_info: string | null;
    photos: number;
    coach_reply: string | null;
  }[];
  today: string; // YYYY-MM-DD, Eastern
};

const OLIVE = "56582B";
const argb = (hex: string) => ({ argb: `FF${hex}` });
const F = (o: Partial<ExcelJS.Font> & { hex?: string } = {}): Partial<ExcelJS.Font> => {
  const { hex, ...rest } = o;
  return { name: "Arial", size: 10, ...rest, ...(hex ? { color: argb(hex) } : {}) };
};
const fill = (hex: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: argb(hex) });
const HDR = fill(OLIVE);
const SUB = fill("EEF0E2");
const INFILL = fill("FFF2CC");
const BLUE = "0000FF";
const BOT: Partial<ExcelJS.Borders> = { bottom: { style: "thin", color: argb("D5D7CB") } };
const WRAP: Partial<ExcelJS.Alignment> = { wrapText: true, vertical: "top" };

const MACRO_LABEL: Record<Food["macro"], string> = { protein: "Protein", carbs: "Carbs", sugary_carbs: "Sugary carbs", fat: "Fat" };
const GROUP_LABEL: Record<string, string> = {
  use_freely: "USE FREELY",
  sparingly: "USE SPARINGLY",
  avoid: "AVOID",
  high_day_sugary: "HIGH DAY SUGARY SOURCES",
};
const DAY_NAMES: Record<DayType, [string, string]> = {
  low: ["LOW DAY (off days)", "LOW DAY"],
  med: ["MED DAY (training days other than the high day)", "MED DAY"],
  high: ["HIGH DAY (one training day per week, a leg day)", "HIGH DAY"],
};

/** A date as Excel needs it: midnight UTC on that calendar day. */
const excelDate = (ymd: string) => {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const easternYmd = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
/** "- line" for each line, the template's bullet style. */
const dashes = (text: string | null | undefined) =>
  text?.trim() ? text.trim().split(/\n+/).map((l) => `- ${l.trim().replace(/^-\s*/, "")}`).join("\n") : null;

function title(ws: ExcelJS.Worksheet, text: string, sub: string) {
  ws.getCell("A1").value = text;
  ws.getCell("A1").font = F({ bold: true, size: 16, hex: OLIVE });
  ws.getCell("A2").value = sub;
  ws.getCell("A2").font = F({ size: 10, hex: "595C55" });
  ws.views = [{ showGridLines: false }];
}

function header(ws: ExcelJS.Worksheet, r: number, cols: string[], c0 = 1) {
  cols.forEach((v, i) => {
    const c = ws.getCell(r, c0 + i);
    c.value = v;
    c.font = F({ bold: true, hex: "FFFFFF" });
    c.fill = HDR;
    c.alignment = { vertical: "middle", wrapText: true };
  });
}

function widths(ws: ExcelJS.Worksheet, list: number[]) {
  list.forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

const isIntra = (m: Meal) =>
  /intra/i.test(m.name) && !m.protein_food_id && !m.carb_food_id && !m.sugary_food_id && !m.fat_food_id;

// ---------------------------------------------------------------- Overview
function fillOverview(ws: ExcelJS.Worksheet, d: ExportData) {
  const i = d.intake;
  const planDate = d.diet?.live_from ?? d.program?.live_from ?? d.today;
  const set = (addr: string, v: string | null) => (ws.getCell(addr).value = v ?? null);
  // Column A is narrow and the cells to its right are merged, so a long date
  // gets cut off. Real dates, short format, under the "Date:" label.
  const setDate = (addr: string, ymd: string | null) => {
    const c = ws.getCell(addr);
    c.value = ymd ? excelDate(ymd) : null;
    c.numFmt = "m/d/yyyy";
    c.alignment = { ...c.alignment, horizontal: "left", shrinkToFit: true };
  };
  ws.getColumn(1).width = Math.max(ws.getColumn(1).width ?? 0, 16);
  setDate("A11", planDate);
  set("D14", dashes(i?.primary_goal ?? d.client.initialGoals));
  set("D16", dashes(i?.injuries_considerations ?? d.client.injuries));
  set("D18", dashes(i?.program_thoughts));
  set("D20", dashes(i?.summary));
  setDate("A23", i?.assessed_on ?? null);
  set("D24", dashes([i?.body_composition_notes, scanSummary(i?.body_scan)].filter(Boolean).join("\n") || null));
  set("D28", dashes(i?.mobility_summary));
  // Each result sits on the line under its label (D31 → D32, …).
  const mobility = [...MOBILITY_TESTS.passive, ...MOBILITY_TESTS.active];
  const mobilityRows = [32, 34, 36, 38, 40, 42, 45, 47, 49, 51, 53];
  mobility.forEach((test, k) => set(`D${mobilityRows[k]}`, dashes(i?.mobility_results?.[test])));
  FIVE_REP_MAX_LIFTS.forEach((lift, k) => {
    const v = i?.five_rep_maxes?.[lift]?.trim();
    set(`D${57 + 2 * k}`, v ? dashes(/^\d+(\.\d+)?$/.test(v) ? `${v} x 5` : v) : null);
  });
}

// ---------------------------------------------------------------- Diet Plan
function dietPlan(wb: ExcelJS.Workbook, diet: NonNullable<ExportData["diet"]>, client: string) {
  const ws = wb.addWorksheet("Diet Plan");
  title(ws, `Diet Plan · ${diet.name}`, "Edit blue cells. Totals, calories and percentages are formulas.");
  ws.getCell("A4").value = "Enter client data";
  ws.getCell("A4").font = F({ bold: true, hex: OLIVE });
  const bf = diet.est_body_fat != null ? Number(diet.est_body_fat) / 100 : null;
  const inputs: [string, string | number | null, string][] = [
    ["Athlete name", client, "@"],
    ["Body weight (lb)", diet.body_weight != null ? Number(diet.body_weight) : null, "0.0"],
    ["Est. body fat", bf, "0%"],
  ];
  inputs.forEach(([k, v, fmt], j) => {
    const r = 5 + j;
    ws.getCell(r, 1).value = k;
    ws.getCell(r, 1).font = F({ bold: true });
    const c = ws.getCell(r, 2);
    c.value = v;
    c.font = F({ hex: BLUE });
    c.fill = INFILL;
    c.numFmt = fmt;
  });
  ws.getCell(8, 1).value = "Lean body mass (lb)";
  ws.getCell(8, 1).font = F({ bold: true });
  ws.getCell(8, 2).value = {
    formula: "B6*(1-B7)",
    result: diet.body_weight != null && bf != null ? Number(diet.body_weight) * (1 - bf) : 0,
  };
  ws.getCell(8, 2).numFmt = "0.0";
  ws.getCell(8, 2).font = F();

  const mealRows = new Map<string, number>();
  let r = 10;
  for (const day of ["low", "med", "high"] as DayType[]) {
    const meals = sortMeals(diet.meals.filter((m) => m.day_type === day));
    if (!meals.length) continue;
    header(ws, r, [DAY_NAMES[day][0], "Protein (g)", "Carbs (g)", "Fat, added (g)", "", "Notes"]);
    ws.getCell(r, 5).fill = { type: "pattern", pattern: "none" };
    const start = r + 1;
    r++;
    for (const section of ["training", "regular"] as const) {
      const items = meals.filter((m) => m.section === section);
      if (!items.length) continue;
      ws.getCell(r, 1).value = section === "training" ? "Training meals" : "Regular meals";
      ws.getCell(r, 1).font = F({ bold: true, italic: true, hex: OLIVE });
      r++;
      for (const m of items) {
        ws.getCell(r, 1).value = m.name;
        ws.getCell(r, 1).font = F();
        [m.protein, m.carbs, m.added_fat].forEach((v, j) => {
          const c = ws.getCell(r, 2 + j);
          c.value = Number(v);
          c.font = F({ hex: BLUE });
        });
        for (let cc = 1; cc <= 4; cc++) ws.getCell(r, cc).border = BOT;
        mealRows.set(m.id, r);
        r++;
      }
    }
    const end = r - 1;
    const t = dayTotals(meals);
    ws.getCell(r, 1).value = "Total grams";
    ws.getCell(r, 1).font = F({ bold: true });
    (["B", "C", "D"] as const).forEach((col, j) => {
      ws.getCell(r, 2 + j).value = { formula: `SUM(${col}${start}:${col}${end})`, result: [t.protein, t.carbs, t.fat][j] };
    });
    const tot = r;
    r++;
    ws.getCell(r, 1).value = "Calories";
    ws.getCell(r, 1).font = F({ bold: true });
    ws.getCell(r, 2).value = { formula: `B${tot}*4`, result: t.kcal.protein };
    ws.getCell(r, 3).value = { formula: `C${tot}*4`, result: t.kcal.carbs };
    ws.getCell(r, 4).value = { formula: `D${tot}*9`, result: t.kcal.fat };
    ws.getCell(r, 5).value = { formula: `SUM(B${r}:D${r})`, result: t.total };
    for (let j = 2; j <= 5; j++) ws.getCell(r, j).numFmt = "#,##0";
    const cal = r;
    r++;
    ws.getCell(r, 1).value = "Percent of calories";
    ws.getCell(r, 1).font = F({ bold: true });
    (["B", "C", "D"] as const).forEach((col, j) => {
      const c = ws.getCell(r, 2 + j);
      c.value = { formula: `IFERROR(${col}${cal}/$E$${cal},0)`, result: t.total ? [t.kcal.protein, t.kcal.carbs, t.kcal.fat][j] / t.total : 0 };
      c.numFmt = "0%";
    });
    for (const rr of [tot, cal, r]) {
      for (let cc = 1; cc <= 5; cc++) {
        ws.getCell(rr, cc).fill = SUB;
        if (cc > 1) ws.getCell(rr, cc).font = F({ bold: true });
      }
    }
    ws.getCell(cal, 5).font = F({ bold: true });
    ws.getCell(tot, 5).value = "kcal total →";
    ws.getCell(tot, 5).font = F({ italic: true, hex: "595C55" });
    (diet.notes[day] ?? "")
      .split(/\n+/)
      .map((n) => n.trim())
      .filter(Boolean)
      .forEach((n, j) => {
        const c = ws.getCell(start + j, 6);
        c.value = n;
        c.font = F();
        c.alignment = WRAP;
      });
    r += 3;
  }
  widths(ws, [44, 13, 12, 15, 12, 70]);
  return mealRows;
}

// ---------------------------------------------------------------- Meal Examples
function mealExamples(wb: ExcelJS.Workbook, diet: NonNullable<ExportData["diet"]>, foods: Food[], mealRows: Map<string, number>) {
  const ws = wb.addWorksheet("Meal Examples");
  title(
    ws,
    "Meal Examples",
    "Portions are formulas: each meal's target (from Diet Plan) x food per gram of macro (from Food Macros). Swap a food name to any food on Food Macros.",
  );
  const last = 4 + foods.length;
  const byId = new Map(foods.map((f) => [f.id, f]));
  const look = (cell: string) =>
    `INDEX('Food Macros'!$E$5:$E$${last},MATCH(${cell},'Food Macros'!$A$5:$A$${last},0))`;
  const unit = (cell: string) => `INDEX('Food Macros'!$C$5:$C$${last},MATCH(${cell},'Food Macros'!$A$5:$A$${last},0))`;

  /** amount + unit + source for one food, as formulas with values. */
  function food(r: number, amountCol: number, target: string, targetValue: number, foodId: string | null, decimals: number) {
    const f = foodId ? byId.get(foodId) : undefined;
    const src = ws.getCell(r, amountCol + 2);
    if (!f) {
      ws.getCell(r, amountCol).value = 0;
      ws.getCell(r, amountCol + 1).value = "g";
      src.value = "—";
      return;
    }
    src.value = f.name;
    const srcAddr = src.address;
    // Same as the formula: target x food per gram of macro, rounded.
    const perGram = f.grams_per_tbsp ? 1 / Number(f.grams_per_tbsp) : 100 / Number(f.grams_per_100g);
    const scale = 10 ** decimals;
    ws.getCell(r, amountCol).value = {
      formula: `ROUND(${target}*${look(srcAddr)},${decimals})`,
      result: Math.round(targetValue * perGram * scale) / scale,
    };
    ws.getCell(r, amountCol + 1).value = { formula: unit(srcAddr), result: f.grams_per_tbsp ? "tbsp" : "g" };
  }

  let r = 4;
  for (const day of ["low", "med", "high"] as DayType[]) {
    const meals = sortMeals(diet.meals.filter((m) => m.day_type === day));
    if (!meals.length) continue;
    const sugary = day === "high" || meals.some((m) => m.sugary_food_id);
    const cols = [
      "Meal", "Protein", "Unit", "Source", "Carbs", "Unit", "Source",
      ...(sugary ? ["Sugary carbs", "Unit", "Source"] : []),
      "Added fat", "Unit", "Source",
    ];
    ws.getCell(r, 1).value = DAY_NAMES[day][1];
    ws.getCell(r, 1).font = F({ bold: true, size: 12, hex: OLIVE });
    r++;
    header(ws, r, cols);
    r++;
    const fc = sugary ? 11 : 8;
    const rowStyle = (row: number) => {
      for (let cc = 1; cc <= cols.length; cc++) {
        ws.getCell(row, cc).border = BOT;
        ws.getCell(row, cc).font = cc > 1 ? F() : F({ bold: true });
      }
    };
    const intras: Meal[] = [];
    for (const m of meals) {
      const dr = mealRows.get(m.id);
      if (!dr) continue;
      if (isIntra(m)) {
        intras.push(m);
        continue;
      }
      ws.getCell(r, 1).value = m.name;
      if (!m.protein_food_id && !m.carb_food_id && !m.sugary_food_id && !m.fat_food_id) {
        ws.getCell(r, 4).value = m.example_foods || "—";
        rowStyle(r);
        r++;
        continue;
      }
      const split = !!m.sugary_food_id;
      food(r, 2, `'Diet Plan'!B${dr}`, Number(m.protein), m.protein_food_id, 0);
      food(r, 5, `'Diet Plan'!C${dr}${split ? "/2" : ""}`, split ? Number(m.carbs) / 2 : Number(m.carbs), m.carb_food_id, 0);
      if (sugary) {
        if (split) food(r, 8, `'Diet Plan'!C${dr}/2`, Number(m.carbs) / 2, m.sugary_food_id, 0);
        else ws.getCell(r, 10).value = "—";
      }
      if (m.fat_food_id && Number(m.added_fat) > 0) {
        food(r, fc, `'Diet Plan'!D${dr}`, Number(m.added_fat), m.fat_food_id, 2);
      } else {
        ws.getCell(r, fc).value = 0;
        ws.getCell(r, fc + 1).value = "g";
        ws.getCell(r, fc + 2).value = "No added fat";
      }
      rowStyle(r);
      r++;
    }
    for (const m of intras) {
      const dr = mealRows.get(m.id)!;
      ws.getCell(r, 1).value = m.name;
      ws.getCell(r, 2).value = { formula: `'Diet Plan'!B${dr}`, result: Number(m.protein) };
      ws.getCell(r, 3).value = "g";
      ws.getCell(r, 4).value = "EAAs";
      ws.getCell(r, 5).value = { formula: `'Diet Plan'!C${dr}`, result: Number(m.carbs) };
      ws.getCell(r, 6).value = "g";
      ws.getCell(r, 7).value = "Carb drink";
      rowStyle(r);
      r++;
    }
    r += 2;
  }
  widths(ws, [20, 9, 6, 26, 9, 6, 22, 11, 6, 16, 10, 6, 16]);
}

// ---------------------------------------------------------------- Food List
function foodList(wb: ExcelJS.Workbook, items: ExportData["foodList"]) {
  const ws = wb.addWorksheet("Food List");
  title(ws, "Approved foods", "Any zero-calorie drink or condiment is fine as much as you want.");
  const categories = [...new Set(items.map((i) => i.list_category))];
  let col = 1;
  for (const cat of categories) {
    const head = ws.getCell(4, col);
    head.value = cat;
    head.font = F({ bold: true, hex: "FFFFFF" });
    head.fill = HDR;
    let r = 5;
    const inCat = items.filter((i) => i.list_category === cat);
    for (const group of [...new Set(inCat.map((i) => i.food_group))]) {
      const g = ws.getCell(r, col);
      g.value = GROUP_LABEL[group] ?? group.toUpperCase();
      g.font = F({ bold: true, size: 9, hex: OLIVE });
      g.fill = SUB;
      r++;
      for (const it of inCat.filter((i) => i.food_group === group)) {
        const c = ws.getCell(r, col);
        c.value = it.name;
        c.font = F();
        c.alignment = WRAP;
        r++;
      }
      r++;
    }
    ws.getColumn(col).width = 34;
    ws.getColumn(col + 1).width = 3;
    col += 2;
  }
}

// ---------------------------------------------------------------- Food Macros
function foodMacros(wb: ExcelJS.Workbook, foods: Food[]) {
  const ws = wb.addWorksheet("Food Macros");
  title(
    ws,
    "Food macro lookup",
    "Grams of the target macro per 100 g of food (per tbsp for nut butter). Meal Examples sizes portions from these. Inputs in blue.",
  );
  header(ws, 4, ["Food", "Covers", "Unit", "Macro per 100 g (or per tbsp)", "Food per 1 g of macro"]);
  foods.forEach((f, i) => {
    const r = 5 + i;
    const tbsp = f.grams_per_tbsp != null;
    const per = Number(tbsp ? f.grams_per_tbsp : f.grams_per_100g);
    ws.getCell(r, 1).value = f.name;
    ws.getCell(r, 2).value = MACRO_LABEL[f.macro];
    ws.getCell(r, 3).value = tbsp ? "tbsp" : "g";
    const d = ws.getCell(r, 4);
    d.value = per;
    d.font = F({ hex: BLUE });
    d.numFmt = "0.0";
    const e = ws.getCell(r, 5);
    e.value = { formula: `IF(C${r}="tbsp",1/D${r},100/D${r})`, result: tbsp ? 1 / per : 100 / per };
    e.numFmt = "0.000";
    for (const cc of [1, 2, 3, 5]) ws.getCell(r, cc).font = F();
    for (let cc = 1; cc <= 5; cc++) ws.getCell(r, cc).border = BOT;
  });
  widths(ws, [28, 14, 7, 26, 20]);
}

// ---------------------------------------------------------------- Program
function fillProgram(ws: ExcelJS.Worksheet, d: ExportData) {
  const p = d.program;
  const BLOCK = 12;
  const FIRST = 7;
  const LAST_COL = 41; // AO: week 10's notes
  const templateDays = 4;
  const days = p?.days ?? [];
  const blocks = Math.max(templateDays, days.length);

  // Clear the sample, keeping the formatting.
  for (const a of ["A1", "A2", "A3"]) ws.getCell(a).value = null;
  for (let r = FIRST; r < FIRST + BLOCK * templateDays; r++)
    for (let c = 1; c <= LAST_COL; c++) ws.getCell(r, c).value = null;

  // A fifth day (and more) copies the Day A block 12 rows further down.
  const merges = (((ws.model as unknown as { merges?: string[] }).merges) ?? []).slice();
  for (let b = templateDays; b < blocks; b++) {
    const off = BLOCK * b;
    for (let r = FIRST; r < FIRST + BLOCK; r++) {
      const src = ws.getRow(r);
      const dst = ws.getRow(r + off);
      if (src.height) dst.height = src.height;
      for (let c = 1; c <= LAST_COL; c++) dst.getCell(c).style = JSON.parse(JSON.stringify(src.getCell(c).style ?? {}));
    }
    for (const m of merges) {
      const [a, z] = m.split(":");
      const ra = Number(a.replace(/\D/g, ""));
      const rz = Number(z.replace(/\D/g, ""));
      if (ra >= FIRST && rz < FIRST + BLOCK) {
        ws.mergeCells(`${a.replace(/\d+/, String(ra + off))}:${z.replace(/\d+/, String(rz + off))}`);
      }
    }
  }
  if (!p) {
    ws.getCell("A1").value = `Program: ${d.client.name}`;
    ws.getCell("A2").value = "No program yet.";
    return;
  }

  ws.getCell("A1").value = `Program: ${d.client.name} · ${p.name}`;
  ws.getCell("A2").value = `INJURIES: \n${dashes(p.injuries) ?? "- None"}`;
  ws.getCell("A3").value = `GOALS/NOTES: \n${dashes(p.goals_notes) ?? ""}`;
  for (let w = p.weeks + 1; w <= 10; w++) ws.getCell(5, 3 + 4 * (w - 1)).value = null;

  days.forEach((day, i) => {
    const hr = FIRST + BLOCK * i;
    ws.getCell(hr, 1).value = day.label;
    for (let w = 1; w <= p.weeks; w++) {
      const dateCol = 2 + 4 * (w - 1);
      // The day's date that week: when it was done, or else the week's start.
      const done = day.exercises
        .flatMap((e) => e.entries.filter((x) => x.week === w && x.done_on).map((x) => x.done_on!))
        .sort()[0];
      const planned = weekDate(p.live_from, w);
      const date = done ?? (planned ? planned.toISOString().slice(0, 10) : null);
      if (date) ws.getCell(hr, dateCol).value = excelDate(date);
    }
    const shown = day.exercises.slice(0, 10);
    shown.forEach((ex, j) => {
      const r = hr + 1 + j;
      ws.getCell(r, 1).value = ex.name;
      for (const e of ex.entries) {
        if (e.week < 1 || e.week > p.weeks) continue;
        const dateCol = 2 + 4 * (e.week - 1);
        ws.getCell(r, dateCol + 1).value = e.sets_reps;
        ws.getCell(r, dateCol + 2).value = e.performance;
        ws.getCell(r, dateCol + 3).value = e.notes;
      }
    });
    if (day.exercises.length > 10) {
      ws.getCell(hr + 11, 1).value = `+${day.exercises.length - 10} more in the app`;
    }
  });
}

// ---------------------------------------------------------------- Check-ins
function checkIns(wb: ExcelJS.Workbook, d: ExportData) {
  const ws = wb.addWorksheet("Check-ins");
  title(ws, `Check-in history · ${d.client.name}`, "One row per weekly check-in. Change is a formula; everything else is what the client sent.");
  ws.getCell("A4").value = "Initial goals (from intake):";
  ws.getCell("A4").font = F({ bold: true });
  ws.getCell("C4").value = d.client.initialGoals;
  ws.getCell("C4").font = F();
  const cols = ["Week", "Date sent", "Current weight", "Previous week's weight", "Change (lb)", "Current goals", "Changes to goals", "Strength and energy", "Current supplements", "Deviations", "Additional info", "Photos", "Coach reply"];
  header(ws, 6, cols);
  const list = [...d.checkIns].sort((a, b) => a.week - b.week);
  list.forEach((c, i) => {
    const r = 7 + i;
    const cur = c.current_weight != null ? Number(c.current_weight) : null;
    const prev = c.previous_weight != null ? Number(c.previous_weight) : null;
    const vals: ExcelJS.CellValue[] = [
      c.week, excelDate(easternYmd(c.sent_at)), cur, prev, null,
      c.current_goals, c.goal_changes, c.strength_energy, c.supplements,
      c.has_deviations ? c.deviations || "Yes" : "None", c.additional_info, c.photos, c.coach_reply,
    ];
    vals.forEach((v, j) => {
      const cell = ws.getCell(r, j + 1);
      cell.value = v;
      cell.font = F();
      cell.alignment = WRAP;
      cell.border = BOT;
    });
    ws.getCell(r, 2).numFmt = "mmm d, yyyy";
    ws.getCell(r, 3).numFmt = "0.0";
    ws.getCell(r, 4).numFmt = "0.0";
    // Blank when there's no weight to compare (the first check-in), so totals stay right.
    ws.getCell(r, 5).value =
      cur != null && prev != null
        ? { formula: `IF(OR(C${r}="",D${r}=""),"",C${r}-D${r})`, result: Math.round((cur - prev) * 10) / 10 }
        : { formula: `IF(OR(C${r}="",D${r}=""),"",C${r}-D${r})`, result: "" };
    ws.getCell(r, 5).numFmt = "+0.0;-0.0;0.0";
  });
  if (list.length) {
    const first = 7;
    const lastRow = 6 + list.length;
    const r = lastRow + 1;
    const changes = list
      .filter((c) => c.current_weight != null && c.previous_weight != null)
      .map((c) => Number(c.current_weight) - Number(c.previous_weight));
    const sum = changes.reduce((s, x) => s + x, 0);
    ws.getCell(r, 1).value = "Total";
    ws.getCell(r, 5).value = { formula: `SUM(E${first}:E${lastRow})`, result: sum };
    ws.getCell(r, 5).numFmt = "+0.0;-0.0;0.0";
    ws.getCell(r + 1, 1).value = "Avg / week";
    ws.getCell(r + 1, 5).value = {
      formula: `IFERROR(AVERAGE(E${first}:E${lastRow}),"")`,
      result: changes.length ? sum / changes.length : "",
    };
    ws.getCell(r + 1, 5).numFmt = "+0.00;-0.00;0.00";
    for (const rr of [r, r + 1]) {
      ws.getCell(rr, 1).font = F({ bold: true });
      for (let cc = 1; cc <= 13; cc++) ws.getCell(rr, cc).fill = SUB;
      ws.getCell(rr, 5).font = F({ bold: true });
    }
  } else {
    ws.getCell(7, 1).value = "No check-ins yet.";
    ws.getCell(7, 1).font = F({ italic: true, hex: "595C55" });
  }
  widths(ws, [7, 13, 10, 11, 9, 26, 18, 30, 26, 22, 28, 8, 34]);
  ws.views = [{ state: "frozen", xSplit: 2, ySplit: 6, topLeftCell: "C7", showGridLines: false }];
}

// ---------------------------------------------------------------- Workbook
const CODE_TABS = ["Diet Plan", "Meal Examples", "Food List", "Check-ins", "Food Macros"];
const DIET_TABS = ["Start Here", "Diet Plan", "Meal Examples", "Food List", "Food Macros"];

export async function buildExport(d: ExportData, template: Buffer): Promise<Buffer> {
  const wb = await loadTemplate(template);
  wb.creator = "Oak Fitness";
  wb.created = new Date();
  wb.modified = new Date();
  // Excel recalculates every formula when the file opens.
  wb.calcProperties = { ...wb.calcProperties, fullCalcOnLoad: true };

  for (const name of CODE_TABS) {
    const ws = wb.getWorksheet(name);
    if (ws) wb.removeWorksheet(ws.id);
  }
  const overview = wb.getWorksheet("Overview");
  const program = wb.getWorksheet("Program");
  if (!overview || !program) throw new Error("Template is missing its Overview or Program tab");
  fillOverview(overview, d);
  fillProgram(program, d);

  const withDiet = d.client.dietEnabled && !!d.diet;
  if (withDiet && d.diet) {
    const rows = dietPlan(wb, d.diet, d.client.name);
    mealExamples(wb, d.diet, d.foods, rows);
    foodList(wb, d.foodList);
    foodMacros(wb, d.foods);
  }
  checkIns(wb, d);

  // Programming-only clients (or no diet plan yet): no diet tabs.
  if (!withDiet) {
    for (const name of DIET_TABS) {
      const ws = wb.getWorksheet(name);
      if (ws) wb.removeWorksheet(ws.id);
    }
  }

  const order = ["Overview", "Start Here", "Diet Plan", "Meal Examples", "Food List", "Program", "Check-ins", "Food Macros"];
  wb.worksheets.forEach((ws) => {
    // Tab order. ExcelJS sorts tabs by orderNo but leaves it out of its types.
    (ws as unknown as { orderNo: number }).orderNo = order.indexOf(ws.name);
    ws.properties.tabColor = { argb: `FF${OLIVE}` };
  });
  wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: 0, visibility: "visible" }];

  return finalizeXlsx(Buffer.from(await wb.xlsx.writeBuffer()));
}

/** e.g. "JordanM_Offseason-Block-1_2026-11-28.xlsx" */
export function exportFileName(d: ExportData) {
  const who = d.client.name.replace(/[^A-Za-z0-9]/g, "");
  const plan = (d.client.dietEnabled && d.diet?.name) || d.program?.name || "Plan";
  const slug = plan.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${who || "Client"}_${slug}_${d.today}.xlsx`;
}
