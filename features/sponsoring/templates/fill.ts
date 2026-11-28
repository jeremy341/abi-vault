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

/** Replaces the known, exact placeholders and leaves every other token as written. */
export function fillTemplate(text: string, values: TemplateValues = {}) {
  const contact = clean(values.ansprechperson);
  const amount = values.pledgedMinor !== null && values.pledgedMinor !== undefined
    ? formatEuro(values.pledgedMinor)
    : values.askedMinor !== null && values.askedMinor !== undefined
      ? formatEuro(values.askedMinor)
      : "";
  const replacements: Record<string, string> = {
    firma: clean(values.firma),
    ansprechperson: contact,
    anrede: contact ? `Guten Tag ${contact}` : "Sehr geehrte Damen und Herren",
    paket: clean(values.paket),
    betrag: amount,
    absender: clean(values.absender),
  };

  return text.replace(/\{\{(firma|ansprechperson|anrede|paket|betrag|absender)\}\}/g, (match, key: string, offset: number, source: string) => {
    if (source[offset - 1] === "{" || source[offset + match.length] === "}") return match;
    return replacements[key] ?? match;
  });
}
