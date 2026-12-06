import { formatEuro } from "@/lib/ledger/format";

/*
 * Turns one row of the change log (table + action + old and new values + names) into a German sentence
 * a class representative can read: "Anna hat die Buchung „Druckkosten“ geändert".
 * It also picks the few fields worth showing behind "Details anzeigen". Only fields on the allow-lists
 * below ever leave the server, so bank identifiers and the like cannot leak through the log.
 */

export type ChangeRow = {
  id: string;
  table_name: string;
  action: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  actor_clerk_user_id: string | null;
  reason: string | null;
  created_at: string;
};

export type ChangeContext = {
  /** Clerk user id -> display name. */
  names: ReadonlyMap<string, string>;
  /** Wallet id -> name, so a cash count can say which Kasse it was. */
  wallets?: ReadonlyMap<string, string>;
  /** Workspace id -> name. */
  workspaces?: ReadonlyMap<string, string>;
};

export type ChangeTopic =
  | "buchungen" | "belege" | "kassen" | "ziele" | "personen" | "sperren" | "einstellungen" | "sponsoring" | "sonstiges";

export const TOPIC_LABEL: Record<ChangeTopic, string> = {
  buchungen: "Buchungen",
  belege: "Belege",
  kassen: "Kassen",
  ziele: "Ziele und Beiträge",
  personen: "Personen",
  sperren: "Sperren",
  einstellungen: "Monate und Einstellungen",
  sponsoring: "Sponsoring",
  sonstiges: "Sonstiges",
};

export type ChangeDetail = { label: string; before: string | null; after: string | null };

export type ChangeDescription = {
  sentence: string;
  topic: ChangeTopic;
  details: ChangeDetail[];
};

type Values = Record<string, unknown>;
type Kind = { topic: ChangeTopic; thing: string; noun: string; named?: ReadonlyArray<string> };

/** thing: the object with its article in the accusative ("die Buchung"); noun: the same word alone. */
const KINDS: Record<string, Kind> = {
  transactions: { topic: "buchungen", thing: "die Buchung", noun: "Buchung", named: ["title"] },
  transaction_corrections: { topic: "buchungen", thing: "eine Korrektur", noun: "Korrektur" },
  transaction_archive_operations: { topic: "buchungen", thing: "eine Archivierung", noun: "Archivierung" },
  receipts: { topic: "belege", thing: "den Beleg", noun: "Beleg", named: ["file_name"] },
  receipt_archive_operations: { topic: "belege", thing: "eine Archivierung von Belegen", noun: "Archivierung" },
  wallets: { topic: "kassen", thing: "die Kasse", noun: "Kasse", named: ["name"] },
  cash_counts: { topic: "kassen", thing: "einen Kassensturz", noun: "Kassensturz" },
  bank_connections: { topic: "kassen", thing: "die Bankverbindung", noun: "Bankverbindung", named: ["institution_name"] },
  connected_accounts: { topic: "kassen", thing: "ein Bankkonto", noun: "Bankkonto" },
  fundraising_goals: { topic: "ziele", thing: "das Ziel", noun: "Ziel", named: ["title"] },
  goal_contributions: { topic: "ziele", thing: "eine Zuordnung zu einem Ziel", noun: "Zuordnung" },
  contribution_plans: { topic: "ziele", thing: "den Beitragsplan", noun: "Beitragsplan", named: ["title"] },
  contribution_dues: { topic: "ziele", thing: "einen Beitrag", noun: "Beitrag" },
  contribution_payments: { topic: "ziele", thing: "eine Beitragszahlung", noun: "Beitragszahlung" },
  committee_memberships: { topic: "personen", thing: "eine Mitgliedschaft", noun: "Mitgliedschaft" },
  workspace_memberships: { topic: "personen", thing: "eine Mitgliedschaft in einem Arbeitsbereich", noun: "Mitgliedschaft" },
  finance_auditors: { topic: "personen", thing: "einen Kassenprüfer", noun: "Kassenprüfer" },
  member_restrictions: { topic: "sperren", thing: "eine Sperre", noun: "Sperre" },
  accounting_periods: { topic: "einstellungen", thing: "den Monat", noun: "Monat" },
  categories: { topic: "einstellungen", thing: "die Kategorie", noun: "Kategorie", named: ["name"] },
  committees: { topic: "einstellungen", thing: "die Klassendaten", noun: "Klassendaten", named: ["name"] },
  committee_settings: { topic: "einstellungen", thing: "die Einstellungen", noun: "Einstellungen" },
  finance_controls: { topic: "einstellungen", thing: "die Prüfregeln", noun: "Prüfregeln" },
  sponsor_companies: { topic: "sponsoring", thing: "die Firma", noun: "Firma", named: ["name"] },
  sponsor_activities: { topic: "sponsoring", thing: "einen Eintrag im Firmenverlauf", noun: "Eintrag" },
  sponsor_packages: { topic: "sponsoring", thing: "das Paket", noun: "Paket", named: ["name"] },
  sponsor_contacts: { topic: "sponsoring", thing: "den Kontakt", noun: "Kontakt", named: ["name"] },
  sponsor_templates: { topic: "sponsoring", thing: "die Vorlage", noun: "Vorlage", named: ["name"] },
  sponsor_documents: { topic: "sponsoring", thing: "das Dokument", noun: "Dokument", named: ["file_name"] },
  sponsoring_settings: { topic: "sponsoring", thing: "die Sponsoring-Einstellungen", noun: "Einstellungen" },
};

