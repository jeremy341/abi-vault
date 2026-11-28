"use client";

import { useRef, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  DateField,
  EmptyState,
  Field,
  FormError,
  ModalBody,
  ModalCancel,
  ModalFooter,
  ModalHeader,
  Page,
  SearchSelect,
  Select,
  SkeletonRows,
  Status,
  Stepper,
  Tabs,
} from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LoadingCollection, LoadingStatus, LoadingText, InlineLoading } from "@/components/ui/loading-state";
import { ModalSkeleton } from "@/components/ui/modal-skeleton";
import { Pagination } from "@/components/ui/pagination";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { RowActionMenu } from "@/components/ui/row-actions";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const options = Array.from({ length: 42 }, (_, index) => ({
  value: `option-${index + 1}`,
  label: index === 4
    ? "Eine besonders lange Auswahlbezeichnung, die innerhalb des Popups umbrechen und lesbar bleiben soll"
    : `Auswahl ${String(index + 1).padStart(2, "0")} · ${["Abiball", "Klassenfahrt", "Abschlussfeier"][index % 3]}`,
}));

type DialogKind = "sm" | "md" | "lg" | "form" | "danger";

export default function OverlayPreviewPage() {
  const [activeDialog, setActiveDialog] = useState<DialogKind | null>(null);
  const [tab, setTab] = useState("aktiv");
  const [selected, setSelected] = useState("");
  const [searchSelection, setSearchSelection] = useState("");
  const [date, setDate] = useState("2027-04-12");
  const [stepper, setStepper] = useState(12);
  const [page, setPage] = useState(2);
  const sideSheetAction = useRef<HTMLButtonElement>(null);
  const bottomSheetAction = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Page
        title="Gemeinsame Overlays prüfen"
        eyebrow="Interne Vorschau · G2"
        description="Dialoge, Sheets, Menüs, Popovers und Formularfelder in einer Oberfläche. Diese Seite wird nach dem Audit entfernt."
        actions={(
          <Button variant="secondary" onClick={() => document.documentElement.classList.toggle("dark")}>
            Hell / Dunkel wechseln
          </Button>
        )}
      >
        <section className="ui-stack">
          <div className="ui-split">
            <section className="ui-card">
              <header className="ui-card-head"><h2 className="ui-card-title">Dialoge</h2></header>
              <div className="ui-card-body ui-page-actions">
                <Button onClick={() => setActiveDialog("sm")}>Klein öffnen</Button>
                <Button onClick={() => setActiveDialog("md")}>Mittel öffnen</Button>
                <Button onClick={() => setActiveDialog("lg")}>Groß öffnen</Button>
                <Button onClick={() => setActiveDialog("form")}>Formular öffnen</Button>
                <Button variant="danger" onClick={() => setActiveDialog("danger")}>Löschen bestätigen</Button>
              </div>
            </section>

            <section className="ui-card">
              <header className="ui-card-head"><h2 className="ui-card-title">Sheets</h2></header>
              <div className="ui-card-body ui-page-actions">
                <Sheet modal>
                  <SheetTrigger className="ui-btn" data-variant="secondary">Seiten-Sheet öffnen</SheetTrigger>
                  <SheetContent side="right" aria-modal="true" initialFocus={sideSheetAction}>
                    <SheetHeader>
                      <SheetTitle>Seiten-Sheet</SheetTitle>
                      <SheetDescription>Seitlicher Inhalt mit langem Text, der auf schmalen Geräten erreichbar bleibt.</SheetDescription>
                    </SheetHeader>
                    <div className="ui-modal-body">
                      {Array.from({ length: 10 }, (_, index) => <p className="ui-row" key={index}>Eintrag {index + 1}: Kassenübersicht und Belegprüfung.</p>)}
                    </div>
                    <SheetFooter><Button ref={sideSheetAction} variant="primary" size="lg" block>Änderungen übernehmen</Button></SheetFooter>
                  </SheetContent>
                </Sheet>
                <Sheet modal>
                  <SheetTrigger className="ui-btn" data-variant="secondary">Unteres Sheet öffnen</SheetTrigger>
                  <SheetContent side="bottom" dragDismiss aria-modal="true" initialFocus={bottomSheetAction}>
                    <SheetHeader>
                      <SheetTitle>Unteres Sheet</SheetTitle>
                      <SheetDescription>Ziehe am Griff oder schließe das Sheet über die Schaltfläche.</SheetDescription>
                    </SheetHeader>
                    <SheetFooter><Button ref={bottomSheetAction} variant="primary" size="lg" block>Auswahl übernehmen</Button></SheetFooter>
                  </SheetContent>
                </Sheet>
              </div>
            </section>
          </div>

          <div className="ui-split">
            <section className="ui-card">
              <header className="ui-card-head"><h2 className="ui-card-title">Menüs und Popovers</h2></header>
              <div className="ui-card-body ui-page-actions">
                <DropdownMenu>
                  <DropdownMenuTrigger className="ui-btn" data-variant="secondary">Menü öffnen</DropdownMenuTrigger>
                  <DropdownMenuContent align="start" aria-label="Menü öffnen">
                    <DropdownMenuItem>Übersicht öffnen</DropdownMenuItem>
                    <DropdownMenuItem disabled>Gesperrte Aktion</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {Array.from({ length: 18 }, (_, index) => <DropdownMenuItem key={index}>Eintrag {index + 1} mit einer längeren Bezeichnung</DropdownMenuItem>)}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive">Endgültig löschen</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Popover>
                  <PopoverTrigger className="ui-btn" data-variant="secondary">Popover öffnen</PopoverTrigger>
                  <PopoverContent aria-label="Popover mit Titel">
                    <PopoverHeader>
                      <PopoverTitle>Popover mit Titel</PopoverTitle>
                      <PopoverDescription>Hilfreiche Angaben passen sich an den verfügbaren Platz an.</PopoverDescription>
                    </PopoverHeader>
                    <Button variant="secondary" block>Details ansehen</Button>
                  </PopoverContent>
                </Popover>
                <RowActionMenu label="Eintrag" canEdit={false} canDelete={true} onEdit={() => undefined} onDelete={() => undefined} onReceipt={() => undefined} />
              </div>
            </section>

            <section className="ui-card">
              <header className="ui-card-head"><h2 className="ui-card-title">Auswahlfelder</h2></header>
              <div className="ui-card-body ui-form">
                <Field label="Kurze Auswahl">
                  <Select aria-label="Kurze Auswahl" value={selected} onChange={setSelected} options={options.slice(0, 8)} placeholder="Bitte auswählen" />
                </Field>
                <Field label="Lange Auswahl">
                  <Select aria-label="Lange Auswahl" value={selected} onChange={setSelected} options={options} placeholder="42 Möglichkeiten" />
                </Field>
                <Field label="Durchsuchbare Auswahl">
                  <SearchSelect aria-label="Durchsuchbare Auswahl" value={searchSelection} onChange={setSearchSelection} options={options} placeholder="Option suchen …" />
                </Field>
                <Field label="Select im Hero">
                  <Select aria-label="Select im Hero" variant="hero" value={selected} onChange={setSelected} options={options.slice(0, 8)} placeholder="Im dunklen Block" />
                </Field>
                <Field label="Datum">
                  <DateField value={date} onChange={setDate} aria-label="Datum wählen" />
                </Field>
              </div>
            </section>
          </div>

          <div className="ui-split">
            <section className="ui-card">
              <header className="ui-card-head"><h2 className="ui-card-title">Zustände und Navigation</h2></header>
              <div className="ui-card-body ui-stack">
                <Tabs label="Vorschauzustand" value={tab} onChange={setTab} items={[
                  { value: "aktiv", label: "Aktiv", count: 3 },
                  { value: "offen", label: "Offen", count: 12 },
                  { value: "erledigt", label: "Erledigt" },
                ]} />
                <div className="ui-page-actions">
                  <Badge>Neutral</Badge><Badge tone="success">Erledigt</Badge><Badge tone="warning">Prüfen</Badge><Badge tone="danger">Fehler</Badge>
                  <Status>Neutral</Status><Status tone="success">Freigegeben</Status><Status tone="warning">In Prüfung</Status><Status tone="danger">Abgelehnt</Status>
                </div>
                <Alert>Neutrale Information zum aktuellen Vorgang.</Alert>
                <Alert tone="success">Die Änderung wurde gespeichert.</Alert>
                <Alert tone="warning">Bitte prüfe die Angaben vor dem Fortfahren.</Alert>
                <Alert tone="danger">Die Änderungen konnten nicht gespeichert werden.</Alert>
                <div className="ui-page-actions"><Pagination page={page} pageCount={8} onPageChange={setPage} /><ButtonLink href="#buttons" variant="secondary">Als Link</ButtonLink></div>
              </div>
            </section>

            <section className="ui-card">
              <header className="ui-card-head"><h2 className="ui-card-title">Laden und leer</h2></header>
              <div className="ui-card-body ui-stack">
                <InlineLoading label="Wird geladen …" />
                <LoadingStatus loading label="Weitere Inhalte werden geladen …" />
                <LoadingText loading>3 Belege</LoadingText>
                <LoadingCollection loading knownItemCount={0} label="Belege werden geladen">Wird nie angezeigt</LoadingCollection>
                <SkeletonRows rows={3} label="Kasse wird geladen …" />
                <ModalSkeleton />
                <EmptyState title="Noch keine Einträge" description="Hier erscheinen neue Vorgänge nach dem Erfassen." action={<Button variant="secondary">Eintrag erfassen</Button>} />
              </div>
            </section>
          </div>

          <section id="buttons" className="ui-card">
            <header className="ui-card-head"><h2 className="ui-card-title">Buttons und Formularfelder</h2></header>
            <div className="ui-card-body ui-stack">
              {(["primary", "secondary", "ghost", "danger"] as const).map((variant) => (
                <div className="ui-page-actions" key={variant}>
                  {(["sm", "md", "lg"] as const).map((size) => <Button key={`${variant}-${size}`} variant={variant} size={size}>{variant} · {size}</Button>)}
                  <Button variant={variant} disabled>Deaktiviert</Button>
                  <Button variant={variant} aria-busy="true" disabled>Wird gespeichert …</Button>
                </div>
              ))}
              <Field label="Textfeld" hint="Beispielhinweis für das Formular."><input className="ui-input" placeholder="Name der Klasse" /></Field>
              <Field label="Mehrzeiliges Feld"><textarea className="ui-input" rows={3} placeholder="Notiz zur Buchung" /></Field>
              <Field label="Anzahl"><Stepper value={stepper} onChange={setStepper} label="Münzen" max={999} /></Field>
              <label className="ui-check"><input type="checkbox" defaultChecked /> <span>Angaben geprüft</span></label>
              <label className="ui-check"><input className="ui-switch" type="checkbox" role="switch" defaultChecked /> <span>Benachrichtigungen</span></label>
              <FormError message="Bitte prüfe die markierten Felder und versuche es erneut." />
            </div>
          </section>
        </section>
      </Page>

      {activeDialog ? (
        <Dialog
          label={activeDialog === "form" ? "Buchung bearbeiten" : activeDialog === "danger" ? "Buchung löschen" : "Vorschau-Dialog"}
          size={activeDialog === "form" ? "lg" : activeDialog === "sm" ? "sm" : activeDialog === "lg" ? "lg" : "md"}
          onClose={() => setActiveDialog(null)}
        >
          <ModalHeader
            title={activeDialog === "form" ? "Buchung für die Abschlussfeier bearbeiten – vollständiger Titel zur Prüfung langer Überschriften" : activeDialog === "danger" ? "Buchung endgültig löschen?" : `${activeDialog.toUpperCase()}-Dialog mit einem langen Titel für die Lesbarkeit auf kleinen Bildschirmen`}
            description="Diese Vorschau zeigt längere Erläuterungen und kontrolliert, ob Überschrift, Beschreibung und Schließen-Schaltfläche Platz finden."
          />
          {activeDialog === "form" ? (
            <form onSubmit={(event) => { event.preventDefault(); setActiveDialog(null); }}>
              <ModalBody className="ui-form">
                <div className="ui-field-grid">
                  <Field label="Titel"><input className="ui-input" defaultValue="Abschlussfeier" /></Field>
                  <Field label="Kategorie"><Select aria-label="Kategorie" value={selected} onChange={setSelected} options={options} placeholder="Kategorie wählen" /></Field>
                  <Field label="Zuständige Person"><SearchSelect aria-label="Zuständige Person" value={searchSelection} onChange={setSearchSelection} options={options} placeholder="Person suchen …" /></Field>
                  <Field label="Buchungsdatum"><DateField value={date} onChange={setDate} aria-label="Buchungsdatum" /></Field>
                  <Field label="Anzahl"><Stepper value={stepper} onChange={setStepper} label="Karten" /></Field>
                  <Field label="Notiz" span={2}><textarea className="ui-input" rows={4} defaultValue="Lange Beschreibung zur Finanzierung und Planung der Abschlussfeier." /></Field>
                </div>
                <label className="ui-check"><input type="checkbox" defaultChecked /> <span>Beleg wurde geprüft</span></label>
                <label className="ui-check"><input className="ui-switch" type="checkbox" role="switch" /> <span>Mitglieder benachrichtigen</span></label>
                <FormError message="Der Betrag stimmt nicht mit dem Beleg überein. Bitte prüfe die Buchung." />
                <DropdownMenu>
                  <DropdownMenuTrigger className="ui-btn" data-variant="secondary">Aktionen in diesem Dialog</DropdownMenuTrigger>
                  <DropdownMenuContent align="start" aria-label="Aktionen in diesem Dialog">
                    <DropdownMenuItem>Beleg öffnen</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive">Buchung löschen</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                {Array.from({ length: 40 }, (_, index) => <p className="ui-row" key={index}>Zusätzlicher Eintrag {index + 1}: lange Inhalte bleiben innerhalb des Dialogkörpers erreichbar und der Fuß bleibt sichtbar.</p>)}
              </ModalBody>
              <ModalFooter>
                <ModalCancel>Abbrechen</ModalCancel>
                <Button type="submit" variant="primary">Änderungen speichern</Button>
              </ModalFooter>
            </form>
          ) : (
            <>
              <ModalBody>
                <p>{activeDialog === "danger" ? "Diese Aktion löscht die Buchung und den zugehörigen Beleg endgültig. Sie kann nicht rückgängig gemacht werden." : "Kurzer Inhalt mit einer längeren Erläuterung, damit die Dialoggrößen miteinander verglichen werden können."}</p>
                {activeDialog === "danger" ? null : Array.from({ length: activeDialog === "sm" ? 4 : 12 }, (_, index) => <p className="ui-row" key={index}>Eintrag {index + 1}: Der lange Dialoginhalt wird intern gescrollt und bleibt ohne abgeschnittene Aktion bedienbar.</p>)}
              </ModalBody>
              <ModalFooter>
                <ModalCancel>Abbrechen</ModalCancel>
                <Button variant={activeDialog === "danger" ? "danger" : "primary"} onClick={() => setActiveDialog(null)}>
                  {activeDialog === "danger" ? "Endgültig löschen" : "Bestätigen"}
                </Button>
              </ModalFooter>
            </>
          )}
        </Dialog>
      ) : null}
    </>
  );
}
