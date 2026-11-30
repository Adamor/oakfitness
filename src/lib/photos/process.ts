/**
 * Runs in the browser before upload: turns any phone photo (including iPhone
 * HEIC) into a JPEG no bigger than 1600 px on its long side. Re-drawing the
 * photo also drops its hidden metadata, such as GPS location.
 */
const MAX_SIDE = 1600;
const QUALITY = 0.82;

function looksLikeHeic(file: File) {
  return /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
}

async function decode(file: File): Promise<ImageBitmap> {
  try {
    // Safari decodes HEIC itself; every browser decodes JPEG, PNG and WebP.
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (err) {
    if (!looksLikeHeic(file)) throw err;
    // Chrome, Firefox and Android can't: convert with libheif (loaded only when needed).
    const { heicTo } = await import("heic-to/next");
    return await heicTo({ blob: file, type: "bitmap" });
  }
}

export async function processPhoto(file: File): Promise<Blob> {
  const bitmap = await decode(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", QUALITY),
  );
  if (!blob) throw new Error("Couldn't convert this photo");
  return blob;
}

export const MAX_PHOTOS = 15;
