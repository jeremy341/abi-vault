import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Camera,
  Check,
  CircleHelp,
  Eye,
  FileText,
  Lock,
  Paperclip,
  Pencil,
  Search,
  Settings2,
  Target,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import { AbiMark } from "@/components/AbiMark";
import type { SponsoringLevel, TourPictureSpec } from "@/features/onboarding/tour";

/*
 * One quiet drawing per step. Plain markup and icons, in the theme's own colours, so they follow
 * light and dark. They are decoration: the step's text says the same, so screen readers skip them.
 * Nothing here shows an amount or a name; where there is an example, it says "Beispiel".
 */

function Node({ icon: Icon, label, strong }: { icon: LucideIcon; label: string; strong?: boolean }) {
  return (
    <span className="onb-node" data-strong={strong || undefined}>
      <Icon aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function Flow() {
  return (
    <div className="onb-flow">
      <div className="onb-flow-line">
        <Node icon={ArrowDownLeft} label="Einnahmen" />
        <ArrowRight className="onb-arrow" aria-hidden="true" />
        <Node icon={WalletCards} label="Kasse" strong />
        <ArrowRight className="onb-arrow" aria-hidden="true" />
        <Node icon={ArrowUpRight} label="Ausgaben" />
      </div>
      <div className="onb-flow-receipt">
        <span className="onb-chip"><Paperclip aria-hidden="true" />Beleg</span>
        <span className="onb-flow-note">zu jeder Ausgabe</span>
      </div>
    </div>
  );
}

function Booking() {
  return (
    <div className="onb-example">
      <p className="onb-caption">Beispiel</p>
      <ul className="onb-rows">
        <li className="onb-row">
          <span className="onb-dot" data-kind="in"><ArrowDownLeft aria-hidden="true" /></span>
          <span className="onb-row-text"><b>Einnahme</b><span>Kuchenverkauf</span></span>
          <span className="onb-bar" aria-hidden="true" />
        </li>
        <li className="onb-row">
          <span className="onb-dot" data-kind="out"><ArrowUpRight aria-hidden="true" /></span>
          <span className="onb-row-text"><b>Ausgabe</b><span>Pizza für den Infoabend</span></span>
          <span className="onb-chip"><Paperclip aria-hidden="true" />Beleg</span>
        </li>
      </ul>
    </div>
  );
}

function Receipt() {
  return (
    <div className="onb-flow">
      <div className="onb-flow-line">
        <Node icon={Camera} label="Foto" />
        <ArrowRight className="onb-arrow" aria-hidden="true" />
        <Node icon={FileText} label="Beleg" strong />
        <ArrowRight className="onb-arrow" aria-hidden="true" />
        <Node icon={ArrowUpRight} label="Ausgabe" />
      </div>
    </div>
  );
}

const ROLE_ROWS: ReadonlyArray<{ key: "admin" | "supervisor" | "student"; name: string; does: string; icon: LucideIcon }> = [
  { key: "admin", name: "Admin", does: "Zugänge, Monate abschließen", icon: Settings2 },
  { key: "supervisor", name: "Finanzteam", does: "Buchen und Belege", icon: Pencil },
  { key: "student", name: "Klasse", does: "Zahlen ansehen", icon: Eye },
];

function Roles({ you }: { you: "admin" | "supervisor" }) {
  return (
    <ul className="onb-rows" aria-hidden="true">
      {ROLE_ROWS.map((row) => (
        <li key={row.key} className="onb-row" data-you={row.key === you || undefined}>
          <span className="onb-dot"><row.icon aria-hidden="true" /></span>
          <span className="onb-row-text"><b>{row.name}</b><span>{row.does}</span></span>
          {row.key === you ? <span className="onb-chip" data-solid="true">Du</span> : null}
        </li>
      ))}
    </ul>
  );
}

function View({ visible, hidden }: { visible: ReadonlyArray<string>; hidden: ReadonlyArray<string> }) {
  return (
    <div className="onb-split">
      <div className="onb-pane">
        <p className="onb-caption">Du siehst</p>
        <ul>
          <li><Check aria-hidden="true" />Übersicht</li>
          {visible.map((label) => <li key={label}><Check aria-hidden="true" />{label}</li>)}
        </ul>
      </div>
      {hidden.length ? (
        <div className="onb-pane" data-muted="true">
          <p className="onb-caption">Nur fürs Finanzteam</p>
          <ul>{hidden.map((label) => <li key={label}><Lock aria-hidden="true" />{label}</li>)}</ul>
        </div>
      ) : null}
    </div>
  );
}

function Goals() {
  return (
    <div className="onb-example">
      <p className="onb-caption">Beispiel</p>
      <div className="onb-goal">
        <span className="onb-dot"><Target aria-hidden="true" /></span>
        <span className="onb-row-text"><b>Euer Ziel</b><span>So weit seid ihr</span></span>
      </div>
      <div className="onb-meter" aria-hidden="true"><span /></div>
      <div className="onb-goal">
        <span className="onb-dot"><Check aria-hidden="true" /></span>
        <span className="onb-row-text"><b>Dein Beitrag</b><span>Nur du siehst deinen</span></span>
      </div>
    </div>
  );
}

const LEVELS: ReadonlyArray<{ key: SponsoringLevel; label: string }> = [
  { key: "viewer", label: "Ansehen" },
  { key: "member", label: "Ändern" },
  { key: "lead", label: "Verwalten" },
];

function Sponsoring({ level }: { level: SponsoringLevel }) {
  const reached = LEVELS.findIndex((entry) => entry.key === level);
  return (
    <div className="onb-example">
      <p className="onb-caption"><Building2 aria-hidden="true" />Sponsoring: das darfst du</p>
      <ol className="onb-ladder">
        {LEVELS.map((entry, index) => (
          <li key={entry.key} data-reached={index <= reached || undefined} data-here={index === reached || undefined}>
            {index <= reached ? <Check aria-hidden="true" /> : <Lock aria-hidden="true" />}
            {entry.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Where() {
  return (
    <div className="onb-where">
      <div className="onb-where-side">
        <AbiMark className="onb-where-mark" />
        <span className="onb-where-search"><Search aria-hidden="true" />Suchen</span>
        <span className="onb-where-line" /><span className="onb-where-line" /><span className="onb-where-line" data-short="true" />
        <span className="onb-where-help"><CircleHelp aria-hidden="true" />Hilfe und Rundgang</span>
      </div>
      <div className="onb-where-page" aria-hidden="true">
        <span className="onb-where-title" />
        <span className="onb-where-block" /><span className="onb-where-block" data-short="true" />
        <span className="onb-where-people"><Users aria-hidden="true" /></span>
      </div>
    </div>
  );
}

export default function TourPicture({ spec }: { spec: TourPictureSpec }) {
  return (
    <div className="onb-picture" aria-hidden="true" data-kind={spec.kind}>
      {spec.kind === "flow" ? <Flow /> : null}
      {spec.kind === "booking" ? <Booking /> : null}
      {spec.kind === "receipt" ? <Receipt /> : null}
      {spec.kind === "roles" ? <Roles you={spec.you} /> : null}
      {spec.kind === "view" ? <View visible={spec.visible} hidden={spec.hidden} /> : null}
      {spec.kind === "goals" ? <Goals /> : null}
      {spec.kind === "sponsoring" ? <Sponsoring level={spec.level} /> : null}
      {spec.kind === "where" ? <Where /> : null}
    </div>
  );
}
