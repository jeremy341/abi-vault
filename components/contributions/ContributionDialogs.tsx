"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  Button,
  DateField,
  Facts,
  Field,
  FormError,
  List,
  ModalBody,
  ModalCancel,
  ModalFooter,
  ModalHeader,
  Row,
  SearchSelect,
  Select,
  Status,
} from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import {
  addContributionDue,
  archiveContributionPlan,
  createContributionPlan,
  listContributionMembers,
  reduceContributionDue,
  recordContributionPayment,
  voidContributionPayment,
  waiveContributionDue,
  type ContributionDue,
  type ContributionMember,
  type ContributionPayment,
  type ContributionPlan,
} from "@/features/contributions/actions/contributions";
import type { PersonBalance } from "@/features/contributions/overview";
import { parseContributionAmountMinor, berlinTodayIso } from "@/features/contributions/status";
import { BookingDialog } from "./BookingDialog";
import { contributionAmountText, contributionDate, contributionEuro, ContributionStatusBadge, paymentMethodLabel } from "./shared";

export type ContributionDialogRequest =
  | { kind: "new-plan" }
  | { kind: "add-due"; plan: ContributionPlan; assignedUserIds: string[] }
  | { kind: "record-payment"; due: ContributionDue }
  | { kind: "details"; due: ContributionDue; payments: ContributionPayment[] }
  | { kind: "person"; person: PersonBalance }
  | { kind: "booking"; payment: ContributionPayment }
  | { kind: "void-payment"; payment: ContributionPayment }
  | { kind: "waive-due"; due: ContributionDue }
  | { kind: "reduce-due"; due: ContributionDue }
  | { kind: "archive-plan"; plan: ContributionPlan };

type ActionOutcome = { ok: true } | { ok: false; error: string };

const ERROR_MESSAGES: Record<string, string> = {
  FORBIDDEN: "Du darfst Beiträge nicht verwalten.",
  INVALID_INPUT: "Bitte prüfe deine Eingaben.",
  INVALID_PLAN: "Titel, Betrag oder Fälligkeit sind ungültig.",
  PLAN_NOT_FOUND: "Dieser Beitragsplan ist nicht mehr verfügbar. Lade die Seite neu.",
  MEMBER_NOT_FOUND: "Dieses aktive Mitglied ist nicht mehr verfügbar. Lade die Mitgliederliste neu.",
  DUE_EXISTS: "Für diese Person ist bereits ein Beitrag in diesem Plan eingetragen.",
  DUE_NOT_FOUND: "Dieser Beitrag ist nicht mehr verfügbar. Lade die Seite neu.",
  DUE_WAIVED: "Dieser Beitrag wurde erlassen und kann nicht als Zahlung erfasst werden.",
  DUE_ALREADY_WAIVED: "Dieser Beitrag wurde bereits erlassen.",
  DUE_HAS_ACTIVE_PAYMENTS: "Mache zuerst die erfassten Zahlungen rückgängig, bevor du den Beitrag erlässt.",
  DUE_REQUIRES_REASON: "Für einen geänderten Beitrag brauchst du einen Grund.",
  DUE_AMOUNT_BELOW_PAID: "Der neue Beitrag darf nicht unter dem bereits bezahlten Betrag liegen.",
  INVALID_DUE_AMOUNT: "Der neue Beitrag muss kleiner als der bisherige Betrag sein.",
  INVALID_PAYMENT: "Bitte prüfe Betrag, Datum und Zahlungsart.",
  PAYMENT_NOT_FOUND: "Diese Zahlung ist nicht mehr verfügbar. Lade die Seite neu.",
  PAYMENT_ALREADY_VOIDED: "Diese Zahlung wurde schon rückgängig gemacht.",
  PAYMENT_EXCEEDS_OPEN: "Der Betrag ist höher als der noch offene Beitrag.",
  IDEMPOTENCY_CONFLICT: "Diese Zahlung wurde mit einem anderen Inhalt erneut gesendet. Ändere die Eingabe und versuche es erneut.",
  INVALID_REASON: "Bitte gib einen Grund an.",
  DATABASE_ERROR: "Die Änderung konnte nicht gespeichert werden. Bitte versuche es erneut.",
};

const methodOptions = [
  { value: "cash", label: "Bar" },
  { value: "transfer", label: "Überweisung" },
  { value: "other", label: "Sonstiges" },
] as const;

