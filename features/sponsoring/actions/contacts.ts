"use server";

import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  companyContactsQuerySchema,
  contactIdSchema,
  contactSchema,
  decidePrimaryContactMirror,
  primaryContactSchema,
  type ContactInput,
  type ContactMirrorSource,
} from "@/features/sponsoring/schemas/contacts";

export type SponsorContact = {
  id: string;
  companyId: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  isPrimary: boolean;
  createdAt: string;
};

type ContactRow = {
  id: string;
  company_id: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  is_primary: boolean;
  created_at: string;
};

type ContactSupabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const CONTACT_COLUMNS = "id, company_id, name, role, email, phone, is_primary, created_at";
const SPONSORING_FAILED = { ok: false as const, error: "SPONSORING_FAILED" };

function toContact(row: ContactRow): SponsorContact {
  return {
    id: row.id,
    companyId: row.company_id,
    name: row.name,
    role: row.role ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    isPrimary: row.is_primary,
    createdAt: row.created_at,
  };
}

function toMirrorSource(row: ContactRow): ContactMirrorSource {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    isPrimary: row.is_primary,
    createdAt: row.created_at,
  };
}

async function listRows(supabase: ContactSupabase, organizationId: string, companyId: string) {
  return supabase
    .from("sponsor_contacts")
    .select(CONTACT_COLUMNS)
    .eq("organization_id", organizationId)
    .eq("company_id", companyId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
}

async function companyExists(supabase: ContactSupabase, organizationId: string, companyId: string) {
  const { data, error } = await supabase
    .from("sponsor_companies")
    .select("id")
    .eq("id", companyId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  return { exists: Boolean(data), failed: Boolean(error) };
}

async function updateCompanyMirror(
  supabase: ContactSupabase,
  organizationId: string,
  companyId: string,
  rows: readonly ContactRow[],
) {
  const mirror = decidePrimaryContactMirror(rows.map(toMirrorSource));
  const { data, error } = await supabase
    .from("sponsor_companies")
    .update({
      contact_name: mirror.contactName || null,
      contact_email: mirror.contactEmail || null,
      contact_phone: mirror.contactPhone || null,
    })
    .eq("id", companyId)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();
  return Boolean(data) && !error;
}

async function setContactPrimary(
  supabase: ContactSupabase,
  organizationId: string,
  companyId: string,
  contactId: string,
  isPrimary: boolean,
) {
  const { data, error } = await supabase
    .from("sponsor_contacts")
    .update({ is_primary: isPrimary })
    .eq("id", contactId)
    .eq("company_id", companyId)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle();
  return Boolean(data) && !error;
}

async function contactRows(supabase: ContactSupabase, organizationId: string, companyId: string) {
  const { data, error } = await listRows(supabase, organizationId, companyId);
  return { rows: (data ?? []) as unknown as ContactRow[], failed: Boolean(error) };
}

/** Contacts visible to every Sponsoring role. */
export async function listContacts(companyId: string) {
  const parsed = companyContactsQuerySchema.safeParse(companyId);
  if (!parsed.success) return { ok: false as const, error: "INVALID_COMPANY" };

  const context = await requireWorkspacePermission("sponsoring:view").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const company = await companyExists(supabase, context.organizationId, parsed.data);
    if (company.failed) return SPONSORING_FAILED;
    if (!company.exists) return { ok: false as const, error: "COMPANY_NOT_FOUND" };

    const result = await listRows(supabase, context.organizationId, parsed.data);
    if (result.error) return SPONSORING_FAILED;
    return { ok: true as const, contacts: ((result.data ?? []) as unknown as ContactRow[]).map(toContact) };
  } catch {
    return SPONSORING_FAILED;
  }
}

/** Adds or edits one person; the first person becomes the primary contact. */
export async function saveContact(input: ContactInput) {
  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_CONTACT" };

  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const company = await companyExists(supabase, context.organizationId, parsed.data.companyId);
    if (company.failed) return SPONSORING_FAILED;
    if (!company.exists) return { ok: false as const, error: "COMPANY_NOT_FOUND" };

    const current = await contactRows(supabase, context.organizationId, parsed.data.companyId);
    if (current.failed) return SPONSORING_FAILED;
    const { id, companyId, name, role, email, phone } = parsed.data;
    const row = { name, role: role || null, email: email || null, phone: phone || null };

    if (id) {
      const existing = current.rows.find((contact) => contact.id === id);
      if (!existing) return { ok: false as const, error: "CONTACT_NOT_FOUND" };

      const { data, error } = await supabase
        .from("sponsor_contacts")
        .update(row)
        .eq("id", id)
        .eq("company_id", companyId)
        .eq("organization_id", context.organizationId)
        .select("id")
        .maybeSingle();
      if (error) return SPONSORING_FAILED;
      if (!data) return { ok: false as const, error: "CONTACT_NOT_FOUND" };

      if (existing.is_primary) {
        const updatedRows = current.rows.map((contact) => contact.id === id
          ? { ...contact, ...row }
          : contact);
        if (!await updateCompanyMirror(supabase, context.organizationId, companyId, updatedRows)) return SPONSORING_FAILED;
      }
      return { ok: true as const, id };
    }

    const isPrimary = current.rows.length === 0;
    const { data, error } = await supabase
      .from("sponsor_contacts")
      .insert({
        organization_id: context.organizationId,
        company_id: companyId,
        ...row,
        is_primary: isPrimary,
        created_by: context.clerkUserId,
      })
      .select("id")
      .maybeSingle();
    if (error) return SPONSORING_FAILED;
    if (!data) return SPONSORING_FAILED;

    if (isPrimary) {
      const inserted = await listRows(supabase, context.organizationId, companyId);
      if (inserted.error || !await updateCompanyMirror(supabase, context.organizationId, companyId, (inserted.data ?? []) as unknown as ContactRow[])) {
        await supabase.from("sponsor_contacts").delete().eq("id", data.id).eq("organization_id", context.organizationId);
        return SPONSORING_FAILED;
      }
    }
    return { ok: true as const, id: data.id as string };
  } catch {
    return SPONSORING_FAILED;
  }
}

