"use client";

import { Archive, Copy, Eye, MoreVertical, Paperclip, Pencil, ShieldCheck } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** A booking's row menu. It offers only what this person may do with this booking. */
export function TransactionMenu({ label, receiptLabel, onReceipt, onAttach, onDuplicate, onEdit, onArchive }: {
  label: string;
  receiptLabel?: string;
  onReceipt?: () => void;
  onAttach?: () => void;
  onDuplicate?: () => void;
  onEdit?: () => void;
  onArchive?: () => void;
}) {
  if (!onReceipt && !onAttach && !onDuplicate && !onEdit && !onArchive) return null;
  const first = Boolean(onReceipt || onAttach);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<button type="button" aria-label={`${label} Optionen`} title={`${label} Optionen`} className="ui-btn" data-variant="ghost" data-size="sm" data-icon="true" />}
      >
        <MoreVertical aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label={`${label} Optionen`} align="end" sideOffset={6}>
        {onReceipt ? (
          <DropdownMenuItem onClick={onReceipt}>
            {receiptLabel === "Beleg prüfen" ? <ShieldCheck aria-hidden="true" /> : <Eye aria-hidden="true" />}
            {receiptLabel}
          </DropdownMenuItem>
        ) : null}
        {onAttach ? <DropdownMenuItem onClick={onAttach}><Paperclip aria-hidden="true" />Beleg anhängen</DropdownMenuItem> : null}
        {first && (onDuplicate || onEdit || onArchive) ? <DropdownMenuSeparator /> : null}
        {onDuplicate ? <DropdownMenuItem onClick={onDuplicate}><Copy aria-hidden="true" />Duplizieren</DropdownMenuItem> : null}
        {onEdit ? <DropdownMenuItem onClick={onEdit}><Pencil aria-hidden="true" />Bearbeiten</DropdownMenuItem> : null}
        {onArchive ? (
          <>
            {onDuplicate || onEdit ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem variant="destructive" onClick={onArchive}><Archive aria-hidden="true" />Löschen</DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
