"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, EmptyState, Field, FormError, ModalBody, ModalCancel, ModalFooter, ModalHeader, SearchSelect, Select } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { getTemplateContext } from "@/features/sponsoring/actions/templates";
import { berlinDay } from "@/features/sponsoring/berlin";
import { DEFAULT_OFFER_INTRO, buildOfferHtml, offerTitle } from "@/features/sponsoring/offer/offer";
import type { SponsorCompany, SponsorPackage } from "@/features/sponsoring/types";
import { formatEuro } from "@/lib/ledger/format";
import { FOLLOW_UPS, followUpDay, type ActivityPreset } from "../follow-up";
import { minorFromText, textFromMinor } from "../shared";

/**
 * A one-page offer for one company: choose the package, check the text, print it or save it as a
 * PDF with the browser's print dialog. Nothing is sent and nothing is stored from here.
 */
export function OfferDialog({ companies, packages, companyId, packageId, onClose, onLog, onNewCompany }: {
  companies: SponsorCompany[];
  packages: SponsorPackage[];
  /** Chosen in advance when it is opened from a company. */
  companyId?: string;
  /** Chosen in advance when it is opened from a package. */
  packageId?: string;
  onClose: () => void;
  /** Opens the contact dialog, ready to write down that the offer went out. */
  onLog: (companyId: string, preset: ActivityPreset) => void;
  onNewCompany: () => void;
}) {
  const active = useMemo(() => packages.filter((item) => item.archivedAt === null), [packages]);
  const [day] = useState(() => berlinDay());
  const [chosenCompany, setChosenCompany] = useState(companyId ?? "");
  const company = companies.find((item) => item.id === chosenCompany) ?? null;
  const firstPackage = (forCompany: SponsorCompany | null) => active.find((item) => item.id === (packageId ?? forCompany?.packageId)) ?? active[0] ?? null;
  const [chosenPackage, setChosenPackage] = useState(() => firstPackage(companies.find((item) => item.id === companyId) ?? null)?.id ?? "");
  const pack = active.find((item) => item.id === chosenPackage) ?? null;

  const [contactName, setContactName] = useState(company?.contactName ?? "");
  const [amountText, setAmountText] = useState(pack ? textFromMinor(pack.amountMinor) : "");
  const [benefits, setBenefits] = useState(pack?.benefits ?? "");
  const [intro, setIntro] = useState(DEFAULT_OFFER_INTRO);
  const [organisation, setOrganisation] = useState("");
  const [reach, setReach] = useState("");
  const [loadedName, setLoadedName] = useState("");
  const [editedSender, setEditedSender] = useState<string | null>(null);
  const [error, setError] = useState("");
  const sender = editedSender ?? loadedName;

  useEffect(() => {
    let live = true;
    getTemplateContext().then((result) => { if (live && result.ok) setLoadedName(result.displayName); }).catch(() => {});
    return () => { live = false; };
  }, []);

  function chooseCompany(id: string) {
    setChosenCompany(id);
    const next = companies.find((item) => item.id === id) ?? null;
    setContactName(next?.contactName ?? "");
    /* A package the company already has wins over the one picked before. */
    if (next?.packageId && active.some((item) => item.id === next.packageId)) choosePackage(next.packageId);
    setError("");
  }

  function choosePackage(id: string) {
    const next = active.find((item) => item.id === id);
    setChosenPackage(id);
    setAmountText(next ? textFromMinor(next.amountMinor) : "");
    setBenefits(next?.benefits ?? "");
    setError("");
  }

  const amountMinor = minorFromText(amountText);
  const ready = Boolean(company && pack && typeof amountMinor === "number" && amountMinor > 0);
  const html = useMemo(() => ready && company && pack && typeof amountMinor === "number"
    ? buildOfferHtml({ day, company: company.name, contactName, packageName: pack.name, amountMinor, benefits, intro, sender, organisation, reach })
    : "", [ready, company, pack, amountMinor, day, contactName, benefits, intro, sender, organisation, reach]);

  function printOffer() {
    const frame = document.querySelector<HTMLIFrameElement>("iframe[data-offer-frame]");
    try {
      frame?.contentWindow?.focus();
      frame?.contentWindow?.print();
      setError("");
    } catch {
      setError("Das Drucken lässt sich hier nicht starten. Öffne das Angebot als Seite und drucke von dort.");
    }
  }

  function openAsPage() {
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const opened = window.open(url, "_blank", "noopener");
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    if (!opened) setError("Dein Browser hat das neue Fenster blockiert. Erlaube Pop-ups für diese Seite und versuche es noch einmal.");
  }

  function logSent() {
    if (!company || !pack || typeof amountMinor !== "number") return;
    onLog(company.id, {
      title: "Angebot als verschickt eintragen",
      kind: "letter",
      summary: `Angebot „${pack.name}“ über ${formatEuro(amountMinor)} verschickt.`,
      ...(company.status === "idea" ? { newStatus: "contacted" as const } : {}),
      nextStep: "Nachfassen",
      nextStepOn: followUpDay(berlinDay(), FOLLOW_UPS[1].days),
    });
  }

  const blocked = !companies.length ? "Trage zuerst eine Firma ein, für die das Angebot sein soll." : !active.length ? "Lege zuerst ein Paket an. Ohne Paket gibt es nichts anzubieten." : "";

  return (
    <Dialog dialogClassName="sponsor-dialog" label="Angebot erstellen" size="lg" onClose={onClose}>
      <ModalHeader title="Angebot erstellen" description={company ? `${company.name}${pack ? ` · ${pack.name}` : ""}` : "Eine Seite zum Drucken oder als PDF"} />
      <ModalBody className="ui-form">
        {blocked ? (
          <EmptyState
            size="sm"
            title={companies.length ? "Noch kein Paket" : "Noch keine Firma"}
            description={blocked}
            action={companies.length ? undefined : <Button variant="primary" onClick={onNewCompany}>Firma hinzufügen</Button>}
          />
        ) : (
          <>
            <p className="ui-muted">Das Angebot ist eine Seite für die Firma. Prüfe den Text, dann druckst du sie oder speicherst sie als PDF. Abi Vault verschickt nichts.</p>
            <div className="ui-field-grid">
              {companyId ? null : (
                <Field label="Firma">
                  <SearchSelect value={chosenCompany} onChange={chooseCompany} placeholder="Firma suchen …" options={companies.map((item) => ({ value: item.id, label: item.name }))} />
                </Field>
              )}
              <Field label="Paket">
                <Select value={chosenPackage} onChange={choosePackage} options={active.map((item) => ({ value: item.id, label: `${item.name} · ${formatEuro(item.amountMinor)}` }))} />
              </Field>
              <Field label="Ansprechperson" hint="Leer lassen für „Sehr geehrte Damen und Herren“.">
                <input className="ui-input" maxLength={120} value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="z. B. Frau Müller" />
              </Field>
              <Field label="Betrag in Euro" hint="Vom Paket übernommen. Du kannst ihn für diese Firma ändern." error={amountMinor === undefined || amountMinor === 0 ? "Beträge schreibst du so: 250 oder 250,50. Der Betrag muss größer als 0 sein." : undefined}>
                <input className="ui-input" inputMode="decimal" value={amountText} onChange={(event) => { setAmountText(event.target.value); setError(""); }} aria-invalid={amountMinor === undefined || undefined} />
              </Field>
            </div>

            <details className="sponsor-fold">
              <summary>Text und Absender anpassen</summary>
              <div className="ui-form">
                <Field label="Einleitung">
                  <textarea className="ui-input" rows={4} maxLength={1200} value={intro} onChange={(event) => setIntro(event.target.value)} />
                </Field>
                <Field label="Leistungen" hint="Eine Leistung pro Zeile. Sie kommen aus dem Paket.">
                  <textarea className="ui-input" rows={4} maxLength={1200} value={benefits} onChange={(event) => setBenefits(event.target.value)} />
                </Field>
                <div className="ui-field-grid">
                  <Field label="Absender"><input className="ui-input" maxLength={120} value={sender} onChange={(event) => setEditedSender(event.target.value)} /></Field>
                  <Field label="Klasse oder Schule" hint="Optional, steht unter dem Namen."><input className="ui-input" maxLength={120} value={organisation} onChange={(event) => setOrganisation(event.target.value)} placeholder="z. B. Abschlussjahrgang" /></Field>
                </div>
                <Field label="So erreichen Firmen euch" hint="Optional, zum Beispiel E-Mail oder Telefon. Abi Vault trägt hier nichts selbst ein.">
                  <textarea className="ui-input" rows={2} maxLength={400} value={reach} onChange={(event) => setReach(event.target.value)} />
                </Field>
              </div>
            </details>

            {ready ? (
              <>
                <iframe data-offer-frame className="sponsor-offer-frame" title={offerTitle({ company: company?.name ?? "", packageName: pack?.name ?? "" })} srcDoc={html} sandbox="allow-same-origin allow-modals" />
                <div className="sponsor-template-use-actions">
                  <Button variant="primary" onClick={printOffer}>Drucken oder als PDF speichern</Button>
                  <Button variant="secondary" onClick={openAsPage}>Als Seite öffnen</Button>
                  <Button variant="secondary" onClick={logSent}>Als verschickt eintragen</Button>
                </div>
                <p className="sponsor-template-copy-status">Im Druckfenster wählst du „Als PDF speichern“, wenn du die Seite per E-Mail schicken willst. Auf iPad und iPhone öffnest du erst „Als Seite öffnen“ und tippst dort auf Teilen › Drucken.</p>
              </>
            ) : (
              <p className="ui-muted" role="status">{!company ? "Wähle eine Firma, dann erscheint die Vorschau." : "Gib einen Betrag über 0 ein, dann erscheint die Vorschau."}</p>
            )}
            <FormError message={error} />
          </>
        )}
      </ModalBody>
      <ModalFooter>
        <ModalCancel>Schließen</ModalCancel>
      </ModalFooter>
    </Dialog>
  );
}
