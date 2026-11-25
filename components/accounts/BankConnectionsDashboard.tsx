"use client";

import { ArrowDownLeft, ArrowUpRight, Landmark, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  disconnectBankConnection,
  reviewBankTransaction,
} from "@/features/accounts/actions/bank-data";
import { Alert, Button, Card, EmptyState, Field, List, Page, Row, Section, SkeletonRows, Status, Tile, type Tone } from "@/components/kit";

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

function statusLabel(status: string): { label: string; tone?: Tone } {
  if (status === "active") return { label: "Verbunden", tone: "success" };
  if (status === "pending") return { label: "Einrichtung läuft", tone: "warning" };
  if (status === "needs_reauthorization" || status === "expired") return { label: "Freigabe erneuern", tone: "warning" };
  if (status === "failed") return { label: "Einrichtung fehlgeschlagen", tone: "danger" };
  return { label: "Getrennt" };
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

  const eyebrow = "Nur für Administratoren und Supervisoren";
  const description = "Umsätze kommen als Vorschläge an. Nichts wird automatisch gebucht.";

  if (!enabled) {
    return (
      <Page title="Bankverbindungen" eyebrow={eyebrow} width="narrow">
        <Card>
          <EmptyState
            icon={<Landmark />}
            title="Bankdaten sind nicht freigeschaltet"
            description="Die Funktion ist erst nach der Einrichtung auf dem Server verfügbar."
          />
        </Card>
      </Page>
    );
  }

  return (
    <Page
      title="Bankverbindungen"
      eyebrow={eyebrow}
      description={description}
      width="narrow"
      aria-busy={loading}
      actions={
        <Button variant="primary" onClick={openConnectionForm} disabled={loading || loadingBanks}>
          <Landmark aria-hidden="true" /> Bankkonto verbinden
        </Button>
      }
    >
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {connectOpen ? (
        <Card title="Bank auswählen" description="Die Freigabe erfolgt direkt bei deiner Bank." aria-busy={loadingBanks || connecting}>
          {loadingBanks ? (
            <p className="ui-inline-loading" role="status"><span className="ui-spinner" aria-hidden="true" /> Bankenliste wird geladen.</p>
          ) : banks.length === 0 ? (
            <p className="ui-muted">Für Deutschland sind derzeit keine Banken verfügbar.</p>
          ) : (
            <div className="ui-form">
              <Field label="Bank oder Sparkasse" hint="Du wirst zur sicheren Freigabe auf die Website deiner Bank weitergeleitet.">
                <select className="ui-input ui-input-on-card" value={selectedBank} onChange={(event) => setSelectedBank(event.target.value)} disabled={connecting}>
                  <option value="">Bitte auswählen</option>
                  {banks.map((bank) => <option key={`${bank.country}-${bank.name}`} value={bank.name}>{bank.name}</option>)}
                </select>
              </Field>
              <div className="ui-page-actions">
                <Button variant="primary" onClick={startConsent} disabled={!selectedBank || connecting}>
                  {connecting ? "Weiterleitung wird vorbereitet" : "Zur Bank weiter"}
                </Button>
                <Button variant="ghost" onClick={() => setConnectOpen(false)} disabled={connecting}>Abbrechen</Button>
              </div>
            </div>
          )}
        </Card>
      ) : null}

      {loading ? (
        <Card flush><SkeletonRows rows={3} label="Bankverbindungen werden geladen." /></Card>
      ) : snapshot.connections.length === 0 ? (
        !connectOpen ? (
          <Card>
            <EmptyState
              icon={<Landmark />}
              title="Noch keine Bankverbindung"
              description="Verbinde ein Konto, um Kontostände und Umsätze als Vorschläge abzurufen."
              action={<Button onClick={openConnectionForm} disabled={loadingBanks}>Bankkonto verbinden</Button>}
            />
          </Card>
        ) : null
      ) : (
        snapshot.connections.map((connection) => {
          const status = statusLabel(connection.status);
          const accounts = accountsByConnection.get(connection.id) ?? [];
          const busy = busyConnection === connection.id;
          return (
            <Card
              key={connection.id}
              title={connection.institution_name || "Bankverbindung"}
              description={<Status tone={status.tone}>{status.label}</Status>}
              flush
              clip
              actions={
                <>
                  {connection.status === "active" ? (
                    <Button size="sm" onClick={() => syncConnection(connection.id)} disabled={busy}>
                      <RefreshCw aria-hidden="true" /> {busy ? "Aktualisiere" : "Synchronisieren"}
                    </Button>
                  ) : null}
                  {connection.status !== "disconnected" && connection.status !== "revoked" ? (
                    <Button size="sm" variant="danger" onClick={() => disconnect(connection.id)} disabled={busy}>Trennen</Button>
                  ) : null}
                </>
              }
            >
              {accounts.length === 0 ? (
                <EmptyState size="sm" title="Noch keine Konten abgerufen" />
              ) : (
                <List>
                  {accounts.map((account) => (
                    <Row
                      key={account.id}
                      leading={<Tile><Landmark /></Tile>}
                      title={account.display_name}
                      subtitle={`${account.iban_masked || "IBAN verborgen"} · Stand: ${formatDate(account.last_synced_at || connection.last_succeeded_at)}`}
                      trailing={<span className="ui-amount">{formatMoney(account.balance_minor, account.currency)}</span>}
                    />
                  ))}
                </List>
              )}
            </Card>
          );
        })
      )}

      <Section title="Buchungsvorschläge" count={snapshot.suggestions.length ? `${snapshot.suggestions.length} offen` : undefined}>
        <Card flush clip>
          {snapshot.suggestions.length === 0 ? (
            <EmptyState size="sm" title="Keine offenen Vorschläge" />
          ) : (
            <List>
              {snapshot.suggestions.map((suggestion) => {
                const account = accountById.get(suggestion.bank_account_id);
                const outgoing = Number(suggestion.amount_minor) < 0;
                const busy = busyTransaction === suggestion.id;
                return (
                  <Row
                    key={suggestion.id}
                    className="ui-row-wrap"
                    leading={<Tile>{outgoing ? <ArrowUpRight /> : <ArrowDownLeft />}</Tile>}
                    title={suggestion.counterparty || suggestion.description || "Bankumsatz"}
                    subtitle={`${formatDate(suggestion.booked_at)}${account ? ` · ${account.display_name}` : ""} · ${suggestion.description}`}
                    trailing={<span className="ui-amount">{formatMoney(suggestion.amount_minor, suggestion.currency)}</span>}
                    actions={
                      <>
                        <Button size="sm" onClick={() => reviewSuggestion(suggestion.id, "approve")} disabled={busy}>Freigeben</Button>
                        <Button size="sm" variant="ghost" onClick={() => reviewSuggestion(suggestion.id, "dismiss")} disabled={busy}>Verwerfen</Button>
                      </>
                    }
                  />
                );
              })}
            </List>
          )}
        </Card>
        <p className="ui-label-muted">Eine Freigabe erstellt keine Buchung im Kassenbuch. Sie dokumentiert nur die Prüfung.</p>
      </Section>
    </Page>
  );
}
