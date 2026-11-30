import copy, datetime as dt
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter as L
from openpyxl.drawing.image import Image as XLImage
from openpyxl.drawing.spreadsheet_drawing import OneCellAnchor, AnchorMarker
from openpyxl.drawing.xdr import XDRPositiveSize2D
from openpyxl.utils.units import pixels_to_EMU

OLIVE, INK, TINT = "56582B", "1C1C1C", "EEF0E2"
F = lambda **k: Font(name="Arial", **k)
HDR = PatternFill("solid", fgColor=OLIVE)
SUB = PatternFill("solid", fgColor=TINT)
INFILL = PatternFill("solid", fgColor="FFF2CC")
thin = Side(style="thin", color="D5D7CB")
BOT = Border(bottom=thin)
BLUE = "0000FF"; GREEN = "008000"
WRAP = Alignment(wrap_text=True, vertical="top")

tmpl_prog = load_workbook("/home/claude/in/prog.xlsx")
wb = Workbook(); wb.remove(wb.active)

def clone(src, name):
    ws = wb.create_sheet(name)
    for row in src.iter_rows():
        for c in row:
            if c.__class__.__name__ == "MergedCell":
                continue
            n = ws.cell(row=c.row, column=c.column, value=c.value)
            if c.has_style:
                n.font = copy.copy(c.font); n.fill = copy.copy(c.fill); n.border = copy.copy(c.border)
                n.alignment = copy.copy(c.alignment); n.number_format = c.number_format
    for k, d in src.column_dimensions.items():
        ws.column_dimensions[k].width = d.width
    for k, d in src.row_dimensions.items():
        if d.height: ws.row_dimensions[k].height = d.height
    for m in src.merged_cells.ranges:
        ws.merge_cells(str(m))
    ws.sheet_view.showGridLines = src.sheet_view.showGridLines
    return ws

def add_logo(ws, col0, row0, w_px, h_px):
    img = XLImage("/home/claude/img/prog/image1.png")
    img.width, img.height = w_px, h_px
    img.anchor = OneCellAnchor(_from=AnchorMarker(col=col0, colOff=0, row=row0, rowOff=0),
                               ext=XDRPositiveSize2D(pixels_to_EMU(w_px), pixels_to_EMU(h_px)))
    ws.add_image(img)

def title(ws, text, sub, logo=True):
    ws["A1"] = text; ws["A1"].font = F(bold=True, size=16, color=OLIVE)
    ws["A2"] = sub; ws["A2"].font = F(size=10, color="595C55")
    ws.sheet_view.showGridLines = False

def header(ws, r, cols, c0=1):
    for i, v in enumerate(cols):
        c = ws.cell(r, c0 + i, v); c.font = F(bold=True, color="FFFFFF"); c.fill = HDR
        c.alignment = Alignment(vertical="center", wrap_text=True)

# ================= Overview (cloned from Programming Template) =================
ov = clone(tmpl_prog["Overview (date)"], "Overview")
add_logo(ov, 7, 1, 339, 132)
def fill_after(ws, label, text, nth=1):
    hits = [c for row in ws.iter_rows() for c in row if isinstance(c.value, str) and c.value.strip().lower().startswith(label.lower())]
    c = hits[nth - 1]
    r, col = c.row + 1, c.column if c.column > 3 else 4
    tgt = ws.cell(r, col)
    tgt.value = text
    return tgt
