import { describe, expect, it } from "vitest";
import { checkReceiptFile, prepareReceiptFile, receiptFileName, renamedFile, scaledSize } from "./prepare-file";

const MIB = 1024 * 1024;

describe("checkReceiptFile", () => {
  it("shrinks oversized photos but refuses oversized PDFs and other types", () => {
    expect(checkReceiptFile({ type: "image/jpeg", size: MIB }, 5 * MIB)).toBe("ok");
    expect(checkReceiptFile({ type: "image/png", size: 6 * MIB }, 5 * MIB)).toBe("shrink");
    expect(checkReceiptFile({ type: "application/pdf", size: 6 * MIB }, 5 * MIB)).toBe("size");
    expect(checkReceiptFile({ type: "image/heic", size: MIB }, 5 * MIB)).toBe("type");
  });
});

describe("photo handling", () => {
  it("scales the long edge down and never up", () => {
    expect(scaledSize(6000, 4000, 2400)).toEqual({ width: 2400, height: 1600 });
    expect(scaledSize(800, 600, 2400)).toEqual({ width: 800, height: 600 });
  });

  it("names camera photos after the moment and leaves real names alone", () => {
    const now = new Date(2026, 11, 5, 9, 7);
    expect(receiptFileName("image.jpg", now)).toBe("Beleg_2026-12-05_09-07.jpg");
    expect(receiptFileName("Rechnung.pdf", now)).toBe("Rechnung.pdf");
  });

  it("keeps the file ending that matches the content when renamed", () => {
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
    expect(renamedFile(file, "Bäckerei").name).toBe("Bäckerei.jpg");
    expect(renamedFile(file, "foto.jpeg").name).toBe("foto.jpeg");
    expect(renamedFile(file, "  ")).toBe(file);
  });

  it("reports an unsupported file in German", async () => {
    await expect(prepareReceiptFile(new File(["x"], "a.txt", { type: "text/plain" }))).resolves.toEqual({ ok: false, error: "Nur PDF, JPG oder PNG." });
  });
});