const FALLBACK: Kind = { topic: "sonstiges", thing: "einen Eintrag", noun: "Eintrag" };

const VERB: Record<string, string> = { INSERT: "angelegt", UPDATE: "geändert", DELETE: "gelöscht", SOFT_DELETE: "archiviert" };

const text = (value: unknown) => (typeof value === "string" ? value : "");
const quote = (value: string) => `„${value.length > 60 ? `${value.slice(0, 57)}…` : value}“`;

const money = (value: unknown) => {
  const amount = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(amount) ? formatEuro(BigInt(Math.round(amount))) : null;
};

const zone = "Europe/Berlin";
const dateOnly = (value: unknown) => {
  const raw = text(value);
  if (!raw) return null;
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00Z` : raw);
  return Number.isNaN(date.valueOf())
    ? null
    : new Intl.DateTimeFormat("de-DE", { timeZone: zone, day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
};
const dateTime = (value: unknown) => {
  const raw = text(value);
  const date = raw ? new Date(raw) : null;
  return date && !Number.isNaN(date.valueOf())
    ? new Intl.DateTimeFormat("de-DE", { timeZone: zone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date)
    : null;
};
const short = (value: unknown) => {
  const raw = text(value).trim();
  return raw ? (raw.length > 120 ? `${raw.slice(0, 117)}…` : raw) : null;
};
const yesNo = (value: unknown) => (typeof value === "boolean" ? (value ? "Ja" : "Nein") : null);
const lookup = (labels: Record<string, string>) => (value: unknown) => labels[text(value)] ?? null;

const ROLE = lookup({ admin: "Admin", supervisor: "Finanzteam", student: "Mitglied" });
const WORKSPACE_ROLE = lookup({ lead: "Leitung", member: "Mitglied", viewer: "Nur ansehen" });

type Field = { key: string; label: string; show: (value: unknown) => string | null };

/** The only fields that may be shown behind "Details anzeigen", per table. */
const FIELDS: Record<string, ReadonlyArray<Field>> = {
  transactions: [
    { key: "title", label: "Titel", show: short },
    { key: "type", label: "Art", show: lookup({ income: "Einnahme", expense: "Ausgabe", transfer: "Umbuchung" }) },
    { key: "amount_minor", label: "Betrag", show: money },
    { key: "booked_at", label: "Datum", show: dateOnly },
    { key: "status", label: "Stand", show: lookup({ draft: "Entwurf", posted: "Gebucht", soft_deleted: "Archiviert" }) },
    { key: "description", label: "Notiz", show: short },
  ],
  receipts: [
    { key: "file_name", label: "Datei", show: short },
    { key: "review_status", label: "Prüfung", show: lookup({ pending: "Wartet auf Prüfung", approved: "Freigegeben", rejected: "Abgelehnt" }) },
  ],
  wallets: [
    { key: "name", label: "Name", show: short },
    { key: "type", label: "Art", show: lookup({ cash: "Bargeld", manual_bank: "Bankkonto (von Hand geführt)", bank_connected: "Bankkonto (verbunden)" }) },
    { key: "status", label: "Stand", show: lookup({ active: "In Benutzung", archived: "Archiviert" }) },
  ],
  cash_counts: [
    { key: "counted_amount_minor", label: "Gezählt", show: money },
    { key: "book_amount_minor", label: "Laut Buchungen", show: money },
    { key: "difference_minor", label: "Unterschied", show: money },
    { key: "note", label: "Notiz", show: short },
  ],
  fundraising_goals: [
    { key: "title", label: "Name", show: short },
    { key: "target_amount_minor", label: "Zielbetrag", show: money },
    { key: "deadline", label: "Bis", show: dateOnly },
    { key: "status", label: "Stand", show: lookup({ active: "Läuft", completed: "Erreicht", cancelled: "Abgebrochen", archived: "Archiviert" }) },
    { key: "visibility", label: "Sichtbar für", show: lookup({ private: "Nur das Finanzteam", students: "Alle Mitglieder" }) },
  ],
  committee_memberships: [
    { key: "role", label: "Rolle", show: ROLE },
    { key: "status", label: "Stand", show: lookup({ active: "Dabei", invited: "Eingeladen", removed: "Entfernt" }) },
  ],
  workspace_memberships: [{ key: "role", label: "Rolle im Arbeitsbereich", show: WORKSPACE_ROLE }],
  member_restrictions: [
    { key: "kind", label: "Maßnahme", show: lookup({ locked: "Sperre auf Zeit", banned: "Für immer gesperrt (Bann)" }) },
    { key: "reason", label: "Grund", show: short },
    { key: "until_at", label: "Gesperrt bis", show: dateTime },
    { key: "lift_reason", label: "Grund fürs Aufheben", show: short },
  ],
  accounting_periods: [
    { key: "status", label: "Stand", show: lookup({ open: "Offen", locked: "Abgeschlossen" }) },
    { key: "lock_reason", label: "Grund", show: short },
  ],
  categories: [
    { key: "name", label: "Name", show: short },
    { key: "kind", label: "Für", show: lookup({ income: "Einnahmen", expense: "Ausgaben", transfer: "Umbuchungen" }) },
  ],
  committees: [{ key: "name", label: "Name", show: short }],
  finance_controls: [
    { key: "four_eyes", label: "Zweite Person prüft Belege", show: yesNo },
    { key: "receipt_required_above_minor", label: "Beleg nötig ab", show: (value) => (value === null ? "Aus" : money(value)) },
    { key: "cash_count_confirm_above_minor", label: "Kassensturz bestätigen ab", show: (value) => (value === null ? "Aus" : money(value)) },
    { key: "receipt_reminder_days", label: "Erinnerung nach Tagen", show: (value) => (typeof value === "number" ? String(value) : null) },
  ],
  contribution_plans: [
    { key: "title", label: "Name", show: short },
    { key: "amount_minor", label: "Betrag", show: money },
  ],
  contribution_payments: [{ key: "amount_minor", label: "Betrag", show: money }],
};

function pick(row: ChangeRow): { before: Values; after: Values } {
  return { before: row.old_values ?? {}, after: row.new_values ?? {} };
}

function detailsFor(row: ChangeRow): ChangeDetail[] {
  const fields = FIELDS[row.table_name];
  if (!fields) return [];
  const { before, after } = pick(row);
  const details: ChangeDetail[] = [];
  for (const field of fields) {
    const was = field.key in before ? field.show(before[field.key]) : null;
    const now = field.key in after ? field.show(after[field.key]) : null;
    if (row.action === "UPDATE" || row.action === "SOFT_DELETE") {
      if (was !== now) details.push({ label: field.label, before: was, after: now });
    } else if (row.action === "DELETE") {
      if (was) details.push({ label: field.label, before: was, after: null });
    } else if (now) {
      details.push({ label: field.label, before: null, after: now });
    }
  }
  return details;
}

const changed = (row: ChangeRow, key: string) => {
  const { before, after } = pick(row);
  return JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null);
};

/** The word for what a row is about: the title, the file name, or the person's name. */
function subjectOf(row: ChangeRow, kind: Kind): string {
  const values = row.new_values ?? row.old_values ?? {};
  for (const key of kind.named ?? []) {
    const value = text(values[key]).trim();
    if (value) return value;
  }
  if (row.table_name === "accounting_periods" && values.month && values.year) {
    return `${String(values.month).padStart(2, "0")}/${values.year}`;
  }
  return "";
}

const personName = (values: Values, ctx: ChangeContext, key = "clerk_user_id") => ctx.names.get(text(values[key])) ?? "eine Person";

function sentenceFor(row: ChangeRow, kind: Kind, who: string, ctx: ChangeContext): string {
  const { before, after } = pick(row);
  const values = row.new_values ?? row.old_values ?? {};
  const subject = subjectOf(row, kind);
  const named = subject ? `${kind.thing} ${quote(subject)}` : kind.thing;
  const generic = `${who} hat ${named} ${VERB[row.action] ?? "geändert"}`;
  const table = row.table_name;

  if (table === "transactions") {
    const kindWord = lookup({ income: "Einnahme", expense: "Ausgabe", transfer: "Umbuchung" })(values.type);
    const amount = money(values.amount_minor);
    const facts = [kindWord, amount].filter(Boolean).join(", ");
    const withFacts = facts ? `${named} (${facts})` : named;
    if (row.action === "INSERT") return `${who} hat ${withFacts} angelegt`;
    if (row.action === "DELETE") return `${who} hat ${withFacts} gelöscht`;
    if (row.action === "SOFT_DELETE") return `${who} hat ${withFacts} archiviert`;
    if (changed(row, "status")) {
      if (before.status === "soft_deleted") return `${who} hat ${named} wiederhergestellt`;
      if (after.status === "posted") return `${who} hat ${named} gebucht`;
    }
    if (changed(row, "amount_minor")) {
      return `${who} hat ${named} geändert (Betrag: ${money(before.amount_minor) ?? "?"} → ${money(after.amount_minor) ?? "?"})`;
    }
    if (changed(row, "title")) return `${who} hat die Buchung „${text(before.title)}“ umbenannt in ${quote(text(after.title))}`;
    return generic;
  }

  if (table === "receipts") {
    if (row.action === "INSERT") return `${who} hat ${named} hochgeladen`;
    if (row.action === "UPDATE" && changed(row, "review_status")) {
      if (after.review_status === "approved") return `${who} hat ${named} freigegeben`;
      if (after.review_status === "rejected") return `${who} hat ${named} abgelehnt`;
      return `${who} hat ${named} wieder zur Prüfung gestellt`;
    }
    if (row.action === "UPDATE" && changed(row, "transaction_id")) {
      return after.transaction_id ? `${who} hat ${named} mit einer Buchung verknüpft` : `${who} hat die Verknüpfung von ${named} mit einer Buchung gelöst`;
    }
    return generic;
  }

  if (table === "wallets") {
    if (row.action === "UPDATE" && changed(row, "status")) return `${who} hat ${named} ${after.status === "archived" ? "archiviert" : "wieder aktiviert"}`;
    if (row.action === "UPDATE" && changed(row, "name")) return `${who} hat die Kasse „${text(before.name)}“ umbenannt in ${quote(text(after.name))}`;
    return generic;
  }

  if (table === "cash_counts") {
    const wallet = ctx.wallets?.get(text(values.wallet_id));
    const where = wallet ? ` in der Kasse ${quote(wallet)}` : "";
    const counted = money(values.counted_amount_minor);
    const diff = Number(values.difference_minor);
    const result = !Number.isFinite(diff) ? "" : diff === 0 ? ", es stimmt genau" : `, Unterschied ${money(diff)}`;
    if (row.action === "INSERT") return `${who} hat Bargeld gezählt${where}${counted ? `: ${counted}` : ""}${result}`;
    return `${who} hat einen Kassensturz${where} ${VERB[row.action] ?? "geändert"}`;
  }

  if (table === "fundraising_goals" && row.action === "UPDATE" && changed(row, "status")) {
    const status = text(after.status);
    if (status === "completed") return `${who} hat ${named} als erreicht markiert`;
    if (status === "cancelled") return `${who} hat ${named} abgebrochen`;
    if (status === "archived") return `${who} hat ${named} archiviert`;
    if (status === "active") return `${who} hat ${named} wieder geöffnet`;
  }

  if (table === "goal_contributions") {
    if (row.action === "INSERT") return `${who} hat eine Buchung einem Ziel zugeordnet`;
    if (row.action === "DELETE") return `${who} hat die Zuordnung einer Buchung zu einem Ziel entfernt`;
  }

  if (table === "committee_memberships") {
    const person = personName(values, ctx);
    const actorIsPerson = row.actor_clerk_user_id === text(values.clerk_user_id) || !row.actor_clerk_user_id;
    if (row.action === "INSERT") {
      return actorIsPerson ? `${person} ist dabei (Rolle: ${ROLE(values.role) ?? "Mitglied"})` : `${who} hat ${person} aufgenommen (Rolle: ${ROLE(values.role) ?? "Mitglied"})`;
    }
    if (row.action === "UPDATE") {
      if (after.status === "removed" && before.status !== "removed") return `${who} hat ${person} entfernt`;
      if (before.status === "removed" && after.status === "active") return actorIsPerson ? `${person} ist wieder dabei` : `${who} hat ${person} wieder aufgenommen`;
      if (before.status === "invited" && after.status === "active") return `${person} hat die Einladung angenommen`;
      if (changed(row, "role")) return `${who} hat die Rolle von ${person} geändert: von ${ROLE(before.role) ?? text(before.role)} zu ${ROLE(after.role) ?? text(after.role)}`;
    }
    if (row.action === "DELETE") return `${who} hat ${person} aus der Mitgliederliste gelöscht`;
    return `${who} hat bei ${person} etwas geändert`;
  }

  if (table === "workspace_memberships") {
    const person = personName(values, ctx);
    const workspace = ctx.workspaces?.get(text(values.workspace_id));
    const place = workspace ? `im Bereich ${quote(workspace)}` : "in einem Arbeitsbereich";
    if (row.action === "INSERT") return `${who} hat ${person} ${place} hinzugefügt (${WORKSPACE_ROLE(values.role) ?? "Mitglied"})`;
    if (row.action === "DELETE") return `${who} hat ${person} ${place} entfernt`;
    return `${who} hat die Rolle von ${person} ${place} geändert (jetzt: ${WORKSPACE_ROLE(after.role) ?? "?"})`;
  }

  if (table === "finance_auditors") {
    const person = personName(values, ctx);
    if (row.action === "INSERT") return `${who} hat ${person} zum Kassenprüfer gemacht`;
    if (row.action === "DELETE") return `${who} hat ${person} als Kassenprüfer entfernt`;
  }

  if (table === "member_restrictions") {
    const person = personName(values, ctx);
    const banned = values.kind === "banned";
    if (row.action === "INSERT") {
      if (banned) return `${who} hat ${person} dauerhaft gesperrt`;
      const until = dateOnly(values.until_at);
      return `${who} hat ${person} ${until ? `bis ${until} gesperrt` : "gesperrt, bis die Sperre aufgehoben wird"}`;
    }
    if (after.lifted_at && !before.lifted_at) return `${who} hat ${banned ? "den Bann von" : "die Sperre von"} ${person} aufgehoben`;
    return `${who} hat bei der Sperre von ${person} etwas geändert`;
  }

  if (table === "accounting_periods") {
    if (row.action === "UPDATE" && changed(row, "status")) {
      return after.status === "locked" ? `${who} hat ${named} abgeschlossen` : `${who} hat ${named} wieder geöffnet`;
    }
  }

  if (table === "bank_connections" && row.action === "UPDATE" && changed(row, "status")) {
    const status = text(after.status);
    if (status === "revoked" || status === "disconnected") return `${who} hat ${named} getrennt`;
    if (status === "active") return `${who} hat ${named} verbunden`;
  }

  if (table === "finance_controls") return `${who} hat die Prüfregeln geändert`;

  return generic;
}

/** The sentence for one log row, in the voice of the person who did it. */
export function describeChange(row: ChangeRow, ctx: ChangeContext): ChangeDescription {
  const kind = KINDS[row.table_name] ?? FALLBACK;
  const actor = row.actor_clerk_user_id ? ctx.names.get(row.actor_clerk_user_id) ?? "Jemand" : "Das System";
  return {
    sentence: sentenceFor(row, kind, actor, ctx),
    topic: kind.topic,
    details: detailsFor(row),
  };
}
