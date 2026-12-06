import type { ReactNode } from "react";
import { hasPermission, type AppRole, type FinancePermission } from "@/features/auth/permissions";

/*
 * Two small drawings for the Hilfe page, in the colour of the text so they follow light and dark.
 * The money flow is drawn here; the role table is read from the real permission table, so it cannot drift.
 */

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Coin() {
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false" className="help-flow-art">
      <circle cx="32" cy="32" r="20" {...stroke} />
      <path d="M38 24.5c-1.4-1.3-3.4-2-5.6-2-3.6 0-6.4 2.8-6.4 9.5s2.800 9.500 6.400 9.500c2.200 0 4.200-.7 5.600-2M23 29h11M23 35h11" {...stroke} />
    </svg>
  );
}

function CashBox() {
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false" className="help-flow-art">
      <rect x="10" y="26" width="44" height="26" rx="5" {...stroke} />
      <path d="M10 34h44M18 26v-4a4 4 0 0 1 4-4h20a4 4 0 0 1 4 4v4" {...stroke} />
      <rect x="27" y="31" width="10" height="8" rx="2" {...stroke} />
      <path d="M32 35v1.500" {...stroke} />
    </svg>
  );
}

function Receipt() {
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false" className="help-flow-art">
      <path d="M18 10h28v44l-5-3.500-4.500 3.500-4.500-3.500-4.500 3.500-4.500-3.500L18 54z" {...stroke} />
      <path d="M25 22h14M25 29h14M25 36h8" {...stroke} />
    </svg>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true" focusable="false" className="help-flow-arrow">
      <path d="M4 12h30M26 4l8 8-8 8" {...stroke} />
    </svg>
  );
}

function Node({ art, title, children }: { art: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="help-flow-node">
      {art}
      <strong>{title}</strong>
      <span>{children}</span>
    </li>
  );
}

/** Einnahmen, Kasse, Ausgaben, and the Beleg that belongs to every Ausgabe. */
export function MoneyFlow() {
  return (
    <figure className="help-flow">
      <ol className="help-flow-steps" aria-label="So fließt das Geld: von den Einnahmen in die Kasse und von dort in die Ausgaben">
        <Node art={<Coin />} title="Einnahmen">Geld kommt zur Klasse.</Node>
        <li className="help-flow-link" aria-hidden="true"><Arrow /></li>
        <Node art={<CashBox />} title="Kasse">Hier liegt das Geld.</Node>
        <li className="help-flow-link" aria-hidden="true"><Arrow /></li>
        <Node art={<Coin />} title="Ausgaben">Die Klasse bezahlt etwas.</Node>
        <li className="help-flow-link help-flow-plus" aria-hidden="true">+</li>
        <Node art={<Receipt />} title="Beleg">Der Nachweis zu jeder Ausgabe.</Node>
      </ol>
      <figcaption className="sr-only">Einnahmen fließen in die Kasse. Aus der Kasse werden Ausgaben bezahlt. Zu jeder Ausgabe gehört ein Beleg.</figcaption>
    </figure>
  );
}

function Person({ size }: { size: 1 | 2 | 3 }) {
  /* More shoulders for more power: the drawing only shows a rank, the table says what it means. */
  return (
    <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" focusable="false">
      <circle cx="16" cy="11" r="5" {...stroke} />
      <path d="M6 27c1-5.500 5-8 10-8s9 2.500 10 8" {...stroke} />
      {size >= 2 ? <path d="M12 22.500l4 3 4-3" {...stroke} /> : null}
      {size >= 3 ? <path d="M16 3.500l1.500 2.500H14.500z" {...stroke} /> : null}
    </svg>
  );
}

const COLUMNS: ReadonlyArray<{ role: AppRole; label: string; rank: 1 | 2 | 3 }> = [
  { role: "admin", label: "Administrator", rank: 3 },
  { role: "supervisor", label: "Supervisor", rank: 2 },
  { role: "student", label: "Student", rank: 1 },
];

const ROWS: ReadonlyArray<{ label: string; permission: FinancePermission }> = [
  { label: "Ziele und Summen ansehen", permission: "viewTransparency" },
  { label: "Einnahmen und Ausgaben buchen", permission: "createTransactions" },
  { label: "Belege hochladen und prüfen", permission: "reviewReceipts" },
  { label: "Kasse zählen", permission: "manageWallets" },
  { label: "Monat abschließen", permission: "lockPeriods" },
  { label: "Zugänge vergeben", permission: "manageMemberships" },
];

/** Who may do what in Finanzen, read from the permission table. Words, not only symbols. */
export function RolesTable() {
  return (
    <div className="help-roles">
      <table>
        <caption className="sr-only">Was Administrator, Supervisor und Student in Finanzen dürfen</caption>
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Aufgabe</span></th>
            {COLUMNS.map((column) => (
              <th scope="col" key={column.role}>
                <Person size={column.rank} />
                <span>{column.label}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.permission}>
              <th scope="row">{row.label}</th>
              {COLUMNS.map((column) => {
                const allowed = hasPermission(column.role, row.permission);
                return (
                  <td key={column.role} data-allowed={allowed || undefined}>
                    <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" focusable="false">
                      {allowed ? <path d="M3 8.500l3.200 3L13 4.500" {...stroke} /> : <path d="M4 8h8" {...stroke} />}
                    </svg>
                    <span className="sr-only">{allowed ? "darf" : "darf nicht"}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="help-roles-note">Ein Student kann von einem Administrator zum Kassenprüfer ernannt werden und sieht dann zusätzlich die Prüfung, nur zum Lesen.</p>
    </div>
  );
}