d1 = [c for row in ov.iter_rows() for c in row if c.value == "Date:"]
ov.cell(d1[0].row + 1, 1).value = "Nov 24, 2026"
ov.cell(d1[1].row + 1, 1).value = "Oct 27, 2026"
fill_after(ov, "Primary Client Goal", "- Lean gain to about 185 lb by March while staying lean (waist at 32 in)")
fill_after(ov, "Injuries / Conditions", "- Left knee irritation with deep knee flexion under load. No lunges or split squats for now")
fill_after(ov, "Program Thoughts", "- 4-day upper/lower, double progression. Hack squat in place of split squats until the knee settles")
fill_after(ov, "Summary:", "- Strong base, good adherence. Push lower-body volume, reassess the knee at week 6", 1)
fill_after(ov, "Body Composition", "- 176 lb, est. 12% body fat. Waist 31.5 in")
fill_after(ov, "Summary:", "- Good overall. Ankle dorsiflexion limited on the left, hinge pattern solid", 2)
for lab, txt in [("Shoulder Flexion", "- Full both sides"), ("Scratch Test", "- Fingers touch on right, 2 in gap on left"),
                 ("Squat:", "- Heels lift slightly at depth"), ("Ankle Mobility", "- Left limited (knee 2 in short of wall)"),
                 ("Hinge", "- Clean, neutral spine"), ("90/90", "- Tight right hip"),
                 ("Forward/Reverse Lunge", "- Left knee discomfort at bottom"), ("Bear Plank", "- 60 s, stable"),
                 ("Windmill", "- Good both sides"), ("Side Plank", "- 50 s each side"), ("VO2 Sub Max", "- Est. 44 ml/kg/min")]:
    fill_after(ov, lab, txt)
for lab, txt in [("Squat:", "- 245 x 5"), ("Deadlift", "- 315 x 5"), ("Bench", "- 205 x 5"), ("OH Press", "- 135 x 5"), ("Pull (up/down)", "- BW +25 x 5")]:
    hits = [c for row in ov.iter_rows() for c in row if isinstance(c.value, str) and c.value.strip().startswith(lab)]
    fill_after(ov, lab, txt, len(hits))

# ================= Start Here =================
sh = wb.create_sheet("Start Here")
title(sh, "How to use your plan", "Oak Fitness · read this first")
rows = [
    ("Regular meals", "Whole-food meals, eaten in number order and spaced about 2.5 to 3 hours apart."),
    ("Training meals", "Training days add a pre-workout meal (1 to 1.5 hours before you train), an intra-workout shake (sip it during the session) and a post-workout meal (within an hour of finishing). Slot them around whenever you train; the regular meals keep their order."),
    ("Which tabs you need", "Diet Plan has your targets for each day type. Meal Examples shows food amounts that hit each meal's targets. Food List shows what to use freely, sparingly or avoid. Program has your training, week by week."),
    ("Fat targets", "Only ADDED fat (oils, nut butters, avocado, nuts) counts toward the fat target."),
]
for i, (k, v) in enumerate(rows):
    r = 4 + i
    sh.cell(r, 1, k).font = F(bold=True); c = sh.cell(r, 2, v); c.font = F(); c.alignment = WRAP
    sh.row_dimensions[r].height = 48 if len(v) > 120 else 30
for blk, (r0, name, sched) in enumerate([
    (10, "Example: training at 6:00 am", [("6:00 am", "Intra-workout shake (fasted training)"), ("8:00 am", "Post-workout meal"), ("11:00 am", "Pre-workout meal slot used as a regular meal"), ("2:00 pm", "Meal 1"), ("5:00 pm", "Meal 2"), ("8:00 pm", "Meal 3")]),
    (19, "Example: training at 7:30 pm", [("8:00 am", "Meal 1"), ("11:00 am", "Meal 2"), ("2:30 pm", "Meal 3"), ("6:00 pm", "Pre-workout meal"), ("7:30 pm", "Intra-workout shake"), ("9:00 pm", "Post-workout meal")])]):
    sh.cell(r0, 1, name).font = F(bold=True, size=12, color=OLIVE)
    header(sh, r0 + 1, ["Time", "Meal"])
    for j, (t, m) in enumerate(sched):
        sh.cell(r0 + 2 + j, 1, t).font = F(); sh.cell(r0 + 2 + j, 2, m).font = F()
        for c in (1, 2): sh.cell(r0 + 2 + j, c).border = BOT
sh.column_dimensions["A"].width = 24; sh.column_dimensions["B"].width = 90

