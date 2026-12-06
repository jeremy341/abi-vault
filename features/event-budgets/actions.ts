"use server";

import { requirePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { commandSchema, optionSchema, snapshotSchema } from "./model";

export async function readEventBudget() {
  const { organizationId } = await requirePermission("manageGoals");
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("event_budget_snapshot", { p_org: organizationId });
  const result = snapshotSchema.nullable().safeParse(data);
  if (error || !result.success) throw new Error("Budget nicht verfügbar.");
  return { organizationId, budget: result.data };
}

export async function findBudgetExpenses(scope: string, search: string) {
  const { organizationId } = await requirePermission("manageGoals");
  if (scope !== organizationId || typeof search !== "string" || search.length > 100) throw new Error("Ungültige Suche.");
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("event_budget_expense_options", { p_org: organizationId, p_search: search.trim() });
  if (error) throw new Error("Buchungen nicht verfügbar.");
  return optionSchema.array().parse(data);
}

export async function writeEventBudget(scope: string, input: unknown): Promise<{ ok: boolean; message?: string }> {
  const { organizationId } = await requirePermission("manageGoals");
  const parsed = commandSchema.safeParse(input);
  if (scope !== organizationId) return { ok: false, message: "Der Jahrgang hat gewechselt. Bitte lade die Seite neu." };
  if (!parsed.success) return { ok: false, message: "Prüfe Namen und Beträge (z. B. 250,00)." };
  const db = await createSupabaseServerClient();
  const cmd = parsed.data;
  const org = { organization_id: organizationId };
  const { data, error } = await (async () => {
    switch (cmd.type) {
      case "event":
        return cmd.previous === null
          ? db.from("event_budgets").insert({ ...org, title: cmd.title }).select("title").maybeSingle()
          : db.from("event_budgets").update({ title: cmd.title }).match({ ...org, title: cmd.previous }).select("title").maybeSingle();
      case "line": {
        const values = { label: cmd.label, planned_minor: cmd.planned, committed_minor: cmd.committed };
        return cmd.previous === null
          ? db.from("event_budget_lines").insert({ ...org, ...values }).select("id").maybeSingle()
          : db.from("event_budget_lines").update(values).match({
              ...org, id: cmd.previous.id, label: cmd.previous.label, planned_minor: cmd.previous.planned, committed_minor: cmd.previous.committed,
            }).select("id").maybeSingle();
      }
      case "link": case "unlink": {
        const values = { ...org, line_id: cmd.lineId, transaction_id: cmd.bookingId };
        const table = db.from("event_budget_links");
        return (cmd.type === "link" ? table.insert(values) : table.delete().match(values)).select("transaction_id").maybeSingle();
      }
    }
  })();
  if (error?.code === "23505") return { ok: false, message: "Dieser Eintrag ist bereits vergeben. Lade das Budget neu." };
  return data && !error ? { ok: true } : { ok: false, message: "Änderung nicht gespeichert. Lade das Budget neu und prüfe den aktuellen Stand." };
}
