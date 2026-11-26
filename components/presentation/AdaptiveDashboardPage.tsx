"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Plus, ReceiptText, Target, WalletCards } from "lucide-react";
import AccountCard from "@/components/dashboard/AccountCard";
import { Dialog } from "@/components/ui/dialog";
import { LoadingCollection, LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import {
  Alert,
  Bars,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Hero,
  List,
  Meter,
  ModalBody,
  ModalHeader,
  Page,
  Ratio,
  Row,
  Status,
  Tile,
  type HeroFact,
} from "@/components/kit";
import { useDashboardSnapshot, type DashboardSnapshot } from "@/hooks/use-dashboard-snapshot";
import { mapWalletToCashRegisterCard } from "@/lib/finance/cash-register-card";
import { formatEuro } from "@/lib/ledger/format";

const RECENT_LIMIT = 7;

function parseDay(date: string) {
  const parsed = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function shortDay(date: string) {
  return parseDay(date)?.toLocaleDateString("de-DE", { day: "numeric", month: "short" }) ?? date;
}

function fullDay(date: string) {
  return parseDay(date)?.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) ?? date;
}

function daysAgo(date: string) {
  const parsed = parseDay(date);
  if (!parsed) return "";
  const days = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 86_400_000));
  if (days === 0) return "heute";
  if (days === 1) return "gestern";
  return `vor ${days} Tagen`;
}

function totals(snapshot: DashboardSnapshot | null) {
  let income = 0;
  let expenses = 0;
  for (const item of snapshot?.transactions ?? []) {
    const amount = Number(item.amountMinor);
    if (amount >= 0) income += amount;
    else expenses += Math.abs(amount);
  }
  return { income, expenses };
}

