"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  CircleAlert,
  CircleCheck,
  Clock,
  Landmark,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  disconnectBankConnection,
  reviewBankTransaction,
} from "@/features/accounts/actions/bank-data";
import styles from "./BankConnectionsDashboard.module.css";

type BankConnection = {
  id: string;
  institution_name: string | null;
  status: string;
  consent_expires_at: string | null;
  last_attempted_at: string | null;
  last_succeeded_at: string | null;
};

type BankAccount = {
  id: string;
  bank_connection_id: string;
  institution_name: string;
  display_name: string;
  iban_masked: string | null;
  currency: string;
  balance_minor: string | null;
  balance_type: string | null;
  balance_updated_at: string | null;
  last_synced_at: string | null;
};

type BankSuggestion = {
  id: string;
  bank_account_id: string;
  amount_minor: string;
  currency: string;
  counterparty: string | null;
  description: string;
  booked_at: string;
};

type Snapshot = {
  connections: BankConnection[];
  accounts: BankAccount[];
  suggestions: BankSuggestion[];
};

type BankInstitution = { name: string; country: string; services: string[] };

const emptySnapshot: Snapshot = { connections: [], accounts: [], suggestions: [] };

function readableError(code: string) {
  const errors: Record<string, string> = {
    BANK_DATA_DISABLED: "Bankdaten sind derzeit nicht freigeschaltet.",
    INVALID_ORIGIN: "Die Anfrage konnte nicht sicher zugeordnet werden.",
    BANK_LIST_UNAVAILABLE: "Die Bankenliste ist gerade nicht erreichbar.",
    CONSENT_CREATE_FAILED: "Die Bankfreigabe konnte nicht gestartet werden.",
    SYNC_FAILED: "Die Aktualisierung ist fehlgeschlagen. Bitte versuche es später erneut.",
    CONNECTION_NOT_ACTIVE: "Diese Verbindung ist nicht aktiv.",
    CONSENT_EXPIRED: "Die Bankfreigabe ist abgelaufen. Bitte verbinde das Konto erneut.",
    REVOCATION_FAILED: "Die Freigabe konnte bei der Bank nicht widerrufen werden.",
    DISCONNECT_FAILED: "Die Verbindung konnte nicht getrennt werden.",
    REVIEW_FAILED: "Der Buchungsvorschlag konnte nicht geprüft werden.",
    FORBIDDEN: "Nur Administratoren und Supervisoren können Bankdaten verwalten.",
    UNAUTHENTICATED: "Bitte melde dich erneut an.",
  };
  return errors[code] ?? "Es ist ein Fehler aufgetreten. Bitte versuche es erneut.";
}

function formatMoney(minor: string | null, currency: string) {
  if (minor === null) return "Noch kein Kontostand";
  const amount = Number(minor) / 100;
  if (!Number.isFinite(amount)) return "Kontostand nicht verfügbar";
  return new Intl.NumberFormat("de-DE", { style: "currency", currency }).format(amount);
}