# ================= Food Macros (lookup used by Meal Examples) =================
fm = wb.create_sheet("Food Macros")
title(fm, "Food macro lookup", "Grams of the target macro per 100 g of food (per tbsp for nut butter). Meal Examples sizes portions from these. Inputs in blue.")
header(fm, 4, ["Food", "Covers", "Unit", "Macro per 100 g (or per tbsp)", "Food per 1 g of macro"])
foods = [
    ("Chicken breast (cooked)", "Protein", "g", 43 / 140 * 100), ("95/5 ground beef (cooked)", "Protein", "g", 26), ("Shrimp (cooked)", "Protein", "g", 100 / 4.785),
    ("Tuna (cooked)", "Protein", "g", 30), ("Pink salmon (cooked)", "Protein", "g", 32 / 124 * 100),
    ("White rice (cooked)", "Carbs", "g", 28), ("Brown rice (cooked)", "Carbs", "g", 23), ("Red potatoes", "Carbs", "g", 20), ("Sweet potatoes", "Carbs", "g", 23),
    ("Oats (dry)", "Carbs", "g", 66), ("Grits (cooked)", "Carbs", "g", 13), ("Bananas", "Sugary carbs", "g", 23), ("Grapes", "Sugary carbs", "g", 17), ("Orange juice", "Sugary carbs", "g", 10),
    ("Natural PB", "Fat", "tbsp", 8), ("Avocado", "Fat", "g", 15), ("Almonds", "Fat", "g", 49),
]
for i, (n, cov, u, per) in enumerate(foods):
    r = 5 + i
    fm.cell(r, 1, n); fm.cell(r, 2, cov); fm.cell(r, 3, u)
    c = fm.cell(r, 4, round(per, 2)); c.font = F(color=BLUE); c.number_format = "0.0"
    fm.cell(r, 5, f"=IF(C{r}=\"tbsp\",1/D{r},100/D{r})").number_format = "0.000"
    for cc in (1, 2, 3, 5): fm.cell(r, cc).font = F()
    for cc in range(1, 6): fm.cell(r, cc).border = BOT
FM_LAST = 4 + len(foods)
for col, w in zip("ABCDE", (28, 14, 7, 26, 20)): fm.column_dimensions[col].width = w

# ================= Diet Plan =================
dp = wb.create_sheet("Diet Plan", 2)
title(dp, "Diet Plan · Offseason Block 1", "Edit blue cells. Totals, calories and percentages are formulas.")
dp["A4"] = "Enter client data"; dp["A4"].font = F(bold=True, color=OLIVE)
for r, (k, v, fmt) in enumerate([("Athlete name", "Jordan M.", "@"), ("Body weight (lb)", 181.6, "0.0"), ("Est. body fat", 0.12, "0%")], start=5):
    dp.cell(r, 1, k).font = F(bold=True); c = dp.cell(r, 2, v); c.font = F(color=BLUE); c.fill = INFILL; c.number_format = fmt
dp.cell(8, 1, "Lean body mass (lb)").font = F(bold=True); dp.cell(8, 2, "=B6*(1-B7)").number_format = "0.0"; dp.cell(8, 2).font = F()

