"use server";

import { requireWorkspacePermission } from "@/lib/auth/permissions-server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  archivePackageSchema,
  createDefaultPackagesSchema,
  movePackageSchema,
  sponsorPackageSchema,
  type SponsorPackageInput,
} from "@/features/sponsoring/schemas/packages";

export type SponsorPackage = {
  id: string;
  name: string;
  amountMinor: number;
  benefits: string;
  sortOrder: number;
  archivedAt: string | null;
};

const DEFAULT_PACKAGES = [
  { name: "Bronze", amount_minor: 25_000, benefits: "Logo in der Abizeitung" },
  { name: "Silber", amount_minor: 50_000, benefits: "Logo in der Abizeitung und Nennung auf der Sponsorenwand" },
  { name: "Gold", amount_minor: 100_000, benefits: "Logo in der Abizeitung und auf dem Banner am Abiball" },
] as const;

export async function listSponsorPackages() {
  const context = await requireWorkspacePermission("sponsoring:view").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("sponsor_packages")
      .select("id, name, amount_minor, benefits, sort_order, archived_at")
      .eq("organization_id", context.organizationId)
      .order("sort_order")
      .order("created_at");
    if (error) return { ok: false as const, error: "SPONSORING_FAILED" };

    const packages: SponsorPackage[] = (data ?? []).map((item) => ({
      id: item.id,
      name: item.name,
      amountMinor: Number(item.amount_minor),
      benefits: item.benefits ?? "",
      sortOrder: item.sort_order,
      archivedAt: item.archived_at,
    }));
    return { ok: true as const, packages };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}

export async function savePackage(input: SponsorPackageInput) {
  const context = await requireWorkspacePermission("sponsoring:manage").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };
  const parsed = sponsorPackageSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_PACKAGE" };

  try {
    const supabase = await createSupabaseServerClient();
    const { id, name, amountMinor, benefits } = parsed.data;
    const row = { name, amount_minor: amountMinor, benefits: benefits || null };

    if (id) {
      const { data, error } = await supabase
        .from("sponsor_packages")
        .update(row)
        .eq("id", id)
        .eq("organization_id", context.organizationId)
        .is("archived_at", null)
        .select("id")
        .maybeSingle();
      if (error) return { ok: false as const, error: "SPONSORING_FAILED" };
      return data ? { ok: true as const, id: data.id } : { ok: false as const, error: "PACKAGE_NOT_FOUND" };
    }

    const { data: positions, error: positionsError } = await supabase
      .from("sponsor_packages")
      .select("sort_order")
      .eq("organization_id", context.organizationId);
    if (positionsError) return { ok: false as const, error: "SPONSORING_FAILED" };
    const sortOrder = Math.max(-1, ...(positions ?? []).map((item) => item.sort_order)) + 1;
    const { data, error } = await supabase
      .from("sponsor_packages")
      .insert({ ...row, organization_id: context.organizationId, created_by: context.clerkUserId, sort_order: sortOrder })
      .select("id")
      .single();
    if (error || !data) return { ok: false as const, error: "SPONSORING_FAILED" };
    return { ok: true as const, id: data.id };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}

export async function archivePackage(input: unknown) {
  const context = await requireWorkspacePermission("sponsoring:manage").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };
  const parsed = archivePackageSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_PACKAGE" };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("sponsor_packages")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", parsed.data.id)
      .eq("organization_id", context.organizationId)
      .is("archived_at", null)
      .select("id")
      .maybeSingle();
    if (error) return { ok: false as const, error: "SPONSORING_FAILED" };
    return data ? { ok: true as const } : { ok: false as const, error: "PACKAGE_NOT_FOUND" };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}

export async function movePackage(input: unknown) {
  const context = await requireWorkspacePermission("sponsoring:manage").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };
  const parsed = movePackageSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: "INVALID_PACKAGE" };

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("sponsor_packages")
      .select("id, sort_order")
      .eq("organization_id", context.organizationId)
      .is("archived_at", null)
      .order("sort_order")
      .order("id");
    if (error) return { ok: false as const, error: "SPONSORING_FAILED" };

    const packages = data ?? [];
    const index = packages.findIndex((item) => item.id === parsed.data.id);
    if (index < 0) return { ok: false as const, error: "PACKAGE_NOT_FOUND" };
    const adjacentIndex = index + (parsed.data.direction === "up" ? -1 : 1);
    const adjacent = packages[adjacentIndex];
    if (!adjacent) return { ok: true as const };
    const current = packages[index];

    const moved = await supabase
      .from("sponsor_packages")
      .update({ sort_order: adjacent.sort_order })
      .eq("id", current.id)
      .eq("organization_id", context.organizationId);
    if (moved.error) return { ok: false as const, error: "SPONSORING_FAILED" };

    const shifted = await supabase
      .from("sponsor_packages")
      .update({ sort_order: current.sort_order })
      .eq("id", adjacent.id)
      .eq("organization_id", context.organizationId);
    if (shifted.error) {
      await supabase
        .from("sponsor_packages")
        .update({ sort_order: current.sort_order })
        .eq("id", current.id)
        .eq("organization_id", context.organizationId);
      return { ok: false as const, error: "SPONSORING_FAILED" };
    }
    return { ok: true as const };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}

export async function createDefaultPackages(input: unknown = {}) {
  const context = await requireWorkspacePermission("sponsoring:manage").catch(() => null);
  if (!context) return { ok: false as const, error: "FORBIDDEN" };
  if (!createDefaultPackagesSchema.safeParse(input).success) return { ok: false as const, error: "INVALID_PACKAGE" };

  try {
    const supabase = await createSupabaseServerClient();
    const { data: existing, error: existingError } = await supabase
      .from("sponsor_packages")
      .select("id")
      .eq("organization_id", context.organizationId)
      .limit(1);
    if (existingError) return { ok: false as const, error: "SPONSORING_FAILED" };
    if (existing?.length) return { ok: false as const, error: "PACKAGES_EXIST" };

    const { error } = await supabase.from("sponsor_packages").insert(
      DEFAULT_PACKAGES.map((item, sort_order) => ({
        ...item,
        organization_id: context.organizationId,
        created_by: context.clerkUserId,
        sort_order,
      })),
    );
    return error ? { ok: false as const, error: "SPONSORING_FAILED" } : { ok: true as const, count: DEFAULT_PACKAGES.length };
  } catch {
    return { ok: false as const, error: "SPONSORING_FAILED" };
  }
}
