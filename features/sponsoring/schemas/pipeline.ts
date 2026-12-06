import { z } from "zod";
import { SPONSOR_STATUSES } from "./sponsoring";

const pledgeStatus = (status: string) => status === "pledged" || status === "paid";

export const pipelineMoveSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(SPONSOR_STATUSES),
  pledgedMinor: z.number().int().min(0).max(10_000_000_000).optional(),
}).strict().superRefine((value, context) => {
  if (pledgeStatus(value.status) && value.pledgedMinor === undefined) {
    context.addIssue({ code: "custom", path: ["pledgedMinor"], message: "Für eine Zusage fehlt der Betrag." });
  }
  if (!pledgeStatus(value.status) && value.pledgedMinor !== undefined) {
    context.addIssue({ code: "custom", path: ["pledgedMinor"], message: "Der Betrag darf nur bei Zusage oder Zahlung mitgegeben werden." });
  }
});

export type PipelineMoveInput = z.input<typeof pipelineMoveSchema>;

const NEXT_STATUS: Partial<Record<(typeof SPONSOR_STATUSES)[number], (typeof SPONSOR_STATUSES)[number]>> = {
  idea: "contacted",
  contacted: "replied",
  replied: "negotiating",
  negotiating: "pledged",
  pledged: "paid",
};

/** The usual next stage, offered as one tap. Paid and declined companies have none. */
export const nextSponsorStatus = (status: (typeof SPONSOR_STATUSES)[number]) => NEXT_STATUS[status] ?? null;
