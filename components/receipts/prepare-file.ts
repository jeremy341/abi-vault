/* Checks a chosen receipt and makes oversized photos small enough, in the browser. */

export const RECEIPT_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;

/* Long edge and JPEG quality, tried in this order until the photo fits. Small print stays readable. */
const SHRINK_STEPS = [[2400, 0.85], [2000, 0.75], [1600, 0.7]] as const;

export function checkReceiptFile(file: { type: string; size: number }, maxBytes: number): "ok" | "shrink" | "type" | "size" {
  if (!(RECEIPT_TYPES as readonly string[]).includes(file.type)) return "type";
  if (file.size <= maxBytes) return "ok";
  return file.type === "application/pdf" ? "size" : "shrink";
}

export function scaledSize(width: number, height: number, longEdge: number) {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The camera calls every photo the same ("image.jpg"), so such a file is named after the moment. */
export function receiptFileName(name: string, now: Date) {
  if (!/^(image|photo)\.(jpe?g|png)$/i.test(name)) return name;
  const two = (value: number) => String(value).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}_${two(now.getHours())}-${two(now.getMinutes())}`;
  return `Beleg_${stamp}.${name.slice(name.lastIndexOf(".") + 1).toLowerCase()}`;
}

/** The same file under another name, keeping the ending that matches its content. */
export function renamedFile(file: File, name: string) {
  const ending = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
  const wanted = name.trim();
  if (!wanted || wanted === file.name) return file;
  const fits = ending === "jpg" ? /\.jpe?g$/i.test(wanted) : wanted.toLowerCase().endsWith(`.${ending}`);
  return new File([file], fits ? wanted : `${wanted}.${ending}`, { type: file.type, lastModified: file.lastModified });
}

async function shrinkImage(file: File, maxBytes: number): Promise<File | null> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    for (const [longEdge, quality] of SHRINK_STEPS) {
      const { width, height } = scaledSize(bitmap.width, bitmap.height, longEdge);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) return null;
      /* JPEG has no transparency; paper is white. */
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= maxBytes) {
        return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg", lastModified: file.lastModified });
      }
    }
    return null;
  } finally {
    bitmap.close();
  }
}

export type PreparedReceipt = { ok: true; file: File; shrunk: boolean } | { ok: false; error: string };

export async function prepareReceiptFile(file: File, maxMiB = 5): Promise<PreparedReceipt> {
  const maxBytes = maxMiB * 1024 * 1024;
  const verdict = checkReceiptFile(file, maxBytes);
  if (verdict === "type") return { ok: false, error: "Nur PDF, JPG oder PNG." };
  if (verdict === "size") return { ok: false, error: `Die Datei ist größer als ${maxMiB} MB.` };
  const named = renamedFile(file, receiptFileName(file.name, new Date()));
  if (verdict === "ok") return { ok: true, file: named, shrunk: false };
  const smaller = await shrinkImage(named, maxBytes).catch(() => null);
  return smaller ? { ok: true, file: smaller, shrunk: true } : { ok: false, error: `Das Bild ist größer als ${maxMiB} MB und ließ sich nicht verkleinern.` };
}
