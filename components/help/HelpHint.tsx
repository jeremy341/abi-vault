"use client";

import Link from "next/link";
import { CircleHelp } from "lucide-react";
import { useState } from "react";
import { ButtonLink, ModalBody, ModalFooter, ModalHeader } from "@/components/kit";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Dialog } from "@/components/ui/dialog";
import { usePresentationMode } from "@/hooks/use-presentation-mode";
import { findTopic } from "@/features/help/content";
import { cn } from "@/lib/utils";

/**
 * A small "?" next to a word or a heading. It opens the short text of one Hilfe topic
 * (a popover; a bottom sheet on a phone) with a link to the whole topic.
 *
 *   <h2>Belege <HelpHint topic="belege" /></h2>
 *
 * `topic` is an id from features/help/content.ts. An unknown id renders nothing.
 * `label` replaces the accessible name when "Hilfe: <Titel>" does not fit.
 */
export function HelpHint({ topic, label, className }: { topic: string; label?: string; className?: string }) {
  const mode = usePresentationMode();
  const [open, setOpen] = useState(false);
  const entry = findTopic(topic);
  if (!entry) return null;

  const name = label ?? `Hilfe: ${entry.title}`;
  const href = `/dashboard/help#${entry.id}`;
  const classes = cn("help-hint", className);
  const icon = <CircleHelp aria-hidden="true" />;

  if (mode === "phone") {
    return (
      <>
        <button type="button" className={classes} aria-label={name} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
          {icon}
        </button>
        {open ? (
          <Dialog label={name} size="sm" onClose={() => setOpen(false)}>
            <ModalHeader title={entry.title} closeLabel="Hilfe schließen" />
            <ModalBody>
              <p className="help-hint-text">{entry.summary}</p>
            </ModalBody>
            <ModalFooter>
              <ButtonLink href={href} variant="primary" onClick={() => setOpen(false)}>Mehr dazu</ButtonLink>
            </ModalFooter>
          </Dialog>
        ) : null}
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<button type="button" className={classes} aria-label={name} />}>{icon}</PopoverTrigger>
      <PopoverContent align="start" side="bottom" sideOffset={6} aria-label={name} className="help-popover">
        <PopoverTitle className="help-popover-title">{entry.title}</PopoverTitle>
        <PopoverDescription className="help-hint-text">{entry.summary}</PopoverDescription>
        <Link href={href} className="help-popover-link ui-link" onClick={() => setOpen(false)}>Mehr dazu</Link>
      </PopoverContent>
    </Popover>
  );
}
