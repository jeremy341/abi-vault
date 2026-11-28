"use server";

import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { templateIdSchema, templateSchema, type SponsorTemplateKind, type TemplateInput } from "@/features/sponsoring/schemas/templates";

export type SponsorTemplate = {
  id: string;
  name: string;
  kind: SponsorTemplateKind;
  subject: string;
  body: string;
  createdBy: string;
  createdAt: string;
  canDelete: boolean;
};

const EXAMPLE_TEMPLATES = [
  {
    name: "Erste Kontaktaufnahme",
    kind: "email" as const,
    subject: "Sponsoring für unseren Abschlussjahrgang – {{firma}}",
    body: "{{anrede}},\n\nwir sind der Abschlussjahrgang unserer Schule und planen unseren gemeinsamen Abschluss. Dafür suchen wir Unterstützerinnen und Unterstützer aus der Region.\n\nWir würden uns freuen, wenn Sie uns mit {{paket}} im Wert von {{betrag}} unterstützen. Gern erzählen wir Ihnen mehr über unser Vorhaben.\n\nViele Grüße\n{{absender}}",
  },
  {
    name: "Freundlich nachfassen",
    kind: "email" as const,
    subject: "Unsere Sponsoring-Anfrage – {{firma}}",
    body: "{{anrede}},\n\nvor einiger Zeit haben wir Ihnen unsere Anfrage zur Unterstützung unseres Abschlussjahrgangs geschickt. Wir wollten freundlich nachfragen, ob Sie schon Gelegenheit hatten, darüber zu sprechen.\n\nBei Fragen zu {{paket}} oder zum Betrag von {{betrag}} melden Sie sich gern.\n\nViele Grüße\n{{absender}}",
  },
  {
    name: "Danke für die Unterstützung",
    kind: "email" as const,
    subject: "Vielen Dank für Ihre Unterstützung, {{firma}}",
    body: "{{anrede}},\n\nherzlichen Dank, dass Sie unseren Abschlussjahrgang mit {{betrag}} unterstützen. Ihre Hilfe bedeutet uns viel und trägt dazu bei, unseren gemeinsamen Abschluss zu ermöglichen.\n\nWir halten Sie gern auf dem Laufenden.\n\nViele Grüße\n{{absender}}",
  },
  {
    name: "Formeller Sponsoring-Brief",
    kind: "letter" as const,
    subject: "",
    body: "{{firma}}\n\n{{anrede}},\n\nwir bitten Sie höflich um Unterstützung für unseren Abschlussjahrgang. Mit dem {{paket}} in Höhe von {{betrag}} helfen Sie uns, unseren gemeinsamen Abschluss zu gestalten.\n\nFür Rückfragen stehen wir Ihnen gern zur Verfügung.\n\nMit freundlichen Grüßen\n{{absender}}",
  },
];

export async function listSponsorTemplates() {
  const context = await requireWorkspacePermission("sponsoring:view").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("sponsor_templates")
      .select("id, name, kind, subject, body, created_by, created_at")
      .eq("organization_id", context.organizationId)
      .order("name");
    if (error || !data) return { ok: false as const, error: "SPONSORING_FAILED" };

    const templates: SponsorTemplate[] = data.map((item) => ({
      id: item.id,
      name: item.name,
      kind: item.kind as SponsorTemplateKind,
      subject: item.subject ?? "",
      body: item.body,
      createdBy: item.created_by,
      createdAt: item.created_at,
      canDelete: context.workspaceRole === "lead" || (context.workspaceRole === "member" && item.created_by === context.clerkUserId),
    }));
    return { ok: true as const, templates };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}

export async function saveTemplate(input: TemplateInput) {
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_TEMPLATE" };

  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const { id, name, kind, body } = parsed.data;
    const subject = kind === "email" ? parsed.data.subject : null;
    const row = { name, kind, subject, body };

    if (id) {
      const { data, error } = await supabase
        .from("sponsor_templates")
        .update(row)
        .eq("id", id)
        .eq("organization_id", context.organizationId)
        .select("id")
        .maybeSingle();
      if (error) return { ok: false as const, error: "SPONSORING_FAILED" };
      if (!data) return { ok: false as const, error: "NOT_FOUND" };
      return { ok: true as const, id: data.id as string };
    }

    const { data, error } = await supabase
      .from("sponsor_templates")
      .insert({ ...row, organization_id: context.organizationId, created_by: context.clerkUserId })
      .select("id")
      .single();
    if (error || !data) return { ok: false as const, error: "SPONSORING_FAILED" };
    return { ok: true as const, id: data.id as string };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}

export async function deleteTemplate(id: string) {
  if (!templateIdSchema.safeParse(id).success) return { ok: false as const, error: "INVALID_TEMPLATE" };
  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("sponsor_templates")
      .delete()
      .eq("id", id)
      .eq("organization_id", context.organizationId)
      .select("id");
    return error || !data?.length ? { ok: false as const, error: "FORBIDDEN" } : { ok: true as const };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}

export async function createExampleTemplates() {
  const context = await requireWorkspacePermission("sponsoring:edit").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("sponsor_templates")
      .insert(EXAMPLE_TEMPLATES.map((template) => ({
        ...template,
        subject: template.subject || null,
        organization_id: context.organizationId,
        created_by: context.clerkUserId,
      })))
      .select("id");
    if (error || !data || data.length !== EXAMPLE_TEMPLATES.length) return { ok: false as const, error: "SPONSORING_FAILED" };
    return { ok: true as const, count: data.length };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}

export async function getTemplateContext() {
  const context = await requireWorkspacePermission("sponsoring:view").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("display_name, email")
      .eq("clerk_user_id", context.clerkUserId)
      .maybeSingle();
    if (error) return { ok: false as const, error: "SPONSORING_FAILED" };
    return { ok: true as const, displayName: data?.display_name || data?.email || "" };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}
