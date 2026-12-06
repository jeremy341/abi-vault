import { describe, expect, it } from "vitest";
import { filterAuditRows, groupByDay } from "./filter";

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

describe("filterAuditRows search, second filter and findings", () => {
  const rows = [
    { date: "2026-12-02", kind: "Ausgabe", person: "Alex", extra: "Kein Beleg", cells: ["Druckkosten für Plakate", "Material"], findings: ["ohne-beleg"] },
    { date: "2026-12-02", kind: "Einnahme", person: "Alex", extra: "Kein Beleg", cells: ["Kuchenverkauf", "Verkäufe"] },
  ];
  const none = { from: "", to: "", kind: "", person: "" };

  it("matches every typed word anywhere in the row, ignoring case", () => {
    expect(filterAuditRows(rows, { ...none, query: "plakate MATERIAL" })).toEqual([rows[0]]);
    expect(filterAuditRows(rows, { ...none, query: "plakate verkäufe" })).toEqual([]);
  });

  it("keeps only rows that belong to the chosen finding", () => {
    expect(filterAuditRows(rows, { ...none, extra: "Kein Beleg", finding: "ohne-beleg" })).toEqual([rows[0]]);
  });
});

describe("groupByDay", () => {
  it("gathers neighbouring rows by their Berlin day", () => {
    const groups = groupByDay([{ date: "2026-11-25T23:30:00.000Z" }, { date: "2026-11-26" }, { date: "2026-11-25" }]);
    expect(groups.map((group) => [group.day, group.rows.length])).toEqual([["2026-11-26", 2], ["2026-11-25", 1]]);
  });
});
