import { describe, expect, it } from "vitest";
import { AUDIT_PAGE, collectByDay, collectByOffset, collectByTime, justAfter, type DayWindow } from "./collect";

const pad = (value: number) => String(value).padStart(4, "0");

describe("collectByOffset", () => {
  const rows = Array.from({ length: 450 }, (_, index) => ({ id: pad(index) }));

  it("reads every page", async () => {
    const result = await collectByOffset(async (offset) => ({ ok: true, items: rows.slice(offset, offset + AUDIT_PAGE) }));
    expect(result.ok && result.items.length).toBe(450);
    expect(result.ok && result.capped).toBe(false);
  });

  it("says when the cap cut the list", async () => {
    const result = await collectByOffset(async (offset) => ({ ok: true, items: rows.slice(offset, offset + AUDIT_PAGE) }), 300);
    expect(result.ok && result.items.length).toBe(300);
    expect(result.ok && result.capped).toBe(true);
  });

  it("fails as a whole when one page fails", async () => {
    const result = await collectByOffset(async (offset) => offset ? { ok: false } : { ok: true, items: rows.slice(0, AUDIT_PAGE) });
    expect(result.ok).toBe(false);
  });
});

describe("collectByDay", () => {
  function source(perDay: ReadonlyArray<[string, number]>) {
    const rows = perDay.flatMap(([date, count]) => Array.from({ length: count }, (_, index) => ({ id: `${date}-${pad(index)}`, date })));
    return {
      rows,
      fetch: async ({ from, to, offset }: DayWindow) => ({
        ok: true as const,
        items: rows.filter((row) => (!from || row.date >= from) && (!to || row.date <= to)).slice(offset, offset + AUDIT_PAGE),
      }),
    };
  }

  it("returns every booking once when days straddle page borders", async () => {
    const { rows, fetch } = source([["2026-12-03", 150], ["2026-12-02", 150], ["2026-12-01", 150]]);
    const result = await collectByDay(fetch);
    expect(result.ok && new Set(result.items.map((row) => row.id)).size).toBe(rows.length);
  });

  it("gets through a day larger than a page", async () => {
    const { rows, fetch } = source([["2026-12-03", 10], ["2026-12-02", 520], ["2026-12-01", 30]]);
    const result = await collectByDay(fetch);
    expect(result.ok && result.items.length).toBe(rows.length);
  });
});

describe("collectByTime", () => {
  it("adds one microsecond without losing precision", () => {
    expect(justAfter("2026-12-03T18:40:00.123456+00:00")).toBe("2026-12-03T18:40:00.123457+00:00");
    expect(justAfter("2026-12-03T18:40:00+00:00")).toBe("2026-12-03T18:40:00.000001+00:00");
    expect(justAfter("2026-12-03T18:40:00.999999+00:00")).toBe("2026-12-03T18:40:01.000Z");
  });

  it("keeps entries that share the instant at a page border", async () => {
    const rows = Array.from({ length: 450 }, (_, index) => ({
      id: pad(index),
      /* Groups of 30 entries written in one transaction. */
      createdAt: `2026-12-03T10:00:${String(59 - Math.floor(index / 30)).padStart(2, "0")}.000000+00:00`,
    }));
    const result = await collectByTime(async (before) => ({
      ok: true,
      items: rows.filter((row) => !before || row.createdAt < before).slice(0, AUDIT_PAGE),
    }));
    expect(result.ok && result.items.length).toBe(450);
    expect(result.ok && result.incomplete).toBe(false);
  });

  it("reports entries it cannot reach instead of looping", async () => {
    const rows = Array.from({ length: 260 }, (_, index) => ({
      id: pad(index),
      createdAt: index < 250 ? "2026-12-03T10:00:01.000000+00:00" : "2026-12-03T10:00:00.000000+00:00",
    }));
    const result = await collectByTime(async (before) => ({
      ok: true,
      items: rows.filter((row) => !before || row.createdAt < before).slice(0, AUDIT_PAGE),
    }));
    expect(result.ok && result.items.length).toBe(210);
    expect(result.ok && result.incomplete).toBe(true);
  });
});