function formatDate(value: string | null) {
  if (!value) return "Noch nicht aktualisiert";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Noch nicht aktualisiert";
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function statusLabel(status: string) {
  if (status === "active") return { label: "Verbunden", Icon: CircleCheck, className: styles.statusSuccess };
  if (status === "pending") return { label: "Einrichtung läuft", Icon: Clock, className: styles.statusPending };
  if (status === "needs_reauthorization" || status === "expired") {
    return { label: "Freigabe erneuern", Icon: CircleAlert, className: styles.statusWarning };
  }
  if (status === "failed") return { label: "Einrichtung fehlgeschlagen", Icon: CircleAlert, className: styles.statusWarning };
  return { label: "Getrennt", Icon: Unplug, className: styles.statusNeutral };
}

async function readJson(response: Response) {
  try {
    return await response.json() as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function BankConnectionsDashboard({ enabled }: { enabled: boolean }) {
  const [snapshot, setSnapshot] = useState<Snapshot>(emptySnapshot);
  const [banks, setBanks] = useState<BankInstitution[]>([]);
  const [selectedBank, setSelectedBank] = useState("");
  const [loading, setLoading] = useState(enabled);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [busyConnection, setBusyConnection] = useState<string | null>(null);
  const [busyTransaction, setBusyTransaction] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [error, setError] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("bank_error") === "1"
      ? "Die Bankfreigabe wurde nicht abgeschlossen. Prüfe die Freigabe bei deiner Bank und versuche es erneut."
      : "";
  });
  const [notice, setNotice] = useState(() => {
    if (typeof window === "undefined") return "";
    const params = new URLSearchParams(window.location.search);
    if (params.get("bank_connected") === "1") return "Die Bankverbindung wurde eingerichtet.";
    if (params.get("bank_sync") === "failed") return "Die Verbindung steht. Die erste Aktualisierung ist fehlgeschlagen. Du kannst sie erneut starten.";
    return "";
  });

  const refresh = useCallback(async () => {
    const response = await fetch("/api/accounts", { cache: "no-store" });
    const body = await readJson(response);
    if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "BANK_DATA_READ_FAILED");
    setSnapshot({
      connections: Array.isArray(body.connections) ? body.connections as BankConnection[] : [],
      accounts: Array.isArray(body.accounts) ? body.accounts as BankAccount[] : [],
      suggestions: Array.isArray(body.suggestions) ? body.suggestions as BankSuggestion[] : [],
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void Promise.resolve()
      .then(() => refresh())
      .catch((caught: unknown) => {
        if (active) setError(readableError(caught instanceof Error ? caught.message : "BANK_DATA_READ_FAILED"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [enabled, refresh]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!["bank_connected", "bank_error", "bank_sync"].some((key) => url.searchParams.has(key))) return;
    for (const key of ["bank_connected", "bank_error", "bank_sync"]) url.searchParams.delete(key);
    window.history.replaceState(null, "", url.toString());
  }, []);

  const accountById = useMemo(() => new Map(snapshot.accounts.map((account) => [account.id, account])), [snapshot.accounts]);
  const accountsByConnection = useMemo(() => {
    const grouped = new Map<string, BankAccount[]>();
    for (const account of snapshot.accounts) {
      const current = grouped.get(account.bank_connection_id) ?? [];
      current.push(account);
      grouped.set(account.bank_connection_id, current);
    }
    return grouped;
  }, [snapshot.accounts]);

  async function openConnectionForm() {
    setError("");
    setNotice("");
    setConnectOpen(true);
    if (banks.length > 0) return;
    setLoadingBanks(true);
    try {
      const response = await fetch("/api/accounts/banks?country=DE", { cache: "no-store" });
      const body = await readJson(response);
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "BANK_LIST_UNAVAILABLE");
      const options = Array.isArray(body.banks) ? body.banks as BankInstitution[] : [];
      options.sort((left, right) => left.name.localeCompare(right.name, "de"));
      setBanks(options);
    } catch (caught) {
      setConnectOpen(false);
      setError(readableError(caught instanceof Error ? caught.message : "BANK_LIST_UNAVAILABLE"));
    } finally {
      setLoadingBanks(false);
    }
  }

  async function startConsent() {
    if (!selectedBank) return;
    setConnecting(true);
    setError("");
    try {
      const response = await fetch("/api/accounts/consent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ aspspName: selectedBank, country: "DE" }),
      });
      const body = await readJson(response);
      if (!response.ok || typeof body.redirectUrl !== "string") {
        throw new Error(typeof body.error === "string" ? body.error : "CONSENT_CREATE_FAILED");
      }
      const redirect = new URL(body.redirectUrl);
      if (redirect.protocol !== "https:" && redirect.origin !== window.location.origin) {
        throw new Error("CONSENT_CREATE_FAILED");
      }
      window.location.assign(redirect.toString());
    } catch (caught) {
      setError(readableError(caught instanceof Error ? caught.message : "CONSENT_CREATE_FAILED"));
      setConnecting(false);
    }
  }

  async function syncConnection(connectionId: string) {
    setBusyConnection(connectionId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/accounts/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ connectionId }),
      });
      const body = await readJson(response);
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "SYNC_FAILED");
      await refresh();
      setNotice("Die Kontodaten wurden aktualisiert.");
    } catch (caught) {
      setError(readableError(caught instanceof Error ? caught.message : "SYNC_FAILED"));
    } finally {
      setBusyConnection(null);
    }
  }

  async function disconnect(connectionId: string) {
    if (!window.confirm("Möchtest du die Bankverbindung wirklich trennen?")) return;
    setBusyConnection(connectionId);
    setError("");
    setNotice("");
    try {
      const result = await disconnectBankConnection({ connectionId });
      if (!result.ok) throw new Error(result.error);
      await refresh();
      setNotice("Die Bankverbindung wurde getrennt.");
    } catch (caught) {
      setError(readableError(caught instanceof Error ? caught.message : "DISCONNECT_FAILED"));
    } finally {
      setBusyConnection(null);
    }
  }

  async function reviewSuggestion(transactionId: string, decision: "approve" | "dismiss") {
    setBusyTransaction(transactionId);
    setError("");
    setNotice("");
    try {
      const result = await reviewBankTransaction({ transactionId, decision });
      if (!result.ok) throw new Error(result.error);
      await refresh();
      setNotice(decision === "approve" ? "Der Vorschlag wurde freigegeben." : "Der Vorschlag wurde verworfen.");
    } catch (caught) {
      setError(readableError(caught instanceof Error ? caught.message : "REVIEW_FAILED"));
    } finally {
      setBusyTransaction(null);
    }
  }

  if (!enabled) {
    return (
      <section className={styles.root}>
        <header className={styles.pageHeader}>
          <div className={styles.headingIcon}><Landmark aria-hidden="true" /></div>
          <div className={styles.headingText}>
            <h1>Bankverbindungen</h1>
            <p>Kontostände und Umsätze sicher einsehen.</p>
          </div>
        </header>
        <div className={styles.noticeCard} role="status">
          <CircleAlert aria-hidden="true" />
          <div><strong>Bankdaten sind derzeit nicht freigeschaltet.</strong><p>Die Funktion wird erst nach der Einrichtung aktiviert.</p></div>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.root} aria-busy={loading}>
      <header className={styles.pageHeader}>
        <div className={styles.headingIcon}><Landmark aria-hidden="true" /></div>
        <div className={styles.headingText}>
          <h1>Bankverbindungen</h1>
          <p>Kontostände und Umsätze sicher einsehen.</p>
        </div>
        <button className={styles.primaryButton} type="button" onClick={openConnectionForm} disabled={loading || loadingBanks}>
          <Landmark aria-hidden="true" />
          <span>Bankkonto verbinden</span>
        </button>
      </header>

      <div className={styles.pageToolbar} data-ui-slot="toolbar">
        <p className={styles.intro}>Nur Administratoren und Supervisoren sehen diese Daten. Umsätze werden nicht automatisch gebucht.</p>
      </div>
      {error && <div className={styles.errorNotice} role="alert"><CircleAlert aria-hidden="true" /><span>{error}</span></div>}
      {notice && <div className={styles.successNotice} role="status"><CircleCheck aria-hidden="true" /><span>{notice}</span></div>}

      <div className={styles.connectionLayout} data-ui-slot="content">
        <div className={styles.connectionMain}>
      {connectOpen && (
        <section className={styles.connectPanel} aria-labelledby="connect-title" aria-busy={loadingBanks || connecting}>
          <div className={styles.panelHeader}>
            <div><h2 id="connect-title">Bank auswählen</h2><p>Die Freigabe erfolgt direkt bei deiner Bank.</p></div>
            <button className={styles.secondaryButton} type="button" onClick={() => setConnectOpen(false)} disabled={connecting}>Schließen</button>
          </div>
          {loadingBanks ? (
            <p className={styles.loadingText} role="status">Bankenliste wird geladen.</p>
          ) : banks.length === 0 ? (
            <p className={styles.emptyText}>Für Deutschland sind derzeit keine Banken verfügbar.</p>
          ) : (
            <div className={styles.connectForm}>
              <label className={styles.selectLabel} htmlFor="bank-institution">Bank oder Sparkasse</label>
              <select id="bank-institution" value={selectedBank} onChange={(event) => setSelectedBank(event.target.value)} disabled={connecting}>
                <option value="">Bitte auswählen</option>
                {banks.map((bank) => <option key={`${bank.country}-${bank.name}`} value={bank.name}>{bank.name}</option>)}
              </select>
              <p className={styles.helperText}>Du wirst zur sicheren Freigabe auf die Website deiner Bank weitergeleitet.</p>
              <div className={styles.buttonRow}>
                <button className={styles.primaryButton} type="button" onClick={startConsent} disabled={!selectedBank || connecting}>
                  {connecting ? <RefreshCw aria-hidden="true" className={styles.spin} /> : <Landmark aria-hidden="true" />}
                  <span>{connecting ? "Weiterleitung wird vorbereitet" : "Zur Bank weiter"}</span>
                </button>
                <button className={styles.secondaryButton} type="button" onClick={() => setConnectOpen(false)} disabled={connecting}>Abbrechen</button>
              </div>
            </div>
          )}
        </section>
      )}

      {loading ? (
        <div className={styles.emptyCard} role="status"><RefreshCw aria-hidden="true" className={styles.spin} /><span>Bankverbindungen werden geladen.</span></div>
      ) : snapshot.connections.length === 0 ? (
        <div className={styles.emptyCard}>
          <div className={styles.emptyIcon}><Landmark aria-hidden="true" /></div>
          <h2>Noch keine Bankverbindung</h2>
          <p>Verbinde ein Konto, um Kontostände und Umsätze als Vorschläge abzurufen.</p>
          <button className={styles.secondaryButton} type="button" onClick={openConnectionForm} disabled={loadingBanks}>Bankkonto verbinden</button>
        </div>
      ) : (
        <div className={styles.connectionList}>
          {snapshot.connections.map((connection) => {
            const status = statusLabel(connection.status);
            const StatusIcon = status.Icon;
            const accounts = accountsByConnection.get(connection.id) ?? [];
            const busy = busyConnection === connection.id;
            return (
              <article className={styles.connectionCard} key={connection.id}>
                <header className={styles.connectionHeader}>
                  <div className={styles.bankIdentity}>
                    <div className={styles.bankIcon}><Landmark aria-hidden="true" /></div>
                    <div><h2>{connection.institution_name || "Bankverbindung"}</h2><span className={`${styles.status} ${status.className}`}><StatusIcon aria-hidden="true" />{status.label}</span></div>
                  </div>
                  <div className={styles.connectionActions}>
                    {connection.status === "active" && <button className={styles.secondaryButton} type="button" onClick={() => syncConnection(connection.id)} disabled={busy}>
                      <RefreshCw aria-hidden="true" className={busy ? styles.spin : undefined} /><span>{busy ? "Aktualisiere" : "Jetzt synchronisieren"}</span>
                    </button>}
                    {connection.status !== "disconnected" && connection.status !== "revoked" && <button className={styles.dangerButton} type="button" onClick={() => disconnect(connection.id)} disabled={busy}>
                      <Unplug aria-hidden="true" /><span>Trennen</span>
                    </button>}
                  </div>
                </header>

                {accounts.length === 0 ? (
                  <p className={styles.emptyText}>Für diese Verbindung wurden noch keine Konten abgerufen.</p>
                ) : (
                  <div className={styles.accountList}>
                    {accounts.map((account) => {
                      const lastUpdated = account.last_synced_at || connection.last_succeeded_at;
                      return (
                        <section className={styles.accountCard} key={account.id}>
                          <div className={styles.accountMain}>
                            <div><h3>{account.display_name}</h3><p>{account.iban_masked || "IBAN verborgen"}</p></div>
                            <strong className={styles.balance}>{formatMoney(account.balance_minor, account.currency)}</strong>
                          </div>
                          <p className={styles.accountMeta}>Zuletzt aktualisiert: {formatDate(lastUpdated)}</p>
                        </section>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
        </div>

        <aside className={styles.connectionRail} data-ui-slot="summary">
      <section className={styles.suggestions} aria-labelledby="suggestions-title">
        <div className={styles.sectionHeader}>
          <div><h2 id="suggestions-title">Buchungsvorschläge</h2><p>Prüfe jeden Umsatz, bevor du ihn manuell übernimmst.</p></div>
          <span className={styles.countBadge}>{snapshot.suggestions.length} offen</span>
        </div>
        <p className={styles.suggestionNotice}>Eine Freigabe erstellt keine Buchung im Kassenbuch. Sie dokumentiert nur die Prüfung.</p>
        {snapshot.suggestions.length === 0 ? (
          <div className={styles.suggestionEmpty}>Zurzeit gibt es keine offenen Buchungsvorschläge.</div>
        ) : (
          <ul className={styles.suggestionList}>
            {snapshot.suggestions.map((suggestion) => {
              const account = accountById.get(suggestion.bank_account_id);
              const outgoing = Number(suggestion.amount_minor) < 0;
              const busy = busyTransaction === suggestion.id;
              return (
                <li className={styles.suggestionCard} key={suggestion.id}>
                  <div className={styles.suggestionIcon} aria-hidden="true">{outgoing ? <ArrowUpRight /> : <ArrowDownRight />}</div>
                  <div className={styles.suggestionDetails}>
                    <strong>{suggestion.counterparty || suggestion.description || "Bankumsatz"}</strong>
                    <span>{suggestion.description}</span>
                    <small>{formatDate(suggestion.booked_at)}{account ? ` · ${account.display_name}` : ""}</small>
                  </div>
                  <strong className={styles.suggestionAmount}>{formatMoney(suggestion.amount_minor, suggestion.currency)}</strong>
                  <div className={styles.suggestionActions}>
                    <button className={styles.secondaryButton} type="button" onClick={() => reviewSuggestion(suggestion.id, "approve")} disabled={busy}>
                      <CircleCheck aria-hidden="true" /><span>Freigeben</span>
                    </button>
                    <button className={styles.textButton} type="button" onClick={() => reviewSuggestion(suggestion.id, "dismiss")} disabled={busy}>Verwerfen</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
        </aside>
      </div>
    </section>
  );
}
