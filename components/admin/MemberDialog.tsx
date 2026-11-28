"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Facts, Field, FormError, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Row, Select, Tabs } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { liftRestriction, restrictMember, type AdminMember, type AdminRestriction } from "@/features/admin/actions/admin";
import { LOCK_DURATIONS, type LockDuration } from "@/features/admin/schemas/restrictions";
import { ROLE_NAMES, shortDay } from "./AdminDashboard";

const ERRORS: Record<string, string> = {
  FORBIDDEN: "Nur Administratoren dürfen das.",
  SELF_RESTRICTION_NOT_ALLOWED: "Dich selbst kannst du nicht sperren.",
  LAST_ADMIN_REQUIRED: "Mindestens ein Administrator muss handlungsfähig bleiben.",
  MEMBERSHIP_NOT_FOUND: "Diese Person ist nicht mehr Mitglied.",
  RESTRICTION_NOT_FOUND: "Die Einschränkung wurde bereits aufgehoben.",
  INVALID_RESTRICTION: "Bitte prüfe deine Eingaben.",
};

export function restrictionLabel(restriction: Pick<AdminRestriction, "kind" | "until">) {
  if (restriction.kind === "banned") return "Gebannt";
  return restriction.until ? `Gesperrt bis ${shortDay(restriction.until)}` : "Gesperrt";
}

/** One member: what they recorded, past measures, and locking, banning or unlocking them. */
export function MemberDialog({ member, onClose, onDone }: { member: AdminMember; onClose: () => void; onDone: (message: string) => void }) {
  const current = member.restrictions.find((item) => item.active) ?? null;
  const past = member.restrictions.filter((item) => !item.active);
  const [kind, setKind] = useState<"locked" | "banned">("locked");
  const [duration, setDuration] = useState<LockDuration>("week");
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<{ ok: boolean; error?: string }>, message: string) {
    setSaving(true);
    setError("");
    try {
      const result = await action();
      if (!result.ok) throw new Error(result.error);
      onDone(message);
    } catch (caught) {
      setError(ERRORS[caught instanceof Error ? caught.message : ""] ?? "Das hat nicht geklappt. Bitte versuche es erneut.");
      setSaving(false);
      setConfirming(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!reason.trim()) {
      setError("Bitte gib einen Grund an.");
      return;
    }
    if (current) {
      void run(() => liftRestriction({ clerkUserId: member.id, reason: reason.trim() }), `${member.name} hat wieder Zugang.`);
      return;
    }
    /* A ban asks twice. */
    if (kind === "banned" && !confirming) {
      setConfirming(true);
      return;
    }
    void run(
      () => restrictMember(kind === "locked"
        ? { kind, clerkUserId: member.id, reason: reason.trim(), duration }
        : { kind, clerkUserId: member.id, reason: reason.trim() }),
      kind === "banned" ? `${member.name} wurde gebannt.` : `${member.name} wurde gesperrt.`,
    );
  }

  return (
    <Dialog label={member.name} size="lg" dialogClassName="ui-member-dialog" onClose={() => { if (!saving) onClose(); }}>
      <ModalHeader title={member.name} description={member.email || undefined} closeDisabled={saving} />
      <form onSubmit={submit} noValidate>
        <ModalBody className="ui-form">
          <Facts items={[
            { label: "Rolle", value: ROLE_NAMES[member.role] },
            { label: "Dabei seit", value: shortDay(member.since) },
            { label: "Buchungen erfasst", value: member.bookings },
            { label: "Belege hochgeladen", value: member.receipts },
            { label: "Kassenstürze", value: member.cashCounts },
            { label: "Zuletzt etwas erfasst", value: member.lastActivity ? shortDay(member.lastActivity) : "Noch nie" },
          ]} />

          {current ? (
            <section className="ui-admin-measure" aria-label="Aktuelle Einschränkung">
              <Alert tone={current.kind === "banned" ? "danger" : "warning"}>
                <b>{restrictionLabel(current)}.</b> {current.reason} (von {current.createdBy} am {shortDay(current.createdAt)})
              </Alert>
              <Field label="Grund fürs Aufheben">
                <input className="ui-input" maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setError(""); }} placeholder="z. B. Mit der Person geklärt" />
              </Field>
            </section>
          ) : member.isSelf ? (
            <p className="ui-muted">Dich selbst kannst du nicht sperren oder bannen.</p>
          ) : (
            <section className="ui-admin-measure" aria-label="Zugang einschränken">
              <h3>Zugang einschränken</h3>
              <Tabs label="Maßnahme" value={kind} onChange={(value) => { setKind(value); setConfirming(false); }} items={[{ value: "locked", label: "Sperren" }, { value: "banned", label: "Bannen" }]} />
              <p className="ui-muted">
                {kind === "locked"
                  ? "Eine Sperre ist vorübergehend. Solange sie gilt, kann die Person nichts sehen und nichts ändern."
                  : "Ein Bann gilt, bis ein Admin ihn aufhebt, auch wenn die Person über einen Einladungslink zurückkommt. Wer sich mit einem neuen Konto anmeldet, ist nicht erfasst. Widerrufe deshalb auch offene Einladungslinks."}
              </p>
              {kind === "locked" ? (
                <Field label="Dauer">
                  <Select aria-label="Dauer" value={duration} onChange={setDuration} options={LOCK_DURATIONS.map(({ value, label }) => ({ value, label }))} />
                </Field>
              ) : null}
              <Field label="Grund" hint="Die Person sieht diesen Grund. Er steht auch im Protokoll.">
                <textarea className="ui-input" rows={3} maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setError(""); setConfirming(false); }} />
              </Field>
            </section>
          )}

          {past.length ? (
            <section className="ui-admin-measure" aria-label="Frühere Maßnahmen">
              <h3>Früher</h3>
              <List>
                {past.map((item) => (
                  <Row
                    key={item.id}
                    title={`${item.kind === "banned" ? "Bann" : "Sperre"} vom ${shortDay(item.createdAt)}`}
                    subtitle={`${item.reason} · ${item.liftedAt ? `aufgehoben von ${item.liftedBy ?? "Unbekannt"}${item.liftReason ? `: ${item.liftReason}` : ""}` : "abgelaufen"}`}
                  />
                ))}
              </List>
            </section>
          ) : null}

          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          <ModalCancel disabled={saving}>Schließen</ModalCancel>
          {current ? (
            <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>{saving ? "Bitte warten …" : "Wieder freischalten"}</Button>
          ) : member.isSelf ? null : (
            <Button type="submit" variant="danger" disabled={saving} aria-busy={saving}>
              {saving ? "Bitte warten …" : kind === "locked" ? "Sperren" : confirming ? "Wirklich bannen?" : "Bannen"}
            </Button>
          )}
        </ModalFooter>
      </form>
    </Dialog>
  );
}
