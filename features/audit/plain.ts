import type { AuditOverview } from "./actions";
import { formatAuditDate, formatAuditMoney } from "./format";
import { dateKey } from "./filter";
import { daysAgoText, daysBetween } from "./quick";

/* "Passt bei unserer Kasse alles?" in plain words. Every line is derived from the same figures
   the checklist and the lists use (audit_overview and the cash counts), nothing is invented. */

export type PlainLevel = "ok" | "look" | "problem";

export const LEVEL_LABEL: Record<PlainLevel, string> = {
  ok: "In Ordnung",
  look: "Schau mal nach",
  problem: "Problem",
};

export type PlainCheck = {
  id: string;
  level: PlainLevel;
  /** What is the case, as one sentence. */
  headline: string;
  /** Why it matters, as one sentence. */
  explain: string;
  /** The list that shows what to fix (or the evidence behind an "in Ordnung"). */
  href: string;
  linkLabel: string;
};

export type LatestCount = { countedAt: string; walletName: string; differenceMinor: string };

/** A cash count older than this many days gets a "schau mal nach". */
export const STALE_COUNT_DAYS = 31;

const number = (value: number) => value.toLocaleString("de-DE");
const plural = (value: number, one: string, many: string) => `${number(value)} ${value === 1 ? one : many}`;
const LEVEL_ORDER: Record<PlainLevel, number> = { problem: 0, look: 1, ok: 2 };

/** The most recent cash count. Does not rely on the order the database returns. */
export function latestCashCount<T extends { countedAt: string }>(items: ReadonlyArray<T>): T | undefined {
  let latest: T | undefined;
  for (const item of items) {
    if (!latest || Date.parse(item.countedAt) > Date.parse(latest.countedAt)) latest = item;
  }
  return latest;
}

export type PlainOptions = {
  /** Cents from which an expense needs a receipt; null when the rule is off; undefined when the viewer may not read it. */
  receiptThreshold?: string | null;
  /** Only admins can read the months. */
  overdueMonths?: number;
  latestCount?: LatestCount;
  /** Today in Berlin, yyyy-mm-dd. */
  today: string;
};

