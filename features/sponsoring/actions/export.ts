"use server";

import { z } from "zod";
import { buildSponsoringCsv } from "@/features/sponsoring/export/csv";
import { SPONSOR_STATUS_LABELS } from "@/features/sponsoring/schemas/sponsoring";
import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSponsoringData } from "./sponsoring";

const exportCompaniesSchema = z.object({
  companyIds: z.array(z.string().uuid()).max(1000).refine((ids) => new Set(ids).size === ids.length),
}).strict();

const exportFailure = (error: "FORBIDDEN" | "INVALID_SELECTION" | "SPONSORING_FAILED") => ({ ok: false as const, error });

function berlinDate(date: Date) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export async function exportCompaniesCsv(input: unknown) {
  const parsed = exportCompaniesSchema.safeParse(input);
  if (!parsed.success) return exportFailure("INVALID_SELECTION");

  const context = await requireWorkspacePermission("sponsoring:view").catch(() => null);
  if (!context) return exportFailure("FORBIDDEN");

  try {
    const snapshot = await getSponsoringData();
    if (!snapshot.ok) return exportFailure("SPONSORING_FAILED");

    const allowedIds = new Set(snapshot.companies.map((company) => company.id));
    const selectedIds = parsed.data.companyIds.filter((id) => allowedIds.has(id));
    const byId = new Map(snapshot.companies.map((company) => [company.id, company]));
    const selectedCompanies = selectedIds.flatMap((id) => {
      const company = byId.get(id);
      return company ? [company] : [];
    });

    const supabase = await createSupabaseServerClient();
    const contacts = selectedIds.length
      ? await supabase
        .from("sponsor_contacts")
        .select("company_id, name, email, phone")
        .eq("organization_id", context.organizationId)
        .eq("is_primary", true)
        .in("company_id", selectedIds)
      : { data: [], error: null };
    if (contacts.error) return exportFailure("SPONSORING_FAILED");

    const primaryContacts = new Map((contacts.data ?? []).map((contact) => [contact.company_id, contact]));
    const csvRows = selectedCompanies.map((company) => {
      const primary = primaryContacts.get(company.id);
      return {
        name: company.name,
        branch: company.branch,
        status: SPONSOR_STATUS_LABELS[company.status].label,
        ownerName: company.ownerName ?? "Niemand",
        contactName: primary?.name ?? company.contactName,
        contactEmail: primary?.email ?? company.contactEmail,
        contactPhone: primary?.phone ?? company.contactPhone,
        packageName: company.packageName,
        askedMinor: company.askedMinor,
        pledgedMinor: company.pledgedMinor,
        nextStep: company.nextStep,
        nextStepOn: company.nextStepOn || null,
        lastContactOn: company.lastContactOn,
        notes: company.notes,
      };
    });

    return {
      ok: true as const,
      filename: `sponsoring-${berlinDate(new Date())}.csv`,
      csv: buildSponsoringCsv(csvRows),
    };
  } catch {
    return exportFailure("SPONSORING_FAILED");
  }
}