days = {
    "low": ("LOW DAY (off days)", [], [("Meal 1", 55, 75, 14), ("Meal 2", 55, 75, 14), ("Meal 3", 55, 75, 14), ("Meal 4", 55, 75, 14), ("Meal 5", 55, 75, 14)],
            ["Cardio: 20 min LISS, fasted or post-workout, 4x per week", "Steps: 40,000 per week minimum, on top of cardio", "Only ADDED fat counts toward the fat total"]),
    "med": ("MED DAY (training days other than the high day)", [("Pre-workout meal", 55, 100, 0), ("Intra-workout shake", 10, 25, 0), ("Post-workout meal", 55, 100, 0)],
            [("Meal 1", 55, 75, 10), ("Meal 2", 55, 75, 10), ("Meal 3", 55, 75, 10)], ["Intra-workout shake: 1 serving EAAs + carb drink"]),
    "high": ("HIGH DAY (one training day per week, a leg day)", [("Pre-workout meal", 40, 165, 0), ("Intra-workout shake", 10, 25, 0), ("Post-workout meal", 40, 165, 0)],
             [("Meal 1", 40, 135, 0), ("Meal 2", 40, 135, 0), ("Meal 3", 40, 135, 0)],
             ["Up to 50% of each meal's carbs can come from sugary sources (under 3 g fat per serving), e.g. fruit, juice, bagels, cereal", "The last meal of the day can be a cheat meal"]),
}
meal_rows = {}
r = 10
for key in ("low", "med", "high"):
    name, tr, reg, notes = days[key]
    header(dp, r, [name, "Protein (g)", "Carbs (g)", "Fat, added (g)", "", "Notes"])
    dp.cell(r, 5).fill = PatternFill(fill_type=None)
    start = r + 1; r += 1; meal_rows[key] = {}
    for sect, items in (("Training meals", tr), ("Regular meals", reg)):
        if not items: continue
        c = dp.cell(r, 1, sect); c.font = F(bold=True, italic=True, color=OLIVE); r += 1
        for (m, p, cb, f) in items:
            dp.cell(r, 1, m).font = F()
            for j, v in enumerate((p, cb, f)):
                cc = dp.cell(r, 2 + j, v); cc.font = F(color=BLUE)
            for cc in range(1, 5): dp.cell(r, cc).border = BOT
            meal_rows[key][m] = r; r += 1
    end = r - 1
    dp.cell(r, 1, "Total grams").font = F(bold=True)
    for j, col in enumerate("BCD"):
        dp.cell(r, 2 + j, f"=SUM({col}{start}:{col}{end})")
    tot = r; r += 1
    dp.cell(r, 1, "Calories").font = F(bold=True)
    dp.cell(r, 2, f"=B{tot}*4"); dp.cell(r, 3, f"=C{tot}*4"); dp.cell(r, 4, f"=D{tot}*9"); dp.cell(r, 5, f"=SUM(B{r}:D{r})")
    for j in range(2, 6): dp.cell(r, j).number_format = "#,##0"
    cal = r; r += 1
    dp.cell(r, 1, "Percent of calories").font = F(bold=True)
    for j, col in enumerate("BCD"):
        dp.cell(r, 2 + j, f"=IFERROR({col}{cal}/$E${cal},0)").number_format = "0%"
    for rr in (tot, cal, r):
        for cc in range(1, 6):
            dp.cell(rr, cc).fill = SUB
            if cc > 1: dp.cell(rr, cc).font = F(bold=True)
    dp.cell(cal, 5).font = F(bold=True); dp.cell(tot, 5, "kcal total →").font = F(italic=True, color="595C55")
    for i, n in enumerate(notes):
        c = dp.cell(start + i, 6, n); c.font = F(); c.alignment = WRAP
    r += 3
for col, w in zip("ABCDEF", (44, 13, 12, 15, 12, 70)): dp.column_dimensions[col].width = w

# ================= Meal Examples =================
me = wb.create_sheet("Meal Examples", 3)
title(me, "Meal Examples", "Portions are formulas: each meal's target (from Diet Plan) x food per gram of macro (from Food Macros). Swap a food name to any food on Food Macros.")
def look(food_cell):
    return f"INDEX('Food Macros'!$E$5:$E${FM_LAST},MATCH({food_cell},'Food Macros'!$A$5:$A${FM_LAST},0))"
def unit(food_cell):
    return f"=INDEX('Food Macros'!$C$5:$C${FM_LAST},MATCH({food_cell},'Food Macros'!$A$5:$A${FM_LAST},0))"
