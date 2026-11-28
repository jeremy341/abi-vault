import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type Restriction = { kind: "locked" | "banned"; reason: string; until: string | null };

/**
 * Whether the signed-in person is locked or banned. The database enforces this on its own;
 * this is for screens that need to say so, and for actions that use the service role.
 * `failed` means the question could not be answered.
 */
export async function getMyRestriction(organizationId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_restriction", { p_organization_id: organizationId });
  if (error) return { failed: true as const, restriction: null };
  const row = (Array.isArray(data) ? data[0] : null) as { kind: Restriction["kind"]; reason: string; until_at: string | null } | null | undefined;
  return {
    failed: false as const,
    restriction: row ? { kind: row.kind, reason: row.reason, until: row.until_at } satisfies Restriction : null,
  };
}
