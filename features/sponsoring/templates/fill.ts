import { formatEuro } from "@/lib/ledger/format";

export type TemplateValues = {
  firma?: string | null;
  ansprechperson?: string | null;
  paket?: string | null;
  pledgedMinor?: number | null;
  askedMinor?: number | null;
  absender?: string | null;
};

const clean = (value: string | null | undefined) => value?.trim() ?? "";

const PLACEHOLDER = /\{\{(firma|ansprechperson|anrede|paket|betrag|absender)\}\}/g;

const GAP_LABELS: Record<string, string> = { firma: "Firma", ansprechperson: "Ansprechperson", paket: "Paket", betrag: "Betrag", absender: "Absender" };

function replacementsFor(values: TemplateValues) {
  const contact = clean(values.ansprechperson);
  const amount = values.pledgedMinor !== null && values.pledgedMinor !== undefined
    ? formatEuro(values.pledgedMinor)
    : values.askedMinor !== null && values.askedMinor !== undefined
      ? formatEuro(values.askedMinor)
      : "";
  return {
    firma: clean(values.firma),
    ansprechperson: contact,
    anrede: contact ? `Guten Tag ${contact}` : "Sehr geehrte Damen und Herren",
    paket: clean(values.paket),
    betrag: amount,
    absender: clean(values.absender),
  } as Record<string, string>;
}

/** What a text asks for that is not known yet, so a letter does not go out with a hole in it. */
export function missingPlaceholders(text: string, values: TemplateValues = {}) {
  const replacements = replacementsFor(values);
  const used = [...text.matchAll(PLACEHOLDER)].map((match) => match[1]);
  return [...new Set(used)].filter((key) => replacements[key] === "").map((key) => GAP_LABELS[key]);
}

/** A mail link that only opens the person's own mail program. Line breaks must travel as CRLF. */
export function buildMailto(email: string, subject: string, body: string) {
  const address = encodeURIComponent(email.trim()).replace(/%40/g, "@");
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, "\r\n"))}`;
}

/** Replaces the known, exact placeholders and leaves every other token as written. */
export function fillTemplate(text: string, values: TemplateValues = {}) {
  const replacements = replacementsFor(values);
  return text.replace(PLACEHOLDER, (match, key: string, offset: number, source: string) => {
    if (source[offset - 1] === "{" || source[offset + match.length] === "}") return match;
    return replacements[key] ?? match;
  });
}
