"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  ReceiptText,
  Target,
  X,
} from "lucide-react";
import AccountCard from "@/components/dashboard/AccountCard";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import {
  CategoryRow,
  DashboardError,
  GoalCard,
  GoalRow,
  MetricCell,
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
import { InlineLoading, LoadingCollection, LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { mapWalletToCashRegisterCard, type CashRegisterWallet } from "@/lib/finance/cash-register-card";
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

function primaryCashWallet(snapshot: DashboardSnapshot | null) {
  return snapshot?.wallets.find((wallet) => wallet.type === "cash") ?? null;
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

type DashboardViewProps = {
  snapshot: DashboardSnapshot | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
};

/* Shared section pieces ------------------------------------------------- */

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className={shared.txMeta}>{children}</p>;
}

function ReviewSection({ items, className }: { items: DashboardReviewView[]; className?: string }) {
  return (
    <article className={`${shared.panel} ${className ?? ""}`}>
      <PanelHeader
        title="Zu prüfen"
        description="Aufgaben mit Handlungsbedarf"
        value={<span className={shared.panelValue}>{items.length}</span>}
      />
      <div className={shared.list}>
        {items.length ? items.map((item) => <ReviewRow key={item.title} item={item} />) : <EmptyNote>Keine offenen Prüfungen.</EmptyNote>}
      </div>
    </article>
  );
}

function CashBalanceLabel({ loading, cashWallet }: { loading: boolean; cashWallet: { name: string } | null }) {
  if (loading) return <>Kasse wird geladen…</>;
  return <>{cashWallet?.name ?? "Keine Kasse angelegt"}</>;
}

/* Desktop --------------------------------------------------------------- */

function DashboardCashCarousel({
  snapshot,
  loading,
  error,
  selectedWalletId,
  onSelectWallet,
  onPreview,
}: {
  snapshot: DashboardSnapshot | null;
  loading: boolean;
  error: string | null;
  selectedWalletId: string | null;
  onSelectWallet: (walletId: string) => void;
  onPreview: (wallet: CashRegisterWallet) => void;
}) {
  const wallets = snapshot?.wallets.filter((wallet) => wallet.type === "cash") ?? [];
  if (loading) {
    return (
      <div className={`${desktopStyles.carousel} ${desktopStyles.carouselSingle}`} aria-busy="true">
        <InlineLoading label="Kasse wird geladen…" />
      </div>
    );
  }
  if (error) return <div className={`${desktopStyles.carousel} ${desktopStyles.carouselSingle}`} aria-hidden="true" />;
  if (!wallets.length) {
    return (
      <Link href="/dashboard/funds" className={desktopStyles.accountLink} aria-label="Kasse anlegen">
        <AccountCard variant="add" />
      </Link>
    );
  }

  const selectedIndex = wallets.findIndex((wallet) => wallet.id === selectedWalletId);
  const safeIndex = selectedIndex >= 0 ? selectedIndex : 0;
  const wallet = wallets[safeIndex];
  const card = mapWalletToCashRegisterCard(wallet);
  const hasMany = wallets.length > 1;

  return (
    <div className={`${desktopStyles.carousel} ${hasMany ? "" : desktopStyles.carouselSingle}`}>
      {hasMany ? (
        <button
          type="button"
          className={desktopStyles.carouselButton}
          aria-label="Vorherige Kasse"
          onClick={() => onSelectWallet(wallets[(safeIndex - 1 + wallets.length) % wallets.length].id)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
      ) : null}
      <button
        type="button"
        className={desktopStyles.carouselCard}
        aria-label={`${wallet.name} anzeigen`}
        onClick={() => onPreview(wallet)}
      >
        <AccountCard cardColor={card.details.color} details={card.details} />
      </button>
      {hasMany ? (
        <button
          type="button"
          className={desktopStyles.carouselButton}
          aria-label="Nächste Kasse"
          onClick={() => onSelectWallet(wallets[(safeIndex + 1) % wallets.length].id)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function DesktopDashboard({ snapshot, loading, error, retry }: DashboardViewProps) {
  const [cardPreviewOpen, setCardPreviewOpen] = useState(false);
  const [selectedCashWalletId, setSelectedCashWalletId] = useState<string | null>(null);
  const transactionItems = displayDashboardTransactions(snapshot);
  const goalItems = displayDashboardGoals(snapshot);
  const categoryItems = displayDashboardCategories(snapshot);
  const reviewItems = displayDashboardReviews(snapshot);
  const cashWallets = snapshot?.wallets.filter((wallet) => wallet.type === "cash") ?? [];
  const cashWallet = cashWallets.find((wallet) => wallet.id === selectedCashWalletId) ?? cashWallets[0] ?? null;
  const cashCard = cashWallet ? mapWalletToCashRegisterCard(cashWallet) : null;
  const cashBalance = cashWallet ? Number(cashWallet.balanceMinor) : 0;
  const incomeTotal = sumIncome(snapshot);
  const expenseTotal = sumExpenses(snapshot);
  const lastTransaction = formatLastTransaction(snapshot?.transactions[0]?.date);
  const walletHint = loading ? "Kassen werden geladen…" : cashWallet ? `Aus ${cashWallet.name}` : "Keine Daten";

  return (
    <section className={desktopStyles.page} aria-label="Finanzübersicht" aria-busy={loading}>
      <LoadingStatus loading={loading} label="Finanzübersicht wird geladen…" />
      {error ? <DashboardError message={error} onRetry={retry} /> : null}

      <div className={desktopStyles.metrics} role="group" aria-label="Finanzkennzahlen" data-ui-slot="summary">
        <MetricCell
          label="Gesamt verfügbar"
          value={<LoadingText loading={loading}>{displayMinor(String(cashBalance))}</LoadingText>}
          hint={loading ? "Kassen werden geladen…" : cashWallet?.name ?? "Keine Kasse angelegt"}
        />
        <MetricCell
          label="Einnahmen"
          value={<LoadingText loading={loading}>{displayMinor(String(incomeTotal))}</LoadingText>}
          hint={walletHint}
        />
        <MetricCell
          label="Ausgaben"
          value={<LoadingText loading={loading}>{displayMinor(String(expenseTotal))}</LoadingText>}
          hint={walletHint}
        />
        <MetricCell
          label="Offene Prüfung"
          value={<LoadingText loading={loading}>{reviewItems.length} Vorgänge</LoadingText>}
          hint={reviewItems.length ? "Aktive Prüfungen" : "Keine offenen Prüfungen"}
        />
      </div>

      <div className={desktopStyles.workspace} data-ui-slot="content">
        <div className={desktopStyles.primaryColumn}>
          <article className={`${shared.panel} ${desktopStyles.cashPanel}`} data-ui-slot="primary-panel">
            <DashboardCashCarousel
              snapshot={snapshot}
              loading={loading}
              error={error}
              selectedWalletId={cashWallet?.id ?? null}
              onSelectWallet={setSelectedCashWalletId}
              onPreview={() => setCardPreviewOpen(true)}
            />
            <div className={desktopStyles.accountSummary}>
              <div>
                <span className={desktopStyles.eyebrow}>
                  <CashBalanceLabel loading={loading} cashWallet={cashWallet} />
                </span>
                <strong>
                  <LoadingText loading={loading}>{displayMinor(String(cashBalance))}</LoadingText>
                </strong>
                <Link className={desktopStyles.accountActivity} href="/dashboard/transactions">
                  {loading ? (
                    "Kassendaten werden geladen…"
                  ) : cashWallet ? (
                    <>
                      Letzte Transaktion: <LoadingText loading={loading}>{lastTransaction}</LoadingText>
                    </>
                  ) : (
                    "Lege eine Kasse an, um Transaktionen zu verwalten."
                  )}
                </Link>
              </div>
              <div className={desktopStyles.accountActions}>
                <Link href="/dashboard/transactions">
                  <Plus aria-hidden="true" /> Transaktion
                </Link>
                <Link href="/dashboard/funds">
                  Kasse öffnen <ArrowUpRight aria-hidden="true" />
                </Link>
              </div>
            </div>
          </article>

          <article className={shared.panel} data-ui-slot="list-panel">
            <PanelHeader
              title="Letzte Transaktionen"
              description="Aktuelle Bewegungen aus allen Kassen"
              action={
                <Link href="/dashboard/transactions">
                  Alle anzeigen <ArrowRight aria-hidden="true" />
                </Link>
              }
            />
            <div className={desktopStyles.txHeader} aria-hidden="true">
              <span>Transaktion</span>
              <span>Kategorie</span>
              <span>Datum</span>
              <span>Betrag</span>
            </div>
            <div className={shared.list} data-ui-slot="list-body">
              <LoadingCollection loading={loading} knownItemCount={transactionItems.length} emptyHeight="12rem" label="Transaktionen werden geladen…">
                {transactionItems.map((item, index) => (
                  <TransactionRow key={`${item.title}-${index}`} item={item} variant="table" />
                ))}
              </LoadingCollection>
            </div>
          </article>
        </div>

        <aside className={desktopStyles.secondaryColumn} data-ui-slot="secondary-panel">
          <article className={shared.panel}>
            <PanelHeader
              title="Ziele"
              description="Fortschritt der wichtigsten Vorhaben"
              action={
                <Link href="/dashboard/goals">
                  Öffnen <ArrowRight aria-hidden="true" />
                </Link>
              }
            />
            <div className={shared.list}>
              <LoadingCollection loading={loading} knownItemCount={goalItems.length} emptyHeight="8rem" label="Ziele werden geladen…">
                {goalItems.map((goal) => (
                  <GoalRow key={goal.title} goal={goal} />
                ))}
              </LoadingCollection>
            </div>
          </article>

          <article className={shared.panel}>
            <PanelHeader
              title="Ausgaben"
              description="Nach Kategorie"
              value={<span className={shared.panelValue}>{displayMinor(String(expenseTotal))}</span>}
            />
            <div className={shared.list}>
              <LoadingCollection loading={loading} knownItemCount={categoryItems.length} emptyHeight="7rem" label="Ausgaben werden geladen…">
                {categoryItems.map((item) => (
                  <CategoryRow key={item.title} item={item} />
                ))}
              </LoadingCollection>
            </div>
          </article>

          <ReviewSection items={reviewItems} />
        </aside>
      </div>

      {cardPreviewOpen ? (
        <Dialog
          label={`${cashWallet?.name ?? "Kasse"} anzeigen`}
          onClose={() => setCardPreviewOpen(false)}
          overlayClassName={desktopStyles.accountOverlay}
          dialogClassName={desktopStyles.accountDialog}
        >
          <header className={desktopStyles.accountDialogHeader}>
            <div>
              <h2>{cashWallet?.name ?? "Kasse"}</h2>
              <p>Kartenvorschau</p>
            </div>
            <DialogCloseButton aria-label="Dialog schließen">
              <X aria-hidden="true" />
            </DialogCloseButton>
          </header>
          <div className={desktopStyles.accountDialogCard}>
            <AccountCard
              details={cashCard?.details ?? { accountName: cashWallet?.name ?? "Kasse" }}
              cardColor={cashCard?.details.color}
            />
          </div>
        </Dialog>
      ) : null}
    </section>
  );
}

/* Tablet ---------------------------------------------------------------- */

function TabletDashboard({ snapshot, loading, error, retry }: DashboardViewProps) {
  const transactionItems = displayDashboardTransactions(snapshot);
  const goalItems = displayDashboardGoals(snapshot);
  const categoryItems = displayDashboardCategories(snapshot);
  const reviewItems = displayDashboardReviews(snapshot);
  const cashWallet = primaryCashWallet(snapshot);
  const cashBalance = cashWallet ? Number(cashWallet.balanceMinor) : 0;
  const lastTransaction = formatLastTransaction(snapshot?.transactions[0]?.date);
  const incomeTotal = sumIncome(snapshot);
  const expenseTotal = sumExpenses(snapshot);

  let card: ReactNode;
  if (cashWallet) {
    card = (
      <AccountCard
        details={{
          accountName: cashWallet.name,
          cardNumber: cashWallet.cardNumberVisual ?? undefined,
          holder: cashWallet.cardHolderVisual ?? undefined,
          expiry: cashWallet.cardExpiryVisual ?? undefined,
        }}
        cardColor={cashWallet.cardColorVisual ?? undefined}
      />
    );
  } else if (loading) {
    card = <InlineLoading label="Kasse wird geladen…" />;
  } else if (error) {
    card = null;
  } else {
    card = (
      <Link href="/dashboard/funds" aria-label="Kasse anlegen" className={desktopStyles.accountLink}>
        <AccountCard variant="add" />
      </Link>
    );
  }

  return (
    <section className={styles.tabletPage} aria-label="Finanzübersicht" aria-busy={loading}>
      <LoadingStatus loading={loading} label="Finanzübersicht wird geladen…" />
      {error ? <DashboardError message={error} onRetry={retry} /> : null}

      <div className={styles.tabletMetrics} role="group" aria-label="Finanzkennzahlen" data-ui-slot="summary">
        <MetricCell label="Kassenbestand" value={<LoadingText loading={loading}>{displayMinor(String(cashBalance))}</LoadingText>} />
        <MetricCell label="Einnahmen" value={<LoadingText loading={loading}>{displayMinor(String(incomeTotal))}</LoadingText>} />
        <MetricCell label="Ausgaben" value={<LoadingText loading={loading}>{displayMinor(String(expenseTotal))}</LoadingText>} />
        <MetricCell label="Zu prüfen" value={<LoadingText loading={loading}>{reviewItems.length} Vorgänge</LoadingText>} />
      </div>

      <div className={styles.tabletWorkspace} data-ui-slot="content">
        <div className={styles.tabletPrimary}>
          <article className={`${shared.panel} ${styles.tabletAccount}`} data-ui-slot="primary-panel">
            <div className={styles.tabletCardSlot}>{card}</div>
            <div className={styles.tabletBalance}>
              <span>
                <CashBalanceLabel loading={loading} cashWallet={cashWallet} />
              </span>
              <strong>
                <LoadingText loading={loading}>{displayMinor(String(cashBalance))}</LoadingText>
              </strong>
              <Link className={styles.tabletActivity} href="/dashboard/transactions">
                {loading ? "Kassendaten werden geladen…" : (
                  <>
                    Letzte Transaktion: <LoadingText loading={loading}>{lastTransaction}</LoadingText>
                  </>
                )}
              </Link>
              <div className={styles.tabletActions}>
                <Link href="/dashboard/transactions">
                  <Plus aria-hidden="true" /> Transaktion
                </Link>
                <Link href="/dashboard/receipts">
                  <ReceiptText aria-hidden="true" /> Beleg
                </Link>
              </div>
            </div>
          </article>

          <article className={shared.panel}>
            <PanelHeader
              title="Letzte Transaktionen"
              action={
                <Link href="/dashboard/transactions">
                  Alle anzeigen <ArrowRight aria-hidden="true" />
                </Link>
              }
            />
            <div className={shared.list} data-ui-slot="list-body">
              <LoadingCollection loading={loading} knownItemCount={transactionItems.length} emptyHeight="8rem" label="Transaktionen werden geladen…">
                {transactionItems.slice(0, 6).map((item, index) => (
                  <TransactionRow key={`${item.title}-${index}`} item={item} variant="compact" />
                ))}
              </LoadingCollection>
            </div>
          </article>
        </div>

        <aside className={styles.tabletSecondary} data-ui-slot="secondary-panel">
          <article className={shared.panel}>
            <PanelHeader
              title="Ziele"
              action={
                <Link href="/dashboard/goals">
                  Öffnen <ArrowRight aria-hidden="true" />
                </Link>
              }
            />
            <div className={shared.list}>
              <LoadingCollection loading={loading} knownItemCount={goalItems.length} emptyHeight="6rem" label="Ziele werden geladen…">
                {goalItems.map((goal) => (
                  <GoalRow key={goal.title} goal={goal} />
                ))}
              </LoadingCollection>
            </div>
          </article>

          <article className={shared.panel}>
            <PanelHeader
              title="Ausgaben"
              description="Nach Kategorie"
            />
            <div className={shared.list}>
              <LoadingCollection loading={loading} knownItemCount={categoryItems.length} emptyHeight="6rem" label="Ausgaben werden geladen…">
                {categoryItems.map((item) => (
                  <CategoryRow key={item.title} item={item} />
                ))}
              </LoadingCollection>
            </div>
          </article>

          <ReviewSection items={reviewItems} />
        </aside>
      </div>
    </section>
  );
}

/* Phone ----------------------------------------------------------------- */

function PhoneDashboard({ snapshot, loading, error, retry }: DashboardViewProps) {
  const transactionItems = displayDashboardTransactions(snapshot);
  const goalItems = displayDashboardGoals(snapshot);
  const reviewItems = displayDashboardReviews(snapshot);
  const cashWallet = primaryCashWallet(snapshot);
  const cashBalance = cashWallet ? Number(cashWallet.balanceMinor) : 0;
  const cashHasCount = Boolean(cashWallet?.lastCountAt);
  const cashCountMatches = cashHasCount && Math.abs(Number(cashWallet?.lastCountDifferenceMinor ?? 0)) < 0.01;
  const lastTransaction = formatLastTransaction(snapshot?.transactions[0]?.date);

  return (
    <section className={styles.phonePage} aria-label="Finanzübersicht" aria-busy={loading}>
      <LoadingStatus loading={loading} label="Finanzübersicht wird geladen…" />
      {error ? <DashboardError message={error} onRetry={retry} /> : null}

      <div className={styles.phoneHero} data-ui-slot="summary">
        <span className={styles.phoneEyebrow}>Gesamt verfügbar</span>
        <strong>
          <LoadingText loading={loading}>{displayMinor(String(cashBalance))}</LoadingText>
        </strong>
        <div className={styles.phoneBalanceMeta}>
          <span>
            <CashBalanceLabel loading={loading} cashWallet={cashWallet} />
          </span>
          {cashWallet ? (
            <b>
              {!cashHasCount ? "Noch nicht geprüft" : cashCountMatches ? "Abgleich stimmt" : "Abweichung prüfen"}
            </b>
          ) : null}
        </div>
      </div>

      <nav className={styles.phoneQuickActions} aria-label="Schnellaktionen" data-ui-slot="toolbar">
        <Link href="/dashboard/transactions" className={styles.phoneQuickAction}>
          <Plus aria-hidden="true" /> Transaktion
        </Link>
        <Link href="/dashboard/receipts" className={styles.phoneQuickAction}>
          <ReceiptText aria-hidden="true" /> Beleg
        </Link>
        <Link href="/dashboard/goals" className={styles.phoneQuickAction}>
          <Target aria-hidden="true" /> Ziel
        </Link>
      </nav>

      <div className={styles.phoneAccountStrip}>
        <div>
          <Link href="/dashboard/funds">
            <strong>
              <CashBalanceLabel loading={loading} cashWallet={cashWallet} />
            </strong>
          </Link>
          <Link href="/dashboard/transactions">
            <span>{loading ? "Kassendaten werden geladen…" : `Letzte Transaktion: ${lastTransaction}`}</span>
          </Link>
        </div>
        <b>
          <LoadingText loading={loading}>{displayMinor(String(cashBalance))}</LoadingText>
        </b>
      </div>

      <section className={`${shared.panel} ${styles.phoneSection}`}>
        <PanelHeader
          title="Zuletzt"
          action={
            <Link href="/dashboard/transactions">
              Alle <ArrowRight aria-hidden="true" />
            </Link>
          }
        />
        <div className={shared.list} data-ui-slot="list-body">
          <LoadingCollection loading={loading} knownItemCount={transactionItems.length} emptyHeight="4rem" label="Transaktionen werden geladen…">
            {transactionItems.slice(0, 4).map((item, index) => (
              <TransactionRow key={`${item.title}-${index}`} item={item} variant="compact" />
            ))}
          </LoadingCollection>
        </div>
      </section>

      <section className={`${shared.panel} ${styles.phoneSection}`}>
        <PanelHeader
          title="Sparziele"
          action={
            <Link href="/dashboard/goals">
              Verwalten <ArrowRight aria-hidden="true" />
            </Link>
          }
        />
        <div className={styles.phoneGoals}>
          <LoadingCollection loading={loading} knownItemCount={goalItems.length} emptyHeight="5rem" label="Ziele werden geladen…">
            {goalItems.map((goal) => (
              <GoalCard key={goal.title} goal={goal} />
            ))}
          </LoadingCollection>
        </div>
      </section>

      <ReviewSection items={reviewItems} className={styles.phoneSection} />
    </section>
  );
}

/* Entry ----------------------------------------------------------------- */

export default function AdaptiveDashboardPage() {
  const mode = usePresentationMode();
  const { snapshot, loading, error, retry } = useDashboardSnapshot();
  if (mode === "tablet") return <TabletDashboard snapshot={snapshot} loading={loading} error={error} retry={retry} />;
  if (mode === "phone") return <PhoneDashboard snapshot={snapshot} loading={loading} error={error} retry={retry} />;
  return <DesktopDashboard snapshot={snapshot} loading={loading} error={error} retry={retry} />;
}