export function buildPlainChecks(overview: AuditOverview, options: PlainOptions): PlainCheck[] {
  const { receiptThreshold, overdueMonths, latestCount, today } = options;
  const checks: PlainCheck[] = [];

  /* 1. Receipts for expenses */
  const missing = overview.bookingsWithoutApprovedReceiptCount;
  if (receiptThreshold === null) {
    checks.push({
      id: "missing-receipts",
      level: "look",
      headline: "Eure Klasse verlangt für Ausgaben gerade keinen Beleg.",
      explain: "Die Belegpflicht ist ausgeschaltet. Dann fällt nicht auf, wenn ein Beleg fehlt.",
      href: "/dashboard/audit/transactions",
      linkLabel: "Alle Buchungen ansehen",
    });
  } else {
    const from = receiptThreshold === undefined ? "" : ` ab ${formatAuditMoney(receiptThreshold)}`;
    checks.push({
      id: "missing-receipts",
      level: missing ? "problem" : "ok",
      headline: missing
        ? `Bei ${plural(missing, "Ausgabe", "Ausgaben")}${from} fehlt noch ein freigegebener Beleg.`
        : `Zu jeder Ausgabe${from} gibt es einen freigegebenen Beleg.`,
      explain: missing
        ? "Ein Beleg zeigt, wofür das Geld ausgegeben wurde. Ohne ihn kann niemand nachprüfen, ob die Ausgabe stimmt."
        : "Ein Beleg zeigt, wofür das Geld ausgegeben wurde. Hier kann also jede Ausgabe nachgeprüft werden.",
      href: missing ? "/dashboard/audit/transactions?befund=ohne-beleg" : "/dashboard/audit/transactions",
      linkLabel: missing ? "Ausgaben ohne Beleg zeigen" : "Alle Buchungen ansehen",
    });
  }

  /* 2. Receipts waiting for a decision */
  const waiting = overview.pendingReceiptsCount;
  checks.push({
    id: "pending-receipts",
    level: waiting ? "look" : "ok",
    headline: waiting
      ? `${plural(waiting, "Beleg wartet", "Belege warten")} noch auf eine Prüfung.`
      : "Es wartet kein Beleg auf eine Prüfung.",
    explain: "Ein Beleg zählt erst, wenn jemand aus dem Team ihn freigegeben oder abgelehnt hat.",
    href: waiting ? "/dashboard/audit/receipts?befund=wartet" : "/dashboard/audit/receipts",
    linkLabel: waiting ? "Wartende Belege zeigen" : "Alle Belege ansehen",
  });

  /* 3. Nobody checks their own receipts */
  const own = overview.samePersonApprovalsCount;
  checks.push({
    id: "own-approvals",
    level: own ? "problem" : "ok",
    headline: own
      ? `${plural(own, "Beleg hat", "Belege hat")} dieselbe Person hochgeladen und selbst freigegeben.`
      : "Niemand hat eigene Belege selbst freigegeben.",
    explain: "Belege soll eine zweite Person prüfen, damit sich niemand selbst kontrolliert.",
    href: own ? "/dashboard/audit/receipts?befund=selbst-freigegeben" : "/dashboard/audit/receipts",
    linkLabel: own ? "Selbst freigegebene Belege zeigen" : "Alle Belege ansehen",
  });

  /* 4. When was the cash last counted */
  if (!latestCount) {
    checks.push({
      id: "last-count",
      level: "look",
      headline: "Die Kasse wurde noch nie gezählt.",
      explain: "Ohne Zählung weiß niemand, ob das Bargeld im Kasten zu den Buchungen passt.",
      href: "/dashboard/audit/cash",
      linkLabel: "Zur Seite Kassenzählungen",
    });
  } else {
    const day = dateKey(latestCount.countedAt);
    const age = daysBetween(day, today);
    const stale = age > STALE_COUNT_DAYS;
    checks.push({
      id: "last-count",
      level: stale ? "look" : "ok",
      headline: `Die Kasse „${latestCount.walletName}“ wurde zuletzt am ${formatAuditDate(latestCount.countedAt)} gezählt.`,
      explain: `Das war ${daysAgoText(day, today)}. Zählt am besten einmal im Monat, damit Unterschiede früh auffallen.`,
      href: "/dashboard/audit/cash",
      linkLabel: "Alle Zählungen ansehen",
    });
  }

  /* 5. Did the counts match the books */
  if (overview.cashCountsCount > 0) {
    const differing = overview.cashCountDifferencesCount;
    const latestDiffers = Boolean(latestCount) && BigInt(latestCount!.differenceMinor) !== BigInt(0);
    checks.push({
      id: "cash-differences",
      level: differing ? (latestDiffers ? "problem" : "look") : "ok",
      headline: differing
        ? `Bei ${number(differing)} von ${plural(overview.cashCountsCount, "Zählung", "Zählungen")} stimmte das Bargeld nicht mit den Buchungen überein.`
        : `Bei ${overview.cashCountsCount === 1 ? "der einen Zählung" : `allen ${number(overview.cashCountsCount)} Zählungen`} stimmte das Bargeld mit den Buchungen überein.`,
      explain: differing
        ? latestDiffers
          ? "Ein Unterschied heißt: Im Kasten war mehr oder weniger Geld, als die Buchungen sagen. Die letzte Zählung hatte eine."
          : "Ein Unterschied heißt: Im Kasten war mehr oder weniger Geld, als die Buchungen sagen. Die letzte Zählung stimmte wieder."
        : "Das Geld im Kasten und die Buchungen passen zusammen.",
      href: differing ? "/dashboard/audit/cash?befund=abweichung" : "/dashboard/audit/cash",
      linkLabel: differing ? "Zählungen mit Unterschied zeigen" : "Alle Zählungen ansehen",
    });
  }

  /* 6. Months that are over but still open (admins only) */
  if (overdueMonths !== undefined) {
    checks.push({
      id: "overdue-months",
      level: overdueMonths ? "look" : "ok",
      headline: overdueMonths
        ? `${plural(overdueMonths, "vergangener Monat ist", "vergangene Monate sind")} noch nicht abgeschlossen.`
        : "Alle vergangenen Monate sind abgeschlossen.",
      explain: "Ein abgeschlossener Monat kann nicht mehr verändert werden. Solange er offen ist, kann noch jemand Buchungen ändern.",
      href: "/dashboard/periods",
      linkLabel: "Monate ansehen",
    });
  }

  /* Problems first, then the ones to look at, then what is fine. The order inside a level stays. */
  return checks
    .map((check, index) => ({ check, index }))
    .sort((a, b) => LEVEL_ORDER[a.check.level] - LEVEL_ORDER[b.check.level] || a.index - b.index)
    .map(({ check }) => check);
}

export type AuditAnswer = {
  level: PlainLevel;
  headline: string;
  summary: string;
  counts: Record<PlainLevel, number>;
  total: number;
};

/** One answer for the whole page: "Ja", "Fast" or "Nein". */
export function buildAuditAnswer(checks: ReadonlyArray<PlainCheck>, options: { includesMonths: boolean }): AuditAnswer {
  const counts: Record<PlainLevel, number> = { ok: 0, look: 0, problem: 0 };
  for (const check of checks) counts[check.level] += 1;
  const level: PlainLevel = counts.problem ? "problem" : counts.look ? "look" : "ok";
  const headline = counts.problem
    ? `Nein, ${counts.problem === 1 ? "ein Punkt ist ein Problem" : `${number(counts.problem)} Punkte sind ein Problem`}.`
    : counts.look
      ? `Fast. ${counts.look === 1 ? "Einen Punkt" : `${number(counts.look)} Punkte`} solltest du dir ansehen.`
      : "Ja, alles in Ordnung.";
  const areas = options.includesMonths ? "Ausgaben und Belege, Kassenzählungen und Monate" : "Ausgaben und Belege und Kassenzählungen";
  const summary = `Geprüft wurden ${number(checks.length)} Punkte: ${areas}. Ob wirklich das richtige Geld im Kasten liegt, zeigt nur eine neue Zählung.`;
  return { level, headline, summary, counts, total: checks.length };
}
