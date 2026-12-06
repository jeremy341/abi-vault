"use client";

import { Printer } from "lucide-react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/kit";
import type { AuditCheck } from "@/features/audit/checklist";

const subscribe = () => () => {};

/**
 * The Prüfliste on paper (or as a PDF from the print dialog): the same figures as the screen,
 * with room to tick off, note and sign. It exists only for printing.
 */
export function AuditPrintSheet({
  createdOn,
  figures,
  checks,
  differences,
}: {
  createdOn: string;
  figures: ReadonlyArray<{ label: string; value: string }>;
  checks: ReadonlyArray<AuditCheck>;
  differences: ReadonlyArray<{ id: string; when: string; wallet: string; difference: string; person: string }>;
}) {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <>
      <Button variant="primary" onClick={() => window.print()} disabled={!inBrowser}>
        <Printer aria-hidden="true" /> Prüfliste drucken
      </Button>
      {inBrowser ? createPortal(
        <article className="audit-print-sheet">
          <h1>Prüfliste zur Kassenprüfung</h1>
          <p>Abi Vault · Stand {createdOn}</p>

          <h2>Bestand</h2>
          <table>
            <tbody>
              {figures.map((figure) => (
                <tr key={figure.label}><th scope="row">{figure.label}</th><td>{figure.value}</td></tr>
              ))}
            </tbody>
          </table>

          <h2>Prüfpunkte</h2>
          <table>
            <thead><tr><th scope="col">Geprüft</th><th scope="col">Prüfpunkt</th><th scope="col">Ergebnis</th><th scope="col">Anmerkung</th></tr></thead>
            <tbody>
              {checks.map((check) => (
                <tr key={check.id}>
                  <td><span className="audit-print-box" /></td>
                  <td><b>{check.title}</b><br />{check.detail}</td>
                  <td>{check.result}</td>
                  <td className="audit-print-note" />
                </tr>
              ))}
            </tbody>
          </table>

          {differences.length ? (
            <>
              <h2>Kassenstürze mit Abweichung</h2>
              <table>
                <thead><tr><th scope="col">Gezählt am</th><th scope="col">Kasse</th><th scope="col">Abweichung</th><th scope="col">Gezählt von</th></tr></thead>
                <tbody>
                  {differences.map((item) => (
                    <tr key={item.id}><td>{item.when}</td><td>{item.wallet}</td><td>{item.difference}</td><td>{item.person}</td></tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}

          <div className="audit-print-signatures">
            <span>Ort, Datum</span>
            <span>Kassenprüfung</span>
            <span>Finanzverantwortung</span>
          </div>
        </article>,
        document.body,
      ) : null}
    </>
  );
}
