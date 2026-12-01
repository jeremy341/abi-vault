"use client";

import { useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, ChevronsUpDown, CircleUserRound, LogOut, UserRound, UsersRound } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useProfileHandoff } from "./use-profile-handoff";
import "./account.css";

export type Placement = "sidebar" | "sheet";
type Props = {
  placement: Placement;
  state: "active" | "signed-out" | "loading";
  name: string;
  email?: string;
  imageUrl?: string;
  otherSessions: { id: string; label: string }[];
  switchSession: (id: string) => Promise<void>;
  signOut: () => Promise<void>;
  onProfile: () => void;
};

function Avatar({ name, imageUrl }: Pick<Props, "name" | "imageUrl">) {
  const initials = name.split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("de");
  return <span className="av-account-avatar" aria-hidden="true">{imageUrl
    ? <Image unoptimized src={imageUrl} alt="" width={32} height={32} />
    : initials}</span>;
}

/** Phone: a disclosure in the existing modal sheet, never a second focus trap.
 * Desktop: the shared menu handles collision detection, arrows, dismissal and focus return. */
export function AccountMenuView({ placement, state, name, email, imageUrl, otherSessions, switchSession, signOut, onProfile }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { afterOpenChange, trigger: desktopTrigger, queueProfile } = useProfileHandoff();
  const actionsId = useId();
  if (state === "loading") return <span className="av-account-trigger av-account-placeholder" role="status" aria-label="Konto wird geladen"><UserRound aria-hidden="true" /><span>Konto wird geladen …</span></span>;
  if (state === "signed-out") return <Link className="av-account-trigger" href="/sign-in"><UserRound aria-hidden="true" />Anmelden</Link>;

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setError("");
    try { await action(); }
    catch { setError("Aktion fehlgeschlagen. Bitte erneut versuchen."); }
    finally { inFlight.current = false; setBusy(false); }
  }

  const identity = <div className="av-account-identity"><strong>{name}</strong>{email && name !== email ? <span>{email}</span> : null}</div>;
  const label = <><Avatar name={name} imageUrl={imageUrl} /><span className="av-account-label">Mein Konto</span></>;
  const profile = <><CircleUserRound aria-hidden="true" />Profil und Sicherheit</>;
  const exit = <><LogOut aria-hidden="true" />Abmelden</>;
  const warning = error ? <p role="alert" className="av-account-error">{error}</p> : null;

  if (placement === "sheet") {
    return <div className="av-account-inline" onKeyDown={(e) => {
      if (e.key !== "Escape" || !expanded) return;
      e.stopPropagation(); e.preventDefault(); setExpanded(false); trigger.current?.focus();
    }}>
      <button type="button" ref={trigger} className="av-account-trigger" aria-expanded={expanded} aria-controls={actionsId} onClick={() => setExpanded(!expanded)}>
        {label}<ChevronDown className="av-account-chevron" aria-hidden="true" />
      </button>
      <div id={actionsId} hidden={!expanded} className="av-account-actions">
        {identity}
        <button type="button" className="av-account-action" aria-haspopup="dialog" onClick={onProfile}>{profile}</button>
        {otherSessions.map((s) => <button key={s.id} type="button" className="av-account-action" disabled={busy} onClick={() => void run(() => switchSession(s.id))}><UsersRound aria-hidden="true" /><span>Wechseln: {s.label}</span></button>)}
        <button type="button" className="av-account-action" disabled={busy} onClick={() => void run(signOut)}>{exit}</button>
        {warning}
      </div>
    </div>;
  }

  return <DropdownMenu onOpenChangeComplete={afterOpenChange}>
    <DropdownMenuTrigger ref={desktopTrigger} className="av-account-trigger" aria-label="Mein Konto" title="Mein Konto">
      {label}<ChevronsUpDown className="av-account-chevron" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent side="top" align="start" sideOffset={8} className="av-account-popup" aria-label="Mein Konto">
      {identity}
      <DropdownMenuSeparator />
      <DropdownMenuItem className="av-account-action" aria-haspopup="dialog" onClick={() => queueProfile(onProfile)}>{profile}</DropdownMenuItem>
      {otherSessions.map((s) => <DropdownMenuItem key={s.id} closeOnClick={false} className="av-account-action" disabled={busy} onClick={() => void run(() => switchSession(s.id))}><UsersRound aria-hidden="true" /><span>Wechseln: {s.label}</span></DropdownMenuItem>)}
      <DropdownMenuItem className="av-account-action" closeOnClick={false} disabled={busy} onClick={() => void run(signOut)}>{exit}</DropdownMenuItem>
      {warning}
    </DropdownMenuContent>
  </DropdownMenu>;
}
