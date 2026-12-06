import { fillTemplate } from "@/features/sponsoring/templates/fill";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

/** Everything one printed offer says. Nothing in here is filled in behind the writer's back. */
export type OfferModel = {
  /** The day on the letter, "yyyy-mm-dd". Decided when the person opens the offer, not on every render. */
  day: string;
  company: string;
  contactName: string;
  packageName: string;
  amountMinor: number;
  /** One benefit per line. */
  benefits: string;
  intro: string;
  sender: string;
  /** Optional line under the sender, for example the class or school. */
  organisation: string;
  /** Optional: how to reach the team with questions. */
  reach: string;
};

export const DEFAULT_OFFER_INTRO = "wir sind der Abschlussjahrgang unserer Schule und planen unseren gemeinsamen Abschluss. Gern möchten wir Ihnen unser Sponsoring-Angebot vorstellen.";
export const OFFER_CLOSING = "Wir freuen uns auf Ihre Rückmeldung und beantworten Ihre Fragen gern.";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ESCAPES[character]);

/** The benefits as separate lines, without list markers somebody typed in front of them. */
export function offerBenefitLines(benefits: string) {
  return benefits
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-–—•*·]\s+)/, "").trim())
    .filter(Boolean);
}

const paragraphs = (text: string) => text
  .split(/\r?\n\s*\r?\n/)
  .map((block) => block.trim())
  .filter(Boolean)
  .map((block) => `<p>${escapeHtml(block).replace(/\r?\n/g, "<br>")}</p>`)
  .join("");

export function offerTitle(model: Pick<OfferModel, "company" | "packageName">) {
  return `Sponsoring-Angebot ${model.packageName} für ${model.company}`.trim();
}

/** The salutation, in the same words the templates use. */
export const offerSalutation = (contactName: string) => `${fillTemplate("{{anrede}}", { ansprechperson: contactName })},`;

const STYLE = `
@page { size: A4; margin: 20mm; }
* { box-sizing: border-box; }
html { color-scheme: light; }
body { margin: 0; background: #fff; color: #111; font: 11pt/1.55 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sheet { max-width: 170mm; margin: 0 auto; padding: 14mm 6mm; }
p { margin: 0 0 3.5mm; overflow-wrap: anywhere; }
.top { display: flex; justify-content: space-between; gap: 8mm; align-items: flex-start; margin-bottom: 12mm; }
.kicker { margin: 0; font-size: 9pt; letter-spacing: .08em; text-transform: uppercase; color: #555; }
h1 { margin: 1mm 0 0; font-size: 20pt; line-height: 1.2; }
.date { margin: 0; white-space: nowrap; color: #333; }
.to { margin-bottom: 9mm; }
.offer { margin: 7mm 0; padding: 6mm 7mm; border: 1.5pt solid #111; border-radius: 3mm; break-inside: avoid; }
.offer h2 { margin: 0; font-size: 14pt; }
.price { margin: 1mm 0 4mm; font-size: 22pt; font-weight: 700; }
.offer .label { margin: 0 0 1.5mm; font-size: 9pt; letter-spacing: .06em; text-transform: uppercase; color: #555; }
ul { margin: 0; padding-left: 5mm; }
li { margin-bottom: 1.5mm; overflow-wrap: anywhere; }
.sign { margin-top: 8mm; break-inside: avoid; }
.sign p { margin: 0; }
.sign .name { margin-top: 12mm; font-weight: 600; }
.reach { margin-top: 10mm; padding-top: 4mm; border-top: .75pt solid #bbb; font-size: 9.5pt; color: #333; }
@media screen and (max-width: 520px) {
  .sheet { padding: 6mm 4mm; }
  .top { flex-direction: column; gap: 3mm; }
  .date { white-space: normal; }
}
`;

/**
 * One self-contained page that prints or saves as PDF through the browser's print dialog.
 * Every value is escaped, so a company called "<b>x</b>" prints as text.
 */
export function buildOfferHtml(model: OfferModel) {
  const benefits = offerBenefitLines(model.benefits);
  const title = offerTitle(model);
  const sender = model.sender.trim();
  const organisation = model.organisation.trim();
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body><main class="sheet">`
    + `<div class="top"><div><p class="kicker">Sponsoring</p><h1>Unser Angebot für Sie</h1></div><p class="date">${escapeHtml(formatGermanDate(model.day))}</p></div>`
    + `<div class="to"><p><strong>${escapeHtml(model.company)}</strong>${model.contactName.trim() ? `<br>${escapeHtml(model.contactName.trim())}` : ""}</p></div>`
    + `<p>${escapeHtml(offerSalutation(model.contactName))}</p>`
    + paragraphs(model.intro)
    + `<section class="offer" aria-label="Angebot"><p class="label">Ihr Paket</p><h2>${escapeHtml(model.packageName)}</h2><p class="price">${escapeHtml(formatEuro(model.amountMinor))}</p>`
    + (benefits.length ? `<p class="label">Das bekommen Sie dafür</p><ul>${benefits.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>` : "")
    + `</section>`
    + `<p>${escapeHtml(OFFER_CLOSING)}</p>`
    + `<div class="sign"><p>Mit freundlichen Grüßen</p>${sender ? `<p class="name">${escapeHtml(sender)}</p>` : ""}${organisation ? `<p>${escapeHtml(organisation)}</p>` : ""}</div>`
    + (model.reach.trim() ? `<div class="reach">${paragraphs(`Bei Fragen erreichen Sie uns so:\n${model.reach}`)}</div>` : "")
    + `</main></body></html>`;
}
