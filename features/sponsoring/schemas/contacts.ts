import { z } from "zod";

const uuid = z.string().uuid();
const email = z.string().trim().max(200).refine((value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));

export const contactSchema = z.object({
  id: uuid.optional(),
  companyId: uuid,
  name: z.string().trim().min(1).max(120),
  role: z.string().trim().max(120),
  email,
  phone: z.string().trim().max(60),
}).strict();

export const companyContactsQuerySchema = uuid;
export const contactIdSchema = uuid;
export const primaryContactSchema = z.object({
  companyId: uuid,
  contactId: uuid,
}).strict();

export type ContactInput = z.input<typeof contactSchema>;
export type ContactMirrorSource = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  isPrimary: boolean;
  createdAt: string;
};

export type ContactMirror = {
  primaryContactId: string | null;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
};

/** Existing primaries win; otherwise the oldest remaining contact is promoted. */
export function decidePrimaryContactMirror(contacts: readonly ContactMirrorSource[]): ContactMirror {
  const primary = contacts.find((contact) => contact.isPrimary)
    ?? [...contacts].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))[0]
    ?? null;

  return {
    primaryContactId: primary?.id ?? null,
    contactName: primary?.name ?? "",
    contactEmail: primary?.email ?? "",
    contactPhone: primary?.phone ?? "",
  };
}
