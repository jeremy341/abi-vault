"use client";

import { useCallback, useEffect, useState } from "react";
import { Status } from "@/components/kit";
import { getSponsoringData } from "@/features/sponsoring/actions/sponsoring";
import { SPONSOR_STATUS_LABELS, type SponsorStatus } from "@/features/sponsoring/schemas/sponsoring";
import type { SponsorCompany, SponsoringData } from "@/features/sponsoring/types";
import type { CompanyInput } from "@/features/sponsoring/schemas/sponsoring";
import { parseEuroToMinor } from "@/lib/finance/money";
import { formatEuro } from "@/lib/ledger/format";
import { berlinDay } from "@/features/sponsoring/berlin";
import { formatGermanDate } from "@/lib/ui/calendar";

export type { SponsoringData };

/** Uses the server seed on first render; `reload` fetches fresh data after a change. */
export function useSponsoring(initialData?: SponsoringData | null) {
  const [data, setData] = useState<SponsoringData | null>(initialData ?? null);
  const [error, setError] = useState(initialData === null ? "Die Sponsoring-Daten konnten nicht geladen werden." : "");
  const [loading, setLoading] = useState(initialData === undefined);
  const [round, setRound] = useState(0);
  const [loadInitially] = useState(initialData === undefined);

  useEffect(() => {
    if (round === 0 && !loadInitially) return;
    let active = true;
    getSponsoringData()
      .then((result) => {
        if (!active) return;
        if (!result.ok) { setError("Die Sponsoring-Daten konnten nicht geladen werden."); return; }
        setData({ viewerId: result.viewerId, companies: result.companies, activities: result.activities, packages: result.packages, ledgerAccess: result.ledgerAccess });
        setError("");
      })
      .catch(() => { if (active) setError("Die Sponsoring-Daten konnten nicht geladen werden."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [round, loadInitially]);

  const reload = useCallback(() => {
    setLoading(true);
    setRound((value) => value + 1);
  }, []);
  return { data, error, loading, reload };
}

export function StatusBadge({ status }: { status: SponsorStatus }) {
  const { label, tone } = SPONSOR_STATUS_LABELS[status];
  return <Status tone={tone}>{label}</Status>;
}

/** Money typed as euros, or null while the field is empty. `undefined` marks text that is not an amount. */
export function minorFromText(text: string): number | null | undefined {
  if (!text.trim()) return null;
  try {
    return Number(parseEuroToMinor(text));
  } catch {
    return undefined;
  }
}

export const textFromMinor = (minor: number | null) => (minor === null ? "" : (minor / 100).toFixed(2).replace(".", ","));

export const euroOrDash = (minor: number | null) => (minor === null ? "–" : formatEuro(minor));

export const dateOrDash = (iso: string | null) => (iso ? formatGermanDate(iso) : "–");

/** Whole days from today to a day; negative when it has passed. */
export function daysUntil(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const target = new Date(year, month - 1, day).getTime();
  const [ty, tm, td] = berlinDay().split("-").map(Number);
  return Math.round((target - new Date(ty, tm - 1, td).getTime()) / 86_400_000);
}

/** Companies still being worked on: not paid and not declined. */
export const isOpen = (company: SponsorCompany) => company.status !== "paid" && company.status !== "declined";

/** Companies whose next step is still to do: open ones that are not already pledged. */
export const needsAction = (company: SponsorCompany) => isOpen(company) && company.status !== "pledged" && Boolean(company.nextStep || company.nextStepOn);

/** A stored company as the save action expects it, for changing one or two fields. */
export function companyInput(company: SponsorCompany): CompanyInput {
  return {
    id: company.id,
    name: company.name,
    branch: company.branch,
    contactName: company.contactName,
    contactEmail: company.contactEmail,
    contactPhone: company.contactPhone,
    website: company.website,
    status: company.status,
    ownerId: company.ownerId,
    askedMinor: company.askedMinor,
    pledgedMinor: company.pledgedMinor,
    nextStep: company.nextStep,
    nextStepOn: company.nextStepOn,
    notes: company.notes,
    packageId: company.packageId,
  };
}
