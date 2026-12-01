"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAccess } from "@/components/auth/AccessProvider";
import { useAuth } from "@clerk/nextjs";
import AddCardModal from "@/components/dashboard/AddCardModal";
import EditCardModal from "@/components/dashboard/EditCardModal";
import type { AccountCardDetails } from "@/components/dashboard/AccountCard";
import AdaptiveFundsView from "@/components/presentation/AdaptiveFundsView";
import { Alert, Button, Facts, Field, ModalBody, ModalCancel, ModalFooter, ModalHeader, Stepper, Tabs } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { LoadingStatus } from "@/components/ui/loading-state";
import { getDashboardSnapshot } from "@/features/finance/actions/queries";
import { cachedFinanceQuery, getFinanceCacheState } from "@/lib/finance/client-cache";
import { invalidateFinanceQuery } from "@/lib/finance/client-cache";
import { archiveWallet, createWallet, updateWallet } from "@/features/finance/actions/wallets";
import {
  confirmCashCount,
  listCashCountsWithStatus,
  recordCashCount,
  type CashCountWithStatus,
} from "@/features/finance/actions/cash-counts";
import { CashCountHistory } from "@/components/finance/cash/CashCountHistory";
import { parseEuroToMinor } from "@/lib/finance/money";
import { calculateCashDenominationMinor } from "@/lib/finance/cash-count";
import { formatEuro } from "@/lib/ledger/format";
import {
  mapWalletToCashRegisterCard,
  type CashRegisterCard,
} from "@/lib/finance/cash-register-card";

const DENOMINATIONS = [
  ["50", "50 €"],
  ["20", "20 €"],
  ["10", "10 €"],
  ["5", "5 €"],
  ["2", "2 €"],
  ["1", "1 €"],
  ["0.5", "50 ct"],
  ["0.2", "20 ct"],
  ["0.1", "10 ct"],
] as const;

type DashboardCard = CashRegisterCard;

type CashBox = {
  id: string;
  name: string;
  balance: number;
  responsible: string;
  lastCountDate: string;
  countStatus: "matched" | "discrepancy";
  difference: number;
};

type WalletWithCount = {
  id: string;
  name: string;
  balanceMinor: string | number;
  lastCountAt?: string | null;
  lastCountDifferenceMinor?: string | number | null;
  lastCountedByName?: string | null;
};

function formatCountDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? "Heute"
    : date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function mapWalletToCashBox(wallet: WalletWithCount): CashBox {
  const difference = Number(String(wallet.lastCountDifferenceMinor ?? 0)) / 100;
  const hasCount = Boolean(wallet.lastCountAt);
  return {
    id: wallet.id,
    name: wallet.name,
    balance: Number(wallet.balanceMinor) / 100,
    responsible: wallet.lastCountedByName ?? "",
    lastCountDate: hasCount ? formatCountDate(wallet.lastCountAt!) : "",
    countStatus: Math.abs(difference) < 0.01 ? "matched" : "discrepancy",
    difference: hasCount ? difference : 0,
  };
}

const euro = (value: number) => formatEuro(Math.round(value * 100));

