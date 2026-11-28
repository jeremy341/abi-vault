"use client";

import { Landmark, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  dismissBankSuggestion,
  revokeBankConnection,
} from "@/features/accounts/actions/bank-data";
import { BANK_CONSENT_VERSION, bankConsentPoints } from "@/features/accounts/consent";
import { Alert, Button, Card, DateMark, EmptyState, Facts, Field, List, ModalCancel, ModalFooter, ModalHeader, Page, Row, SearchSelect, Section, SkeletonRows, Status, Tile, type Tone } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { AcceptSuggestionDialog } from "./AcceptSuggestionDialog";
import { bankErrorText as readableError, bankMoney as formatMoney, emptyBankSnapshot as emptySnapshot, type BankConnection, type BankSnapshot as Snapshot, type BankSuggestion } from "./bank-types";

type BankInstitution = { name: string; country: string };
type Confirmation =
  | { kind: "revoke"; connection: BankConnection }
  | { kind: "dismiss"; suggestion: BankSuggestion };

function formatDateTime(value: string | null, fallback = "noch nie") {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function formatDay(value: string | null) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(date);
}

/* A plain date has no time zone; reading it as local midnight keeps the day. */
function localDay(value: string) {
  return new Date(`${value}T00:00:00`);
}

function statusLabel(status: string): { label: string; tone?: Tone } {
  if (status === "active") return { label: "Verbunden", tone: "success" };
  if (status === "pending") return { label: "Nicht abgeschlossen", tone: "warning" };
  if (status === "needs_reauthorization" || status === "expired") return { label: "Zustimmung abgelaufen", tone: "warning" };
  if (status === "revoked") return { label: "Widerruf noch nicht bestätigt", tone: "warning" };
  if (status === "failed") return { label: "Einrichtung fehlgeschlagen", tone: "danger" };
  return { label: "Getrennt" };
}

/* A connection that never reached the bank, or is already disconnected, has no consent left to revoke. */
function removalLabel(status: string) {
  if (status === "revoked") return "Widerruf erneut senden";
  if (status === "failed" || status === "pending" || status === "disconnected") return "Entfernen";
  return "Zustimmung widerrufen";
}

async function readJson(response: Response) {
  try {
    return await response.json() as Record<string, unknown>;
  } catch {
    return {};
  }
}

function apiError(body: Record<string, unknown>, fallback: string) {
  return new Error(typeof body.error === "string" ? body.error : fallback);
}

function returnNotice() {
  if (typeof window === "undefined") return { notice: "", error: "" };
  const params = new URLSearchParams(window.location.search);
  if (params.get("bank_error") === "1") {
    return { notice: "", error: "Die Bankfreigabe wurde nicht abgeschlossen. Prüfe die Freigabe bei deiner Bank und versuche es erneut." };
  }
  if (params.get("bank_sync") === "failed") {
    return { notice: "Die Verbindung steht. Die erste Aktualisierung ist fehlgeschlagen. Du kannst sie erneut starten.", error: "" };
  }
  return { notice: params.get("bank_connected") === "1" ? "Die Bankverbindung wurde eingerichtet." : "", error: "" };
}

