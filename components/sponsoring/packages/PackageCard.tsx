"use client";

import { Archive, ChevronDown, ChevronUp, FileText, Pencil } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Facts } from "@/components/kit";
import type { SponsorPackage } from "@/features/sponsoring/actions/packages";
import { euroOrDash } from "../shared";

export function PackageCard({
  packageItem,
  companyCount,
  pledgedMinor,
  canManage,
  position,
  totalActive,
  pending,
  onEdit,
  onMove,
  onArchive,
  onOffer,
}: {
  packageItem: SponsorPackage;
  companyCount: number | null;
  pledgedMinor: number | null;
  canManage: boolean;
  position?: number;
  totalActive?: number;
  pending: boolean;
  onEdit: () => void;
  onMove: (direction: "up" | "down") => void;
  onArchive: () => void;
  /** Present when the person may write offers: opens the printable offer for this package. */
  onOffer?: () => void;
}) {
  const [confirmArchive, setConfirmArchive] = useState(false);
  const archived = packageItem.archivedAt !== null;

  return (
    <Card
      className="sponsor-package-card"
      title={<span className="sponsor-package-title">{packageItem.name}{archived ? <Badge tone="warning">Archiviert</Badge> : null}</span>}
      description={<span className="sponsor-package-price">{euroOrDash(packageItem.amountMinor)}</span>}
      footer={(canManage || onOffer) && !archived ? (
        <div className="sponsor-package-actions" aria-label={`Aktionen für ${packageItem.name}`}>
          {canManage ? <>
          <Button
            size="sm"
            variant="ghost"
            data-icon="true"
            aria-label={`${packageItem.name} nach oben verschieben`}
            title="Nach oben"
            disabled={pending || position === 0}
            onClick={() => onMove("up")}
          ><ChevronUp aria-hidden="true" /></Button>
          <Button
            size="sm"
            variant="ghost"
            data-icon="true"
            aria-label={`${packageItem.name} nach unten verschieben`}
            title="Nach unten"
            disabled={pending || position === undefined || totalActive === undefined || position >= totalActive - 1}
            onClick={() => onMove("down")}
          ><ChevronDown aria-hidden="true" /></Button>
          <Button size="sm" variant="ghost" aria-label={`${packageItem.name} bearbeiten`} disabled={pending} onClick={onEdit}>
            <Pencil aria-hidden="true" /> Bearbeiten
          </Button>
          <Button
            size="sm"
            variant={confirmArchive ? "danger" : "ghost"}
            aria-label={confirmArchive ? `${packageItem.name} endgültig archivieren` : `${packageItem.name} archivieren`}
            disabled={pending}
            onBlur={() => setConfirmArchive(false)}
            onClick={() => {
              if (confirmArchive) onArchive();
              else setConfirmArchive(true);
            }}
          >
            <Archive aria-hidden="true" /> {confirmArchive ? "Wirklich archivieren?" : "Archivieren"}
          </Button>
          </> : null}
          {onOffer ? <Button size="sm" variant="secondary" aria-label={`Angebot mit ${packageItem.name} erstellen`} disabled={pending} onClick={onOffer}><FileText aria-hidden="true" /> Angebot</Button> : null}
        </div>
      ) : undefined}
    >
      <div className="sponsor-package-content">
        <Facts items={[
          { label: "Firmen", value: companyCount === null ? "–" : String(companyCount) },
          { label: "Zugesagt", value: euroOrDash(pledgedMinor) },
        ]} />
        <div className="sponsor-package-copy">
          <div>
            <h3>Leistungen</h3>
            <p>{packageItem.benefits || "Noch keine Leistungen eingetragen."}</p>
          </div>
        </div>
      </div>
    </Card>
  );
}
