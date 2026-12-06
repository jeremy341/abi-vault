"use client";

import { Banknote, Pencil, Plus, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import AccountCard, { type AccountCardDetails } from "@/components/dashboard/AccountCard";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Hero,
  Page,
  SkeletonRows,
  Tabs,
  type HeroFact,
} from "@/components/kit";
import { formatEuro } from "@/lib/ledger/format";

/*
 * Kassen, one layout for every screen size: pick a register, see what should be in it,
 * count it. The audit log and the register's card sit underneath.
 */

export type FundsRegister = {
  id: string;
  details: Pick<AccountCardDetails, "accountName"> & Partial<Omit<AccountCardDetails, "accountName">>;
  balanceMinor: string;
  lastCountAt: string | null;
  lastCountDifferenceMinor: string | null;
  lastCountedByName: string | null;
};

type FundsViewProps = {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  notice: string;
  registers: FundsRegister[];
  active: FundsRegister | undefined;
  /** The active register's last count still needs a second person. */
  awaitingConfirmation: boolean;
  canManage: boolean;
  canCount: boolean;
  onSelect: (id: string) => void;
  onAddCard: () => void;
  onEditCard: () => void;
  onCountCash: () => void;
  history: ReactNode;
};

function countDay(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toDateString() === new Date().toDateString()
    ? "Heute"
    : date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function checkFact(register: FundsRegister, awaitingConfirmation: boolean): HeroFact {
  if (!register.lastCountAt) return { label: "Kassenprüfung", value: "Offen", tone: "warning", detail: "Noch nie gezählt" };
  const difference = BigInt(register.lastCountDifferenceMinor ?? "0");
  const matches = difference === BigInt(0);
  const detail = [
    matches ? null : formatEuro(difference, { sign: "always" }),
    countDay(register.lastCountAt),
    register.lastCountedByName,
    awaitingConfirmation ? "Bestätigung ausstehend" : null,
  ].filter(Boolean).join(" · ");
  return {
    label: "Kassenprüfung",
    value: !matches ? "Abweichung" : awaitingConfirmation ? "Unbestätigt" : "Stimmt",
    tone: !matches ? "danger" : awaitingConfirmation ? "warning" : "success",
    detail,
  };
}

export default function AdaptiveFundsView({
  loading,
  error,
  onRetry,
  notice,
  registers,
  active,
  awaitingConfirmation,
  canManage,
  canCount,
  onSelect,
  onAddCard,
  onEditCard,
  onCountCash,
  history,
}: FundsViewProps) {
  const total = registers.reduce((sum, register) => sum + BigInt(register.balanceMinor), BigInt(0));
  const pending = loading && !registers.length;
  const facts: HeroFact[] = active
    ? [
        checkFact(active, awaitingConfirmation),
        /* With one register the total would only repeat the figure above. */
        ...(registers.length > 1 ? [{ label: "Alle Kassen", value: formatEuro(total), detail: `${registers.length} Kassen` }] : []),
      ]
    : [];

  return (
    <Page
      className="finance-cash-page"
      title="Kassen"
      aria-busy={loading}
      actions={canManage ? (
        <Button variant={registers.length ? "secondary" : "primary"} onClick={onAddCard} disabled={loading || Boolean(error)}>
          <Plus aria-hidden="true" /> Kasse hinzufügen
        </Button>
      ) : undefined}
    >
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={onRetry}>Erneut laden</Button>}>{error}</Alert> : null}
      {notice ? <Alert>{notice}</Alert> : null}

      {registers.length > 1 ? (
        <Tabs
          label="Kasse auswählen"
          value={active?.id ?? ""}
          onChange={onSelect}
          items={registers.map((register) => ({ value: register.id, label: register.details.accountName }))}
        />
      ) : null}

      {pending ? (
        <Card flush><SkeletonRows rows={4} label="Kassen werden geladen…" /></Card>
      ) : error && !active ? null : !active ? (
        <Card>
          <EmptyState
            icon={<Banknote />}
            title="Noch keine Kasse"
            description="Lege eine Kasse an, um ihren Bestand zu führen und zu zählen."
            action={canManage ? <Button variant="primary" onClick={onAddCard} disabled={Boolean(error)}>Kasse hinzufügen</Button> : undefined}
          />
        </Card>
      ) : (
        <>
          <Hero
            label={<span>Sollbestand · {active.details.accountName}</span>}
            value={formatEuro(active.balanceMinor)}
            facts={facts}
          >
            {canCount || canManage ? (
              <div className="ui-hero-actions">
                {canCount ? (
                  <Button variant="primary" size="lg" onClick={onCountCash}>
                    <ShieldCheck aria-hidden="true" /> Kasse zählen
                  </Button>
                ) : null}
                {canManage ? (
                  <Button size="lg" onClick={onEditCard}>
                    <Pencil aria-hidden="true" /> Bearbeiten
                  </Button>
                ) : null}
              </div>
            ) : null}
          </Hero>

          <div className="ui-split">
            {history}
            <Card title="Kassenkarte" description="Nur zur Darstellung, ohne Bankfunktion.">
              <div className="ui-card-stage">
                <AccountCard details={active.details} cardColor={active.details.color} />
              </div>
            </Card>
          </div>
        </>
      )}
    </Page>
  );
}
