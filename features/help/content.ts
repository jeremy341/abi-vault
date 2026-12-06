import type { AppRole } from "@/features/auth/permissions";

/*
 * The text of the Hilfe page and of the small "?" hints. Plain data in plain German ("du"), no JSX,
 * so it can be tested and shown anywhere. Which page a link opens is decided by `links.ts`:
 * a link is shown only to someone who may open that page.
 */

export type HelpRole = AppRole;

export type HelpIcon =
  | "compass" | "wallet" | "pencil" | "receipt" | "coins" | "calendar"
  | "search" | "target" | "building" | "users" | "eye-off" | "question" | "book";

export type HelpLink = { label: string; href: string };

export type HelpList = {
  /** Heading above the list; the glossary has none. */
  title?: string;
  items: ReadonlyArray<{ term: string; meaning: string }>;
};

export type HelpTopic = {
  /** Also the anchor: /dashboard/help#belege. Lower case, no spaces. */
  id: string;
  title: string;
  /** One or two short sentences. Shown under the title and inside the "?" hint. */
  summary: string;
  icon: HelpIcon;
  /** Who sees this topic. */
  roles: readonly HelpRole[];
  body: readonly string[];
  /** "So geht's": numbered, one action per step. */
  steps?: readonly string[];
  /** An extra sentence only for people with this class role. */
  roleNotes?: Partial<Record<HelpRole, string>>;
  lists?: readonly HelpList[];
  qa?: ReadonlyArray<{ question: string; answer: string }>;
  /** "Das kannst du hier tun". Whether a link is shown depends on what the viewer may open. */
  links: readonly HelpLink[];
  /** Words people might type into the search field instead of the title. */
  keywords: string;
  /** Small drawing above the text. */
  figure?: "roles";
};

const EVERYONE = ["admin", "supervisor", "student"] as const satisfies readonly HelpRole[];
const COMMITTEE = ["admin", "supervisor"] as const satisfies readonly HelpRole[];

export const HOME_SCREEN_TOPIC = "home-bildschirm";

