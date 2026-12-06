import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;

export async function provisionAccountingPeriods(admin: AdminClient, organizationId: string, year = new Date().getFullYear()) {
  const { error } = await admin.from("accounting_periods").upsert(
    Array.from({ length: 12 }, (_, index) => ({ organization_id: organizationId, year, month: index + 1 })),
    { onConflict: "organization_id,year,month", ignoreDuplicates: true },
  );
  if (error) throw error;
}

/** Idempotent first-time class defaults. Existing settings and user data are never overwritten. */
export async function provisionOrganizationDefaults(admin: AdminClient, organizationId: string) {
  const year = new Date().getFullYear();
  const defaults = [
    ["Veranstaltung", "expense", 10],
    ["Material", "expense", 20],
    ["Sonstiges", "expense", 30],
    ["Spenden", "income", 40],
    ["Verkäufe", "income", 50],
  ] as const;

  const [settings, categories] = await Promise.all([
    admin.from("committee_settings").upsert({
      organization_id: organizationId,
      school_name: "",
      graduation_year: year,
      currency: "EUR",
      timezone: "Europe/Berlin",
    }, { onConflict: "organization_id", ignoreDuplicates: true }),
    admin.from("categories").upsert(
      defaults.map(([name, kind, display_order]) => ({ organization_id: organizationId, name, kind, display_order })),
      { onConflict: "organization_id,name,kind", ignoreDuplicates: true },
    ),
  ]);
  await provisionAccountingPeriods(admin, organizationId, year);

  if (settings.error) throw settings.error;
  if (categories.error) throw categories.error;
}
