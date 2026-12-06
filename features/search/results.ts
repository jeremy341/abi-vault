export const SEARCH_GROUPS = {
  booking: "Buchungen",
  receipt: "Belege",
  company: "Firmen",
  contact: "Kontakte",
  goal: "Ziele",
  person: "Personen",
} as const;

export const SEARCH_LIMIT = 5;

export type SearchKind = keyof typeof SEARCH_GROUPS;

export type SearchHit = {
  id: string;
  kind: SearchKind;
  label: string;
  href: string;
  detail?: string;
  date?: string;
  amountMinor?: string;
};

export type SearchGroup = { kind: SearchKind; hits: SearchHit[] };
export type SearchResponse = { groups: SearchGroup[]; failed: boolean };

export function normalizeSearchInput(input: unknown) {
  if (typeof input !== "string" || input.includes("\0")) return "";
  const query = Array.from(input.trim()).slice(0, 60).join("").trimEnd();
  return Array.from(query).length >= 2 ? query : "";
}

export function literalSearchFilter(query: string): ["ilike" | "imatch", string] {
  // PostgREST translates "*" to "%" for LIKE. Use a fully escaped regex for that character.
  if (query.includes("*")) return ["imatch", query.replace(/[.*+?^{}$()|[\]\\]/g, "\\$&")];
  return ["ilike", "%" + query.replace(/[\\%_]/g, "\\$&") + "%"];
}

function rank(label: string, query: string) {
  const title = label.toLocaleLowerCase("de");
  if (title === query) return 0;
  if (title.startsWith(query)) return 1;
  return title.includes(query) ? 2 : 3;
}

export function groupSearchHits(hits: readonly SearchHit[], query: string): SearchGroup[] {
  const needle = query.toLocaleLowerCase("de");
  return (Object.keys(SEARCH_GROUPS) as SearchKind[]).flatMap((kind) => {
    const matches = new Map<string, SearchHit>();
    for (const hit of hits) {
      if (hit.kind === kind && !matches.has(hit.id)) matches.set(hit.id, hit);
    }
    const ordered = [...matches.values()]
      .sort((left, right) => rank(left.label, needle) - rank(right.label, needle))
      .slice(0, SEARCH_LIMIT);
    return ordered.length ? [{ kind, hits: ordered }] : [];
  });
}