export const HELP_TOPICS: readonly HelpTopic[] = [
  {
    id: "was-ist-abi-vault",
    title: "Was ist Abi Vault?",
    summary: "Abi Vault ist der gemeinsame Ort für das Geld eurer Klasse: Es zeigt, woher das Geld kam und wohin es gegangen ist.",
    icon: "compass",
    roles: EVERYONE,
    body: [
      "Früher standen die Zahlen in Tabellen, im Klassenchat und auf Zetteln in der Kassenbox. Hier steht alles an einer Stelle.",
      "Im Bereich Finanzen wird das Geld der Klasse verwaltet. Andere Teams, zum Beispiel das Sponsoring, haben ihren eigenen Bereich neben Finanzen.",
      "Abi Vault ist keine Bank. Es bewegt kein Geld. Es hält fest, was ihr gebucht habt, und macht es für alle nachvollziehbar.",
    ],
    roleNotes: {
      student: "Du darfst alles ansehen, was für die Klasse offen sein soll: Ziele, Summen und die freigegebenen Buchungen. Ändern kannst du nichts.",
      supervisor: "Du darfst Buchungen anlegen, Belege hochladen und prüfen und die Kassen verwalten.",
      admin: "Du darfst alles, auch Monate abschließen und Zugänge vergeben.",
    },
    links: [
      { label: "Zur Übersicht", href: "/dashboard" },
      { label: "Buchungen ansehen", href: "/dashboard/transactions" },
    ],
    keywords: "start anfang erklärung überblick einführung",
  },
  {
    id: HOME_SCREEN_TOPIC,
    title: "App auf den Home-Bildschirm",
    summary: "Öffne Abi Vault direkt vom Home-Bildschirm deines iPhones oder iPads.",
    icon: "compass",
    roles: EVERYONE,
    body: ["Öffne Abi Vault in Safari."],
    steps: ["Tippe auf „Teilen“.", "Tippe auf „Zum Home-Bildschirm“."],
    links: [],
    keywords: "app installieren home bildschirm startbildschirm iphone ipad safari",
  },
  {
    id: "klassenkasse",
    title: "Die Klassenkasse in zwei Minuten",
    summary: "Geld kommt rein (Einnahmen), Geld geht raus (Ausgaben). Zu jeder Ausgabe gehört ein Beleg.",
    icon: "wallet",
    roles: EVERYONE,
    body: [
      "Alles, was in die Klasse hereinkommt, ist eine Einnahme: Beiträge, Spenden, Erlöse vom Kuchenverkauf, Sponsorengeld.",
      "Alles, was die Klasse bezahlt, ist eine Ausgabe: der Saal, die Druckkosten, die Abizeitung.",
      "Jede Einnahme und jede Ausgabe ist eine Buchung. Der Kassenstand ist das, was übrig bleibt, wenn man Ausgaben von Einnahmen abzieht. Er kommt immer aus den Buchungen und wird nie von Hand eingetragen.",
      "Das Bargeld liegt in einer Kasse, zum Beispiel einer Kassenbox oder auf dem Klassenkonto. Es kann mehrere Kassen geben.",
    ],
    steps: [
      "Geld kommt an: Das ist eine Einnahme.",
      "Es liegt in einer Kasse.",
      "Geld wird bezahlt: Das ist eine Ausgabe, mit einem Beleg als Nachweis.",
      "Ab und zu wird die Kasse gezählt und mit dem Stand in Abi Vault verglichen.",
    ],
    links: [
      { label: "Übersicht der Klasse", href: "/dashboard" },
      { label: "Auswertung mit Diagrammen", href: "/dashboard/reports" },
      { label: "Kassen ansehen", href: "/dashboard/funds" },
    ],
    keywords: "kassenstand geld einnahmen ausgaben buchung überblick kassenbox",
  },
  {
    id: "buchung-erfassen",
    title: "Einnahme oder Ausgabe erfassen",
    summary: "Jede Einnahme und jede Ausgabe wird als Buchung eingetragen: mit Betrag, Datum, Titel und der Kasse, aus der das Geld kommt oder in die es geht.",
    icon: "pencil",
    roles: COMMITTEE,
    body: [
      "Trag eine Buchung am besten gleich ein, wenn das Geld bewegt wurde. Dann vergisst du keine Einzelheit.",
      "Einen Fehler kannst du ändern, solange der Monat noch offen ist. Ist der Monat abgeschlossen, bleibt die Buchung so, wie sie ist.",
    ],
    steps: [
      "Öffne Buchungen und tippe auf „Einnahme erfassen“ oder „Ausgabe erfassen“.",
      "Gib Betrag, Datum und einen Titel ein, den die Klasse versteht, zum Beispiel „Druckkosten Abizeitung“.",
      "Wähle die Kasse, aus der das Geld kommt oder in die es geht.",
      "Speichern. Bei einer Ausgabe lädst du danach den Beleg hoch.",
    ],
    roleNotes: {
      supervisor: "Fehlerhafte Buchungen im offenen Monat darfst du ändern oder entfernen.",
      admin: "Wenn ein Monat abgeschlossen ist, kannst nur du ihn wieder öffnen.",
    },
    links: [
      { label: "Buchungen öffnen", href: "/dashboard/transactions" },
      { label: "Erstattungen", href: "/dashboard/reimbursements" },
    ],
    keywords: "transaktion erfassen neue buchung betrag titel kategorie einnahme ausgabe eintragen",
  },
  {
    id: "belege",
    title: "Belege: warum und wie",
    summary: "Ein Beleg ist der Nachweis für eine Ausgabe, zum Beispiel ein Foto der Rechnung oder des Kassenbons.",
    icon: "receipt",
    roles: COMMITTEE,
    body: [
      "Mit Belegen kann die Klasse später zeigen, wofür das Geld ausgegeben wurde. Das schützt alle, auch dich.",
      "Ab einem Betrag, den die Klasse festlegt, braucht eine Ausgabe einen freigegebenen Beleg. Wie hoch die Grenze ist, steht in den Einstellungen. Die Grenze kann auch ausgeschaltet sein.",
      "Ein hochgeladener Beleg wartet erst auf Prüfung. Dann wird er freigegeben oder abgelehnt. Wer den Beleg hochgeladen hat, sollte ihn nicht selbst freigeben, damit immer eine zweite Person hinschaut.",
      "Belege können private Daten enthalten. Deshalb sehen Schüler sie nicht.",
    ],
    steps: [
      "Fotografiere den Beleg gerade und mit gutem Licht, bevor er knittert oder verblasst.",
      "Öffne Belege und tippe auf „Beleg hochladen“.",
      "Ordne den Beleg der passenden Ausgabe zu.",
      "Eine zweite Person prüft ihn und gibt ihn frei.",
    ],
    links: [
      { label: "Belege öffnen", href: "/dashboard/receipts" },
      { label: "Buchungen öffnen", href: "/dashboard/transactions" },
    ],
    keywords: "quittung rechnung kassenbon foto hochladen freigeben ablehnen belegpflicht",
  },
  {
    id: "kasse-zaehlen",
    title: "Kasse zählen",
    summary: "Beim Kassensturz zählst du das Bargeld in der Kasse und trägst die Summe ein. Abi Vault zeigt dir, ob sie zum Stand in den Buchungen passt.",
    icon: "coins",
    roles: COMMITTEE,
    body: [
      "Zählen schützt vor Überraschungen. Fehlt Geld oder liegt zu viel in der Kasse, merkt ihr es früh.",
      "Passen die Summen nicht zusammen, ist das kein Weltuntergang. Meist wurde etwas nicht gebucht. Suche zuerst nach einer fehlenden Buchung oder einem Beleg und frage im Team nach.",
      "Jede Zählung wird gespeichert, damit nachvollziehbar bleibt, wer wann gezählt hat.",
    ],
    steps: [
      "Öffne Kassen und wähle die Kasse, die du zählst.",
      "Tippe auf „Kasse zählen“.",
      "Gib ein, wie viele Scheine und Münzen jeder Sorte in der Kasse liegen. Oder trag nur den Gesamtbetrag ein.",
      "Speichere. Du siehst sofort, ob der Betrag zum Buchungsstand passt.",
    ],
    links: [{ label: "Kassen öffnen", href: "/dashboard/funds" }],
    keywords: "kassensturz bargeld zählen abweichung differenz bestand kassenbox",
  },
  {
    id: "monat-abschliessen",
    title: "Monat abschließen",
    summary: "Wenn ein Monat abgeschlossen ist, lassen sich seine Buchungen nicht mehr ändern. So bleibt der Stand für immer so, wie ihr ihn geprüft habt.",
    icon: "calendar",
    roles: ["admin"],
    body: [
      "Schließe einen Monat erst ab, wenn alle Buchungen eingetragen sind, alle Belege geprüft wurden und die Kasse gezählt ist.",
      "Nach dem Abschließen kann niemand mehr eine Buchung dieses Monats ändern oder löschen. Auch du nicht.",
      "Du kannst den Monat wieder öffnen, wenn doch etwas fehlt. Dafür musst du einen Grund aufschreiben. Er bleibt gespeichert, damit alle nachvollziehen können, warum.",
    ],
    steps: [
      "Öffne den Monatsabschluss und wähle den Monat, der fällig ist.",
      "Sieh dir den Abschluss-Check an: Er zeigt, was noch offen ist.",
      "Schließe den Monat ab. Die Seite fragt dich vorher noch einmal und sagt dir, was dann passiert.",
    ],
    links: [{ label: "Monatsabschluss öffnen", href: "/dashboard/periods" }],
    keywords: "zeitraum sperren periode abschluss monatsabschluss festschreiben",
  },
  {
    id: "pruefung",
    title: "Prüfung",
    summary: "Prüfen heißt nachsehen, ob alles stimmt, und nichts ändern. In der Prüfung können Kassenprüfer die Zahlen ansehen, ohne etwas zu verändern.",
    icon: "search",
    roles: EVERYONE,
    body: [
      "Kassenprüfer sind Personen, denen die Klasse vertraut und die das Geld kontrollieren. Ein Administrator kann dafür auch einen Schüler bestimmen.",
      "Die Prüfung zeigt Buchungen, Belege und Kassenzählungen und einen Änderungsverlauf: wer was wann geändert hat. Sie ist nur zum Lesen.",
      "Bankverbindungen und Kontostände sind in der Prüfung nicht zu sehen.",
    ],
    roleNotes: {
      student: "Wenn dich ein Administrator als Kassenprüfer eingetragen hat, siehst du die Prüfung in der Navigation. Sonst ist sie für dich nicht da.",
      supervisor: "Die Prüfung ist Administratoren und Kassenprüfern vorbehalten.",
    },
    links: [
      { label: "Prüfung öffnen", href: "/dashboard/audit" },
      { label: "Änderungsverlauf", href: "/dashboard/audit/log" },
    ],
    keywords: "kassenprüfung kassenprüfer audit protokoll verlauf kontrolle",
  },
  {
    id: "ziele-beitraege",
    title: "Ziele und Beiträge",
    summary: "Ein Ziel ist etwas, wofür die Klasse spart, zum Beispiel der Abiball. Ein Beitrag ist das Geld, das jede Person dazu gibt.",
    icon: "target",
    roles: EVERYONE,
    body: [
      "Bei jedem Ziel siehst du, wie viel schon da ist und wie viel noch fehlt. So weiß jeder, wofür er spart.",
      "Bei den Beiträgen siehst du, was du selbst schon gezahlt hast und was noch offen ist. Das Komitee sieht, wer schon gezahlt hat.",
    ],
    roleNotes: {
      student: "Du siehst deinen eigenen Beitrag. Die Beiträge der anderen sieht nur das Komitee, also Administratoren und Supervisor.",
      supervisor: "Du darfst Ziele anlegen und Beitragszahlungen eintragen.",
      admin: "Du darfst Ziele anlegen und Beitragszahlungen eintragen.",
    },
    links: [
      { label: "Ziele ansehen", href: "/dashboard/goals" },
      { label: "Beiträge ansehen", href: "/dashboard/contributions" },
    ],
    keywords: "sparziel finanzierung ball abiball schüler zahlung offen bezahlt",
  },
  {
    id: "sponsoring",
    title: "Sponsoring",
    summary: "Im Sponsoring sammelt das Team Firmen, die die Klasse unterstützen könnten, und behält im Blick, wer schon zugesagt hat.",
    icon: "building",
    roles: EVERYONE,
    body: [
      "Sponsoring ist ein eigener Bereich neben Finanzen. Wer dort mitarbeitet, steht im Sponsoring-Team und hat dort eine eigene Rolle.",
      "Du siehst den Bereich nur, wenn du im Sponsoring-Team bist oder Administrator. Er ist unabhängig von deiner Rolle in Finanzen: Ein Schüler im Sponsoring-Team kann dort Firmen eintragen und sieht in Finanzen trotzdem nur die offene Übersicht.",
      "Eine Zusage einer Firma ist noch keine Einnahme. Erst wenn das Geld bei der Klasse ankommt, wird es in Finanzen gebucht.",
    ],
    links: [
      { label: "Sponsoring öffnen", href: "/dashboard/w/sponsoring" },
      { label: "Firmen ansehen", href: "/dashboard/w/sponsoring/companies" },
      { label: "Aufgaben ansehen", href: "/dashboard/w/sponsoring/tasks" },
    ],
    keywords: "firmen sponsoren pakete zusage pipeline kontakt team",
  },
  {
    id: "rollen",
    title: "Wer darf was?",
    summary: "Jede Person hat eine Rolle. Die Rolle bestimmt, was sie sehen und ändern darf.",
    icon: "users",
    roles: EVERYONE,
    figure: "roles",
    body: [
      "Es gibt zwei Arten von Rollen. Die Klassenrolle gilt für Finanzen, die ganze Kasse der Klasse. Die Teamrolle gilt in einem anderen Bereich wie dem Sponsoring.",
      "Beide sind unabhängig voneinander. Du kannst in Finanzen nur Schüler sein und im Sponsoring-Team trotzdem mitarbeiten.",
    ],
    lists: [
      {
        title: "Klassenrollen (Finanzen)",
        items: [
          { term: "Administrator", meaning: "Darf alles: buchen, Belege prüfen, Monate abschließen, Personen und Zugänge verwalten. Hat in jedem Team automatisch die Leitung." },
          { term: "Supervisor", meaning: "So heißt in der App eine Person im Finanzteam. Sie darf buchen, Belege hochladen und prüfen und Kassen zählen. Monate abschließen und Zugänge vergeben darf sie nicht." },
          { term: "Student", meaning: "Darf ansehen, was für alle offen ist: Ziele, Summen, freigegebene Buchungen und den eigenen Beitrag. Ändern darf ein Student nichts." },
        ],
      },
      {
        title: "Teamrollen (zum Beispiel Sponsoring)",
        items: [
          { term: "Leitung", meaning: "Darf alles im Team, auch archivieren, Pakete verwalten und Mitglieder ins Team holen." },
          { term: "Mitglied", meaning: "Darf Einträge ansehen, anlegen und ändern." },
          { term: "Lesezugriff", meaning: "Darf nur ansehen." },
        ],
      },
    ],
    links: [
      { label: "Personen ansehen", href: "/dashboard/people" },
      { label: "Sperren und Verlauf öffnen", href: "/dashboard/admin" },
      { label: "Team im Sponsoring", href: "/dashboard/w/sponsoring/team" },
    ],
    keywords: "rollen rechte berechtigung admin administrator supervisor student leitung mitglied lesezugriff zugang",
  },
  {
    id: "datenschutz",
    title: "Beträge verbergen und Datenschutz",
    summary: "Mit „Beträge verbergen“ machst du alle Zahlen auf deinem Gerät unscharf, damit niemand mitliest, wenn du den Bildschirm zeigst.",
    icon: "eye-off",
    roles: EVERYONE,
    body: [
      "„Beträge verbergen“ wirkt nur auf deinem Gerät und nur, solange du es eingeschaltet lässt. Für andere ändert sich nichts. Beim Drucken und bei Exporten stehen die echten Zahlen.",
      "Du findest den Schalter in der Seitenleiste, auf dem Handy unter „Mehr“. In der Schnellsuche heißt er ebenfalls „Beträge verbergen“.",
      "Was Schüler sehen: Ziele, Summen, ihren eigenen Beitrag und die Buchungen, die für die Klasse freigegeben sind.",
      "Was Schüler nicht sehen: Belege, Kassen und ihre Zählungen, Bankverbindungen und Kontostände, die Verwaltung der Personen.",
    ],
    links: [{ label: "Übersicht öffnen", href: "/dashboard" }],
    keywords: "privat unscharf verstecken sichtschutz geld daten schüler sehen sichtbar privatsphäre",
  },
  {
    id: "fragen",
    title: "Häufige Fragen",
    summary: "Kurze Antworten auf Dinge, die sich fast alle am Anfang fragen.",
    icon: "question",
    roles: EVERYONE,
    body: [],
    qa: [
      {
        question: "Ich habe mich vertan. Was jetzt?",
        answer: "Ist der Monat noch offen, kann das Komitee die Buchung ändern. Ist er abgeschlossen, muss ein Administrator ihn erst wieder öffnen. Änderungen stehen im Änderungsverlauf.",
      },
      {
        question: "Warum sehe ich manche Seiten nicht?",
        answer: "Jede Person sieht nur die Seiten, die zu ihrer Rolle passen. Die Seiten, die für dich nicht da sind, brauchst du nicht. Wenn du denkst, dass dir eine fehlt, frag einen Administrator.",
      },
      {
        question: "Muss ich für jede Ausgabe einen Beleg haben?",
        answer: "Ab einem Betrag, den die Klasse festlegt, ja. Es ist trotzdem gut, immer einen Beleg aufzuheben.",
      },
      {
        question: "Wer sieht, was ich gebucht habe?",
        answer: "Zu jeder Buchung wird gespeichert, wer sie angelegt hat. Das Komitee kann es sehen, damit alles nachvollziehbar bleibt. Schüler sehen die Titel, Beträge und Summen der freigegebenen Buchungen.",
      },
      {
        question: "Kann Abi Vault Geld überweisen?",
        answer: "Nein. Abi Vault bewegt nie Geld und ersetzt keine Bank. Auch die Bankverbindung liest nur mit und schlägt Buchungen vor. Gebucht wird erst, wenn eine Person zustimmt.",
      },
    ],
    links: [],
    keywords: "fragen antworten hilfe fehler problem",
  },
  {
    id: "glossar",
    title: "Glossar: die wichtigsten Wörter",
    summary: "Hier steht, was die Wörter in Abi Vault bedeuten.",
    icon: "book",
    roles: EVERYONE,
    body: [],
    lists: [
      {
        items: [
          { term: "Komitee", meaning: "Das Finanzteam der Klasse: Administratoren und Supervisor." },
          { term: "Einnahme", meaning: "Geld, das zur Klasse kommt." },
          { term: "Ausgabe", meaning: "Geld, das die Klasse bezahlt." },
          { term: "Buchung", meaning: "Der Eintrag zu einer Einnahme oder Ausgabe, mit Betrag, Datum und Titel." },
          { term: "Beleg", meaning: "Der Nachweis für eine Ausgabe, zum Beispiel ein Foto der Rechnung." },
          { term: "Kasse", meaning: "Ein Ort, an dem Geld der Klasse liegt, zum Beispiel eine Kassenbox oder das Klassenkonto." },
          { term: "Kassensturz", meaning: "Das Bargeld in einer Kasse zählen und mit dem Stand in Abi Vault vergleichen." },
          { term: "Zeitraum", meaning: "Ein Monat in der Buchhaltung. Ein abgeschlossener Zeitraum kann nicht mehr geändert werden." },
          { term: "Monat abschließen", meaning: "Den Monat festschreiben. Danach lassen sich seine Buchungen nicht mehr ändern." },
          { term: "Prüfung", meaning: "Der Bereich, in dem Kassenprüfer nachsehen, ob alles stimmt. Nur zum Lesen." },
          { term: "Änderungsverlauf", meaning: "Die Liste, wer wann was geändert hat." },
          { term: "Ziel", meaning: "Etwas, wofür die Klasse spart, mit einem Betrag und einem Datum." },
          { term: "Beitrag", meaning: "Das Geld, das eine Person für die Klasse zahlt." },
          { term: "Bankverbindung", meaning: "Das Klassenkonto bei einer Bank. Abi Vault darf es nur lesen, wenn jemand aus dem Finanzteam zugestimmt hat." },
          { term: "Erstattung", meaning: "Geld, das jemand für die Klasse ausgelegt hat und zurückbekommt." },
        ],
      },
    ],
    links: [],
    keywords: "begriffe wörter bedeutung erklärung wörterbuch",
  },
];

export function findTopic(id: string): HelpTopic | undefined {
  return HELP_TOPICS.find((topic) => topic.id === id);
}

/** Only the topics that fit this person's class role. */
export function topicsForRole(role: HelpRole | null): HelpTopic[] {
  if (!role) return HELP_TOPICS.filter((topic) => topic.roles.length === EVERYONE.length);
  return HELP_TOPICS.filter((topic) => topic.roles.includes(role));
}
