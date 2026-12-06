"use client";

import { Printer } from "lucide-react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/kit";
import { LEVEL_LABEL, type PlainCheck } from "@/features/audit/plain";

const subscribe = () => () => {};

export type PrintCashCheck = { counted: string; book: string; difference: string; verdict: string };

/**
 * The Prüfblatt on paper (or as a PDF from the print dialog): the same findings as the screen,
 * with room to tick off, note and sign. It exists only for printing. Mount one sheet per page.
 */
export function AuditPrintSheet({
  createdOn,
  headline,
  figures,
  checks,
  differences,
  cashCheck,
  label = "Prüfblatt drucken",
  variant,
  showButton = true,
}: {
  createdOn: string;
  /** The answer to "Passt bei unserer Kasse alles?". */
  headline: string;
  figures: ReadonlyArray<{ label: string; value: string }>;
  checks: ReadonlyArray<PlainCheck>;
  differences: ReadonlyArray<{ id: string; when: string; wallet: string; difference: string; person: string }>;
  /** The sum from the guided check, when there is one. */
  cashCheck?: PrintCashCheck;
  label?: string;
  variant?: "primary";
  showButton?: boolean;
}) {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <>
      {showButton ? (
        <Button variant={variant} onClick={() => window.print()} disabled={!inBrowser}>
          <Printer aria-hidden="true" /> {label}
        </Button>
      ) : null}
      {inBrowser ? createPortal(
        <article className="audit-print-sheet">
          <h1>Prüfblatt zur Kassenprüfung</h1>
          <p>Abi Vault · Stand {createdOn}</p>
          <p className="audit-print-answer"><b>Passt bei unserer Kasse alles?</b> {headline}</p>

          {cashCheck ? (
            <table>
              <caption>Bargeld gezählt</caption>
              <tbody>
                <tr><th scope="row">Im Kasten gezählt</th><td data-align="end">{cashCheck.counted}</td></tr>
                <tr><th scope="row">Laut Buchungen (Kassenstand)</th><td data-align="end">{cashCheck.book}</td></tr>
                <tr><th scope="row">Unterschied</th><td data-align="end">{cashCheck.difference}</td></tr>
                <tr><th scope="row">Ergebnis</th><td>{cashCheck.verdict}</td></tr>
              </tbody>
            </table>
          ) : null}

          <table>
            <caption>Prüfpunkte</caption>
            <thead><tr><th scope="col">Geprüft</th><th scope="col">Prüfpunkt</th><th scope="col">Ergebnis</th><th scope="col">Anmerkung</th></tr></thead>
            <tbody>
              {checks.map((check) => (
                <tr key={check.id}>
                  <td><span className="audit-print-box" /></td>
                  <th scope="row"><b>{check.headline}</b><br />{check.explain}</th>
                  <td>{LEVEL_LABEL[check.level]}</td>
                  <td className="audit-print-note" />
                </tr>
              ))}
            </tbody>
          </table>

          {differences.length ? (
            <table>
              <caption>Kassenzählungen mit Unterschied</caption>
              <thead><tr><th scope="col">Gezählt am</th><th scope="col">Kasse</th><th scope="col" data-align="end">Unterschied</th><th scope="col">Gezählt von</th></tr></thead>
              <tbody>
                {differences.map((item) => (
                  <tr key={item.id}><td>{item.when}</td><th scope="row">{item.wallet}</th><td data-align="end">{item.difference}</td><td>{item.person}</td></tr>
                ))}
              </tbody>
            </table>
          ) : null}

          <table>
            <caption>Zahlen im Überblick</caption>
            <tbody>
              {figures.map((figure) => (
                <tr key={figure.label}><th scope="row">{figure.label}</th><td>{figure.value}</td></tr>
              ))}
            </tbody>
          </table>

          <div className="audit-print-signatures">
            <span>Ort, Datum</span>
            <span>Kassenprüfung (Name und Unterschrift)</span>
            <span>Finanzverantwortung (Name und Unterschrift)</span>
          </div>
        </article>,
        document.body,
      ) : null}
    </>
  );
}
