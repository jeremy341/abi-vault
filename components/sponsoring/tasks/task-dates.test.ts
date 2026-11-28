import { describe, expect, it } from "vitest";
import * as taskDates from "./task-dates";

const moveTaskDueDateByWeek = Reflect.get(taskDates, "moveTaskDueDateByWeek") as
  | ((dueDate: string, today: string) => string)
  | undefined;

describe("moveTaskDueDateByWeek", () => {
  it("moves an existing due date forward by seven calendar days", () => {
    expect(moveTaskDueDateByWeek).toBeTypeOf("function");
    if (!moveTaskDueDateByWeek) return;
    expect(moveTaskDueDateByWeek("2026-02-26", "2026-01-01")).toBe("2026-03-05");
  });

  it("schedules an undated task one week from today", () => {
    expect(moveTaskDueDateByWeek).toBeTypeOf("function");
    if (!moveTaskDueDateByWeek) return;
    expect(moveTaskDueDateByWeek("", "2026-12-28")).toBe("2027-01-04");
  });

  it("keeps leap-day arithmetic on the calendar date", () => {
    expect(moveTaskDueDateByWeek).toBeTypeOf("function");
    if (!moveTaskDueDateByWeek) return;
    expect(moveTaskDueDateByWeek("2028-02-25", "2028-01-01")).toBe("2028-03-03");
  });
});