ex = {
    "low": [("Meal 1", "Chicken breast (cooked)", "Oats (dry)", None, "Natural PB"), ("Meal 2", "95/5 ground beef (cooked)", "White rice (cooked)", None, "Avocado"),
            ("Meal 3", "95/5 ground beef (cooked)", "Red potatoes", None, "Almonds"), ("Meal 4", "Chicken breast (cooked)", "White rice (cooked)", None, "Avocado"),
            ("Meal 5", "95/5 ground beef (cooked)", "Oats (dry)", None, "Natural PB")],
    "med": [("Pre-workout meal", "Chicken breast (cooked)", "White rice (cooked)", None, None), ("Post-workout meal", "95/5 ground beef (cooked)", "White rice (cooked)", None, None),
            ("Meal 1", "Chicken breast (cooked)", "Red potatoes", None, "Avocado"), ("Meal 2", "Chicken breast (cooked)", "Sweet potatoes", None, "Almonds"),
            ("Meal 3", "Tuna (cooked)", "Oats (dry)", None, "Natural PB")],
    "high": [("Pre-workout meal", "Tuna (cooked)", "White rice (cooked)", "Bananas", None), ("Post-workout meal", "Chicken breast (cooked)", "White rice (cooked)", "Orange juice", None),
             ("Meal 1", "Chicken breast (cooked)", "Grits (cooked)", "Bananas", None), ("Meal 2", "Shrimp (cooked)", "Red potatoes", "Grapes", None),
             ("Meal 3", "Chicken breast (cooked)", "Red potatoes", "Orange juice", None)],
}
r = 4
for key, lab in (("low", "LOW DAY"), ("med", "MED DAY"), ("high", "HIGH DAY")):
    sugary = key == "high"
    cols = ["Meal", "Protein", "Unit", "Source", "Carbs", "Unit", "Source"] + (["Sugary carbs", "Unit", "Source"] if sugary else []) + ["Added fat", "Unit", "Source"]
    me.cell(r, 1, lab).font = F(bold=True, size=12, color=OLIVE); r += 1
    header(me, r, cols); r += 1
    for (m, pf, cf, sf, ff) in ex[key]:
        dr = meal_rows[key][m]
        me.cell(r, 1, m).font = F(bold=True)
        me.cell(r, 4, pf); me.cell(r, 2, f"=ROUND('Diet Plan'!B{dr}*{look(f'D{r}')},0)"); me.cell(r, 3, unit(f"D{r}"))
        carb_share = "/2" if sugary else ""
        me.cell(r, 7, cf); me.cell(r, 5, f"=ROUND('Diet Plan'!C{dr}{carb_share}*{look(f'G{r}')},0)"); me.cell(r, 6, unit(f"G{r}"))
        fc = 11 if sugary else 8
        if sugary:
            me.cell(r, 10, sf); me.cell(r, 8, f"=ROUND('Diet Plan'!C{dr}/2*{look(f'J{r}')},0)"); me.cell(r, 9, unit(f"J{r}"))
        if ff:
            me.cell(r, fc + 2, ff); me.cell(r, fc, f"=ROUND('Diet Plan'!D{dr}*{look(L(fc + 2) + str(r))},2)"); me.cell(r, fc + 1, unit(L(fc + 2) + str(r)))
        else:
            me.cell(r, fc, 0); me.cell(r, fc + 1, "g"); me.cell(r, fc + 2, "No added fat")
        for cc in range(1, len(cols) + 1):
            me.cell(r, cc).border = BOT
            if cc > 1: me.cell(r, cc).font = F()
        r += 1
    intra = meal_rows[key].get("Intra-workout shake")
    if intra:
        me.cell(r, 1, "Intra-workout shake").font = F(bold=True)
        me.cell(r, 2, f"='Diet Plan'!B{intra}"); me.cell(r, 3, "g"); me.cell(r, 4, "EAAs")
        me.cell(r, 5, f"='Diet Plan'!C{intra}"); me.cell(r, 6, "g"); me.cell(r, 7, "Carb drink")
        for cc in range(1, len(cols) + 1):
            me.cell(r, cc).border = BOT
            if cc > 1: me.cell(r, cc).font = F()
        r += 1
    r += 2
for i, w in enumerate((20, 9, 6, 26, 9, 6, 22, 11, 6, 16, 10, 6, 16), start=1): me.column_dimensions[L(i)].width = w

