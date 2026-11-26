"use client";

import { Banknote, Pencil, Plus, ShieldCheck } from "lucide-react";
import AccountCard, { type AccountCardDetails } from "@/components/dashboard/AccountCard";
import { LoadingText } from "@/components/ui/loading-state";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Hero,
  List,
  Page,
  Row,
  SkeletonRows,
  Status,
  Tabs,
  Tile,
  type HeroFact,
} from "@/components/kit";

/*
 * Kassen, one layout for every screen size: pick a register, see what should be in it,
 * count it. The audit log and the register's card sit underneath.
 */

type FundsCard = {
  id: string;
  details: Pick<AccountCardDetails, "accountName"> & Partial<Omit<AccountCardDetails, "accountName">>;
  balance: number;
};

type FundsCashBox = {
  id: string;
  name: string;
  balance: number;
  responsible: string;
  lastCountDate: string;
  countStatus: "matched" | "discrepancy";
  difference: number;
};

type FundsAudit = {
  id: string;
  date: string;
  auditor: string;
  countedAmount: number;
  bookBalance: number;
  difference: number;
  note?: string;
};

type FundsViewProps = {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  notice: string;
  cards: FundsCard[];
  activeCard: FundsCard | undefined;
  activeCardIndex: number;
  cashBox: FundsCashBox;
  auditLogs: FundsAudit[];
  euro: (value: number) => string;
  onSelectCard: (index: number) => void;
  onAddCard: () => void;
  onEditCard: () => void;
  onCountCash: () => void;
};

const isMatch = (difference: number) => Math.abs(difference) < 0.01;

export default function AdaptiveFundsView({
  loading,
  error,
  onRetry,
  notice,
  cards,
  activeCard,
  activeCardIndex,
  cashBox,
  auditLogs,
  euro,
  onSelectCard,
  onAddCard,
  onEditCard,
  onCountCash,
}: FundsViewProps) {
  const total = cards.reduce((sum, card) => sum + card.balance, 0);
  const counted = Boolean(cashBox.lastCountDate);
  const pending = loading && !cards.length;

  const facts: HeroFact[] = [
    {
      label: "Kassenprüfung",
      value: !counted ? "Offen" : isMatch(cashBox.difference) ? "Stimmt" : "Abweichung",
      tone: !counted ? "warning" : isMatch(cashBox.difference) ? "success" : "danger",
      detail: counted ? `Zuletzt: ${cashBox.lastCountDate}` : "Noch nie gezählt",
    },
    {
      label: "Differenz",
      value: counted ? euro(cashBox.difference) : "–",
      detail: counted ? "Gezählt minus Buchbestand" : "Erst nach einer Zählung",
    },
    {
      label: "Gezählt von",
      value: cashBox.responsible || "–",
      detail: counted ? cashBox.lastCountDate : "Noch niemand",
    },
    {
      label: "Alle Kassen",
      value: euro(total),
      detail: cards.length === 1 ? "1 Kasse" : `${cards.length} Kassen`,
    },
  ];

  return (
    <Page
      title="Kassen"
      eyebrow="Abi 2026"
      aria-busy={loading}
      actions={
        <Button variant={cards.length ? "secondary" : "primary"} onClick={onAddCard} disabled={loading || Boolean(error)}>
          <Plus aria-hidden="true" /> Kasse hinzufügen
        </Button>
      }
    >
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={onRetry}>Erneut laden</Button>}>{error}</Alert> : null}
      {notice ? <Alert>{notice}</Alert> : null}

      {cards.length > 1 ? (
        <Tabs
          label="Kasse auswählen"
          value={activeCard?.id ?? ""}
          onChange={(id) => onSelectCard(cards.findIndex((card) => card.id === id))}
          items={cards.map((card) => ({ value: card.id, label: card.details.accountName }))}
        />
      ) : null}

      {pending ? (
        <Card flush><SkeletonRows rows={4} label="Kassen werden geladen…" /></Card>
      ) : error && !activeCard ? null : !activeCard ? (
        <Card>
          <EmptyState
            icon={<Banknote />}
            title="Noch keine Kasse"
            description="Lege eine Kasse an, um ihren Bestand zu führen und zu zählen."
            action={<Button variant="primary" onClick={onAddCard} disabled={Boolean(error)}>Kasse hinzufügen</Button>}
          />
        </Card>
      ) : (
        <>
          <Hero
            label={<span>Sollbestand · {activeCard.details.accountName}</span>}
            value={<LoadingText loading={pending}>{euro(activeCardIndex >= 0 ? cashBox.balance : 0)}</LoadingText>}
            facts={facts}
          >
            <div className="ui-hero-actions">
              <Button variant="primary" size="lg" onClick={onCountCash}>
                <ShieldCheck aria-hidden="true" /> Kasse zählen
              </Button>
              <Button size="lg" onClick={onEditCard}>
                <Pencil aria-hidden="true" /> Bearbeiten
              </Button>
            </div>
          </Hero>

          <div className="ui-split">
            <Card title="Prüfprotokoll" count={auditLogs.length || undefined} flush clip>
              {auditLogs.length ? (
                <List>
                  {auditLogs.map((entry) => (
                    <Row
                      key={entry.id}
                      leading={<Tile tone={isMatch(entry.difference) ? "success" : "danger"}><ShieldCheck /></Tile>}
                      title={entry.note ?? "Kassenprüfung"}
                      subtitle={`${entry.date} · ${entry.auditor}`}
                      trailing={
                        <>
                          <span className="ui-amount">{euro(entry.countedAmount)}</span>
                          <Status tone={isMatch(entry.difference) ? "success" : "danger"}>
                            {isMatch(entry.difference) ? "Stimmt" : euro(entry.difference)}
                          </Status>
                        </>
                      }
                    />
                  ))}
                </List>
              ) : (
                <EmptyState
                  icon={<ShieldCheck />}
                  title="Noch keine Prüfung"
                  description="Jede Zählung wird hier mit Datum und Person festgehalten."
                  action={<Button onClick={onCountCash}>Kasse zählen</Button>}
                />
              )}
            </Card>

            <Card title="Kassenkarte" description="Nur zur Darstellung, ohne Bankfunktion.">
              <div className="ui-card-stage">
                <AccountCard details={activeCard.details} cardColor={activeCard.details.color} />
              </div>
            </Card>
          </div>
        </>
      )}
    </Page>
  );
}
