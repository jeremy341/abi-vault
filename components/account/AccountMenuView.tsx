"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import Image from "next/image";
import Link from "next/link";
import { Check, ChevronDown, ChevronsUpDown, CircleHelp, CircleUserRound, Eye, EyeOff, LoaderCircle, LogOut, Play, UserRound, UsersRound } from "lucide-react";
import { requestTour } from "@/components/onboarding/tour-events";
import { helpEntry } from "@/components/presentation/navigation";
import { togglePrivacy } from "@/components/shell/preferences";
import { useTheme } from "@/components/theme-provider";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { AppRole } from "@/features/auth/permissions";
import { ROLE_LABEL } from "@/features/people/roles";
import { useProfileHandoff } from "./use-profile-handoff";
import "./account.css";

export type Placement = "sidebar" | "sheet";
type ClerkActions = {
  onProfile: () => void;
  otherSessions: { id: string; label: string }[];
  switchSession: (id: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export type AccountMenuContext = {
  placement: Placement;
  rail?: boolean;
  workspace?: string;
  privacy?: boolean;
  onHelp?: boolean;
  onHelpNavigate?: () => void;
  onTour?: (origin: HTMLButtonElement | null) => void;
};

type Props = AccountMenuContext & {
  state: "active" | "local" | "signed-out" | "loading";
  name: string;
  role?: AppRole | null;
  email?: string;
  imageUrl?: string;
  clerkActions?: ClerkActions;
};

function Avatar({ name, imageUrl }: Pick<Props, "name" | "imageUrl">) {
  const [unavailableImage, setUnavailableImage] = useState<string>();
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("de");
  return <span className="av-account-avatar" aria-hidden="true">{imageUrl && unavailableImage !== imageUrl
    ? <Image unoptimized src={imageUrl} alt="" width={32} height={32} onError={() => setUnavailableImage(imageUrl)} />
    : initials}</span>;
}

const THEME_CHOICES = [{ value: "light", label: "Hell" }, { value: "dark", label: "Dunkel" }] as const;
const MENU_ACTION = "ui-menu-item av-account-action";

function AccountPreferences({ inline, privacy }: { inline: boolean; privacy: boolean }) {
  const { dark, setDark } = useTheme();
  const theme = dark ? "dark" : "light";
  const labelId = useId();
  const PrivacyIcon = privacy ? EyeOff : Eye;
  const privacyLabel = <>
    <PrivacyIcon aria-hidden="true" />
    <span>Beträge verbergen</span>
    <span className="av-account-switch" aria-hidden="true" />
  </>;

  if (inline) {
    return <>
      <fieldset className="av-account-themes">
        <legend className="av-account-group-label">Darstellung</legend>
        {THEME_CHOICES.map(({ value, label }) => (
          <label key={value} className="av-account-action av-account-radio">
            <input type="radio" name={labelId} checked={theme === value} onChange={() => setDark(value === "dark")} />
            {label}
            {theme === value && <Check className="av-account-check" aria-hidden="true" />}
          </label>
        ))}
      </fieldset>
      <button type="button" className="av-account-action" role="switch" aria-checked={privacy} onClick={togglePrivacy}>{privacyLabel}</button>
    </>;
  }

  return <>
    <div className="av-account-group-label" id={labelId}>Darstellung</div>
    <Menu.RadioGroup aria-labelledby={labelId} value={theme} onValueChange={(value) => setDark(value === "dark")}>
      {THEME_CHOICES.map(({ value, label }) => (
        <Menu.RadioItem key={value} value={value} className={MENU_ACTION}>
          {label}
          {theme === value && <Check className="av-account-check" aria-hidden="true" />}
        </Menu.RadioItem>
      ))}
    </Menu.RadioGroup>
    <Menu.CheckboxItem className={MENU_ACTION} checked={privacy} onCheckedChange={togglePrivacy}>{privacyLabel}</Menu.CheckboxItem>
  </>;
}

function Action({ inline, keepOpen, dialog, disabled, onClick, children }: {
  inline: boolean;
  keepOpen?: boolean;
  dialog?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const hasPopup = dialog ? "dialog" : undefined;
  if (inline) return <button type="button" className="av-account-action" aria-haspopup={hasPopup} disabled={disabled} onClick={onClick}>{children}</button>;
  return <DropdownMenuItem className="av-account-action" aria-haspopup={hasPopup} disabled={disabled} closeOnClick={!keepOpen} onClick={onClick}>{children}</DropdownMenuItem>;
}

/** Phone: a disclosure in the existing modal sheet. Desktop: the shared menu manages keyboard navigation and focus return. */
export function AccountMenuView({
  placement, state, name, role, workspace, email, imageUrl, clerkActions, rail = false, privacy = false, onHelp, onHelpNavigate, onTour = requestTour,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [busyAction, setBusyAction] = useState<"switch" | "sign-out" | null>(null);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { afterOpenChange, trigger: desktopTrigger, queueProfile } = useProfileHandoff();
  const actionsId = useId();
  const inline = placement === "sheet";

  useLayoutEffect(() => {
    if (expanded) trigger.current?.scrollIntoView({ block: "start" });
  }, [expanded]);

  if (state === "loading") return <span className="av-account-trigger av-account-placeholder" role="status" aria-label="Konto wird geladen" aria-busy="true"><LoaderCircle className="av-account-loading-icon" aria-hidden="true" /><span className="av-account-loading-label">Konto wird geladen …</span></span>;
  if (state === "signed-out") return <Link className="av-account-trigger" href="/sign-in" aria-label="Anmelden" title="Anmelden"><UserRound aria-hidden="true" /><span className="av-account-label">Anmelden</span></Link>;

  async function run(action: () => Promise<void>, kind: "switch" | "sign-out") {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusyAction(kind);
    setError("");
    try { await action(); }
    catch { setError("Aktion fehlgeschlagen. Versuch es noch einmal."); }
    finally { inFlight.current = false; setBusyAction(null); }
  }

  const busy = busyAction !== null;
  const context = [role ? ROLE_LABEL[role] : null, workspace].filter(Boolean);
  const accessibleName = [state === "local" ? name : `Konto von ${name}`, ...context].join(", ");
  const label = <>
    <Avatar name={name} imageUrl={imageUrl} />
    <span className="av-account-trigger-text">
      <span className="av-account-label">{name}</span>
      {context.length > 0 && <span className="av-account-context">{context.join(" · ")}</span>}
    </span>
  </>;

  function openOverlay(next: () => void) {
    if (inline) next();
    else queueProfile(next);
  }

  const help = <><CircleHelp aria-hidden="true" /><span>Hilfe</span></>;
  const helpLink = { href: helpEntry.href, prefetch: false, "aria-current": onHelp ? "page" : undefined, onNavigate: onHelpNavigate } as const;
  const actions = <>
    <div className="av-account-identity">
      <Avatar name={name} imageUrl={imageUrl} />
      <div>
        <strong>{name}</strong>
        {email && name !== email ? <span>{email}</span> : null}
      </div>
    </div>
    {inline ? <hr className="av-account-divider" /> : <DropdownMenuSeparator />}
    <AccountPreferences inline={inline} privacy={privacy} />
    <Action inline={inline} onClick={() => openOverlay(() => onTour(inline ? trigger.current : desktopTrigger.current))}>
      <Play aria-hidden="true" /><span>Rundgang starten</span>
    </Action>
    {inline
      ? <Link {...helpLink} className="av-account-action">{help}</Link>
      : <DropdownMenuItem className="av-account-action" render={<Link {...helpLink} />}>{help}</DropdownMenuItem>}
    {clerkActions && <>
      {inline ? <hr className="av-account-divider" /> : <DropdownMenuSeparator />}
      <Action inline={inline} dialog onClick={() => openOverlay(clerkActions.onProfile)}>
        <CircleUserRound aria-hidden="true" /><span>Profil und Sicherheit</span>
      </Action>
      {clerkActions.otherSessions.map(({ id, label }) => (
        <Action key={id} inline={inline} keepOpen disabled={busy} onClick={() => void run(() => clerkActions.switchSession(id), "switch")}>
          <UsersRound aria-hidden="true" /><span>Konto wechseln: {label}</span>
        </Action>
      ))}
      <Action inline={inline} keepOpen disabled={busy} onClick={() => void run(clerkActions.signOut, "sign-out")}>
        <LogOut aria-hidden="true" /><span>Abmelden</span>
      </Action>
      {busyAction && <span className="av-account-pending" role="status" aria-live="polite">
        {busyAction === "switch" ? "Konto wird gewechselt …" : "Abmeldung läuft …"}
      </span>}
      {error && <p role="alert" className="av-account-error">{error}</p>}
    </>}
  </>;

  if (inline) {
    return <div className="av-account-inline" onKeyDown={(event) => {
      if (event.key !== "Escape" || !expanded) return;
      event.stopPropagation();
      event.preventDefault();
      setExpanded(false);
      trigger.current?.focus();
    }}>
      <button type="button" ref={trigger} className="av-account-trigger" aria-label={accessibleName} aria-expanded={expanded} aria-controls={actionsId} onClick={() => setExpanded(!expanded)}>
        {label}<ChevronDown className="av-account-chevron" aria-hidden="true" />
      </button>
      <div id={actionsId} hidden={!expanded} className="av-account-actions" aria-busy={busy}>{actions}</div>
    </div>;
  }

  return <DropdownMenu onOpenChangeComplete={afterOpenChange}>
    <DropdownMenuTrigger ref={desktopTrigger} className="av-account-trigger" aria-label={accessibleName} title={accessibleName}>
      {label}<ChevronsUpDown className="av-account-chevron" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuContent side={rail ? "right" : "top"} align={rail ? "end" : "start"} sideOffset={8} className="av-account-popup" aria-label="Konto" aria-busy={busy}>
      {actions}
    </DropdownMenuContent>
  </DropdownMenu>;
}
