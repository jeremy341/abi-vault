import { z } from "zod";

export const SPONSOR_STATUSES = ["idea", "contacted", "replied", "negotiating", "pledged", "paid", "declined"] as const;
export type SponsorStatus = (typeof SPONSOR_STATUSES)[number];

/** Where a company stands. "Zugesagt" and "Bezahlt" need an amount. */
export const SPONSOR_STATUS_LABELS: Record<SponsorStatus, { label: string; tone: "neutral" | "success" | "warning" | "danger" }> = {
  idea: { label: "Idee", tone: "neutral" },
  contacted: { label: "Angeschrieben", tone: "neutral" },
  replied: { label: "Antwort erhalten", tone: "warning" },
  negotiating: { label: "Im Gespräch", tone: "warning" },
  pledged: { label: "Zugesagt", tone: "success" },
  paid: { label: "Bezahlt", tone: "success" },
  declined: { label: "Abgesagt", tone: "danger" },
};

export const ACTIVITY_KINDS = ["email", "call", "meeting", "letter", "note"] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];
export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  email: "E-Mail",
  call: "Anruf",
  meeting: "Treffen",
  letter: "Brief",
  note: "Notiz",
};

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max: number) => z.string().trim().max(max);
const minor = z.number().int().min(0).max(10_000_000_000).nullable();

export const companySchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(160),
  branch: text(80),
  contactName: text(120),
  contactEmail: text(200).refine((value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)),
  contactPhone: text(60),
  website: text(300),
  status: z.enum(SPONSOR_STATUSES),
  ownerId: z.string().trim().min(1).max(200).nullable(),
  askedMinor: minor,
  pledgedMinor: minor,
  nextStep: text(300),
  nextStepOn: day.or(z.literal("")),
  notes: text(4000),
  /** Left out = unchanged on update. */
  packageId: z.string().uuid().nullable().optional(),
}).strict().refine((value) => !["pledged", "paid"].includes(value.status) || value.pledgedMinor !== null, { path: ["pledgedMinor"] });

export type CompanyInput = z.input<typeof companySchema>;

export const activitySchema = z.object({
  companyId: z.string().uuid(),
  kind: z.enum(ACTIVITY_KINDS),
  occurredOn: day,
  summary: z.string().trim().min(1).max(2000),
  /** Optional: move the company on in the same step. Pledges are entered on the company itself. */
  newStatus: z.enum(["idea", "contacted", "replied", "negotiating", "declined"]).nullable(),
  nextStep: text(300).nullable(),
  nextStepOn: day.or(z.literal("")).nullable(),
}).strict();

export type ActivityInput = z.input<typeof activitySchema>;

export const memberSchema = z.object({
  clerkUserId: z.string().trim().min(1).max(200),
  role: z.enum(["lead", "member", "viewer"]),
}).strict();
