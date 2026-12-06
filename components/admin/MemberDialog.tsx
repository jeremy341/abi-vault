"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Facts, Field, FormError, List, ModalBody, ModalCancel, ModalFooter, ModalHeader, Row, Select, Tabs } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { liftRestriction, restrictMember, type AdminMember } from "@/features/admin/actions/admin";
import { LOCK_DURATIONS, type LockDuration } from "@/features/admin/schemas/restrictions";
import { ROLE_NAMES, restrictionLabel, shortDay } from "./format";

const ERRORS: Record<string, string> = {
  FORBIDDEN: "Nur Admins dürfen das.",
  SELF_RESTRICTION_NOT_ALLOWED: "Dich selbst kannst du nicht sperren.",
  LAST_ADMIN_REQUIRED: "Es muss immer mindestens ein Admin ohne Sperre übrig bleiben.",
  MEMBERSHIP_NOT_FOUND: "Diese Person ist nicht mehr Mitglied.",
  RESTRICTION_NOT_FOUND: "Die Sperre wurde schon aufgehoben.",
  INVALID_RESTRICTION: "Das hat nicht geklappt. Prüfe den Grund und versuche es noch einmal.",
};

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
      setError("Schreib bitte kurz einen Grund auf. Er steht später im Änderungsverlauf.");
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
      kind === "banned" ? `${member.name} ist jetzt für immer gesperrt.` : `${member.name} wurde gesperrt.`,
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
            { label: "Buchungen eingetragen", value: member.bookings.toLocaleString("de-DE") },
            { label: "Belege hochgeladen", value: member.receipts.toLocaleString("de-DE") },
            { label: "Kassenstürze", value: member.cashCounts.toLocaleString("de-DE") },
            { label: "Zuletzt etwas eingetragen", value: member.lastActivity ? shortDay(member.lastActivity) : "Noch nie" },
          ]} />

          {current ? (
            <section className="ui-admin-measure" aria-label="Aktuelle Sperre">
              <Alert tone={current.kind === "banned" ? "danger" : "warning"}>
                <b>{restrictionLabel(current)}.</b> {current.reason} (von {current.createdBy} am {shortDay(current.createdAt)})
              </Alert>
              <Field label="Warum wird die Sperre aufgehoben?" hint="Danach hat die Person sofort wieder Zugang wie vorher.">
                <input className="ui-input" maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setError(""); }} placeholder="z. B. Mit der Person geklärt" />
              </Field>
            </section>
          ) : member.isSelf ? (
            <p className="ui-muted">Dich selbst kannst du nicht sperren.</p>
          ) : (
            <section className="ui-admin-measure" aria-label="Zugang sperren">
              <h3>Zugang sperren</h3>
              <Tabs label="Wie lange?" value={kind} onChange={(value) => { setKind(value); setConfirming(false); }} items={[{ value: "locked", label: "Für eine Zeit" }, { value: "banned", label: "Für immer" }]} />
              <Alert tone={kind === "banned" ? "danger" : "warning"}>
                {kind === "locked"
                  ? `Das passiert, wenn du auf „Sperren“ tippst: ${member.name} kann sofort nichts mehr ansehen und nichts ändern, bis die gewählte Dauer vorbei ist. Du kannst die Sperre jederzeit vorher aufheben.`
                  : `Das passiert, wenn du auf „Für immer sperren“ tippst: ${member.name} kommt nicht mehr rein, bis ein Admin die Sperre aufhebt. Auch ein alter Einladungslink hilft dann nicht. Mit einem neuen Konto könnte die Person sich aber wieder anmelden, widerrufe darum auch offene Einladungslinks.`}
              </Alert>
              {kind === "locked" ? (
                <Field label="Dauer">
                  <Select aria-label="Dauer" value={duration} onChange={setDuration} options={LOCK_DURATIONS.map(({ value, label }) => ({ value, label }))} />
                </Field>
              ) : null}
              <Field label="Grund" hint="Die gesperrte Person sieht diesen Grund. Er steht auch im Änderungsverlauf.">
                <textarea className="ui-input" rows={3} maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setError(""); setConfirming(false); }} />
              </Field>
            </section>
          )}

          {past.length ? (
            <section className="ui-admin-measure" aria-label="Frühere Sperren">
              <h3>Früher gesperrt</h3>
              <List>
                {past.map((item) => (
                  <Row
                    key={item.id}
                    title={`${item.kind === "banned" ? "Dauerhafte Sperre" : "Sperre"} vom ${shortDay(item.createdAt)}`}
                    subtitle={`${item.reason} · ${item.liftedAt ? `aufgehoben von ${item.liftedBy ?? "Unbekannt"}${item.liftReason ? `: ${item.liftReason}` : ""}` : "von selbst abgelaufen"}`}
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
            <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>{saving ? "Bitte warten …" : "Sperre aufheben"}</Button>
          ) : member.isSelf ? null : (
            <Button type="submit" variant="danger" disabled={saving} aria-busy={saving}>
              {saving ? "Bitte warten …" : kind === "locked" ? "Sperren" : confirming ? "Ja, für immer sperren" : "Für immer sperren"}
            </Button>
          )}
        </ModalFooter>
      </form>
    </Dialog>
  );
}