function errorText(error: string) {
  return ERROR_MESSAGES[error] ?? ERROR_MESSAGES.DATABASE_ERROR;
}

function newIdempotencyKey() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : "00000000-0000-4000-8000-000000000000";
}

export function ContributionDialogs({ request, onClose, onSaved, onRequest, onOpenDue, onRemind, onStatement }: {
  request: ContributionDialogRequest | null;
  onClose: () => void;
  onSaved: (createdPlanId?: string) => void;
  /** Replaces the open dialog with the next step. */
  onRequest: (request: ContributionDialogRequest) => void;
  onOpenDue: (due: ContributionDue) => void;
  onRemind: (dues: ContributionDue[]) => void;
  /** Opens the text with everything one person has paid and still owes. */
  onStatement: (clerkUserId: string) => void;
}) {
  if (!request) return null;
  switch (request.kind) {
    case "new-plan":
      return <NewPlanDialog onClose={onClose} onSaved={onSaved} />;
    case "add-due":
      return <AddDueDialog plan={request.plan} assignedUserIds={request.assignedUserIds} onClose={onClose} onSaved={onSaved} />;
    case "record-payment":
      return <RecordPaymentDialog due={request.due} onClose={onClose} onSaved={onSaved} />;
    case "details":
      return <DueDialog due={request.due} payments={request.payments} onClose={onClose} onRequest={onRequest} onRemind={onRemind} onStatement={onStatement} />;
    case "person":
      return <PersonDialog person={request.person} onClose={onClose} onOpenDue={onOpenDue} onRemind={onRemind} onStatement={onStatement} />;
    case "booking":
      return <BookingDialog payment={request.payment} onClose={onClose} onSaved={onSaved} />;
    case "void-payment":
      return <ReasonDialog
        label="Zahlung rückgängig machen"
        title="Zahlung rückgängig machen"
        description="Die Zahlung bleibt im Verlauf sichtbar, wird aber nicht mehr mitgezählt. Eine verknüpfte Buchung wird gelöst, die Buchung selbst bleibt unverändert. Schreibe kurz dazu, warum."
        confirmLabel="Zahlung rückgängig machen"
        onClose={onClose}
        onSaved={onSaved}
        onSubmit={(reason) => voidContributionPayment({ paymentId: request.payment.id, reason })}
      />;
    case "waive-due":
      return <ReasonDialog
        label="Beitrag erlassen"
        title="Beitrag erlassen"
        description={`${request.due.personName}: ${contributionEuro(request.due.dueAmountMinor)} werden auf 0,00 € gesetzt.`}
        confirmLabel="Beitrag erlassen"
        onClose={onClose}
        onSaved={onSaved}
        onSubmit={(reason) => waiveContributionDue({ dueId: request.due.dueId, reason })}
      />;
    case "reduce-due":
      return <ReduceDueDialog due={request.due} onClose={onClose} onSaved={onSaved} />;
    case "archive-plan":
      return <ArchivePlanDialog plan={request.plan} onClose={onClose} onSaved={onSaved} />;
  }
}

function NewPlanDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (createdPlanId?: string) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amountText, setAmountText] = useState("");
  const [dueOn, setDueOn] = useState(berlinTodayIso());
  const [includeAll, setIncludeAll] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const amountMinor = parseContributionAmountMinor(amountText);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || amountMinor === null || !dueOn) {
      setError("Gib einen Titel, einen gültigen Betrag und ein Fälligkeitsdatum ein.");
      return;
    }
    setSaving(true);
    setError("");
    const result = await createContributionPlan({
      title,
      description,
      amountMinor,
      dueOn,
      includeAll,
    }).catch(() => null);
    setSaving(false);
    if (!result?.ok) {
      setError(errorText(result?.error ?? "DATABASE_ERROR"));
      return;
    }
    onSaved(result.id);
  }

  return (
    <Dialog label="Neuen Beitragsplan anlegen" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Neuer Beitragsplan" description="Lege Betrag und Fälligkeit für die Klasse fest." closeDisabled={saving} />
      <form onSubmit={submit} noValidate>
        <ModalBody className="ui-form">
          <Field label="Titel">
            <input className="ui-input" maxLength={120} value={title} onChange={(event) => { setTitle(event.target.value); setError(""); }} autoComplete="off" />
          </Field>
          <Field label="Beschreibung" hint="Zum Beispiel: Zahlungsweg oder wofür der Beitrag verwendet wird.">
            <textarea className="ui-input" maxLength={4000} value={description} onChange={(event) => { setDescription(event.target.value); setError(""); }} />
          </Field>
          <div className="ui-field-grid">
            <Field label="Betrag pro Person">
              <span className="ui-input-wrap">
                <input className="ui-input" inputMode="decimal" placeholder="z. B. 25,00" value={amountText} aria-invalid={amountText.trim() && amountMinor === null ? true : undefined} onChange={(event) => { setAmountText(event.target.value); setError(""); }} />
                <span className="ui-input-suffix" aria-hidden="true">€</span>
              </span>
            </Field>
            <Field label="Fällig am">
              <DateField value={dueOn} onChange={(value) => { setDueOn(value); setError(""); }} />
            </Field>
          </div>
          <label className="ui-check contribution-include-all">
            <input type="checkbox" checked={includeAll} onChange={(event) => setIncludeAll(event.target.checked)} />
            <span>Für alle aktiven Klassenmitglieder anlegen</span>
          </label>
          <p className="ui-hint">Erfasst werden aktive Schülerinnen und Schüler sowie die aktive Aufsicht und Leitung.</p>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving}>{saving ? "Wird angelegt …" : "Beitragsplan anlegen"}</Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

