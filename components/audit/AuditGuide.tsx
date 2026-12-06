"use client";

import { AlertTriangle, ArrowLeft, ArrowRight, CircleCheck, Eye } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useAccess } from "@/components/auth/AccessProvider";
import { Alert, Button, ButtonLink, Card, Field, Meter } from "@/components/kit";
import { formatAuditMoney } from "@/features/audit/format";
import { LEVEL_LABEL, type PlainCheck, type PlainLevel } from "@/features/audit/plain";
import { CHECK_STEPS, CHECK_STEP_COUNT, compareCash, describeComparison, parseTypedAmount, stepQuery } from "@/features/audit/steps";
import { AuditPrintSheet } from "./AuditPrintSheet";

const ICON: Record<PlainLevel, typeof CircleCheck> = { ok: CircleCheck, look: Eye, problem: AlertTriangle };
const RECEIPT_CHECKS = ["missing-receipts", "pending-receipts", "own-approvals"];

type Latest = { when: string; wallet: string; counted: string; book: string; difference: string; differs: boolean };

/**
 * "Kassenprüfung in 5 Schritten". Nothing is saved: the sum is done on the screen, the step and the typed
 * amounts live in the address, so coming back from a list brings the person to the same place.
 */
export function AuditGuide({
  initialStep,
  initialCounted,
  initialBook,
  checks,
  headline,
  latest,
  figures,
  differences,
  createdOn,
  periodsHref,
}: {
  initialStep: number;
  initialCounted: string;
  initialBook: string;
  checks: ReadonlyArray<PlainCheck>;
  headline: string;
  latest?: Latest;
  figures: ReadonlyArray<{ label: string; value: string }>;
  differences: ReadonlyArray<{ id: string; when: string; wallet: string; difference: string; person: string }>;
  createdOn: string;
  /** Only given to people who may open the months page. */
  periodsHref?: string;
}) {
  const access = useAccess();
  const [step, setStep] = useState(initialStep);
  const [counted, setCounted] = useState(initialCounted);
  const [book, setBook] = useState(initialBook);

  const comparison = compareCash(counted, book);
  const meta = CHECK_STEPS[step - 1]!;
  const receiptChecks = checks.filter((check) => RECEIPT_CHECKS.includes(check.id));

  function remember(next: { step?: number; counted?: string; book?: string }) {
    const state = { step: next.step ?? step, counted: next.counted ?? counted, book: next.book ?? book };
    window.history.replaceState(null, "", `${window.location.pathname}?${stepQuery(state)}`);
  }

  function go(next: number) {
    setStep(next);
    remember({ step: next });
    window.scrollTo({ top: 0 });
  }

  const cashCheck = comparison.kind === "incomplete"
    ? undefined
    : {
        counted: formatAuditMoney(parseTypedAmount(counted)!.toString()),
        book: formatAuditMoney(parseTypedAmount(book)!.toString()),
        difference: formatAuditMoney(comparison.differenceMinor.toString()),
        verdict: describeComparison(comparison),
      };

  return (
    <Card
      className="audit-guide"
      title={`Schritt ${step} von ${CHECK_STEP_COUNT}: ${meta.title}`}
      footer={
        <div className="audit-guide-nav">
          <Button onClick={() => go(step - 1)} disabled={step === 1}><ArrowLeft aria-hidden="true" /> Zurück</Button>
          {step < CHECK_STEP_COUNT ? (
            <Button variant="primary" onClick={() => go(step + 1)}>Weiter <ArrowRight aria-hidden="true" /></Button>
          ) : (
            <AuditPrintSheet
              variant="primary"
              label="Prüfblatt drucken"
              createdOn={createdOn}
              headline={headline}
              figures={figures}
              checks={checks}
              differences={differences}
              cashCheck={cashCheck}
            />
          )}
        </div>
      }
    >
      <div className="audit-guide-body">
        <Meter value={(step / CHECK_STEP_COUNT) * 100} label={`Fortschritt: Schritt ${step} von ${CHECK_STEP_COUNT}`} />
        <ol className="audit-guide-steps" aria-label="Alle Schritte">
          {CHECK_STEPS.map((item, index) => (
            <li key={item.id} aria-current={index + 1 === step ? "step" : undefined} data-done={index + 1 < step || undefined}>
              <button type="button" onClick={() => go(index + 1)}>
                <span aria-hidden="true">{index + 1}</span>
                <span className="audit-guide-step-name">{item.short}</span>
              </button>
            </li>
          ))}
        </ol>

        {step === 1 ? (
          <>
            <p className="audit-guide-lead">Nimm die Kasse und zähle alle Scheine und Münzen. Am besten zählen zwei Personen zusammen, dann merkt man Fehler schneller.</p>
            <Field label="So viel Bargeld habe ich gezählt (in Euro)" hint="Zum Beispiel 125,50">
              <input
                className="ui-input"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0,00"
                value={counted}
                aria-invalid={counted.trim() && parseTypedAmount(counted) === null ? true : undefined}
                onChange={(event) => { setCounted(event.target.value); remember({ counted: event.target.value }); }}
              />
            </Field>
            {counted.trim() && parseTypedAmount(counted) === null ? <p className="audit-guide-error" role="alert">Das ist kein Betrag. Schreibe zum Beispiel 125,50.</p> : null}
            {latest ? (
              <p className="audit-guide-aside">
                Zur Erinnerung: Zuletzt wurde die Kasse „{latest.wallet}“ am {latest.when} gezählt. Damals lagen {latest.counted} im Kasten, laut Buchungen sollten es {latest.book} sein.
              </p>
            ) : <p className="audit-guide-aside">Bisher hat noch niemand die Kasse gezählt und eingetragen. Deine Zählung wäre die erste.</p>}
          </>
        ) : null}

        {step === 2 ? (
          <>
            <p className="audit-guide-lead">
              Jetzt kommt der Vergleich: Wie viel Bargeld soll laut Buchungen in der Kasse sein? Diesen Kassenstand findest du
              {access.can("viewOperationalTransactions") ? <> auf der Seite <Link href="/dashboard/funds">Kassen</Link>.</> : " bei den Finanzverantwortlichen deiner Klasse."}
            </p>
            <div className="audit-guide-fields">
              <Field label="Gezählt (aus Schritt 1)">
                <input className="ui-input" inputMode="decimal" autoComplete="off" placeholder="0,00" value={counted} onChange={(event) => { setCounted(event.target.value); remember({ counted: event.target.value }); }} />
              </Field>
              <Field label="Laut Buchungen (Kassenstand)">
                <input className="ui-input" inputMode="decimal" autoComplete="off" placeholder="0,00" value={book} onChange={(event) => { setBook(event.target.value); remember({ book: event.target.value }); }} />
              </Field>
            </div>
            <Alert tone={comparison.kind === "match" ? "success" : comparison.kind === "incomplete" ? undefined : "warning"}>
              {describeComparison(comparison)}
            </Alert>
            <p className="audit-guide-aside">Die Zahlen bleiben nur auf diesem Bildschirm. Eine Zählung eintragen kann nur, wer Buchungen machen darf, auf der Seite Kassen.</p>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <p className="audit-guide-lead">Jede größere Ausgabe braucht einen Beleg, den eine zweite Person freigegeben hat. Das sagt Abi Vault gerade:</p>
            <ul className="audit-checks audit-guide-checks">
              {receiptChecks.map((check) => {
                const Icon = ICON[check.level];
                return (
                  <li key={check.id}>
                    <Link className="audit-check" href={check.href} data-level={check.level}>
                      <span className="audit-check-icon" aria-hidden="true"><Icon size={20} /></span>
                      <span className="audit-check-text">
                        <span className="audit-check-level">{LEVEL_LABEL[check.level]}</span>
                        <span className="audit-check-headline">{check.headline}</span>
                        <span className="audit-check-link">{check.linkLabel}<ArrowRight aria-hidden="true" size={14} /></span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="audit-guide-aside">Tipp: Such dir drei Ausgaben aus und prüfe bei jeder, ob es einen Beleg gibt und ob der Betrag stimmt.</p>
          </>
        ) : null}

        {step === 4 ? (
          <>
            <p className="audit-guide-lead">Schau zum Schluss in den Änderungsverlauf. Wurde etwas gelöscht oder archiviert, das du nicht kennst? Dann frag nach.</p>
            <div className="audit-guide-links">
              <ButtonLink href="/dashboard/audit/log?befund=geloescht">Gelöschte und archivierte Einträge zeigen</ButtonLink>
              <ButtonLink href="/dashboard/audit/log">Ganzen Änderungsverlauf öffnen</ButtonLink>
              {periodsHref ? <ButtonLink href={periodsHref}>Monate ansehen</ButtonLink> : null}
            </div>
            <p className="audit-guide-aside">Der Verlauf zeigt, wer etwas getan hat. Welche Buchung es war, bleibt aus Datenschutzgründen verborgen.</p>
          </>
        ) : null}

        {step === 5 ? (
          <>
            <p className="audit-guide-lead">Fertig. Das ist das Ergebnis eurer Prüfung:</p>
            <dl className="audit-guide-summary">
              <div><dt>Passt bei eurer Kasse alles?</dt><dd>{headline}</dd></div>
              <div><dt>Bargeld</dt><dd>{cashCheck ? `${cashCheck.counted} gezählt, ${cashCheck.book} laut Buchungen, Unterschied ${cashCheck.difference}` : "Noch nicht verglichen (Schritte 1 und 2)"}</dd></div>
            </dl>
            <p className="audit-guide-aside">Abi Vault speichert diese Prüfung nicht. Das gedruckte Prüfblatt ist euer Nachweis: Unterschreibt zu zweit und gebt es an die Finanzverantwortlichen.</p>
          </>
        ) : null}
      </div>
    </Card>
  );
}