# ================= Food List =================
fl = wb.create_sheet("Food List", 4)
title(fl, "Approved foods", "Any zero-calorie drink or condiment is fine as much as you want.")
groups = [
    ("Protein", [("Use freely", ["Chicken breast", "Chicken tenderloin", "Ground chicken", "Turkey breast", "96/4 lean ground beef", "98/2 ground beef", "99/1 ground turkey", "Egg whites (6 whites per 1 whole egg)", "Tilapia, halibut, cod", "Other white fish and shellfish"]),
                 ("Use sparingly", ["93/7 ground beef or turkey", "Salmon", "Lean bison (90/10 is not lean enough)", "Whey and other protein powders", "Flank steak", "Round steak"])]),
    ("Carbs", [("Use freely", ["White or brown rice", "Cream of rice / wheat", "Potatoes (all kinds)", "Yams / sweet potatoes", "Oats", "Grits"]),
               ("Use sparingly", ["Ezekiel bread or cereal", "Whole wheat bread", "Pasta", "Corn meal", "Bagels", "English muffins"]),
               ("High day sugary sources", ["Fruit and fruit juice", "Bread", "Fat-free candy", "Jelly / jam"])]),
    ("Vegetables", [("Use freely", ["Broccoli", "Cauliflower", "Asparagus", "Cucumbers", "Pickles", "Lettuce and spinach", "Zucchini", "Onions", "Peppers", "Mushrooms", "Celery"]),
                    ("Use sparingly", ["Green beans", "Peas", "Corn", "Carrots"])]),
    ("Added fats", [("Use freely", ["Avocado / guacamole", "Almonds, cashews, walnuts, macadamias", "Natural peanut or almond butter (max 3 meals a day)", "Olive, sesame or macadamia oil", "Fish oil / omega-3", "MCT or coconut oil"]),
                    ("Avoid", ["Butter", "Margarine", "Lard", "Vegetable oil"])]),
    ("Drinks and condiments", [("Use freely", ["Black coffee, tea", "Diet soda, zero-calorie energy drinks", "Flavored zero-calorie water", "Mustard, sugar-free ketchup", "Salt and salt-based spices", "Cajun and similar seasonings"])]),
]
col = 1
for gname, subs in groups:
    fl.cell(4, col, gname).font = F(bold=True, color="FFFFFF"); fl.cell(4, col).fill = HDR
    r = 5
    for sname, items in subs:
        c = fl.cell(r, col, sname.upper()); c.font = F(bold=True, size=9, color=OLIVE); c.fill = SUB; r += 1
        for it in items:
            c = fl.cell(r, col, it); c.font = F(); c.alignment = WRAP; r += 1
        r += 1
    fl.column_dimensions[L(col)].width = 34; col += 2
    fl.column_dimensions[L(col - 1)].width = 3

# ================= Program (cloned from Programming Template) =================
pg = clone(tmpl_prog["Program "], "Program")
src = tmpl_prog["Program "]
# extend: Day C (rows 31-42) and Day D (rows 43-54) copying Day A block (rows 7-18)
for off in (24, 36):
    for rr in range(7, 19):
        for cc in range(1, 42):
            s = src.cell(rr, cc)
            if s.__class__.__name__ == "MergedCell" or not s.has_style: continue
            n = pg.cell(rr + off, cc)
            n.font = copy.copy(s.font); n.fill = copy.copy(s.fill); n.border = copy.copy(s.border); n.alignment = copy.copy(s.alignment)
    for m in list(src.merged_cells.ranges):
        if m.min_row >= 7 and m.max_row <= 18:
            pg.merge_cells(start_row=m.min_row + off, start_column=m.min_col, end_row=m.max_row + off, end_column=m.max_col)
