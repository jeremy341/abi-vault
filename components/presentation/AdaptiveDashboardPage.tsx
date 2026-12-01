"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import styles from "./DashboardOverview.module.css";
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
import { useDashboardSnapshot, type DashboardSnapshot } from "@/hooks/use-dashboard-snapshot";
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

function fullDay(date: string) {
  return parseDay(date)?.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) ?? date;
}

/* Income and expenses of the register shown above them; transfers are neither. */
function totals(snapshot: DashboardSnapshot | null, walletId: string | undefined) {
  let income = 0;
  let expenses = 0;
  const all = snapshot?.transactions ?? [];
  const scoped = walletId && all.some((item) => item.walletId) ? all.filter((item) => item.walletId === walletId) : all;
  for (const item of scoped) {
    if (item.type === "transfer") continue;
    const amount = Number(item.amountMinor);
    if (amount >= 0) income += amount;
    else expenses += Math.abs(amount);
  }
  return { income, expenses };
}

export default function AdaptiveDashboardPage() {
  const { userId, orgId } = useAuth();
  const { role } = useAccess();
  // Never reuse a previous user's, committee's or role's operational rows.
  const scope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}:${role ?? "no-role"}`;
  return <Overview key={scope} scope={scope} />;
}

function Overview({ scope }: { scope: string }) {
  const { snapshot, loading, error, retry } = useDashboardSnapshot(scope);
  const { can } = useAccess();
  /* Students see the public view: the result, public bookings and goals, not registers or receipt checks. */
  const committee = can("viewOperationalTransactions");
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);

  const transactions = snapshot?.transactions ?? [];
  const tasks = [
    ...(can("uploadReceipts") ? [{
      label: "Pflichtbeleg fehlt",
      count: transactions.filter((item) => "receiptMissing" in item && item.receiptMissing && !item.receipt).length,
      href: "/dashboard/transactions?filter=receipt-absent",
    }] : []),
    ...(can("reviewReceipts") ? [
      { label: "Belege prüfen", count: snapshot?.receiptCounts?.pending ?? null, href: "/dashboard/receipts?status=pending" },
      { label: "Abgelehnte Belege", count: snapshot?.receiptCounts?.rejected ?? null, href: "/dashboard/receipts?status=rejected" },
    ] : []),
  ];
  const openTasks = tasks.filter((task) => task.count !== 0);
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
  const { income, expenses } = totals(snapshot, cashWallet?.id);
  const hasCount = Boolean(cashWallet?.lastCountAt);
  const difference = cashWallet?.lastCountDifferenceMinor;
  const countMatches = difference == null ? null : Number(difference) === 0;
  const pending = loading && !snapshot;

  /* Until a snapshot arrives nothing is known, so no fact may claim otherwise. */
  const unknown = !snapshot;
  const placeholder = loading ? "…" : "–";
  const knownFacts: HeroFact[] = committee ? [
    {
      label: "Kassenprüfung",
      value: !cashWallet ? "–" : !hasCount ? "Offen" : countMatches === null ? "Unbekannt" : countMatches ? "Stimmt" : "Abweichung",
      tone: !cashWallet ? undefined : !hasCount ? "warning" : countMatches === null ? undefined : countMatches ? "success" : "danger",
      detail: cashWallet?.lastCountAt ? `Zuletzt am ${fullDay(cashWallet.lastCountAt)}` : cashWallet ? "Noch nie gezählt" : "Keine Kasse",
      href: "/dashboard/funds",
    },
    {
      label: "Buchungen",
      value: String(transactions.length),
      detail: cashWallets.length > 1 ? "Alle Kassen" : undefined,
      href: "/dashboard/transactions",
    },
  ] : [
    { label: "Buchungen", value: String(transactions.length), detail: "Öffentlich sichtbar", href: "/dashboard/transactions" },
    { label: "Ziele", value: String(goals.length), detail: goals.length ? "Im Blick" : "Noch keine", href: "/dashboard/goals" },
  ];

  const facts: HeroFact[] = unknown
    ? knownFacts.map(({ label, href }) => ({ label, href, value: placeholder }))
    : knownFacts;

  const today = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });

  return (
    <Page
      className={styles.overview}
      title="Übersicht"
      eyebrow={today}
      aria-label="Finanzübersicht"
      aria-busy={loading}
      actions={
        <>
          {can("createTransactions") ? (
            <ButtonLink href="/dashboard/transactions?action=new" variant="primary">
              <Plus aria-hidden="true" /> Buchung erfassen
            </ButtonLink>
          ) : null}
          {can("uploadReceipts") ? (
            <ButtonLink href="/dashboard/receipts?action=upload">
              <ReceiptText aria-hidden="true" /> Beleg hochladen
            </ButtonLink>
          ) : null}
        </>
      }
    >
      <LoadingStatus loading={loading} label="Finanzübersicht wird geladen…" />
      {error ? (
        <Alert tone="danger" action={<Button size="sm" onClick={retry}>Erneut laden</Button>}>
          {error}{snapshot ? " Angezeigt wird der letzte verfügbare Stand." : ""}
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
            {unknown ? placeholder : !committee ? formatEuro(income - expenses) : cashWallet ? formatEuro(cashWallet.balanceMinor) : "Keine Kasse"}
          </LoadingText>
        }
        facts={facts}
      >
        {unknown || !committee || !cashWallet ? null : (
          <BalanceSpark
            points={balanceHistory({ walletId: cashWallet.id, balanceMinor: Number(cashWallet.balanceMinor), movements: transactions, today: todayIso(), days: SPARK_DAYS })}
          />
        )}
        {unknown ? null : (
          <Ratio
            a={{ label: "Einnahmen", amount: income, text: formatEuro(income) }}
            b={{ label: "Ausgaben", amount: expenses, text: formatEuro(expenses) }}
          />
        )}
      </Hero>

      {snapshot && tasks.length > 0 ? (
        <Card title="Zu erledigen" className={styles.tasks}>
          {openTasks.length ? (
            <ul className={styles.taskList}>
              {openTasks.map(({ label, count, href }) => (
                <li key={href}><Link href={href}>
                  <span>{label}</span>
                  <span className={styles.taskCount}>{count ?? "Anzahl nicht verfügbar"}</span>
                </Link></li>
              ))}
            </ul>
          ) : <p className="ui-muted">Keine offenen Belegaufgaben.</p>}
        </Card>
      ) : null}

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
                      href={`/dashboard/transactions?transaction=${encodeURIComponent(item.id)}`}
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
                action={can("createTransactions") ? <ButtonLink href="/dashboard/transactions?action=new" variant="primary">Transaktion erfassen</ButtonLink> : undefined}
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
