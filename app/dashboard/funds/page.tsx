"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { useAccess } from "@/components/auth/AccessProvider";
import AddCardModal from "@/components/dashboard/AddCardModal";
import EditCardModal from "@/components/dashboard/EditCardModal";
import type { AccountCardDetails } from "@/components/dashboard/AccountCard";
import { CashCountDialog } from "@/components/finance/cash/CashCountDialog";
import { CashCountHistory } from "@/components/finance/cash/CashCountHistory";
import AdaptiveFundsView, { type FundsRegister } from "@/components/presentation/AdaptiveFundsView";
import { Button, Facts, ModalBody, ModalCancel, ModalFooter, ModalHeader } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { LoadingStatus } from "@/components/ui/loading-state";
import { confirmCashCount, listCashCountsWithStatus, type CashCountWithStatus } from "@/features/finance/actions/cash-counts";
import { getFinanceOverviewSnapshot } from "@/features/finance/actions/queries";
import { archiveWallet, createWallet, updateWallet } from "@/features/finance/actions/wallets";
import { mapWalletToCashRegisterCard } from "@/lib/finance/cash-register-card";
import { cachedFinanceQuery, getFinanceCacheState, invalidateFinanceQuery } from "@/lib/finance/client-cache";

/* The overview snapshot sums every booking in the database. Adding up a fetched transaction list
   here would silently stop at the API's row limit and show a wrong balance. */
type SnapshotResult = Awaited<ReturnType<typeof getFinanceOverviewSnapshot>>;
type SnapshotWallet = Extract<SnapshotResult, { ok: true }>["wallets"][number];

const WALLET_QUERIES = ["wallets", "dashboard-snapshot", "dashboard-overview-snapshot", "finance-todo", "transactions", "report-snapshot", "report-kpis"];

function toRegister(wallet: SnapshotWallet): FundsRegister {
  return {
    id: wallet.id,
    details: mapWalletToCashRegisterCard(wallet).details,
    balanceMinor: wallet.balanceMinor,
    lastCountAt: wallet.lastCountAt,
    lastCountDifferenceMinor: wallet.lastCountDifferenceMinor,
    lastCountedByName: wallet.lastCountedByName,
  };
}

const cardFields = (details: AccountCardDetails) => ({
  cardNumberVisual: details.cardNumber || null,
  cardHolderVisual: details.holder || null,
  cardExpiryVisual: details.expiry || null,
  cardColorVisual: details.color,
});