export function BankConnectionsDashboard({ enabled }: { enabled: boolean }) {
  const [snapshot, setSnapshot] = useState<Snapshot>(emptySnapshot);
  const [banks, setBanks] = useState<BankInstitution[]>([]);
  const [selectedBank, setSelectedBank] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [connectStep, setConnectStep] = useState<"closed" | "bank" | "consent">("closed");
  const [loading, setLoading] = useState(enabled);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [busyConnection, setBusyConnection] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [accepting, setAccepting] = useState<BankSuggestion | null>(null);
  const [saving, setSaving] = useState(false);
  const [linkedId] = useState(() => typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("bank_connection"));
  const [error, setError] = useState(() => returnNotice().error);
  const [notice, setNotice] = useState(() => returnNotice().notice);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/accounts", { cache: "no-store" });
    const body = await readJson(response);
    if (!response.ok) throw apiError(body, "BANK_DATA_READ_FAILED");
    setSnapshot({ ...emptySnapshot, ...(body as Partial<Snapshot>) });
    setLoadFailed(false);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void Promise.resolve()
      .then(() => refresh())
      .catch((caught: unknown) => {
        if (!active) return;
        setLoadFailed(true);
        setError(readableError(caught, "BANK_DATA_READ_FAILED"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [enabled, refresh]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const returnKeys = ["bank_connected", "bank_error", "bank_sync", "bank_connection"];
    if (!returnKeys.some((key) => url.searchParams.has(key))) return;
    for (const key of returnKeys) url.searchParams.delete(key);
    window.history.replaceState(null, "", url.toString());
  }, []);

  const accountById = useMemo(() => new Map(snapshot.accounts.map((account) => [account.id, account])), [snapshot.accounts]);

  function clearMessages() {
    setError("");
    setNotice("");
  }

  async function openConnectionForm() {
    clearMessages();
    setConsentGiven(false);
    setConnectStep("bank");
    if (banks.length > 0) return;
    setLoadingBanks(true);
    try {
      const response = await fetch("/api/accounts/banks?country=DE", { cache: "no-store" });
      const body = await readJson(response);
      if (!response.ok) throw apiError(body, "BANK_LIST_UNAVAILABLE");
      const options = Array.isArray(body.banks) ? body.banks as BankInstitution[] : [];
      options.sort((left, right) => left.name.localeCompare(right.name, "de"));
      setBanks(options);
    } catch (caught) {
      setConnectStep("closed");
      setError(readableError(caught, "BANK_LIST_UNAVAILABLE"));
    } finally {
      setLoadingBanks(false);
    }
  }

  async function startConsent() {
    if (!selectedBank || !consentGiven) return;
    setConnecting(true);
    setError("");
    try {
      const response = await fetch("/api/accounts/consent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ aspspName: selectedBank, country: "DE", consentVersion: BANK_CONSENT_VERSION }),
      });
      const body = await readJson(response);
      if (!response.ok || typeof body.redirectUrl !== "string") throw apiError(body, "CONSENT_CREATE_FAILED");
      const redirect = new URL(body.redirectUrl);
      if (redirect.protocol !== "https:" && redirect.origin !== window.location.origin) {
        throw new Error("CONSENT_CREATE_FAILED");
      }
      window.location.assign(redirect.toString());
    } catch (caught) {
      setError(readableError(caught, "CONSENT_CREATE_FAILED"));
      setConnecting(false);
    }
  }

  async function syncConnection(connectionId: string) {
    setBusyConnection(connectionId);
    clearMessages();
    try {
      const response = await fetch("/api/accounts/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ connectionId }),
      });
      const body = await readJson(response);
      if (!response.ok) throw apiError(body, "SYNC_FAILED");
      setNotice("Die Kontodaten wurden aktualisiert.");
    } catch (caught) {
      setError(readableError(caught, "SYNC_FAILED"));
    }
    /* A failed sync can also change the status, so the list is read again either way. */
    await refresh().catch(() => {});
    setBusyConnection(null);
  }

  async function confirm() {
    if (!confirmation || saving) return;
    setSaving(true);
    clearMessages();
    const fallback = confirmation.kind === "revoke" ? "DISCONNECT_FAILED" : "REVIEW_FAILED";
    try {
      const result = confirmation.kind === "revoke"
        ? await revokeBankConnection({ connectionId: confirmation.connection.id })
        : await dismissBankSuggestion({ transactionId: confirmation.suggestion.id });
      if (!result.ok) throw new Error(result.error);
      setNotice(confirmation.kind === "revoke" ? "Die Verbindung wurde gelöscht." : "Der Vorschlag wurde verworfen.");
    } catch (caught) {
      setError(readableError(caught, fallback));
    }
    await refresh().catch(() => {});
    setConfirmation(null);
    setSaving(false);
  }

  function openAccept(suggestion: BankSuggestion) {
    clearMessages();
    setAccepting(suggestion);
  }

  const eyebrow = "Nur für Administratoren und Supervisoren";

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

  /* The consent step cannot know which account is picked at the bank, so it is named on return. */
  const linkedConnection = snapshot.connections.find((connection) => connection.id === linkedId && connection.status === "active");
  const linkedAccounts = snapshot.accounts
    .filter((account) => account.bank_connection_id === linkedConnection?.id)
    .map((account) => `${account.display_name} (${account.iban_masked || "IBAN verborgen"})`)
    .join(", ");

  return (
    <Page
      title="Bankverbindungen"
      eyebrow={eyebrow}
      description="Umsätze kommen als Vorschläge an. Nichts wird automatisch gebucht."
      width="narrow"
      aria-busy={loading}
      actions={
        <Button variant="primary" onClick={openConnectionForm} disabled={loading || loadingBanks || connectStep !== "closed"}>
          <Landmark aria-hidden="true" /> Bankkonto verbinden
        </Button>
      }
    >
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {linkedConnection && linkedAccounts ? (
        <Alert>
          Verknüpft bei {linkedConnection.institution_name || "deiner Bank"}: {linkedAccounts}. Falsches Konto? Widerrufe die Zustimmung unten.
        </Alert>
      ) : null}

      {connectStep === "bank" ? (
        <Card title="Bank auswählen" aria-busy={loadingBanks}>
          {loadingBanks ? (
            <p className="ui-inline-loading" role="status"><span className="ui-spinner" aria-hidden="true" /> Bankenliste wird geladen.</p>
          ) : banks.length === 0 ? (
            <p className="ui-muted">Für Deutschland sind derzeit keine Banken verfügbar.</p>
          ) : (
            <div className="ui-form">
              <Field label="Bank oder Sparkasse" hint={`${banks.length} Banken. Tippe einen Namen oder Ort, um zu suchen.`}>
                <SearchSelect
                  aria-label="Bank oder Sparkasse"
                  value={selectedBank}
                  onChange={(value) => { setSelectedBank(value); setConsentGiven(false); }}
                  options={banks.map((bank) => ({ value: bank.name, label: bank.name }))}
                  placeholder="Bank suchen …"
                  emptyText="Keine Bank gefunden."
                />
              </Field>
              <div className="ui-page-actions">
                <Button variant="primary" onClick={() => setConnectStep("consent")} disabled={!selectedBank}>Weiter zur Einwilligung</Button>
                <Button variant="ghost" onClick={() => setConnectStep("closed")}>Abbrechen</Button>
              </div>
            </div>
          )}
        </Card>
      ) : null}

      {connectStep === "consent" ? (
        <Card title="Einwilligung" description="Lies das, bevor du das Konto verbindest." aria-busy={connecting}>
          <div className="ui-form">
            <Facts stacked items={bankConsentPoints(selectedBank)} />
            <label className="ui-check">
              <input type="checkbox" checked={consentGiven} onChange={(event) => setConsentGiven(event.target.checked)} disabled={connecting} />
              <span>Ich willige ein, dass Abi Vault Kontostand und Umsätze dieses Kontos abruft.</span>
            </label>
            <div className="ui-page-actions">
              <Button variant="primary" onClick={startConsent} disabled={!consentGiven || connecting}>
                {connecting ? "Weiterleitung wird vorbereitet" : "Zur Bank weiter"}
              </Button>
              <Button variant="ghost" onClick={() => { setConsentGiven(false); setConnectStep("bank"); }} disabled={connecting}>Zurück</Button>
            </div>
          </div>
        </Card>
      ) : null}

      {loading ? (
        <Card flush><SkeletonRows rows={3} label="Bankverbindungen werden geladen." /></Card>
      ) : loadFailed ? null : snapshot.connections.length === 0 ? (
        connectStep === "closed" ? (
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
          const accounts = snapshot.accounts.filter((account) => account.bank_connection_id === connection.id);
          const busy = busyConnection === connection.id;
          /* An unfinished setup shows no consent date. */
          const consented = connection.status === "pending" || connection.status === "failed" ? null : formatDay(connection.consented_at);
          const expires = formatDay(connection.consent_expires_at);
          return (
            <Card
              key={connection.id}
              title={connection.institution_name || "Bankverbindung"}
              description={
                <>
                  <Status tone={status.tone}>{status.label}</Status>
                  {consented ? ` · Zugestimmt am ${consented}` : ""}
                  {expires && connection.status === "active" ? ` · gültig bis ${expires}` : ""}
                  {connection.status === "active" && connection.last_error_code ? " · Letzter Abruf fehlgeschlagen" : ""}
                </>
              }
              flush
              clip
              actions={
                <>
                  {connection.status === "active" ? (
                    <Button size="sm" onClick={() => syncConnection(connection.id)} disabled={busy}>
                      <RefreshCw aria-hidden="true" /> {busy ? "Aktualisiere" : "Synchronisieren"}
                    </Button>
                  ) : null}
                  <Button size="sm" variant="danger" onClick={() => setConfirmation({ kind: "revoke", connection })} disabled={busy}>
                    {removalLabel(connection.status)}
                  </Button>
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
                      subtitle={`${account.iban_masked || "IBAN verborgen"} · Stand: ${formatDateTime(account.last_synced_at || connection.last_succeeded_at)}`}
                      trailing={<span className="ui-amount">{formatMoney(account.balance_minor, account.currency)}</span>}
                    />
                  ))}
                </List>
              )}
            </Card>
          );
        })
      )}

      {!loading && !loadFailed ? (
        <Section title="Buchungsvorschläge" count={snapshot.suggestions.length ? `${snapshot.suggestions.length} offen` : undefined}>
          <Card flush clip>
            {snapshot.suggestions.length === 0 ? (
              <EmptyState size="sm" title="Keine offenen Vorschläge" />
            ) : (
              <List>
                {snapshot.suggestions.map((suggestion) => {
                  const account = accountById.get(suggestion.bank_account_id);
                  return (
                    <Row
                      key={suggestion.id}
                      className="ui-row-wrap"
                      leading={<DateMark date={localDay(suggestion.booked_at)} />}
                      title={suggestion.counterparty || suggestion.description}
                      subtitle={[suggestion.counterparty ? suggestion.description : null, snapshot.accounts.length > 1 ? account?.display_name : null].filter(Boolean).join(" · ") || undefined}
                      trailing={<span className="ui-amount">{formatMoney(suggestion.amount_minor, suggestion.currency)}</span>}
                      actions={
                        <>
                          <Button size="sm" onClick={() => openAccept(suggestion)}>Annehmen</Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmation({ kind: "dismiss", suggestion })}>Verwerfen</Button>
                        </>
                      }
                    />
                  );
                })}
              </List>
            )}
          </Card>
        </Section>
      ) : null}

      {confirmation ? (
        <Dialog
          label={confirmation.kind === "revoke" ? removalLabel(confirmation.connection.status) : "Vorschlag verwerfen"}
          size="sm"
          onClose={() => { if (!saving) setConfirmation(null); }}
        >
          <ModalHeader
            title={confirmation.kind === "revoke" ? `${removalLabel(confirmation.connection.status)}?` : "Vorschlag verwerfen?"}
            description={confirmation.kind === "revoke"
              ? "Der Abruf endet sofort. Die Verbindung, ihre Konten und alle Vorschläge werden gelöscht. Angenommene Buchungen bleiben im Kassenbuch."
              : "Aus diesem Umsatz wird keine Buchung. Er wird nicht erneut vorgeschlagen, solange diese Verbindung besteht."}
            closeDisabled={saving}
          />
          <ModalFooter>
            <ModalCancel disabled={saving} />
            <Button variant="danger" onClick={confirm} disabled={saving} aria-busy={saving}>
              {saving ? "Bitte warten …" : confirmation.kind === "revoke" ? removalLabel(confirmation.connection.status) : "Verwerfen"}
            </Button>
          </ModalFooter>
        </Dialog>
      ) : null}

      {accepting ? (
        <AcceptSuggestionDialog
          suggestion={accepting}
          snapshot={snapshot}
          onClose={() => setAccepting(null)}
          onAccepted={(warning) => {
            setAccepting(null);
            if (warning) setError(warning);
            else setNotice("Die Buchung wurde gespeichert.");
            void refresh().catch(() => {});
          }}
        />
      ) : null}
    </Page>
  );
}