function AddDueDialog({ plan, assignedUserIds, onClose, onSaved }: {
  plan: ContributionPlan;
  assignedUserIds: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [allMembers, setAllMembers] = useState<ContributionMember[]>([]);
  const [memberId, setMemberId] = useState("");
  const [amountText, setAmountText] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);

  useEffect(() => {
    let active = true;
    void listContributionMembers()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setLoadError(errorText(result.error));
          return;
        }
        const available = result.members.filter((member) => !assignedUserIds.includes(member.clerkUserId));
        setAllMembers(available);
        setMemberId((current) => current || available[0]?.clerkUserId || "");
        setLoadError("");
      })
      .catch(() => { if (active) setLoadError(errorText("DATABASE_ERROR")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [assignedUserIds, round]);

  const amountMinor = amountText.trim() ? parseContributionAmountMinor(amountText, { allowZero: true }) : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!memberId) { setError("Wähle ein Mitglied aus."); return; }
    if (amountText.trim() && amountMinor === null) { setError("Bitte gib einen gültigen Betrag ein."); return; }
    if (amountText.trim() && !reason.trim()) { setError("Für einen angepassten Betrag brauchst du einen Grund."); return; }
    setSaving(true);
    setError("");
    const result = await addContributionDue({
      planId: plan.id,
      clerkUserId: memberId,
      ...(amountText.trim() ? { amountMinor: amountMinor ?? undefined, waivedReason: reason } : {}),
    }).catch(() => null);
    setSaving(false);
    if (!result?.ok) { setError(errorText(result?.error ?? "DATABASE_ERROR")); return; }
    onSaved();
  }

  return (
    <Dialog label="Mitglied zum Beitragsplan hinzufügen" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Person hinzufügen" description={plan.title} closeDisabled={saving} />
      <form onSubmit={submit} noValidate>
        <ModalBody className="ui-form">
          {loading ? <p className="ui-muted" role="status">Aktive Mitglieder werden geladen …</p> : null}
          {loadError ? <Alert tone="danger" action={<Button size="sm" onClick={() => { setLoadError(""); setLoading(true); setRound((value) => value + 1); }}>Erneut laden</Button>}>{loadError}</Alert> : null}
          {!loading && !loadError && allMembers.length === 0 ? <p className="ui-muted">Alle aktiven Mitglieder sind diesem Plan bereits zugeordnet.</p> : null}
          {!loading && !loadError && allMembers.length > 0 ? (
            <>
              <Field label="Mitglied">
                <SearchSelect
                  value={memberId}
                  onChange={setMemberId}
                  options={allMembers.map((member) => ({ value: member.clerkUserId, label: member.displayName }))}
                  placeholder="Mitglied suchen …"
                  aria-label="Mitglied suchen"
                />
              </Field>
              <Field label="Individueller Betrag" hint={`Leer lassen für ${contributionEuro(plan.amountMinor)}. Ein angepasster Betrag braucht einen Grund.`}>
                <span className="ui-input-wrap">
                  <input className="ui-input" inputMode="decimal" placeholder="Wie im Beitragsplan" value={amountText} onChange={(event) => { setAmountText(event.target.value); setError(""); }} />
                  <span className="ui-input-suffix" aria-hidden="true">€</span>
                </span>
              </Field>
              {amountText.trim() ? (
                <Field label="Grund für den angepassten Betrag">
                  <textarea className="ui-input" maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setError(""); }} />
                </Field>
              ) : null}
            </>
          ) : null}
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving || loading || Boolean(loadError) || allMembers.length === 0}>
            {saving ? "Wird hinzugefügt …" : "Person hinzufügen"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

function RecordPaymentDialog({ due, onClose, onSaved }: { due: ContributionDue; onClose: () => void; onSaved: () => void }) {
  const [amountText, setAmountText] = useState(contributionAmountText(due.openAmountMinor));
  const [paidOn, setPaidOn] = useState(berlinTodayIso());
  const [method, setMethod] = useState<"cash" | "transfer" | "other">("cash");
  const [note, setNote] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const amountMinor = parseContributionAmountMinor(amountText);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (amountMinor === null || !paidOn) { setError("Gib einen gültigen Betrag und ein Zahlungsdatum ein."); return; }
    if (amountMinor > due.openAmountMinor) { setError("Der Betrag darf nicht höher als der offene Beitrag sein."); return; }
    setSaving(true);
    setError("");
    const result = await recordContributionPayment({
      dueId: due.dueId,
      amountMinor,
      paidOn,
      method,
      note,
      idempotencyKey,
    }).catch(() => null);
    setSaving(false);
    if (!result?.ok) { setError(errorText(result?.error ?? "DATABASE_ERROR")); return; }
    onSaved();
  }

  return (
    <Dialog label="Zahlung erfassen" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Zahlung erfassen" description={due.personName} closeDisabled={saving} />
      <form onSubmit={submit} noValidate>
        <ModalBody className="ui-form">
          <Alert tone="warning">Hier wird nur festgehalten, dass die Person bezahlt hat. Die Buchung in Finanzen erfolgt separat durch das Finanzteam.</Alert>
          <p className="ui-muted">Noch offen: {contributionEuro(due.openAmountMinor)}</p>
          <Field label="Betrag">
            <span className="ui-input-wrap">
              <input className="ui-input" inputMode="decimal" placeholder="0,00" value={amountText} onChange={(event) => { setAmountText(event.target.value); setIdempotencyKey(newIdempotencyKey()); setError(""); }} />
              <span className="ui-input-suffix" aria-hidden="true">€</span>
            </span>
          </Field>
          <div className="ui-field-grid">
            <Field label="Bezahlt am">
              <DateField value={paidOn} onChange={(value) => { setPaidOn(value); setIdempotencyKey(newIdempotencyKey()); setError(""); }} />
            </Field>
            <Field label="Zahlungsart">
              <Select aria-label="Zahlungsart" value={method} onChange={(value) => { setMethod(value); setIdempotencyKey(newIdempotencyKey()); setError(""); }} options={methodOptions} />
            </Field>
          </div>
          <Field label="Notiz" hint="Optional">
            <textarea className="ui-input" maxLength={500} value={note} onChange={(event) => { setNote(event.target.value); setIdempotencyKey(newIdempotencyKey()); setError(""); }} />
          </Field>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving || amountMinor === null || amountMinor > due.openAmountMinor}>
            {saving ? "Wird erfasst …" : "Zahlung speichern"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

function ReasonDialog({ label, title, description, confirmLabel, onClose, onSaved, onSubmit }: {
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  onClose: () => void;
  onSaved: () => void;
  onSubmit: (reason: string) => Promise<ActionOutcome>;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) { setError("Bitte gib einen Grund an."); return; }
    setSaving(true);
    setError("");
    const result = await onSubmit(reason).catch(() => null);
    setSaving(false);
    if (!result?.ok) { setError(errorText(result?.error ?? "DATABASE_ERROR")); return; }
    onSaved();
  }

  return (
    <Dialog label={label} size="sm" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title={title} description={description} closeDisabled={saving} />
      <form onSubmit={submit} noValidate>
        <ModalBody className="ui-form">
          <Field label="Grund">
            <textarea className="ui-input" maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setError(""); }} />
          </Field>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="danger" disabled={saving || !reason.trim()}>{saving ? "Wird gespeichert …" : confirmLabel}</Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

function ReduceDueDialog({ due, onClose, onSaved }: { due: ContributionDue; onClose: () => void; onSaved: () => void }) {
  const [amountText, setAmountText] = useState(contributionAmountText(due.dueAmountMinor));
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const amountMinor = parseContributionAmountMinor(amountText, { allowZero: true });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (amountMinor === null || amountMinor >= due.dueAmountMinor) { setError("Der neue Betrag muss kleiner als der bisherige Betrag sein."); return; }
    if (amountMinor < due.paidAmountMinor) { setError("Der neue Betrag darf nicht unter der bereits bezahlten Summe liegen."); return; }
    if (!reason.trim()) { setError("Bitte gib einen Grund für die Anpassung an."); return; }
    setSaving(true);
    setError("");
    const result = await reduceContributionDue({ dueId: due.dueId, amountMinor, reason }).catch(() => null);
    setSaving(false);
    if (!result?.ok) { setError(errorText(result?.error ?? "DATABASE_ERROR")); return; }
    onSaved();
  }

  return (
    <Dialog label="Beitrag anpassen" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Beitrag anpassen" description={due.personName} closeDisabled={saving} />
      <form onSubmit={submit} noValidate>
        <ModalBody className="ui-form">
          <p className="ui-muted">Bisher: {contributionEuro(due.dueAmountMinor)} · Bereits bezahlt: {contributionEuro(due.paidAmountMinor)}</p>
          <Field label="Neuer Beitrag" hint="Ein Betrag von 0,00 € erlässt den Beitrag vollständig.">
            <span className="ui-input-wrap">
              <input className="ui-input" inputMode="decimal" value={amountText} onChange={(event) => { setAmountText(event.target.value); setError(""); }} />
              <span className="ui-input-suffix" aria-hidden="true">€</span>
            </span>
          </Field>
          <Field label="Grund">
            <textarea className="ui-input" maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setError(""); }} />
          </Field>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving}>{saving ? "Wird gespeichert …" : "Beitrag anpassen"}</Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}

