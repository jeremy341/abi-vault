"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, CalendarDays, Plus, ReceiptText, Target, WalletCards, X } from "lucide-react";
import AccountCard from "@/components/dashboard/AccountCard";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import {
  CategoryRow,
  DashboardError,
  GoalRow,
  PanelHeader,
  ReviewRow,
  TransactionRow,
  type DashboardCategoryView,
  type DashboardGoalView,
  type DashboardReviewView,
  type DashboardTransactionView,
} from "@/components/dashboard/DashboardPanels";
import { usePresentationMode } from "@/hooks/use-presentation-mode";
import { useDashboardSnapshot, type DashboardSnapshot } from "@/hooks/use-dashboard-snapshot";
import { LoadingCollection, LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { mapWalletToCashRegisterCard } from "@/lib/finance/cash-register-card";
import styles from "@/app/dashboard/dashboard-adaptive.module.css";
import desktopStyles from "@/app/dashboard/dashboard-desktop.module.css";
import shared from "@/app/dashboard/dashboard.module.css";

function displayMinor(value: string) {
  return (Number(value) / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
}

function formatLastTransaction(date: string | undefined) {
  if (!date) return "Noch keine Transaktionen";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "Noch keine Transaktionen";

  const days = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 86_400_000));
  const time = parsed.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  if (days === 0) return `${time}, heute`;
  if (days === 1) return `${time}, vor 1 Tag`;
  return `${time}, vor ${days} Tagen`;
}

function displayDashboardTransactions(snapshot: DashboardSnapshot | null): DashboardTransactionView[] {
  if (!snapshot) return [];
  return snapshot.transactions.map((item) => ({
    title: item.title,
    category: item.category,
    date: item.date,
    amount: `${Number(item.amountMinor) >= 0 ? "+" : ""}${displayMinor(item.amountMinor)}`,
  }));
}

function displayDashboardGoals(snapshot: DashboardSnapshot | null): DashboardGoalView[] {
  if (!snapshot) return [];
  return snapshot.goals.map((goal) => {
    const target = Number(goal.target_amount_minor) / 100;
    const saved = Number(goal.saved_amount_minor) / 100;
    return {
      title: goal.title,
      target: target.toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }),
      saved: `${saved.toLocaleString("de-DE", { style: "currency", currency: "EUR" })} gesammelt`,
      progress: target ? Math.round((saved / target) * 100) : 0,
      date: new Date(`${goal.deadline}T00:00:00`).toLocaleDateString("de-DE"),
    };
  });
}

function displayDashboardCategories(snapshot: DashboardSnapshot | null): DashboardCategoryView[] {
  if (!snapshot) return [];
  return snapshot.categories.map((item) => ({
    title: item.name,
    amount: displayMinor(item.amountMinor),
    progress: item.progress,
  }));
}

function displayDashboardReviews(snapshot: DashboardSnapshot | null): DashboardReviewView[] {
  if (!snapshot) return [];
  return snapshot.transactions
    .filter((item) => item.reviewStatus !== "Geprüft")
    .map((item) => ({
      title: item.title,
      detail: item.receipt ? "Belegstatus offen" : "Bargeldzahlung ohne Beleg",
      href: "/dashboard/transactions",
    }));
}

function sumIncome(snapshot: DashboardSnapshot | null) {
  if (!snapshot) return 0;
  return snapshot.transactions
    .filter((item) => Number(item.amountMinor) >= 0)
    .reduce((sum, item) => sum + Number(item.amountMinor), 0);
}

function sumExpenses(snapshot: DashboardSnapshot | null) {
  if (!snapshot) return 0;
  return snapshot.transactions
    .filter((item) => Number(item.amountMinor) < 0)
    .reduce((sum, item) => sum + Math.abs(Number(item.amountMinor)), 0);
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className={shared.emptyNote}>{children}</p>;
}

function ReviewSection({ items, loading }: { items: DashboardReviewView[]; loading: boolean }) {
  return (
    <article className={shared.panel}>
      <PanelHeader
        title="Zu prüfen"
        description="Aufgaben mit Handlungsbedarf"
        value={
          <span className={shared.panelValue}>
            <LoadingText loading={loading}>{`${items.length} Vorgänge`}</LoadingText>
          </span>
        }
      />
      <div className={shared.list}>
        <LoadingCollection loading={loading} knownItemCount={items.length} emptyHeight="5rem" label="Prüfungen werden geladen…">
          {items.length ? items.map((item, index) => <ReviewRow key={`${item.title}-${index}`} item={item} />) : <EmptyNote>Keine offenen Prüfungen.</EmptyNote>}
        </LoadingCollection>
      </div>
    </article>
  );
}

