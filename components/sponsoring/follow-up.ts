import { addDays } from "@/lib/ui/calendar";

/** The distances people actually plan a follow-up at. */
export const FOLLOW_UPS = [
  { days: 3, label: "In 3 Tagen" },
  { days: 7, label: "In 1 Woche" },
  { days: 14, label: "In 2 Wochen" },
] as const;

export const followUpDay = (today: string, days: number) => addDays(today, days);

/** What the contact dialog starts with, when the screen that opened it already knows. */
export type ActivityPreset = {
  title?: string;
  kind?: "email" | "letter";
  /** Moves the company on with the same entry. */
  newStatus?: "contacted";
  summary?: string;
  nextStep?: string;
  nextStepOn?: string;
  /** The step that is being ticked off, so it is not planned a second time by accident. */
  doneStep?: string;
};
