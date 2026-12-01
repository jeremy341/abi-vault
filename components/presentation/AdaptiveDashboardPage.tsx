"use client";

import { useState } from "react";
import { Plus, ReceiptText, Target, TrendingDown } from "lucide-react";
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
import { gettingStartedFlag } from "@/components/dashboard/device-flag";
import { GettingStarted } from "@/components/dashboard/GettingStarted";
import { StudentGuide } from "@/components/dashboard/StudentGuide";
import { TodoCard } from "@/components/dashboard/TodoCard";
import { useDeviceFlag } from "@/components/dashboard/use-device-flag";
import { useSetupChecklist } from "@/components/dashboard/use-setup-progress";
import type { SetupProgressResult } from "@/features/finance/actions/setup";
import type { FinanceTodoResult } from "@/features/finance/actions/todo";
import { useDashboardSnapshot, useFinanceTodo, type DashboardSnapshotResult } from "@/hooks/use-dashboard-snapshot";
import { formatEuro } from "@/lib/ledger/format";
import { balanceHistory } from "@/lib/ledger/history";
import { buildTodoItems } from "@/lib/finance/todo";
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

export default function AdaptiveDashboardPage({ initialResult, initialTodo, initialSetup }: { initialResult?: DashboardSnapshotResult; initialTodo?: FinanceTodoResult; initialSetup?: SetupProgressResult }) {
  const { snapshot: clientSnapshot, loading, error, retry } = useDashboardSnapshot(initialResult);
  /* Do not hydrate server error markup with a browser-only cached snapshot. */
  const snapshot = initialResult && !initialResult.ok && error ? null : clientSnapshot;
  const { can } = useAccess();
  /* Students see the public view: the result, public bookings and goals, not registers or receipt checks. */
  const committee = can("viewOperationalTransactions");
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const todo = useFinanceTodo(initialTodo, committee);
  const setupHidden = useDeviceFlag(gettingStartedFlag);
  const setup = useSetupChecklist({ initial: initialSetup, enabled: committee, wanted: !setupHidden, can });

  const transactions = snapshot?.transactions ?? [];
  const transactionCount = snapshot?.transactionCount ?? 0;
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
  const pending = loading && !snapshot;

  /* The committee's open work stands in its own list. Students get two public counts instead.
     Until a snapshot arrives nothing is known, so no fact may claim otherwise. */
  const publicFacts: HeroFact[] | undefined = committee ? undefined : [
    { label: "Buchungen", value: snapshot ? String(transactionCount) : loading ? "…" : "–", detail: snapshot ? "Öffentlich sichtbar" : undefined, href: "/dashboard/transactions" },
    { label: "Ziele", value: snapshot ? String(goals.length) : loading ? "…" : "–", detail: !snapshot ? undefined : goals.length ? "Im Blick" : "Noch keine", href: "/dashboard/goals" },
  ];
  const todoItems = committee && snapshot
    ? buildTodoItems({
        wallets: cashWallets,
        missingReceiptCount: snapshot.missingReceiptCount,
        sources: todo.sources,
        now: new Date(),
        canCount: can("createTransactions"),
      })
    : [];

  /* Nothing is booked before a register exists, so there is no balance, no ongoing work and no figure to show. */
  const noRegister = committee && Boolean(snapshot) && cashWallets.length === 0;
  const showTodo = committee && (Boolean(snapshot) || loading) && !noRegister;
  /* While "Erste Schritte" is on screen it offers the first actions; the empty blocks below only explain. */
  const guided = committee && !setupHidden && !setup.complete && setup.total > 0;

  const today = new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long" });

  return (
    <Page
      className="finance-overview-page"
      title="Übersicht"
      eyebrow={today}
      aria-label="Finanzübersicht"
      aria-busy={loading}
      actions={can("createTransactions") || can("uploadReceipts") ? (
        <div className="overview-actions">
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
        </div>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Finanzübersicht wird geladen…" />
      {error ? (
        <Alert tone="danger" action={<Button size="sm" onClick={retry}>Erneut laden</Button>}>
          {error}
        </Alert>
      ) : null}

      <div className="overview-top" data-todo={showTodo || undefined}>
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
          facts={publicFacts}
        >
          {noRegister ? (
            <p className="overview-hero-note">Legt zuerst eine Kasse an. Dann seht ihr hier, wie viel Geld darin ist.</p>
          ) : null}
          {!snapshot || !committee || !cashWallet ? null : (
            <BalanceSpark
              points={balanceHistory({ walletId: cashWallet.id, balanceMinor: Number(cashWallet.balanceMinor), movements: cashWallet.historyMovements, today: todayIso(), days: SPARK_DAYS })}
            />
          )}
          {!snapshot || noRegister ? null : (
            <Ratio
              a={{ label: "Einnahmen", amount: income, text: formatEuro(incomeMinor ?? "0") }}
              b={{ label: "Ausgaben", amount: expenses, text: formatEuro(expenseMinor ?? "0") }}
            />
          )}
        </Hero>
        {showTodo ? (
          <TodoCard items={todoItems} loading={!snapshot || todo.loading} incomplete={Boolean(snapshot) && todo.incomplete} onRetry={todo.retry} />
        ) : null}
      </div>

      {committee ? <GettingStarted checklist={setup} /> : <StudentGuide />}

      {!snapshot && !loading ? null : (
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
                          ) : committee && item.receiptMissing ? (
                            <Status tone="warning">Beleg fehlt</Status>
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
                title={noRegister ? "Noch keine Kasse" : "Noch nichts eingetragen"}
                description={!committee
                  ? "Sobald das Komitee Einnahmen oder Ausgaben einträgt, siehst du sie hier."
                  : noRegister
                    ? "Legt zuerst eine Kasse an. Danach könnt ihr Einnahmen und Ausgaben eintragen."
                    : "Tragt die erste Einnahme ein, zum Beispiel einen Beitrag. Sie erscheint dann hier."}
                action={guided ? undefined : noRegister && can("manageWallets") ? (
                  <ButtonLink href="/dashboard/funds" variant="primary">Kasse hinzufügen</ButtonLink>
                ) : !noRegister && can("createTransactions") ? (
                  <ButtonLink href="/dashboard/transactions?neu=1" variant="primary">Einnahme erfassen</ButtonLink>
                ) : undefined}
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
                <EmptyState
                  size="sm"
                  icon={<TrendingDown />}
                  title="Noch keine Ausgaben"
                  description={committee
                    ? "Sobald die erste Ausgabe eingetragen ist, seht ihr hier, wofür das Geld draufgeht."
                    : "Sobald die erste Ausgabe eingetragen ist, siehst du hier, wofür das Geld draufgeht."}
                  action={!guided && committee && !noRegister && can("createTransactions") ? (
                    <ButtonLink href="/dashboard/transactions?neu=ausgabe">Ausgabe erfassen</ButtonLink>
                  ) : undefined}
                />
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
                  description={committee
                    ? "Legt fest, wofür ihr sammelt, zum Beispiel die Abifahrt."
                    : "Das Komitee hat noch kein Ziel angelegt."}
                  action={!guided && can("manageGoals") ? <ButtonLink href="/dashboard/goals">Ziel hinzufügen</ButtonLink> : undefined}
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
