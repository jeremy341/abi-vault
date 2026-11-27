import { z } from "zod";

const sharedTemplateFields = {
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(8000),
};

export const templateSchema = z.discriminatedUnion("kind", [
  z.object({
    ...sharedTemplateFields,
    kind: z.literal("email"),
    subject: z.string().trim().min(1).max(200),
  }).strict(),
  z.object({
    ...sharedTemplateFields,
    kind: z.literal("letter"),
    subject: z.literal("").optional(),
  }).strict(),
]);

export const templateIdSchema = z.string().uuid();

export type SponsorTemplateKind = "email" | "letter";
export type TemplateInput = z.input<typeof templateSchema>;