export default function FundsPage() {
  const { userId, orgId } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const fromBooking = params.get("action") === "new" && params.get("from") === "booking";
  const { can } = useAccess();
  const mayManage = can("manageWallets");
  const cacheScope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  type DashboardResult = Awaited<ReturnType<typeof getDashboardSnapshot>>;
  const initialSnapshot = getFinanceCacheState<DashboardResult>("dashboard-snapshot", cacheScope);
  type CashCountResult = Awaited<ReturnType<typeof listCashCountsWithStatus>>;
  const initialCashCounts = getFinanceCacheState<CashCountResult>("cash-counts", cacheScope);
  const initialWallets = initialSnapshot.data?.ok ? initialSnapshot.data.wallets : [];
  const [cards, setCards] = useState<DashboardCard[]>(() => initialWallets.map(mapWalletToCashRegisterCard));
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [cashBoxes, setCashBoxes] = useState<Record<string, CashBox>>(() => Object.fromEntries(initialWallets.map((wallet) => [wallet.id, mapWalletToCashBox(wallet)])));
  const [cashCounts, setCashCounts] = useState<CashCountWithStatus[]>(() => initialCashCounts.data?.ok ? initialCashCounts.data.items : []);
  const [cashCountsLoading, setCashCountsLoading] = useState(!initialCashCounts.data?.ok);
  const [cashCountsError, setCashCountsError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(!initialSnapshot.data?.ok);
  const [loadError, setLoadError] = useState("");

  const [isAddCardOpen, setIsAddCardOpen] = useState(false);
  useEffect(() => {
    if (!fromBooking || !mayManage || loading || loadError) return;
    const timer = window.setTimeout(() => setIsAddCardOpen(true), 0);
    return () => window.clearTimeout(timer);
  }, [fromBooking, mayManage, loading, loadError]);
  const [isEditCardOpen, setIsEditCardOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isCountOpen, setIsCountOpen] = useState(false);
  const [deleteSaving, setDeleteSaving] = useState(false);
  const [countMode, setCountMode] = useState<"direct" | "calculator">(
    "direct",
  );
  const [countedAmountInput, setCountedAmountInput] = useState("0,00");
  const [countPerson, setCountPerson] = useState("");
  const [countNote, setCountNote] = useState("");
  const [countError, setCountError] = useState("");
  const [countSaving, setCountSaving] = useState(false);
  const countIdempotencyKey = useRef<string | null>(null);
  const [denomCounts, setDenomCounts] = useState<Record<string, number>>({
    "50": 0,
    "20": 0,
    "10": 0,
    "5": 0,
    "2": 0,
    "1": 0,
    "0.5": 0,
    "0.2": 0,
    "0.1": 0,
  });

  const loadWallets = useCallback(async () => {
    try {
      const result = await cachedFinanceQuery("dashboard-snapshot", getDashboardSnapshot, { scope: cacheScope });
      if (!result.ok) {
        setLoadError("Die Kassen konnten nicht geladen werden.");
        return;
      }

      setLoadError("");
      const cashWallets = result.wallets.filter((item) => item.type === "cash");
      setCards(cashWallets.map(mapWalletToCashRegisterCard));
      setCashBoxes(Object.fromEntries(cashWallets.map((wallet) => [wallet.id, mapWalletToCashBox(wallet)])));
      setActiveCardIndex((current) => Math.min(current, Math.max(0, cashWallets.length - 1)));
    } catch {
      setLoadError("Die Kassen konnten nicht geladen werden.");
    } finally {
      setLoading(false);
    }
  }, [cacheScope]);

  const loadCashCounts = useCallback(async () => {
    setCashCountsLoading(true);
    try {
      const result = await cachedFinanceQuery("cash-counts", listCashCountsWithStatus, { scope: cacheScope });
      if (result.ok) {
        setCashCounts(result.items);
        setCashCountsError(null);
      } else {
        setCashCountsError("Das Prüfprotokoll konnte nicht geladen werden.");
      }
      return result;
    } catch {
      setCashCountsError("Das Prüfprotokoll konnte nicht geladen werden.");
      return { ok: false as const, error: "DATABASE_ERROR" as const };
    } finally {
      setCashCountsLoading(false);
    }
  }, [cacheScope]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadWallets();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadWallets]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCashCounts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCashCounts]);

  const retryWallets = useCallback(() => {
    invalidateFinanceQuery("wallets", "cash-counts", "dashboard-snapshot", "transactions", "report-snapshot", "report-kpis");
    setLoadError("");
    setLoading(true);
    void loadWallets();
    void loadCashCounts();
  }, [loadCashCounts, loadWallets]);

  const retryCashCounts = useCallback(() => {
    invalidateFinanceQuery("cash-counts");
    setCashCountsError(null);
    void loadCashCounts();
  }, [loadCashCounts]);

  const closeAddCardDialog = useCallback(() => setIsAddCardOpen(false), []);
  const closeEditCardDialog = useCallback(() => setIsEditCardOpen(false), []);
  const closeDeleteDialog = useCallback(() => setIsDeleteOpen(false), []);
  const closeCountDialog = useCallback(() => setIsCountOpen(false), []);
  const safeIndex = Math.min(activeCardIndex, Math.max(0, cards.length - 1));
  const activeCard = cards[safeIndex] ?? cards[0];
  const cashBox: CashBox = activeCard
    ? cashBoxes[activeCard.id] ?? {
      id: activeCard.id,
      name: activeCard.details.accountName,
      balance: activeCard.balance,
      responsible: "",
      lastCountDate: "",
      countStatus: "matched",
      difference: 0,
    }
    : {
      id: "",
      name: "",
      balance: 0,
      responsible: "",
      lastCountDate: "",
      countStatus: "matched",
      difference: 0,
    };

  const calculatedDenomMinor = useMemo(
    () => calculateCashDenominationMinor(denomCounts),
    [denomCounts],
  );
  const directCountedMinor = useMemo(() => {
    try {
      return parseEuroToMinor(countedAmountInput);
    } catch {
      return null;
    }
  }, [countedAmountInput]);

  const activeCountedAmount =
    countMode === "calculator"
      ? calculatedDenomMinor / 100
      : directCountedMinor === null ? 0 : Number(directCountedMinor) / 100;
  const activeCountedAmountValid = countMode === "calculator" || directCountedMinor !== null;
  const currentDiffPreview = activeCountedAmount - cashBox.balance;
  const pendingCashCountTotal = cashCounts.filter((count) => count.status === "pending").length;
  const pendingNotice = pendingCashCountTotal === 1
    ? "Ein Kassensturz wartet noch auf Bestätigung."
    : pendingCashCountTotal > 1
      ? `${pendingCashCountTotal} Kassenstürze warten noch auf Bestätigung.`
      : "";
  const pageNotice = [pendingNotice, notice].filter(Boolean).join(" ");

  function selectCard(index: number) {
    setActiveCardIndex(index);
  }

  async function handleSaveNewCard(details: AccountCardDetails, idempotencyKey: string) {
    const persisted = await createWallet({
      name: details.accountName,
      type: "cash",
      responsibleClerkUserId: null,
      bankConnectionId: null,
      idempotencyKey,
      cardNumberVisual: details.cardNumber,
      cardHolderVisual: details.holder,
      cardExpiryVisual: details.expiry,
      cardColorVisual: details.color,
    });
    if (!persisted.success) {
      setNotice(persisted.error.message);
      return false;
    }
    const newCard: DashboardCard = {
      id: persisted.data.id,
      details,
      balance: 0,
    };
    setCards((current) => [...current, newCard]);
    setCashBoxes((current) => ({
      ...current,
      [newCard.id]: {
        id: newCard.id,
        name: details.accountName,
        balance: 0,
        responsible: "",
        lastCountDate: "",
        countStatus: "matched",
        difference: 0,
      },
    }));
    setActiveCardIndex(cards.length);
    setIsAddCardOpen(false);
    invalidateFinanceQuery("wallets", "dashboard-snapshot", "transactions", "report-snapshot", "report-kpis");
    setNotice("Kasse hinzugefügt.");
    if (fromBooking) router.replace("/dashboard/transactions?action=new");
    return true;
  }

  async function handleUpdateCard(details: AccountCardDetails): Promise<boolean> {
    if (!activeCard) return false;
    const result = await updateWallet({
      walletId: activeCard.id,
      name: details.accountName,
      reason: "Kasse über die Kassenverwaltung aktualisiert",
      cardNumberVisual: details.cardNumber,
      cardHolderVisual: details.holder,
      cardExpiryVisual: details.expiry,
      cardColorVisual: details.color,
    });
    if (!result.success) {
      setNotice("Kartendaten konnten nicht gespeichert werden.");
      return false;
    }
    setCards((current) =>
      current.map((card, index) =>
        index === safeIndex ? { ...card, details } : card,
      ),
    );
    setCashBoxes((current) => ({
      ...current,
      [activeCard.id]: { ...cashBox, name: details.accountName },
    }));
    setIsEditCardOpen(false);
    invalidateFinanceQuery("wallets", "dashboard-snapshot", "transactions", "report-snapshot", "report-kpis");
    setNotice("Kartendaten gespeichert.");
    return true;
  }

  function requestDeleteCard() {
    setIsEditCardOpen(false);
    setIsDeleteOpen(true);
  }

  function openCountDialog() {
    setCountMode("direct");
    setCountedAmountInput(cashBox.balance >= 0 ? cashBox.balance.toFixed(2).replace(".", ",") : "");
    setCountPerson(cashBox.responsible);
    setCountNote("");
    setCountError("");
    setDenomCounts({
      "50": 0,
      "20": 0,
      "10": 0,
      "5": 0,
      "2": 0,
      "1": 0,
      "0.5": 0,
      "0.2": 0,
      "0.1": 0,
    });
    countIdempotencyKey.current = `count-${activeCard?.id ?? "new"}-${crypto.randomUUID()}`;
    setIsCountOpen(true);
  }

  async function confirmDeleteCard() {
    if (!activeCard || deleteSaving) return;
    setDeleteSaving(true);
    try {
      const result = await archiveWallet({
        walletId: activeCard.id,
        reason: "Kasse über die Kassenverwaltung archiviert",
      });
      if (!result.success) {
        setNotice("Kasse konnte nicht archiviert werden.");
        return;
      }
      setCards((current) =>
        current.filter((_, index) => index !== safeIndex),
      );
      setCashBoxes((current) => {
        const next = { ...current };
        delete next[activeCard.id];
        return next;
      });
      setActiveCardIndex((current) => Math.max(0, current - 1));
      setIsDeleteOpen(false);
      invalidateFinanceQuery("wallets", "dashboard-snapshot", "transactions", "report-snapshot", "report-kpis");
      setNotice("Kasse archiviert.");
    } catch {
      setNotice("Kasse konnte nicht archiviert werden.");
    } finally {
      setDeleteSaving(false);
    }
  }

  async function handleSaveCount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (countSaving) return;
    setCountSaving(true);
    try {
    const form = event.currentTarget;
    if (!activeCountedAmountValid || activeCountedAmount < 0) {
      setCountError("Bitte einen gültigen Zählbetrag eingeben.");
      window.requestAnimationFrame(() => {
        (
          form.elements.namedItem(
            "countedAmount",
          ) as HTMLInputElement | null
        )?.focus();
      });
      return;
    }

    const difference = activeCountedAmount - cashBox.balance;
    const status =
      Math.abs(difference) < 0.01 ? "matched" : "discrepancy";
    const auditor = countPerson.trim() || cashBox.responsible;
    let recordedCountId: string | null = null;
    if (/^[0-9a-f-]{36}$/i.test(cashBox.id)) {
      const persisted = await recordCashCount({
        walletId: cashBox.id,
        countedAmount: String(activeCountedAmount).replace(".", ","),
        auditor: countPerson.trim(),
        note: countNote.trim(),
        idempotencyKey: countIdempotencyKey.current ?? `count-${cashBox.id}-${crypto.randomUUID()}`,
      });
      if (!persisted.ok) {
        setCountError("Der Kassensturz konnte nicht gespeichert werden.");
        return;
      }
      recordedCountId = persisted.id;
    }

    setCashBoxes((current) => ({
      ...current,
      [cashBox.id]: {
        ...cashBox,
        lastCountDate: "Heute",
        countStatus: status,
        difference,
        responsible: auditor,
      },
    }));
    setCountError("");
    setIsCountOpen(false);
    countIdempotencyKey.current = null;
    invalidateFinanceQuery("wallets", "cash-counts", "dashboard-snapshot", "transactions", "report-snapshot", "report-kpis");
    void loadWallets();
    const updatedCounts = await loadCashCounts();
    const needsConfirmation = recordedCountId !== null
      && updatedCounts.ok
      && updatedCounts.items.some((count) => count.id === recordedCountId && count.status === "pending");
    setNotice(needsConfirmation
      ? "Kassensturz gespeichert. Eine zweite Person muss ihn bestätigen."
      : "Kassensturz gespeichert.");
    } catch {
      setCountError("Der Kassensturz konnte nicht gespeichert werden.");
    } finally {
      setCountSaving(false);
    }
  }

  async function handleConfirmCashCount(id: string, noteText: string) {
    const result = await confirmCashCount({ id, note: noteText });
    if (!result.ok) return result;
    invalidateFinanceQuery("cash-counts");
    await loadCashCounts();
    setNotice("Kassensturz bestätigt.");
    return result;
  }

  return (
    <div className="finance-cash-page">
      <LoadingStatus loading={loading} label="Kasse wird geladen…" />
      <AdaptiveFundsView
        loading={loading}
        error={loadError || null}
        onRetry={retryWallets}
        notice={pageNotice}
        cards={cards}
        activeCard={activeCard}
        activeCardIndex={safeIndex}
        cashBox={cashBox}
        auditLogs={[]}
        euro={euro}
        onSelectCard={selectCard}
        onAddCard={() => setIsAddCardOpen(true)}
        onEditCard={() => setIsEditCardOpen(true)}
        onCountCash={openCountDialog}
      />
      <div className="finance-cash-history">
        <CashCountHistory
          counts={cashCounts}
          loading={cashCountsLoading}
          error={cashCountsError}
          onRetry={retryCashCounts}
          onConfirm={handleConfirmCashCount}
          onCountCash={openCountDialog}
        />
      </div>

      <AddCardModal
        key={isAddCardOpen ? "add-card-open" : "add-card-closed"}
        open={isAddCardOpen}
        onClose={closeAddCardDialog}
        onSave={handleSaveNewCard}
      />
      <EditCardModal
        key={activeCard?.id ?? "no-card"}
        open={isEditCardOpen}
        card={activeCard?.details ?? null}
        onClose={closeEditCardDialog}
        onSave={handleUpdateCard}
        onDelete={requestDeleteCard}
      />

      {isDeleteOpen ? (
        <Dialog label="Kasse archivieren" size="sm" onClose={closeDeleteDialog}>
          <ModalHeader
            title="Kasse archivieren?"
            description="Die Kasse wird aus den aktiven Ansichten entfernt. Historische Buchungen bleiben erhalten."
            closeDisabled={deleteSaving}
          />
          <ModalBody>
            <Facts items={[{ label: "Kasse", value: activeCard?.details.accountName }]} />
          </ModalBody>
          <ModalFooter>
            <ModalCancel disabled={deleteSaving} />
            <Button variant="danger" onClick={confirmDeleteCard} disabled={deleteSaving} aria-busy={deleteSaving}>
              {deleteSaving ? "Wird archiviert …" : "Kasse archivieren"}
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {isCountOpen ? (
        <Dialog label="Kassenzählung durchführen" onClose={closeCountDialog}>
          <ModalHeader title="Kasse zählen" description={`${cashBox.name} · Soll ${euro(cashBox.balance)}`} closeDisabled={countSaving} />
          <form onSubmit={handleSaveCount} noValidate>
            <ModalBody className="ui-form">
              <Tabs
                label="Zählmethode"
                value={countMode}
                onChange={setCountMode}
                items={[
                  { value: "direct", label: "Gesamtbetrag" },
                  { value: "calculator", label: "Stückelung" },
                ]}
              />
              {countMode === "direct" ? (
                <Field label="Gezählter Betrag">
                  <span className="ui-input-wrap">
                    <input
                      className="ui-input"
                      data-size="xl"
                      name="countedAmount"
                      inputMode="decimal"
                      autoComplete="off"
                      required
                      aria-invalid={Boolean(countError)}
                      value={countedAmountInput}
                      onChange={(event) => setCountedAmountInput(event.target.value)}
                      placeholder="0,00"
                    />
                    <span className="ui-input-suffix" aria-hidden="true">€</span>
                  </span>
                </Field>
              ) : (
                <div className="ui-denoms" role="group" aria-label="Anzahl je Schein und Münze">
                  {DENOMINATIONS.map(([denomination, label]) => (
                    /* Not a Field: a label around buttons would press the first one when tapped. */
                    <div className="ui-field" key={denomination}>
                      <span className="ui-label" aria-hidden="true">{label}</span>
                      <Stepper
                        label={label}
                        name={`denomination-${denomination}`}
                        value={denomCounts[denomination] ?? 0}
                        onChange={(count) => setDenomCounts((current) => ({ ...current, [denomination]: count }))}
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="ui-count-result" aria-live="polite" aria-label="Zählvorschau">
                <span><small>Gezählt</small><b>{euro(activeCountedAmount)}</b></span>
                <span data-tone={Math.abs(currentDiffPreview) < 0.01 ? "success" : "danger"}>
                  <small>Differenz</small>
                  <b>{currentDiffPreview > 0 ? "+" : ""}{euro(currentDiffPreview)}</b>
                </span>
              </div>

              <div className="ui-field-grid">
                <Field label="Gezählt von">
                  <input className="ui-input" name="auditor" autoComplete="off" required value={countPerson} onChange={(event) => setCountPerson(event.target.value)} placeholder="Name" />
                </Field>
                <Field label="Notiz oder Anlass">
                  <input className="ui-input" name="countNote" autoComplete="off" value={countNote} onChange={(event) => setCountNote(event.target.value)} placeholder="z. B. Kuchenverkauf" />
                </Field>
              </div>
              {countError ? <Alert tone="danger">{countError}</Alert> : null}
            </ModalBody>
            <ModalFooter>
              <ModalCancel disabled={countSaving} />
              <Button type="submit" variant="primary" disabled={countSaving} aria-busy={countSaving}>
                {countSaving ? "Wird gespeichert …" : "Kassensturz speichern"}
              </Button>
            </ModalFooter>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
}
