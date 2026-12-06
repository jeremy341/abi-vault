import type { SponsorCompany } from "@/features/sponsoring/types";

/** Everybody, the signed-in person, nobody, or one named person. */
export type OwnerFilter = "all" | "me" | "unassigned" | `person:${string}`;
export type CompanyFilters = { query: string; owner: OwnerFilter };

export const NO_FILTERS: CompanyFilters = { query: "", owner: "all" };

const normalise = (value: string) => value.trim().toLocaleLowerCase("de-DE");

export function matchesOwner(company: Pick<SponsorCompany, "ownerId">, owner: OwnerFilter, viewerId: string) {
  if (owner === "me") return company.ownerId === viewerId;
  if (owner === "unassigned") return company.ownerId === null;
  if (owner.startsWith("person:")) return company.ownerId === owner.slice("person:".length);
  return true;
}

/** The search shared by Liste, Pipeline and Verlauf. `extra` adds text only one view shows. */
export function matchesCompany(company: SponsorCompany, filters: CompanyFilters, viewerId: string, extra: ReadonlyArray<string> = []) {
  if (!matchesOwner(company, filters.owner, viewerId)) return false;
  const needle = normalise(filters.query);
  if (!needle) return true;
  return [company.name, company.branch, company.contactName, company.contactEmail, company.contactPhone, company.ownerName ?? "", company.packageName ?? "", company.nextStep, ...extra]
    .some((value) => normalise(value).includes(needle));
}

export function ownerOptions(companies: ReadonlyArray<SponsorCompany>, viewerId: string) {
  const owners = new Map<string, string>();
  for (const company of companies) {
    if (company.ownerId && company.ownerId !== viewerId) owners.set(company.ownerId, company.ownerName ?? "Unbekannt");
  }
  return [
    { value: "all" as OwnerFilter, label: "Alle Zuständigen" },
    { value: "me" as OwnerFilter, label: "Meine Firmen" },
    { value: "unassigned" as OwnerFilter, label: "Ohne Zuständige" },
    ...[...owners]
      .sort((left, right) => left[1].localeCompare(right[1], "de"))
      .map(([id, label]) => ({ value: `person:${id}` as OwnerFilter, label })),
  ];
}