pg["A1"] = "Program: Jordan M. · Offseason Block 1"
pg["A2"] = "INJURIES: \n- Left knee irritation. No deep lunges or split squats for now"
pg["A3"] = "GOALS/NOTES: \n- Add size to legs and back\n- Double progression: add load when every set hits the top of the range"
prog = [
    (7, "Day A · Lower", ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"], [
        ("Back squat", "4 x 6", ["225: 6,6,6,6", "230: 6,6,6,6", "235: 6,6,6,5"], "Top set RPE 8"),
        ("Romanian deadlift", "3 x 8", ["195: 8,8,8", "200: 8,8,8", "205: 8,8,8"], ""),
        ("Leg press", "3 x 12", ["340: 12,12,12", "350: 12,12,12", "360: 12,12,11"], ""),
        ("Seated leg curl", "3 x 12", ["100: 12,12,12", "105: 12,12,11", "110: 12,12,12"], ""),
        ("Standing calf raise", "4 x 12", ["170: 12,12,12,12", "175: 12,12,12,11", "180: 12,12,12,10"], "2 s stretch at bottom")]),
    (19, "Day B · Upper", ["2026-11-03", "2026-11-10", "2026-11-17", "2026-11-24"], [
        ("Bench press", "4 x 6", ["185: 6,6,6,6", "190: 6,6,6,6", "195: 6,6,6,6"], "+5 lb if all reps clean"),
        ("Chest-supported row", "4 x 8", ["60s: 8,8,8,8", "60s: 8,8,8,8", "65s: 8,8,8,8"], ""),
        ("Seated DB press", "3 x 10", ["45s: 10,10,10", "50s: 10,9,9", "50s: 10,10,9"], ""),
        ("Lat pulldown", "3 x 10", ["150: 10,10,10", "155: 10,10,10", "160: 10,10,10"], ""),
        ("Curl + rope pushdown", "3 x 12", ["25s / 55: 12", "30s / 55: 12", "30s / 60: 12"], "Superset")]),
    (31, "Day C · Lower", ["2026-11-05", "2026-11-12", "2026-11-19", "2026-11-26"], [
        ("Trap bar deadlift", "4 x 5", ["275: 5,5,5,5", "285: 5,5,5,5", "295: 5,5,5,5"], ""),
        ("Hack squat", "3 x 10", ["210: 10,10,10", "220: 10,10,10", "230: 10,10,9"], "Replaces split squats (knee)"),
        ("Hip thrust", "3 x 10", ["205: 10,10,10", "215: 10,10,10", "225: 10,10,10"], ""),
        ("Leg extension", "3 x 15", ["110: 15,15,15", "115: 15,15,14", "120: 15,15,13"], ""),
        ("Hanging leg raise", "3 x 12", ["BW: 12,12,12", "BW: 12,12,11", "BW: 12,12,10"], "")]),
    (43, "Day D · Upper", ["2026-11-07", "2026-11-14", "2026-11-21", "2026-11-28"], [
        ("Incline DB press", "4 x 8", ["65s: 8,8,8,8", "65s: 8,8,8,8", "70s: 8,8,8,7"], ""),
        ("Weighted pull-up", "4 x 6", ["+15: 6,6,6,6", "+20: 6,6,6,5", "+25: 6,6,5,5"], ""),
        ("Machine row", "3 x 10", ["170: 10,10,10", "175: 10,10,10", "180: 10,10,10"], ""),
        ("Lateral raise", "3 x 15", ["20s: 15,15,15", "25s: 15,15,12", "25s: 15,15,13"], ""),
        ("Face pull", "3 x 15", ["45: 15,15,15", "50: 15,15,14", "50: 15,15,15"], "")]),
]
for hr, dname, dates, exs in prog:
    pg.cell(hr, 1).value = dname
    for w in range(4):
        dcol = 2 + 4 * w
        c = pg.cell(hr, dcol); c.value = dt.date.fromisoformat(dates[w]); c.number_format = "m/d"
        c.alignment = Alignment(horizontal="center", vertical="center", text_rotation=90)
    for i, (name, sxr, perf, note) in enumerate(exs):
        rr = hr + 1 + i
        pg.cell(rr, 1).value = name
        for w in range(4):
            dcol = 2 + 4 * w
            pg.cell(rr, dcol + 1).value = sxr
            if w < 3: pg.cell(rr, dcol + 2).value = perf[w]
            if w == 0 and note: pg.cell(rr, dcol + 3).value = note
pg.freeze_panes = "B7"

