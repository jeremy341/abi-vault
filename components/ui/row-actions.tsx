"use client";

import {
  Archive,
  Eye,
  MoreVertical,
  Pencil,
  ShieldCheck,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type RowActionMenuProps = {
  label: string;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onReceipt?: () => void;
  receiptLabel?: string;
  editDisabledLabel?: string;
  deleteDisabledLabel?: string;
};

export function RowActionMenu({
  label,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onReceipt,
  receiptLabel = "Beleg prüfen",
  editDisabledLabel = "Nur der Ersteller oder ein Admin kann bearbeiten.",
  deleteDisabledLabel = "Nur Admins können archivieren.",
}: RowActionMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label={`${label} Optionen`}
            title={`${label} Optionen`}
            onClick={(event) => event.stopPropagation()}
            className="ui-btn"
            data-variant="ghost"
            data-size="sm"
            data-icon="true"
          />
        }
      >
        <MoreVertical aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        aria-label={`${label} Optionen`}
        align="end"
        sideOffset={6}
        onClick={(event) => event.stopPropagation()}
      >
        {onReceipt ? (
          <DropdownMenuItem onClick={onReceipt}>
            {receiptLabel === "Beleg prüfen" ? <ShieldCheck aria-hidden="true" /> : <Eye aria-hidden="true" />}
            {receiptLabel}
          </DropdownMenuItem>
        ) : null}
        {onReceipt ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem
          disabled={!canEdit}
          aria-label={canEdit ? "Bearbeiten" : editDisabledLabel}
          title={canEdit ? undefined : editDisabledLabel}
          onClick={canEdit ? onEdit : undefined}
        >
          <Pencil aria-hidden="true" />
          Bearbeiten
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={!canDelete}
          aria-label={canDelete ? "Löschen" : deleteDisabledLabel}
          variant="destructive"
          title={canDelete ? undefined : deleteDisabledLabel}
          onClick={canDelete ? onDelete : undefined}
        >
          <Archive aria-hidden="true" />
          Löschen
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