export default function FundsPage() {
  const { userId, orgId } = useAuth();
  const { can } = useAccess();
  const router = useRouter();
  /* "?neu=1&from=booking": the booking page sent someone here because no register exists yet. */
  const params = useSearchParams();
  const fromBooking = params.get("neu") === "1" && params.get("from") === "booking";
  const cacheScope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const canManage = can("manageWallets");
  const canCount = can("createTransactions");
  const cachedSnapshot = getFinanceCacheState<SnapshotResult>("dashboard-overview-snapshot", cacheScope);
  const cachedCounts = getFinanceCacheState<Awaited<ReturnType<typeof listCashCountsWithStatus>>>("cash-counts", cacheScope);
  const [registers, setRegisters] = useState<FundsRegister[]>(() => cachedSnapshot.data?.ok ? cachedSnapshot.data.wallets.map(toRegister) : []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [cashCounts, setCashCounts] = useState<CashCountWithStatus[]>(() => cachedCounts.data?.ok ? cachedCounts.data.items : []);
  const [cashCountsLoading, setCashCountsLoading] = useState(!cachedCounts.data?.ok);
  const [cashCountsError, setCashCountsError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(!cachedSnapshot.data?.ok);
  const [loadError, setLoadError] = useState("");
  const [isAddCardOpen, setIsAddCardOpen] = useState(false);
  const [isEditCardOpen, setIsEditCardOpen] = useState(false);
  useEffect(() => {
    if (!fromBooking || !canManage || loading || loadError) return;
    const timer = window.setTimeout(() => setIsAddCardOpen(true), 0);
    return () => window.clearTimeout(timer);
  }, [fromBooking, canManage, loading, loadError]);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isCountOpen, setIsCountOpen] = useState(false);
  const [deleteSaving, setDeleteSaving] = useState(false);
  /* "?kasse=…&zaehlen=1", as the overview's to-do list links here. Read once, then removed. */
  const linkHandled = useRef(false);

  const loadWallets = useCallback(async () => {
    try {
      const result = await cachedFinanceQuery("dashboard-overview-snapshot", getFinanceOverviewSnapshot, { scope: cacheScope });
      if (!result.ok) {
        setLoadError("Die Kassen konnten nicht geladen werden.");
        return;
      }
      setLoadError("");
      const next = result.wallets.map(toRegister);
      setRegisters(next);
      if (!linkHandled.current) {
        linkHandled.current = true;
        const params = new URLSearchParams(window.location.search);
        const wanted = next.find((register) => register.id === params.get("kasse"));
        if (wanted) {
          setActiveId(wanted.id);
          if (params.get("zaehlen") === "1") setIsCountOpen(true);
          window.history.replaceState(window.history.state, "", window.location.pathname);
        }
      }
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
    invalidateFinanceQuery("cash-counts", ...WALLET_QUERIES);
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

  async function refreshWallets() {
    invalidateFinanceQuery(...WALLET_QUERIES);
    await loadWallets();
  }

  const closeAddCardDialog = useCallback(() => setIsAddCardOpen(false), []);
  const closeEditCardDialog = useCallback(() => setIsEditCardOpen(false), []);
  const closeDeleteDialog = useCallback(() => setIsDeleteOpen(false), []);
  const closeCountDialog = useCallback(() => setIsCountOpen(false), []);
  const active = registers.find((register) => register.id === activeId) ?? registers[0];
  /* The list is newest first, so the first entry of a register is its last count. */
  const latestCount = cashCounts.find((count) => count.walletId === active?.id);

  async function handleSaveNewCard(details: AccountCardDetails, idempotencyKey: string) {
    const persisted = await createWallet({
      name: details.accountName,
      type: "cash",
      responsibleClerkUserId: null,
      bankConnectionId: null,
      idempotencyKey,
      ...cardFields(details),
    });
    if (!persisted.success) {
      setNotice(persisted.error.message);
      return false;
    }
    setIsAddCardOpen(false);
    setActiveId(persisted.data.id);
    setNotice("Kasse hinzugefügt.");
    await refreshWallets();
    if (fromBooking) router.replace("/dashboard/transactions?neu=1");
    return true;
  }

  async function handleUpdateCard(details: AccountCardDetails): Promise<boolean> {
    if (!active) return false;
    const result = await updateWallet({
      walletId: active.id,
      name: details.accountName,
      reason: "Kasse über die Kassenverwaltung aktualisiert",
      ...cardFields(details),
    });
    if (!result.success) {
      setNotice("Die Kasse konnte nicht gespeichert werden.");
      return false;
    }
    setIsEditCardOpen(false);
    setNotice("Kasse gespeichert.");
    await refreshWallets();
    return true;
  }

  function requestDeleteCard() {
    setIsEditCardOpen(false);
    setIsDeleteOpen(true);
  }

  async function confirmDeleteCard() {
    if (!active || deleteSaving) return;
    setDeleteSaving(true);
    try {
      const result = await archiveWallet({
        walletId: active.id,
        reason: "Kasse über die Kassenverwaltung archiviert",
      });
      if (!result.success) {
        setNotice("Kasse konnte nicht archiviert werden.");
        return;
      }
      setIsDeleteOpen(false);
      setActiveId(null);
      setNotice("Kasse archiviert.");
      await refreshWallets();
    } catch {
      setNotice("Kasse konnte nicht archiviert werden.");
    } finally {
      setDeleteSaving(false);
    }
  }

  async function handleCountSaved(countId: string) {
    setIsCountOpen(false);
    invalidateFinanceQuery("cash-counts", ...WALLET_QUERIES);
    const [, counts] = await Promise.all([loadWallets(), loadCashCounts()]);
    const needsConfirmation = counts.ok && counts.items.some((count) => count.id === countId && count.status === "pending");
    setNotice(needsConfirmation
      ? "Kassensturz gespeichert. Eine zweite Person muss ihn bestätigen."
      : "Kassensturz gespeichert.");
  }

  async function handleConfirmCashCount(id: string, noteText: string) {
    const result = await confirmCashCount({ id, note: noteText });
    if (!result.ok) return result;
    invalidateFinanceQuery("cash-counts", "finance-todo");
    await loadCashCounts();
    setNotice("Kassensturz bestätigt.");
    return result;
  }

  return (
    <>
      <LoadingStatus loading={loading} label="Kasse wird geladen…" />
      <AdaptiveFundsView
        loading={loading}
        error={loadError || null}
        onRetry={retryWallets}
        notice={notice}
        registers={registers}
        active={active}
        awaitingConfirmation={latestCount?.status === "pending"}
        canManage={canManage}
        canCount={canCount}
        onSelect={setActiveId}
        onAddCard={() => setIsAddCardOpen(true)}
        onEditCard={() => setIsEditCardOpen(true)}
        onCountCash={() => setIsCountOpen(true)}
        history={
          <CashCountHistory
            counts={cashCounts}
            loading={cashCountsLoading}
            error={cashCountsError}
            onRetry={retryCashCounts}
            onConfirm={handleConfirmCashCount}
          />
        }
      />

      <AddCardModal
        key={isAddCardOpen ? "add-card-open" : "add-card-closed"}
        open={isAddCardOpen}
        onClose={closeAddCardDialog}
        onSave={handleSaveNewCard}
      />
      <EditCardModal
        key={`${active?.id ?? "no-card"}-${isEditCardOpen ? "open" : "closed"}`}
        open={isEditCardOpen}
        card={active?.details ?? null}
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
            <Facts items={[{ label: "Kasse", value: active?.details.accountName }]} />
          </ModalBody>
          <ModalFooter>
            <ModalCancel disabled={deleteSaving} />
            <Button variant="danger" onClick={confirmDeleteCard} disabled={deleteSaving} aria-busy={deleteSaving}>
              {deleteSaving ? "Wird archiviert …" : "Kasse archivieren"}
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {isCountOpen && active && canCount ? (
        <CashCountDialog
          key={active.id}
          wallet={{ id: active.id, name: active.details.accountName, balanceMinor: active.balanceMinor }}
          draftScope={cacheScope}
          onClose={closeCountDialog}
          onSaved={handleCountSaved}
        />
      ) : null}
    </>
  );
}
