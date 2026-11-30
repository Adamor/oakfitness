import ExcelJS from "exceljs";
import JSZip from "jszip";

/**
 * Opens the Excel template with ExcelJS.
 *
 * The template was saved by openpyxl, whose picture drawings ExcelJS can't
 * read (unprefixed drawing XML). So the drawings are taken out of the file
 * before loading and each picture is put back with ExcelJS, at the same cell
 * and size. Works for any oneCellAnchor/twoCellAnchor picture, so an updated
 * template keeps working.
 */
export async function loadTemplate(file: Buffer): Promise<ExcelJS.Workbook> {
  const zip = await JSZip.loadAsync(file);
  const read = async (path: string) => (await zip.file(path)?.async("string")) ?? null;
  const norm = (target: string, base: string) => {
    if (target.startsWith("/")) return target.slice(1);
    const parts = base.split("/").slice(0, -1);
    for (const seg of target.split("/")) {
      if (seg === "..") parts.pop();
      else if (seg !== ".") parts.push(seg);
    }
    return parts.join("/");
  };
  const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? "";

  const wbXml = (await read("xl/workbook.xml")) ?? "";
  const wbRels = (await read("xl/_rels/workbook.xml.rels")) ?? "";
  const relTags = [...wbRels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]);
  const sheets = [...wbXml.matchAll(/<sheet\b[^>]*>/g)].map((m) => {
    const rid = attr(m[0], "r:id");
    const rel = relTags.find((r) => attr(r, "Id") === rid) ?? "";
    return { name: attr(m[0], "name"), path: norm(attr(rel, "Target"), "xl/workbook.xml") };
  });

  type Picture = { sheet: string; col: number; row: number; width: number; height: number; image: Buffer; ext: "png" | "jpeg" };
  const pictures: Picture[] = [];
  const usedMedia = new Set<string>();

  for (const sheet of sheets) {
    const relsPath = sheet.path.replace(/([^/]+)$/, "_rels/$1.rels");
    const rels = await read(relsPath);
    if (!rels) continue;
    const drawingRel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => attr(r, "Type").endsWith("/drawing"));
    if (!drawingRel) continue;
    const drawingPath = norm(attr(drawingRel, "Target"), sheet.path);
    const drawingRelsPath = drawingPath.replace(/([^/]+)$/, "_rels/$1.rels");
    const drawingXml = (await read(drawingPath)) ?? "";
    const dRels = [...((await read(drawingRelsPath)) ?? "").matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]);

    for (const a of drawingXml.matchAll(/<(?:\w+:)?(oneCellAnchor|twoCellAnchor)\b[\s\S]*?<\/(?:\w+:)?\1>/g)) {
      const xml = a[0];
      const from = xml.match(/<(?:\w+:)?from>([\s\S]*?)<\/(?:\w+:)?from>/)?.[1] ?? "";
      const num = (src: string, tag: string) => Number(src.match(new RegExp(`<(?:\\w+:)?${tag}>(-?\\d+)<`))?.[1] ?? 0);
      const ext = xml.match(/<(?:\w+:)?ext\s+cx="(\d+)"\s+cy="(\d+)"/);
      const embed = xml.match(/r:embed="([^"]+)"/)?.[1];
      const rel = dRels.find((r) => attr(r, "Id") === embed);
      if (!ext || !rel) continue;
      const mediaPath = norm(attr(rel, "Target"), drawingPath);
      const image = await zip.file(mediaPath)?.async("nodebuffer");
      if (!image) continue;
      usedMedia.add(mediaPath);
      pictures.push({
        sheet: sheet.name,
        col: num(from, "col"),
        row: num(from, "row"),
        width: Math.round(Number(ext[1]) / 9525),
        height: Math.round(Number(ext[2]) / 9525),
        image,
        ext: /\.jpe?g$/i.test(mediaPath) ? "jpeg" : "png",
      });
    }

    zip.file(relsPath, rels.replace(drawingRel, ""));
    zip.file(sheet.path, ((await read(sheet.path)) ?? "").replace(/<drawing\b[^>]*\/>/, ""));
    zip.remove(drawingPath);
    zip.remove(drawingRelsPath);
  }

  // The pictures are re-added below; don't leave the originals behind unused.
  for (const path of usedMedia) zip.remove(path);

  const wb = new ExcelJS.Workbook();
  // ExcelJS's own types expect an older Buffer type than Node's current one.
  await wb.xlsx.load((await zip.generateAsync({ type: "nodebuffer" })) as unknown as ExcelJS.Buffer);
  for (const p of pictures) {
    const ws = wb.getWorksheet(p.sheet);
    if (!ws) continue;
    const id = wb.addImage({ buffer: p.image as unknown as ExcelJS.Buffer, extension: p.ext });
    ws.addImage(id, { tl: { col: p.col, row: p.row }, ext: { width: p.width, height: p.height }, editAs: "oneCell" });
  }
  return wb;
}

/**
 * Last pass over the saved file. ExcelJS writes editAs="oneCell" on
 * oneCellAnchor pictures, but the file format only allows editAs on
 * twoCellAnchor, and a stray attribute can make Excel offer to "repair" the
 * file. Strip it.
 */
export async function finalizeXlsx(file: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(file);
  for (const path of Object.keys(zip.files).filter((p) => /^xl\/drawings\/[^/]+\.xml$/.test(p))) {
    const xml = await zip.file(path)!.async("string");
    zip.file(path, xml.replace(/<((?:\w+:)?oneCellAnchor)\s+editAs="[^"]*"\s*>/g, "<$1>"));
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
