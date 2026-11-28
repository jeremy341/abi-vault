"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, DateField, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader, Select } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { Dialog } from "@/components/ui/dialog";
import { archiveCompany, getSponsoringTeam, saveCompany, type SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { listSponsorPackages, type SponsorPackage } from "@/features/sponsoring/actions/packages";
import { SPONSOR_STATUSES, SPONSOR_STATUS_LABELS, type SponsorStatus } from "@/features/sponsoring/schemas/sponsoring";
import { euroOrDash, minorFromText, textFromMinor } from "./shared";

const ERRORS: Record<string, string> = {
  INVALID_COMPANY: "Bitte prüfe die Angaben. Eine Zusage braucht einen Betrag.",
  FORBIDDEN: "Dafür fehlt dir die Berechtigung.",
};

/** A company to create (company is null) or to change. */
export function CompanyDialog({ company, onClose, onChanged }: { company: SponsorCompany | null; onClose: () => void; onChanged: () => void }) {
  const { can } = useAccess();
  const [name, setName] = useState(company?.name ?? "");
  const [branch, setBranch] = useState(company?.branch ?? "");
  const [contactName, setContactName] = useState(company?.contactName ?? "");
  const [contactEmail, setContactEmail] = useState(company?.contactEmail ?? "");
  const [contactPhone, setContactPhone] = useState(company?.contactPhone ?? "");
  const [website, setWebsite] = useState(company?.website ?? "");
  const [status, setStatus] = useState<SponsorStatus>(company?.status ?? "idea");
  const [ownerId, setOwnerId] = useState(company?.ownerId ?? "");
  const [packageId, setPackageId] = useState(company?.packageId ?? "");
  const [asked, setAsked] = useState(textFromMinor(company?.askedMinor ?? null));
  const [pledged, setPledged] = useState(textFromMinor(company?.pledgedMinor ?? null));
  const [nextStep, setNextStep] = useState(company?.nextStep ?? "");
  const [nextStepOn, setNextStepOn] = useState(company?.nextStepOn ?? "");
  const [notes, setNotes] = useState(company?.notes ?? "");
  const [owners, setOwners] = useState<{ value: string; label: string }[]>([]);
  const [packages, setPackages] = useState<SponsorPackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [packagesLoadFailed, setPackagesLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getSponsoringTeam().then((result) => {
      if (active && result.ok) setOwners(result.team.map((member) => ({ value: member.id, label: member.name })));
    }).catch(() => {});
    listSponsorPackages().then((result) => {
      if (!active) return;
      if (result.ok) setPackages(result.packages);
      else setPackagesLoadFailed(true);
    }).catch(() => {
      if (active) setPackagesLoadFailed(true);
    }).finally(() => {
      if (active) setPackagesLoading(false);
    });
    return () => { active = false; };
  }, []);

  const packageOptions = [
    { value: "", label: "Kein Paket" },
    ...packages
      .filter((item) => item.archivedAt === null || item.id === company?.packageId)
      .map((item) => ({
        value: item.id,
        label: `${item.name} · ${euroOrDash(item.amountMinor)}${item.archivedAt ? " (archiviert)" : ""}`,
      })),
  ];
  if (company?.packageId && !packageOptions.some((item) => item.value === company.packageId)) {
    packageOptions.push({ value: company.packageId, label: `${company.packageName ?? "Paket"} (archiviert)` });
  }

  function choosePackage(nextPackageId: string) {
    setPackageId(nextPackageId);
    const selected = packages.find((item) => item.id === nextPackageId);
    if (selected && !asked.trim()) setAsked(textFromMinor(selected.amountMinor));
    setError("");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (packagesLoading) { setError("Warte, bis die Pakete geladen sind."); return; }
    const askedMinor = minorFromText(asked);
    const pledgedMinor = minorFromText(pledged);
    if (!name.trim()) { setError("Gib den Namen der Firma ein."); return; }
    if (askedMinor === undefined || pledgedMinor === undefined) { setError("Beträge schreibst du so: 250 oder 250,50."); return; }
    if ((status === "pledged" || status === "paid") && pledgedMinor === null) { setError("Für „Zugesagt“ und „Bezahlt“ trage den zugesagten Betrag ein."); return; }
    setSaving(true);
    setError("");
    const result = await saveCompany({
      id: company?.id, name, branch, contactName, contactEmail, contactPhone, website, status,
      ownerId: ownerId || null, askedMinor, pledgedMinor, nextStep, nextStepOn, notes,
      ...(packagesLoadFailed ? {} : { packageId: packageId || null }),
    }).catch(() => null);
    setSaving(false);
    if (!result?.ok) { setError(ERRORS[result?.error ?? ""] ?? "Die Firma konnte nicht gespeichert werden."); return; }
    onChanged();
    onClose();
  }

  async function archive() {
    if (!company) return;
    if (!confirmArchive) { setConfirmArchive(true); return; }
    setSaving(true);
    const result = await archiveCompany(company.id).catch(() => null);
    setSaving(false);
    if (!result?.ok) { setError(ERRORS[result?.error ?? ""] ?? "Die Firma konnte nicht archiviert werden."); return; }
    onChanged();
    onClose();
  }

  return (
    <Dialog dialogClassName="sponsor-dialog" label={company ? "Firma bearbeiten" : "Firma hinzufügen"} size="lg" onClose={onClose}>
      <ModalHeader title={company ? "Firma bearbeiten" : "Neue Firma"} closeDisabled={saving} />
      <form onSubmit={save} noValidate>
        <ModalBody className="ui-form">
          <Field label="Firma">
            <input className="ui-input" maxLength={160} placeholder="z. B. Bäckerei Müller" value={name} onChange={(event) => { setName(event.target.value); setError(""); }} />
          </Field>
          <div className="ui-field-grid">
            <Field label="Branche"><input className="ui-input" maxLength={80} placeholder="z. B. Gastronomie" value={branch} onChange={(event) => setBranch(event.target.value)} /></Field>
            <Field label="Webseite"><input className="ui-input" maxLength={300} placeholder="www.beispiel.de" value={website} onChange={(event) => setWebsite(event.target.value)} /></Field>
          </div>
          {company ? (
            <p className="ui-muted">Kontaktpersonen verwaltest du in der Firmenansicht.</p>
          ) : (
            <>
          <div className="ui-field-grid">
            <Field label="Ansprechperson"><input className="ui-input" maxLength={120} value={contactName} onChange={(event) => setContactName(event.target.value)} /></Field>
            <Field label="Telefon"><input className="ui-input" inputMode="tel" maxLength={60} value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} /></Field>
          </div>
          <Field label="E-Mail"><input className="ui-input" type="email" maxLength={200} value={contactEmail} onChange={(event) => { setContactEmail(event.target.value); setError(""); }} /></Field>
            </>
          )}

          <div className="ui-field-grid">
            <Field label="Stand">
              <Select value={status} onChange={(value) => { setStatus(value); setError(""); }} options={SPONSOR_STATUSES.map((value) => ({ value, label: SPONSOR_STATUS_LABELS[value].label }))} />
            </Field>
            <Field label="Zuständig">
              <Select value={ownerId} onChange={setOwnerId} placeholder="Niemand" options={[{ value: "", label: "Niemand" }, ...owners]} />
            </Field>
          </div>
          <Field
            label="Paket"
            hint={packagesLoadFailed ? "Pakete konnten nicht geladen werden. Eine bestehende Auswahl bleibt erhalten." : undefined}
          >
            <Select
              value={packageId}
              onChange={choosePackage}
              options={packageOptions}
              placeholder={packagesLoading ? "Pakete werden geladen …" : "Kein Paket"}
              disabled={packagesLoading || packagesLoadFailed}
            />
          </Field>
          <div className="ui-field-grid">
            <Field label="Angefragt" hint="Ein Paket ergänzt den Betrag nur, wenn dieses Feld leer ist.">
              <span className="ui-input-wrap">
                <input className="ui-input" inputMode="decimal" placeholder="0,00" value={asked} onChange={(event) => { setAsked(event.target.value); setError(""); }} />
                <span className="ui-input-suffix" aria-hidden="true">€</span>
              </span>
            </Field>
            <Field label="Zugesagt" hint="Eine Zusage ist ein Versprechen. Sie wird erst bei Finanzen gebucht, wenn das Geld da ist.">
              <span className="ui-input-wrap">
                <input className="ui-input" inputMode="decimal" placeholder="0,00" value={pledged} onChange={(event) => { setPledged(event.target.value); setError(""); }} />
                <span className="ui-input-suffix" aria-hidden="true">€</span>
              </span>
            </Field>
          </div>
          <div className="ui-field-grid">
            <Field label="Nächster Schritt"><input className="ui-input" maxLength={300} placeholder="z. B. Nachfassen per Telefon" value={nextStep} onChange={(event) => setNextStep(event.target.value)} /></Field>
            <Field label="Fällig am"><DateField value={nextStepOn} onChange={setNextStepOn} /></Field>
          </div>
          <Field label="Notizen"><textarea className="ui-input" rows={3} maxLength={4000} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
          <FormError message={error} />
        </ModalBody>
        <ModalFooter>
          {company && can("sponsoring:archive") ? (
            <Button variant="danger" data-push="start" onClick={archive} onBlur={() => setConfirmArchive(false)} disabled={saving}>
              {confirmArchive ? "Wirklich archivieren?" : "Firma archivieren"}
            </Button>
          ) : null}
          <ModalCancel disabled={saving} />
          <Button type="submit" variant="primary" disabled={saving} aria-busy={saving}>
            {saving ? "Wird gespeichert …" : company ? "Änderungen speichern" : "Firma anlegen"}
          </Button>
        </ModalFooter>
      </form>
    </Dialog>
  );
}
