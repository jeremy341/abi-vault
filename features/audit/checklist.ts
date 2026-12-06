import type { AuditOverview } from "./actions";
import { formatAuditMoney } from "./format";

export type AuditCheck = {
  id: string;
  title: string;
  detail: string;
  /** The finding in words, the same on screen and on paper. */
  result: string;
  state: "open" | "clear" | "missing";
  href: string;
};

const number = (value: number) => value.toLocaleString("de-DE");

/**
 * The points a Kassenprüfung starts with, built only from figures the viewer may read.
 * `overdueMonths` and the receipt threshold are known to admins only.
 */
export function buildAuditChecklist(
  overview: AuditOverview,
  options: { receiptThreshold?: string | null; overdueMonths?: number } = {},
): AuditCheck[] {
  const { receiptThreshold, overdueMonths } = options;
  const count = (id: string, title: string, detail: string, value: number, href: string): AuditCheck => ({
    id,
    title,
    detail,
    result: value ? `${number(value)} zu klären` : "In Ordnung",
    state: value ? "open" : "clear",
    href,
  });

  const checks: AuditCheck[] = [
    count(
      "missing-receipts",
      "Ausgaben ohne freigegebenen Beleg",
      receiptThreshold === null
        ? "Die Belegpflicht ist ausgeschaltet."
        : receiptThreshold === undefined
          ? "Gezählt ab der Beleggrenze der Klasse."
          : `Gezählt ab ${formatAuditMoney(receiptThreshold)}.`,
      overview.bookingsWithoutApprovedReceiptCount,
      "/dashboard/audit/transactions?befund=ohne-beleg",
    ),
    count("pending-receipts", "Belege warten auf Prüfung", "Weder freigegeben noch abgelehnt.", overview.pendingReceiptsCount, "/dashboard/audit/receipts?befund=wartet"),
    count("own-approvals", "Selbst freigegebene Belege", "Hochgeladen und freigegeben von derselben Person.", overview.samePersonApprovalsCount, "/dashboard/audit/receipts?befund=selbst-freigegeben"),
    overview.cashCountsCount
      ? count("cash-differences", "Kassenstürze mit Abweichung", `Von ${number(overview.cashCountsCount)} erfassten Kassenstürzen.`, overview.cashCountDifferencesCount, "/dashboard/audit/cash?befund=abweichung")
      : { id: "cash-differences", title: "Kassenstürze", detail: "Ohne Zählung lässt sich der Kassenbestand nicht prüfen.", result: "Noch keiner erfasst", state: "missing", href: "/dashboard/audit/cash" },
  ];

  if (overdueMonths !== undefined) {
    checks.push(count("overdue-months", "Vergangene Monate ohne Abschluss", "Offene Monate lassen sich noch ändern.", overdueMonths, "/dashboard/periods"));
  }
  return checks;
}