export default function AdaptiveDashboardPage() {
  const mode = usePresentationMode();
  const { snapshot, loading, error, retry } = useDashboardSnapshot();
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [cardPreviewOpen, setCardPreviewOpen] = useState(false);

  const transactionItems = displayDashboardTransactions(snapshot);
  const goalItems = displayDashboardGoals(snapshot);
  const categoryItems = displayDashboardCategories(snapshot);
  const reviewItems = displayDashboardReviews(snapshot);
  const cashWallets = snapshot?.wallets.filter((wallet) => wallet.type === "cash") ?? [];
  const cashWallet = cashWallets.find((wallet) => wallet.id === selectedWalletId) ?? cashWallets[0] ?? null;
  const cashCard = cashWallet ? mapWalletToCashRegisterCard(cashWallet) : null;
  const incomeTotal = sumIncome(snapshot);
  const expenseTotal = sumExpenses(snapshot);
  const lastTransaction = formatLastTransaction(snapshot?.transactions[0]?.date);
  const cashHasCount = Boolean(cashWallet?.lastCountAt);
  const cashCountMatches = cashHasCount && Math.abs(Number(cashWallet?.lastCountDifferenceMinor ?? 0)) < 0.01;

  return (
    <section
      className={`${desktopStyles.page} ${mode === "tablet" ? styles.tabletPage : mode === "phone" ? styles.phonePage : ""}`}
      aria-label="Finanzübersicht"
      aria-busy={loading}
    >
      <LoadingStatus loading={loading} label="Finanzübersicht wird geladen…" />
      {error ? <DashboardError message={error} onRetry={retry} /> : null}

      <header className={desktopStyles.banner} data-ui-slot="summary">
        <div className={desktopStyles.bannerTop}>
          <div className={desktopStyles.bannerIntro}>
            <p className={desktopStyles.bannerContext}>
              <CalendarDays aria-hidden="true" />
              <span>Arbeitsbereich Abi 2026</span>
            </p>
            <h1>Finanzübersicht</h1>
            <p className={desktopStyles.bannerDescription}>Klassenfinanzen auf einen Blick.</p>
          </div>

          <div className={desktopStyles.bannerBalance}>
            <span>Verfügbarer Kassenbestand</span>
            <strong>
              <LoadingText loading={loading && !cashWallet}>
                {cashWallet ? displayMinor(cashWallet.balanceMinor) : loading ? "Kassen werden geladen…" : error ? "Daten nicht verfügbar" : "Keine Kasse angelegt"}
              </LoadingText>
            </strong>
            <div className={desktopStyles.balanceActions}>
              <Link href="/dashboard/funds" className={desktopStyles.bannerAccountLink}>
                {cashWallet?.name ?? "Kassen öffnen"} <ArrowRight aria-hidden="true" />
              </Link>
              {mode === "desktop" && cashWallet ? (
                <button
                  type="button"
                  className={desktopStyles.accountPreviewButton}
                  aria-label={`${cashWallet.name} anzeigen`}
                  onClick={() => setCardPreviewOpen(true)}
                >
                  <WalletCards aria-hidden="true" /> Karte ansehen
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className={desktopStyles.bannerBottom}>
          <div className={desktopStyles.bannerMeta}>
            {cashWallets.length > 1 ? (
              <label className={desktopStyles.walletSelect}>
                <span>Kasse</span>
                <select
                  aria-label="Kasse auswählen"
                  value={cashWallet?.id ?? ""}
                  onChange={(event) => setSelectedWalletId(event.target.value)}
                >
                  {cashWallets.map((wallet) => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
                </select>
              </label>
            ) : (
              <span className={desktopStyles.workspaceContext}>Abi 2026</span>
            )}
            {cashWallet ? (
              <span className={desktopStyles.balanceStatus}>
                {cashHasCount ? cashCountMatches ? "Abgleich stimmt" : "Abweichung prüfen" : "Noch nicht geprüft"}
                <span aria-hidden="true">·</span>
                <Link href="/dashboard/transactions">Letzte Transaktion: {lastTransaction}</Link>
              </span>
            ) : null}
          </div>

          <div className={desktopStyles.bannerTotals} aria-label="Summe aller erfassten Buchungen">
            <span>
              <small>Einnahmen</small>
              <strong><LoadingText loading={loading}>{displayMinor(String(incomeTotal))}</LoadingText></strong>
            </span>
            <span>
              <small>Ausgaben</small>
              <strong><LoadingText loading={loading}>{displayMinor(String(expenseTotal))}</LoadingText></strong>
            </span>
          </div>

          <nav className={desktopStyles.quickActions} aria-label="Schnellaktionen" data-ui-slot="toolbar">
            <Link href="/dashboard/transactions" className={`${desktopStyles.quickAction} ${desktopStyles.quickActionPrimary}`}>
              <Plus aria-hidden="true" /> Transaktion erfassen
            </Link>
            <Link href="/dashboard/receipts" className={desktopStyles.quickAction}>
              <ReceiptText aria-hidden="true" /> Beleg hochladen
            </Link>
            <Link href="/dashboard/goals" className={desktopStyles.quickAction}>
              <Target aria-hidden="true" /> Ziel ansehen
            </Link>
          </nav>
        </div>
      </header>

      <div className={desktopStyles.workspace} data-ui-slot="content">
        <div className={desktopStyles.primaryColumn}>
          <article className={shared.panel} data-ui-slot="primary-panel">
            <PanelHeader
              title="Letzte Transaktionen"
              description="Aktuelle Bewegungen aus allen Kassen"
              action={
                <Link href="/dashboard/transactions">
                  Alle anzeigen <ArrowRight aria-hidden="true" />
                </Link>
              }
            />
            {mode === "desktop" ? (
              <div className={desktopStyles.txHeader} aria-hidden="true">
                <span>Transaktion</span>
                <span>Kategorie</span>
                <span>Datum</span>
                <span>Betrag</span>
              </div>
            ) : null}
            <div className={shared.list} data-ui-slot="list-body">
              <LoadingCollection loading={loading} knownItemCount={transactionItems.length} emptyHeight="12rem" label="Transaktionen werden geladen…">
                {transactionItems.length ? transactionItems.map((item, index) => (
                  <TransactionRow key={`${item.title}-${index}`} item={item} variant={mode === "desktop" ? "table" : "compact"} />
                )) : <EmptyNote>Keine Transaktionen vorhanden.</EmptyNote>}
              </LoadingCollection>
            </div>
          </article>
        </div>

        <aside className={desktopStyles.secondaryColumn} data-ui-slot="secondary-panel">
          <article className={shared.panel}>
            <PanelHeader
              title="Ziele"
              description="Fortschritt der wichtigsten Vorhaben"
              action={<Link href="/dashboard/goals">Öffnen <ArrowRight aria-hidden="true" /></Link>}
            />
            <div className={shared.list}>
              <LoadingCollection loading={loading} knownItemCount={goalItems.length} emptyHeight="7rem" label="Ziele werden geladen…">
                {goalItems.length ? goalItems.map((goal, index) => <GoalRow key={`${goal.title}-${index}`} goal={goal} />) : <EmptyNote>Noch keine Ziele angelegt.</EmptyNote>}
              </LoadingCollection>
            </div>
          </article>

          <ReviewSection items={reviewItems} loading={loading} />

          <article className={shared.panel}>
            <PanelHeader
              title="Ausgaben"
              description="Nach Kategorie"
              value={<span className={shared.panelValue}><LoadingText loading={loading}>{displayMinor(String(expenseTotal))}</LoadingText></span>}
            />
            <div className={shared.list}>
              <LoadingCollection loading={loading} knownItemCount={categoryItems.length} emptyHeight="6rem" label="Ausgaben werden geladen…">
                {categoryItems.length ? categoryItems.map((item, index) => <CategoryRow key={`${item.title}-${index}`} item={item} />) : <EmptyNote>Noch keine Ausgaben vorhanden.</EmptyNote>}
              </LoadingCollection>
            </div>
          </article>
        </aside>
      </div>

      {cardPreviewOpen && cashWallet ? (
        <Dialog
          label={`${cashWallet.name} anzeigen`}
          onClose={() => setCardPreviewOpen(false)}
          overlayClassName={desktopStyles.accountOverlay}
          dialogClassName={desktopStyles.accountDialog}
        >
          <header className={desktopStyles.accountDialogHeader}>
            <div>
              <h2>{cashWallet.name}</h2>
              <p>Kartenvorschau</p>
            </div>
            <DialogCloseButton aria-label="Dialog schließen">
              <X aria-hidden="true" />
            </DialogCloseButton>
          </header>
          <div className={desktopStyles.accountDialogCard}>
            <AccountCard
              details={cashCard?.details ?? { accountName: cashWallet.name }}
              cardColor={cashCard?.details.color}
            />
          </div>
        </Dialog>
      ) : null}
    </section>
  );
}