# ================= Check-ins =================
ci = wb.create_sheet("Check-ins")
title(ci, "Check-in history · Jordan M.", "One row per weekly check-in. Change is a formula; everything else is what the client sent.")
cols = ["Week", "Date sent", "Current weight", "Previous week's weight", "Change (lb)", "Current goals", "Changes to goals", "Strength and energy", "Current supplements", "Deviations", "Additional info", "Photos", "Coach reply"]
ci["A4"] = "Initial goals (from intake):"; ci["A4"].font = F(bold=True)
ci["C4"] = "Lean gain to about 185 lb by March without losing my abs."; ci["C4"].font = F()
header(ci, 6, cols)
w = [176.4, 176.9, 177.3, 177.6, 178.0, 178.6, 179.1, 179.4, 180.0, 180.5, 181.2, 181.6]
prev0 = 176.0
se = ["Starting the new program, feeling good", "Squat moving well", "Energy great", "Tired midweek, slept badly", "Bench up 5 lb", "Strong all week",
      "Knee a little cranky on lunges", "Better after swapping to hack squats", "Energy good", "Thanksgiving week, energy fine", "Pull-ups moving", "Squat and bench both up 5 lb, flat on Thursday deadlifts"]
dev = ["None", "None", "None", "Missed Meal 5 twice", "None", "None", "None", "Wedding Saturday, cheat meal", "None", "Holiday dinner Thursday", "None", "None"]
info = ["", "", "", "Work deadline week", "", "", "Knee sore after Day A lunges", "", "", "", "", "Work trip Wed to Thu next week, hotel gym only"]
chg = ["", "", "", "", "", "", "", "", "", "", "", ""]
replies = ["Welcome aboard. Hit the meals in order and log every session.", "Good start. Keep it rolling.", "Nice. Adding 5 lb to squat next week.", "Prioritize sleep. No changes.",
           "Great. Staying the course.", "Bumping Med-day carbs is not needed yet.", "Swapping split squats for hack squats on Day C.", "One cheat meal is fine. Back on plan.",
           "On pace for the goal.", "Enjoy the holiday, back on plan Friday.", "Strong week.", ""]
start = dt.date(2026, 9, 6)
for i in range(12):
    r = 7 + i
    vals = [i + 1, start + dt.timedelta(weeks=i), w[i], prev0 if i == 0 else w[i - 1], None,
            "Lean gain to ~185 by March, keep waist at 32 in", chg[i], se[i], "Creatine 5g, whey, fish oil, vitamin D", dev[i], info[i] or None, 4, replies[i] or None]
    for j, v in enumerate(vals, start=1):
        c = ci.cell(r, j, v); c.font = F(); c.alignment = WRAP; c.border = BOT
    ci.cell(r, 2).number_format = "mmm d, yyyy"; ci.cell(r, 3).number_format = "0.0"; ci.cell(r, 4).number_format = "0.0"
    ci.cell(r, 5, f"=C{r}-D{r}").number_format = "+0.0;-0.0;0.0"
r = 19
ci.cell(r, 1, "Total").font = F(bold=True)
ci.cell(r, 5, "=SUM(E7:E18)").number_format = "+0.0;-0.0;0.0"
ci.cell(r + 1, 1, "Avg / week").font = F(bold=True)
ci.cell(r + 1, 5, "=AVERAGE(E7:E18)").number_format = "+0.00;-0.00;0.00"
for rr in (r, r + 1):
    for cc in range(1, 14): ci.cell(rr, cc).fill = SUB
    ci.cell(rr, 5).font = F(bold=True)
for i, wd in enumerate((7, 13, 10, 11, 9, 26, 18, 30, 26, 22, 28, 8, 34), start=1): ci.column_dimensions[L(i)].width = wd
ci.freeze_panes = "C7"

for ws in wb.worksheets:
    ws.sheet_properties.tabColor = OLIVE
order = ["Overview", "Start Here", "Diet Plan", "Meal Examples", "Food List", "Program", "Check-ins", "Food Macros"]
wb._sheets = [wb[n] for n in order]
wb.active = 0
out = "/home/claude/out2/Oak Fitness - Sample Client Export.xlsx"
wb.save(out); print("saved", out)
