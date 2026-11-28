import { addDays } from "@/lib/ui/calendar";

/** Move a scheduled task by seven calendar days, or schedule an undated task for next week. */
export function moveTaskDueDateByWeek(dueDate: string, today: string): string {
  return addDays(dueDate || today, 7);
}
