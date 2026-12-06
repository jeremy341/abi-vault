import { INVITE_LINK_LIMITS, type InviteLinkRole } from "@/features/people/schemas/invite-links";
import { ROLE_LABEL, canDo, joinWords } from "@/features/people/roles";

const day = (value: string) =>
  new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));

/** How long a link works, in a sentence for the person who creates it. */
export function inviteLinkRule(role: InviteLinkRole) {
  const { days, uses } = INVITE_LINK_LIMITS[role];
  const who = uses === 1 ? "nur für eine Person" : `für bis zu ${uses} Personen`;
  return `Der Link gilt ${days} Tage und ${who}.`;
}

/**
 * A ready-to-send invitation in German. Nothing is sent by the app: the person copies it or opens the
 * share sheet and sends it themselves, so they decide who gets the link.
 */
export function buildInviteMessage({ role, url, expiresAt }: { role: InviteLinkRole; url: string; expiresAt: string }) {
  const { uses } = INVITE_LINK_LIMITS[role];
  const may = joinWords(canDo(role === "admin" ? "admin" : "supervisor").filter((text) => text !== "Ziele und Summen ansehen"));
  const lines = [
    "Hallo! Du bist zu Abi Vault eingeladen. Dort führen wir die Kasse für unsere Klasse.",
    "",
    `So kommst du rein: Öffne diesen Link und melde dich an (er gilt bis ${day(expiresAt)}):`,
    url,
    "",
    `Du bekommst die Rolle „${ROLE_LABEL[role]}“. Damit darfst du: ${may}.`,
    uses === 1 ? "Der Link funktioniert nur ein Mal, bitte gib ihn nicht weiter." : "Bitte gib den Link nur an Leute aus unserer Klasse weiter.",
  ];
  return lines.join("\n");
}