/** Deletes a contact, promoting the oldest remaining person when needed. */
export async function deleteContact(contactId: string) {
  const parsed = contactIdSchema.safeParse(contactId);
  if (!parsed.success) return { ok: false as const, error: "INVALID_CONTACT" };

  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const { data: contact, error: contactError } = await supabase
      .from("sponsor_contacts")
      .select(CONTACT_COLUMNS)
      .eq("id", parsed.data)
      .eq("organization_id", context.organizationId)
      .maybeSingle();
    if (contactError) return SPONSORING_FAILED;
    if (!contact) return { ok: false as const, error: "CONTACT_NOT_FOUND" };

    const company = await companyExists(supabase, context.organizationId, contact.company_id);
    if (company.failed) return SPONSORING_FAILED;
    if (!company.exists) return { ok: false as const, error: "COMPANY_NOT_FOUND" };

    const current = await contactRows(supabase, context.organizationId, contact.company_id);
    if (current.failed) return SPONSORING_FAILED;
    const remaining = current.rows.filter((item) => item.id !== parsed.data);
    const mustChoosePrimary = contact.is_primary || !remaining.some((item) => item.is_primary);
    const next = mustChoosePrimary ? decidePrimaryContactMirror(remaining.map(toMirrorSource)) : null;

    if (contact.is_primary && !await setContactPrimary(supabase, context.organizationId, contact.company_id, contact.id, false)) {
      return SPONSORING_FAILED;
    }
    if (next?.primaryContactId && !await setContactPrimary(supabase, context.organizationId, contact.company_id, next.primaryContactId, true)) {
      if (contact.is_primary) await setContactPrimary(supabase, context.organizationId, contact.company_id, contact.id, true);
      return SPONSORING_FAILED;
    }

    const { data: deleted, error } = await supabase
      .from("sponsor_contacts")
      .delete()
      .eq("id", parsed.data)
      .eq("company_id", contact.company_id)
      .eq("organization_id", context.organizationId)
      .select("id")
      .maybeSingle();
    if (error || !deleted) {
      if (next?.primaryContactId) await setContactPrimary(supabase, context.organizationId, contact.company_id, next.primaryContactId, false);
      if (contact.is_primary) await setContactPrimary(supabase, context.organizationId, contact.company_id, contact.id, true);
      return error ? SPONSORING_FAILED : { ok: false as const, error: "CONTACT_NOT_FOUND" };
    }

    if (next) {
      const nextRows = remaining.map((item) => ({ ...item, is_primary: item.id === next.primaryContactId }));
      if (!await updateCompanyMirror(supabase, context.organizationId, contact.company_id, nextRows)) return SPONSORING_FAILED;
    }
    return { ok: true as const };
  } catch {
    return SPONSORING_FAILED;
  }
}

/** Clears the existing primary before setting another, respecting the partial unique index. */
export async function setPrimaryContact(companyId: string, contactId: string) {
  const parsed = primaryContactSchema.safeParse({ companyId, contactId });
  if (!parsed.success) return { ok: false as const, error: "INVALID_CONTACT" };

  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const company = await companyExists(supabase, context.organizationId, parsed.data.companyId);
    if (company.failed) return SPONSORING_FAILED;
    if (!company.exists) return { ok: false as const, error: "COMPANY_NOT_FOUND" };

    const current = await contactRows(supabase, context.organizationId, parsed.data.companyId);
    if (current.failed) return SPONSORING_FAILED;
    const target = current.rows.find((contact) => contact.id === parsed.data.contactId);
    if (!target) return { ok: false as const, error: "CONTACT_NOT_FOUND" };
    if (target.is_primary) {
      return await updateCompanyMirror(supabase, context.organizationId, parsed.data.companyId, current.rows)
        ? { ok: true as const }
        : SPONSORING_FAILED;
    }

    const oldPrimary = current.rows.find((contact) => contact.is_primary);
    if (oldPrimary && !await setContactPrimary(supabase, context.organizationId, parsed.data.companyId, oldPrimary.id, false)) return SPONSORING_FAILED;
    if (!await setContactPrimary(supabase, context.organizationId, parsed.data.companyId, target.id, true)) {
      if (oldPrimary) await setContactPrimary(supabase, context.organizationId, parsed.data.companyId, oldPrimary.id, true);
      return SPONSORING_FAILED;
    }

    const updatedRows = current.rows.map((contact) => ({
      ...contact,
      is_primary: contact.id === target.id,
    }));
    if (!await updateCompanyMirror(supabase, context.organizationId, parsed.data.companyId, updatedRows)) return SPONSORING_FAILED;
    return { ok: true as const };
  } catch {
    return SPONSORING_FAILED;
  }
}