function ArchivePlanDialog({ plan, onClose, onSaved }: { plan: ContributionPlan; onClose: () => void; onSaved: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function archive() {
    if (saving) return;
    setSaving(true);
    setError("");
    const result = await archiveContributionPlan({ planId: plan.id }).catch(() => null);
    setSaving(false);
    if (!result?.ok) { setError(errorText(result?.error ?? "DATABASE_ERROR")); return; }
    onSaved();
  }

  return (
    <Dialog label="Beitragsplan archivieren" size="sm" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title="Beitragsplan archivieren" description={plan.title} closeDisabled={saving} />
      <ModalBody>
        <p>Der Plan und seine Einträge werden ausgeblendet. Die erfasste Zahlungshistorie bleibt erhalten.</p>
        <FormError message={error} />
      </ModalBody>
      <ModalFooter>
        <ModalCancel disabled={saving} />
        <Button variant="danger" onClick={() => { void archive(); }} disabled={saving}>{saving ? "Wird archiviert …" : "Plan archivieren"}</Button>
      </ModalFooter>
    </Dialog>
  );
}

/** Everything about one person's due: the figures, the payments and what can be done next. */
function DueDialog({ due, payments, onClose, onRequest, onRemind, onStatement }: {
  due: ContributionDue;
  payments: ContributionPayment[];
  onClose: () => void;
  onRequest: (request: ContributionDialogRequest) => void;
  onRemind: (dues: ContributionDue[]) => void;
  onStatement: (clerkUserId: string) => void;
}) {
  const open = due.openAmountMinor > 0;
  const canChange = due.status !== "bezahlt" && due.status !== "erlassen" && due.dueAmountMinor > 0;
  const canWaive = canChange && due.paidAmountMinor === 0;
  return (
    <Dialog label={`Beitrag von ${due.personName}`} onClose={onClose}>
      <ModalHeader title={due.personName} description={due.planTitle} />
      <ModalBody className="ui-form">
        <Facts
          items={[
            { label: "Stand", value: <ContributionStatusBadge status={due.status} /> },
            { label: "Beitrag", value: contributionEuro(due.dueAmountMinor) },
            { label: "Bezahlt", value: contributionEuro(due.paidAmountMinor) },
            { label: "Offen", value: contributionEuro(due.openAmountMinor) },
            { label: "Fällig am", value: contributionDate(due.dueOn) },
            ...(due.waivedReason ? [{ label: "Grund der Anpassung", value: due.waivedReason }] : []),
          ]}
        />
        <section className="contribution-history" aria-label="Zahlungen">
          <h3>Zahlungen</h3>
          {payments.length === 0 ? (
            <p className="ui-muted">Noch keine Zahlung erfasst.</p>
          ) : (
            <ul className="contribution-history-list">
              {payments.map((payment) => (
                <li key={payment.id} data-voided={Boolean(payment.voidedAt) || undefined}>
                  <div className="contribution-history-copy">
                    <b>{contributionEuro(payment.amountMinor)}</b>
                    <span>{contributionDate(payment.paidOn)} · {paymentMethodLabel(payment.method)}</span>
                    {!payment.voidedAt ? <span>{payment.booking ? `Zugeordnet: ${payment.booking.title}` : "Noch keiner Buchung zugeordnet"}</span> : null}
                    {payment.note ? <span>{payment.note}</span> : null}
                    {payment.voidedAt ? <span>Rückgängig gemacht: {payment.voidReason}</span> : null}
                  </div>
                  {payment.voidedAt ? (
                    <Status>Rückgängig</Status>
                  ) : (
                    <div className="contribution-row-actions">
                      <Button size="sm" onClick={() => onRequest({ kind: "booking", payment })}>{payment.booking ? "Zuordnung prüfen" : "Buchung zuordnen"}</Button>
                      <Button size="sm" variant="danger" onClick={() => onRequest({ kind: "void-payment", payment })}>Rückgängig machen</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        {canChange ? (
          <div className="contribution-detail-actions">
            <Button size="sm" onClick={() => onRequest({ kind: "reduce-due", due })}>Beitrag anpassen</Button>
            {canWaive ? <Button size="sm" onClick={() => onRequest({ kind: "waive-due", due })}>Beitrag erlassen</Button> : null}
          </div>
        ) : null}
      </ModalBody>
      <ModalFooter>
        <ModalCancel>Schließen</ModalCancel>
        <Button variant="ghost" onClick={() => onStatement(due.clerkUserId)}>Übersicht teilen</Button>
        {open ? (
          <>
            <Button onClick={() => onRemind([due])}>Erinnerung</Button>
            <Button variant="primary" onClick={() => onRequest({ kind: "record-payment", due })}>Zahlung erfassen</Button>
          </>
        ) : null}
      </ModalFooter>
    </Dialog>
  );
}

/** All open dues of one person across the plans. */
function PersonDialog({ person, onClose, onOpenDue, onRemind, onStatement }: {
  person: PersonBalance;
  onClose: () => void;
  onOpenDue: (due: ContributionDue) => void;
  onRemind: (dues: ContributionDue[]) => void;
  onStatement: (clerkUserId: string) => void;
}) {
  return (
    <Dialog label={`Offene Beiträge von ${person.personName}`} onClose={onClose}>
      <ModalHeader title={person.personName} description={`${contributionEuro(person.openMinor)} offen`} />
      <ModalBody>
        <List className="contribution-person-dues">
          {person.dues.map((due) => (
            <Row
              key={due.dueId}
              title={due.planTitle}
              subtitle={<span className="contribution-due-line"><b>{contributionEuro(due.openAmountMinor)} offen</b><ContributionStatusBadge status={due.status} /><span>fällig {contributionDate(due.dueOn)}</span></span>}
              onClick={() => onOpenDue(due)}
            />
          ))}
        </List>
      </ModalBody>
      <ModalFooter>
        <ModalCancel>Schließen</ModalCancel>
        <Button variant="ghost" onClick={() => onStatement(person.clerkUserId)}>Übersicht teilen</Button>
        <Button variant="primary" onClick={() => onRemind(person.dues)}>Erinnerung</Button>
      </ModalFooter>
    </Dialog>
  );
}
