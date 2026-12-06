"use client";

import { useState } from "react";
import { Plus, ReceiptText, Target } from "lucide-react";
import { LoadingCollection, LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import {
  Alert,
  Bars,
  Button,
  ButtonLink,
  Card,
  DateMark,
  EmptyState,
  GoalLine,
  Hero,
  List,
  Page,
  Ratio,
  Row,
  Select,
  Status,
  type HeroFact,
} from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { useDashboardSnapshot, type DashboardSnapshotResult } from "@/hooks/use-dashboard-snapshot";
import { formatEuro } from "@/lib/ledger/format";
import { balanceHistory } from "@/lib/ledger/history";
import { todayIso } from "@/lib/ui/calendar";
import { BalanceSpark } from "@/components/reports/BalanceSpark";

const RECENT_LIMIT = 7;
const SPARK_DAYS = 60;

function parseDay(date: string) {
  const parsed = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function fullDay(date: string | null) {
  if (!date) return "";
  return parseDay(date)?.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) ?? date;
}

export default function AdaptiveDashboardPage({ initialResult }: { initialResult?: DashboardSnapshotResult }) {
  const { snapshot: clientSnapshot, loading, error, retry } = useDashboardSnapshot(initialResult);
  /* Do not hydrate server error markup with a browser-only cached snapshot. */
  const snapshot = initialResult && !initialResult.ok && error ? null : clientSnapshot;
  const { can } = useAccess();
  /* Students see the public view: the result, public bookings and goals, not registers or receipt checks. */
  const committee = can("viewOperationalTransactions");
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);

  const transactions = snapshot?.transactions ?? [];
  const transactionCount = snapshot?.transactionCount ?? 0;
  const missingReceiptCount = committee ? snapshot?.missingReceiptCount ?? 0 : 0;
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
  const cashWallets = snapshot?.wallets.filter((wallet) => wallet.type === "cash") ?? [];
  const cashWallet = cashWallets.find((wallet) => wallet.id === selectedWalletId) ?? cashWallets[0] ?? null;
  const incomeMinor = committee ? cashWallet?.incomeMinor : snapshot?.incomeMinor;
  const expenseMinor = committee ? cashWallet?.expenseMinor : snapshot?.expenseMinor;
  const income = Number(incomeMinor ?? "0");
  const expenses = Number(expenseMinor ?? "0");
  const hasCount = Boolean(cashWallet?.lastCountAt);
  const countMatches = hasCount && Math.abs(Number(cashWallet?.lastCountDifferenceMinor ?? 0)) < 0.01;
  const pending = loading && !snapshot;

  /* Until a snapshot arrives nothing is known, so no fact may claim otherwise. */
  const unknown = !snapshot;
  const placeholder = loading ? "…" : "–";
  const knownFacts: HeroFact[] = committee ? [
    {
      label: "Kassenprüfung",
      value: !hasCount ? "Offen" : countMatches ? "Stimmt" : "Abweichung",
      tone: !hasCount ? "warning" : countMatches ? "success" : "danger",
      detail: cashWallet?.lastCountAt ? `Zuletzt am ${fullDay(cashWallet.lastCountAt)}` : "Noch nie gezählt",
      href: "/dashboard/funds",
    },
    {
      label: "Ohne geprüften Beleg",
      value: String(snapshot?.unreviewedTransactionCount ?? 0),
      tone: snapshot?.unreviewedTransactionCount ? "warning" : undefined,
      detail: snapshot?.unreviewedTransactionCount ? "Buchungen" : "Alles geprüft",
      href: "/dashboard/transactions",
    },
  ] : [
    { label: "Buchungen", value: String(transactionCount), detail: "Öffentlich sichtbar", href: "/dashboard/transactions" },
    { label: "Ziele", value: String(goals.length), detail: goals.length ? "Im Blick" : "Noch keine", href: "/dashboard/goals" },
  ];

  const facts: HeroFact[] = unknown
    ? knownFacts.map(({ label, href }) => ({ label, href, value: placeholder }))
    : knownFacts;

  const today = new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long" });

  return (
    <Page
      className="finance-overview-page"
      title="Übersicht"
      eyebrow={today}
      aria-label="Finanzübersicht"
      aria-busy={loading}
      actions={
        <>
          {can("createTransactions") ? (
            <ButtonLink href="/dashboard/transactions" variant="primary">
              <Plus aria-hidden="true" /> Transaktion erfassen
            </ButtonLink>
          ) : null}
          {can("uploadReceipts") ? (
            <ButtonLink href="/dashboard/receipts">
              <ReceiptText aria-hidden="true" /> Beleg hochladen
            </ButtonLink>
          ) : null}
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
          !committee ? <span>Ergebnis</span> : cashWallets.length > 1 ? (
            <>
              <span>Kassenbestand</span>
              <Select
                variant="hero"
                aria-label="Kasse auswählen"
                value={cashWallet?.id ?? ""}
                onChange={setSelectedWalletId}
                options={cashWallets.map((wallet) => ({ value: wallet.id, label: wallet.name }))}
              />
            </>
          ) : (
            <span>Kassenbestand{cashWallet ? ` · ${cashWallet.name}` : ""}</span>
          )
        }
        value={
          <LoadingText loading={pending}>
            {!committee ? formatEuro((BigInt(incomeMinor ?? "0") - BigInt(expenseMinor ?? "0")).toString()) : cashWallet ? formatEuro(cashWallet.balanceMinor) : pending ? "0,00 €" : error ? "–" : "Keine Kasse"}
          </LoadingText>
        }
        facts={facts}
      >
        {unknown || !committee || !cashWallet ? null : (
          <BalanceSpark
            points={balanceHistory({ walletId: cashWallet.id, balanceMinor: Number(cashWallet.balanceMinor), movements: cashWallet.historyMovements, today: todayIso(), days: SPARK_DAYS })}
          />
        )}
        {unknown ? null : (
          <Ratio
            a={{ label: "Einnahmen", amount: income, text: formatEuro(incomeMinor ?? "0") }}
            b={{ label: "Ausgaben", amount: expenses, text: formatEuro(expenseMinor ?? "0") }}
          />
        )}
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
                {transactions.slice(0, RECENT_LIMIT).map((item) => {
                  const amount = Number(item.amountMinor);
                  return (
                    <Row
                      key={item.id}
                      href="/dashboard/transactions"
                      leading={<DateMark date={parseDay(item.date) ?? new Date(Number.NaN)} />}
                      title={item.title}
                      subtitle={item.category}
                      trailing={
                        <>
                          <span className="ui-amount" data-tone={amount >= 0 ? "in" : undefined}>
                            {formatEuro(item.amountMinor, { sign: "always" })}
                          </span>
                          {committee && item.receipt && item.reviewStatus !== "Geprüft" ? (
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
                action={can("createTransactions") ? <ButtonLink href="/dashboard/transactions" variant="primary">Transaktion erfassen</ButtonLink> : undefined}
              />
            )}
          </LoadingCollection>
        </Card>

        <div className="ui-stack">
          {committee && missingReceiptCount > 0 ? (
            <Card title="Fehlende Belege" description="Für diese Ausgaben fehlt noch ein geprüfter Beleg.">
              <ButtonLink href="/dashboard/transactions?filter=receipt-missing" variant="ghost">
                {missingReceiptCount === 1 ? "1 Beleg fehlt" : `${missingReceiptCount} Belege fehlen`}
              </ButtonLink>
            </Card>
          ) : null}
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
                    <GoalLine
                      key={`${goal.title}-${index}`}
                      title={goal.title}
                      progress={goal.progress}
                      detail={`${formatEuro(goal.saved)} von ${formatEuro(goal.target)} · bis ${fullDay(goal.deadline)}`}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  size="sm"
                  icon={<Target />}
                  title="Noch kein Ziel"
                  description="Legt fest, wofür ihr sammelt."
                  action={can("manageGoals") ? <ButtonLink href="/dashboard/goals">Ziel anlegen</ButtonLink> : undefined}
                />
              )}
            </LoadingCollection>
          </Card>
        </div>
      </div>
      )}

    </Page>
  );
}