export default function AdaptiveDashboardPage() {
  const { snapshot, loading, error, retry } = useDashboardSnapshot();
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [cardPreviewOpen, setCardPreviewOpen] = useState(false);

  const transactions = snapshot?.transactions ?? [];
  const goals = (snapshot?.goals ?? []).map((goal) => {
    const target = Number(goal.target_amount_minor);
    const saved = Number(goal.saved_amount_minor);
    return {
      title: goal.title,
      target,
      saved,
      deadline: goal.deadline,
      progress: target ? Math.round((saved / target) * 100) : 0,
    };
  });
  const categories = [...(snapshot?.categories ?? [])].sort((a, b) => Number(b.amountMinor) - Number(a.amountMinor));
  const reviews = transactions.filter((item) => item.reviewStatus !== "Geprüft");
  const cashWallets = snapshot?.wallets.filter((wallet) => wallet.type === "cash") ?? [];
  const cashWallet = cashWallets.find((wallet) => wallet.id === selectedWalletId) ?? cashWallets[0] ?? null;
  const cashCard = cashWallet ? mapWalletToCashRegisterCard(cashWallet) : null;
  const { income, expenses } = totals(snapshot);
  const lastDate = transactions[0]?.date;
  const hasCount = Boolean(cashWallet?.lastCountAt);
  const countMatches = hasCount && Math.abs(Number(cashWallet?.lastCountDifferenceMinor ?? 0)) < 0.01;
  const nextGoal = goals.find((goal) => goal.progress < 100) ?? goals[0];
  const pending = loading && !snapshot;

  /* Until a snapshot arrives nothing is known, so no fact may claim otherwise. */
  const unknown = !snapshot;
  const placeholder = loading ? "…" : "–";
  const knownFacts: HeroFact[] = [
    {
      label: "Kassenprüfung",
      value: !hasCount ? "Offen" : countMatches ? "Stimmt" : "Abweichung",
      tone: !hasCount ? "warning" : countMatches ? "success" : "danger",
      detail: cashWallet?.lastCountAt ? `Zuletzt am ${fullDay(cashWallet.lastCountAt)}` : "Noch nie gezählt",
      href: "/dashboard/funds",
    },
    {
      label: "Zu prüfen",
      value: String(reviews.length),
      tone: reviews.length ? "warning" : undefined,
      detail: reviews.length ? "Buchungen ohne geprüften Beleg" : "Alles geprüft",
      href: "/dashboard/transactions",
    },
    {
      label: "Letzte Buchung",
      value: lastDate ? shortDay(lastDate) : "Keine",
      detail: lastDate ? daysAgo(lastDate) : "Noch nichts erfasst",
      href: "/dashboard/transactions",
    },
    {
      label: "Nächstes Ziel",
      value: nextGoal ? `${nextGoal.progress} %` : "Keins",
      detail: nextGoal ? nextGoal.title : "Noch kein Ziel angelegt",
      href: "/dashboard/goals",
    },
  ];

  const facts: HeroFact[] = unknown
    ? knownFacts.map(({ label, href }) => ({ label, href, value: placeholder }))
    : knownFacts;

  const today = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });

  return (
    <Page
      title="Übersicht"
      eyebrow={today}
      aria-label="Finanzübersicht"
      aria-busy={loading}
      actions={
        <>
          <ButtonLink href="/dashboard/transactions" variant="primary">
            <Plus aria-hidden="true" /> Transaktion erfassen
          </ButtonLink>
          <ButtonLink href="/dashboard/receipts">
            <ReceiptText aria-hidden="true" /> Beleg hochladen
          </ButtonLink>
        </>
      }
    >
      <LoadingStatus loading={loading} label="Finanzübersicht wird geladen…" />
      {error ? (
        <Alert tone="danger" action={<Button size="sm" onClick={retry}>Erneut laden</Button>}>
          {error}
        </Alert>
      ) : null}

      <Hero
        label={
          cashWallets.length > 1 ? (
            <>
              <span>Kassenbestand</span>
              <select
                className="ui-input ui-hero-select"
                aria-label="Kasse auswählen"
                value={cashWallet?.id ?? ""}
                onChange={(event) => setSelectedWalletId(event.target.value)}
              >
                {cashWallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
              </select>
            </>
          ) : (
            <span>Kassenbestand{cashWallet ? ` · ${cashWallet.name}` : ""}</span>
          )
        }
        value={
          <LoadingText loading={pending}>
            {cashWallet ? formatEuro(cashWallet.balanceMinor) : pending ? "0,00 €" : error ? "–" : "Keine Kasse"}
          </LoadingText>
        }
        facts={facts}
      >
        {unknown ? null : (
          <Ratio
            a={{ label: "Einnahmen", amount: income, text: formatEuro(income) }}
            b={{ label: "Ausgaben", amount: expenses, text: formatEuro(expenses) }}
          />
        )}
        {cashWallet ? (
          <div className="ui-hero-actions">
            <Button size="sm" onClick={() => setCardPreviewOpen(true)}>
              <WalletCards aria-hidden="true" /> Karte ansehen
            </Button>
          </div>
        ) : null}
      </Hero>

      {unknown && !loading ? null : (
      <div className="ui-split">
        <Card
          title="Letzte Transaktionen"
          flush
          clip
          actions={<ButtonLink href="/dashboard/transactions" variant="ghost" size="sm">Alle anzeigen</ButtonLink>}
        >
          <LoadingCollection loading={loading} knownItemCount={transactions.length} label="Transaktionen werden geladen…">
            {transactions.length ? (
              <List>
                {transactions.slice(0, RECENT_LIMIT).map((item, index) => {
                  const amount = Number(item.amountMinor);
                  return (
                    <Row
                      key={`${item.title}-${index}`}
                      href="/dashboard/transactions"
                      leading={<Tile>{amount >= 0 ? <ArrowDownLeft /> : <ArrowUpRight />}</Tile>}
                      title={item.title}
                      subtitle={`${item.category} · ${fullDay(item.date)}`}
                      trailing={
                        <>
                          <span className="ui-amount" data-tone={amount >= 0 ? "in" : undefined}>
                            {formatEuro(item.amountMinor, { sign: "always" })}
                          </span>
                          {!item.receipt ? (
                            <Status>Ohne Beleg</Status>
                          ) : item.reviewStatus !== "Geprüft" ? (
                            <Status tone={item.reviewStatus === "Ungültig" ? "danger" : "warning"}>{item.reviewStatus}</Status>
                          ) : null}
                        </>
                      }
                    />
                  );
                })}
              </List>
            ) : (
              <EmptyState
                icon={<ReceiptText />}
                title="Noch keine Transaktionen"
                description="Die erste Einnahme oder Ausgabe erscheint hier."
                action={<ButtonLink href="/dashboard/transactions" variant="primary">Transaktion erfassen</ButtonLink>}
              />
            )}
          </LoadingCollection>
        </Card>

        <div className="ui-stack">
          <Card title="Ausgaben nach Kategorie">
            <LoadingCollection loading={loading} knownItemCount={categories.length} label="Ausgaben werden geladen…">
              {categories.length ? (
                <Bars
                  label="Ausgaben nach Kategorie"
                  items={categories.map((item) => ({
                    name: item.name,
                    detail: `${item.progress} %`,
                    share: item.progress,
                    value: formatEuro(item.amountMinor),
                  }))}
                />
              ) : (
                <p className="ui-muted">Noch keine Ausgaben erfasst.</p>
              )}
            </LoadingCollection>
          </Card>

          <Card
            title="Ziele"
            actions={goals.length ? <ButtonLink href="/dashboard/goals" variant="ghost" size="sm">Alle Ziele</ButtonLink> : undefined}
          >
            <LoadingCollection loading={loading} knownItemCount={goals.length} label="Ziele werden geladen…">
              {goals.length ? (
                <div className="ui-form">
                  {goals.slice(0, 3).map((goal, index) => (
                    <div key={`${goal.title}-${index}`} className="ui-goal-line">
                      <span><b>{goal.title}</b><span>{goal.progress} %</span></span>
                      <Meter value={goal.progress} label={`${goal.title}: ${goal.progress} Prozent`} />
                      <small>
                        {formatEuro(goal.saved)} von {formatEuro(goal.target)} · bis {fullDay(goal.deadline)}
                      </small>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  size="sm"
                  icon={<Target />}
                  title="Noch kein Ziel"
                  description="Legt fest, wofür ihr sammelt."
                  action={<ButtonLink href="/dashboard/goals">Ziel anlegen</ButtonLink>}
                />
              )}
            </LoadingCollection>
          </Card>
        </div>
      </div>
      )}

      {cardPreviewOpen && cashWallet ? (
        <Dialog label={`${cashWallet.name} anzeigen`} onClose={() => setCardPreviewOpen(false)} size="sm">
          <ModalHeader title={cashWallet.name} description="Kassenkarte" />
          <ModalBody className="ui-card-stage">
            <AccountCard details={cashCard?.details ?? { accountName: cashWallet.name }} cardColor={cashCard?.details.color} />
          </ModalBody>
        </Dialog>
      ) : null}
    </Page>
  );
}
