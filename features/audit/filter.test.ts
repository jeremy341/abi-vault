import { describe, expect, it } from "vitest";
import { filterAuditRows } from "./filter";

describe("filterAuditRows", () => {
  it("applies date, kind, and person filters together", () => {
    const rows = [
      { id: "a", date: "2026-11-10", kind: "Einnahme", person: "Alex" },
      { id: "b", date: "2026-11-15T12:00:00.000Z", kind: "Ausgabe", person: "Alex" },
      { id: "c", date: "2026-11-15", kind: "Ausgabe", person: "Sam" },
    ];

    expect(filterAuditRows(rows, { from: "2026-11-12", to: "2026-11-20", kind: "Ausgabe", person: "Alex" }).map((row) => row.id)).toEqual(["b"]);
  });

  it("filters timestamps by the date shown in Berlin", () => {
    const rows = [
      { id: "late", date: "2026-11-25T23:30:00.000Z", kind: "Änderung", person: "Alex" },
    ];

    expect(filterAuditRows(rows, { from: "2026-11-26", to: "2026-11-26", kind: "", person: "" }).map((row) => row.id)).toEqual(["late"]);
  });
});
