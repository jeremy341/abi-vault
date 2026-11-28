"use client";

import { Archive, ChevronDown, ChevronUp, Pencil } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Facts } from "@/components/kit";
import type { SponsorPackage } from "@/features/sponsoring/actions/packages";
import { euroOrDash } from "../shared";

function audienceFor(packageItem: SponsorPackage) {
  if (packageItem.amountMinor <= 25_000) return "Für lokale Betriebe und Unternehmen mit kleinerem Sponsoringbudget.";
  if (packageItem.amountMinor <= 50_000) return "Für regionale Unternehmen, die euch sichtbar unterstützen möchten.";
  return "Für größere Unterstützer, die Abizeitung und Abiball mittragen möchten.";
}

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
}) {
  const [confirmArchive, setConfirmArchive] = useState(false);
  const archived = packageItem.archivedAt !== null;

  return (
    <Card
      className="sponsor-package-card"
      title={<span className="sponsor-package-title">{packageItem.name}{archived ? <Badge tone="warning">Archiviert</Badge> : null}</span>}
      description={<span className="sponsor-package-price">{euroOrDash(packageItem.amountMinor)}</span>}
      actions={canManage && !archived ? (
        <div className="sponsor-package-actions" aria-label={`Aktionen für ${packageItem.name}`}>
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
            onClick={() => {
              if (confirmArchive) onArchive();
              else setConfirmArchive(true);
            }}
          >
            <Archive aria-hidden="true" /> {confirmArchive ? "Wirklich archivieren?" : "Archivieren"}
          </Button>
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
          <div>
            <h3>Für wen</h3>
            <p>{audienceFor(packageItem)}</p>
          </div>
        </div>
      </div>
    </Card>
  );
}
