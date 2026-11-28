"use client";

import { useCallback, useEffect, useState } from "react";
import { Status, type Tone } from "@/components/kit";
import { getContributionData, type ContributionData, type ContributionStatus } from "@/features/contributions/actions/contributions";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

export type ContributionsData = {
  plans: ContributionData["plans"];
  dues: ContributionData["dues"];
  payments: ContributionData["payments"];
};

const STATUS_LABELS: Record<ContributionStatus, string> = {
  offen: "Offen",
  teilweise: "Teilweise bezahlt",
  bezahlt: "Bezahlt",
  überfällig: "Überfällig",
  erlassen: "Erlassen",
};

const STATUS_TONES: Record<ContributionStatus, Tone | undefined> = {
  offen: "warning",
  teilweise: "warning",
  bezahlt: undefined,
  überfällig: "danger",
  erlassen: undefined,
};

export function useContributionsData() {
  const [data, setData] = useState<ContributionsData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let active = true;
    void getContributionData()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setError("Die Beitragsdaten konnten nicht geladen werden.");
          return;
        }
        setData({ plans: result.plans, dues: result.dues, payments: result.payments });
        setError("");
      })
      .catch(() => {
        if (active) setError("Die Beitragsdaten konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [round]);

  const reload = useCallback(() => {
    setLoading(true);
    setError("");
    setRound((value) => value + 1);
  }, []);
  return { data, error, loading, reload };
}

export function ContributionStatusBadge({ status }: { status: ContributionStatus }) {
  return <Status tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Status>;
}

export function contributionStatusLabel(status: ContributionStatus) {
  return STATUS_LABELS[status];
}

export function paymentMethodLabel(method: "cash" | "transfer" | "other") {
  return { cash: "Bar", transfer: "Überweisung", other: "Sonstiges" }[method];
}

export function contributionEuro(amountMinor: number) {
  return formatEuro(amountMinor);
}

export function contributionDate(iso: string) {
  return formatGermanDate(iso) || "–";
}

export function contributionAmountText(amountMinor: number) {
  return `${Math.trunc(amountMinor / 100)},${String(amountMinor % 100).padStart(2, "0")}`;
}
