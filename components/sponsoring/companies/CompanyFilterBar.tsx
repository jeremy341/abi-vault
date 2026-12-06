"use client";

import { Search } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { Select } from "@/components/kit";
import { NO_FILTERS, ownerOptions, type CompanyFilters, type OwnerFilter } from "@/features/sponsoring/filters";
import type { SponsorCompany } from "@/features/sponsoring/types";

/* Liste, Pipeline and Verlauf are views of the same companies, so a search or an owner
   chosen in one is still chosen in the next. Kept in memory only: a reload starts clean. */
let current: CompanyFilters = NO_FILTERS;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function setFilters(next: CompanyFilters) {
  current = next;
  for (const listener of listeners) listener();
}

export function useCompanyFilters() {
  const filters = useSyncExternalStore(subscribe, () => current, () => NO_FILTERS);
  return {
    filters,
    active: filters.query.trim() !== "" || filters.owner !== "all",
    setQuery: (query: string) => setFilters({ ...current, query }),
    setOwner: (owner: OwnerFilter) => setFilters({ ...current, owner }),
    reset: () => setFilters(NO_FILTERS),
  };
}

export function CompanyFilterBar({ companies, viewerId, children }: {
  companies: ReadonlyArray<SponsorCompany>;
  viewerId: string;
  /** Further filters that only one view has. */
  children?: ReactNode;
}) {
  const { filters, setQuery, setOwner } = useCompanyFilters();
  return (
    <div className="ui-toolbar sponsor-filter-bar">
      <label className="ui-input-wrap">
        <Search aria-hidden="true" />
        <input className="ui-input" type="search" aria-label="Firmen suchen" placeholder="Firma, Branche, Person …" value={filters.query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <Select<OwnerFilter> value={filters.owner} onChange={setOwner} options={ownerOptions(companies, viewerId)} aria-label="Zuständigkeit filtern" variant="toolbar" />
      {children}
    </div>
  );
}
