"use client";

import { useCallback, useMemo, useState } from "react";
import { Alert, Button, Card, EmptyState, Page, Section, SkeletonRows } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import {
  archivePackage,
  createDefaultPackages,
  listSponsorPackages,
  movePackage,
  type SponsorPackage,
} from "@/features/sponsoring/actions/packages";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import type { SponsoringData } from "@/features/sponsoring/types";
import { PackageCard } from "./PackageCard";
import { PackageDialog } from "./PackageDialog";
import { useSponsoring } from "../shared";
import { useSponsorDialogs } from "../useDialogs";

const ERRORS: Record<string, string> = {
  FORBIDDEN: "Dafür fehlt dir die Berechtigung.",
  INVALID_PACKAGE: "Bitte prüfe die Paketangaben.",
  PACKAGE_NOT_FOUND: "Das Paket ist nicht mehr verfügbar. Lade die Seite neu.",
  PACKAGES_EXIST: "Es gibt bereits Pakete. Lade die Seite neu.",
  SPONSORING_FAILED: "Die Pakete konnten nicht gespeichert werden.",
};

function packageError(error: string | undefined) {
  return ERRORS[error ?? ""] ?? "Das Paket konnte nicht gespeichert werden.";
}

function packageStats(companies: SponsorCompany[] | null) {
  const stats = new Map<string, { count: number; pledgedMinor: number }>();
  if (!companies) return stats;
  for (const company of companies) {
    if (!company.packageId) continue;
    const current = stats.get(company.packageId) ?? { count: 0, pledgedMinor: 0 };
    current.count += 1;
    current.pledgedMinor += company.pledgedMinor ?? 0;
    stats.set(company.packageId, current);
  }
  return stats;
}

export function SponsoringPackagesPage({ initialData }: { initialData: SponsoringData | null }) {
  const { can } = useAccess();
  const { data, error: companyError, loading: companiesLoading, reload: reloadCompanies } = useSponsoring(initialData);
  const [packages, setPackages] = useState<SponsorPackage[] | null>(initialData?.packages ?? null);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packagesError, setPackagesError] = useState(initialData ? "" : "Die Pakete konnten nicht geladen werden.");
  const [pendingId, setPendingId] = useState("");
  const [creatingDefaults, setCreatingDefaults] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogPackage, setDialogPackage] = useState<SponsorPackage | null>(null);
  const canManage = can("sponsoring:manage");
  const canOffer = can("sponsoring:edit");
  const { openOffer, dialogs } = useSponsorDialogs(data, reloadCompanies);

  const loadPackages = useCallback(async () => {
    setPackagesLoading(true);
    setPackagesError("");
    const result = await listSponsorPackages().catch(() => null);
    if (!result?.ok) {
      setPackages(null);
      setPackagesError(result ? packageError(result.error) : "Die Pakete konnten nicht geladen werden.");
    } else {
      setPackages(result.packages);
    }
    setPackagesLoading(false);
  }, []);

  const stats = useMemo(() => packageStats(data?.companies ?? null), [data]);
  const activePackages = useMemo(() => packages?.filter((item) => item.archivedAt === null) ?? [], [packages]);
  const archivedPackages = useMemo(() => packages?.filter((item) => item.archivedAt !== null) ?? [], [packages]);

  const reloadAll = useCallback(() => {
    reloadCompanies();
    void loadPackages();
  }, [loadPackages, reloadCompanies]);

  function openCreate() {
    setDialogPackage(null);
    setDialogOpen(true);
  }

  function openEdit(packageItem: SponsorPackage) {
    setDialogPackage(packageItem);
    setDialogOpen(true);
  }

  async function move(packageItem: SponsorPackage, direction: "up" | "down") {
    if (pendingId) return;
    setPendingId(packageItem.id);
    setPackagesError("");
    const result = await movePackage({ id: packageItem.id, direction }).catch(() => null);
    setPendingId("");
    if (!result?.ok) {
      setPackagesError(result ? packageError(result.error) : "Das Paket konnte nicht verschoben werden.");
      return;
    }
    await loadPackages();
  }

  async function archive(packageItem: SponsorPackage) {
    if (pendingId) return;
    setPendingId(packageItem.id);
    setPackagesError("");
    const result = await archivePackage({ id: packageItem.id }).catch(() => null);
    setPendingId("");
    if (!result?.ok) {
      setPackagesError(result ? packageError(result.error) : "Das Paket konnte nicht archiviert werden.");
      return;
    }
    await loadPackages();
  }

  async function addDefaults() {
    if (creatingDefaults) return;
    setCreatingDefaults(true);
    setPackagesError("");
    const result = await createDefaultPackages({}).catch(() => null);
    setCreatingDefaults(false);
    if (!result?.ok) {
      setPackagesError(result ? packageError(result.error) : "Die Standard-Pakete konnten nicht angelegt werden.");
      return;
    }
    await loadPackages();
  }

  const retry = <Button size="sm" onClick={reloadAll}>Erneut laden</Button>;

  return (
    <Page
      title="Angebote"
      eyebrow="Sponsoring"
      description="Das sind die Pakete, die ihr Firmen anbietet. Zu jedem Paket gehört ein Preis und eine Liste von Gegenleistungen."
      aria-busy={packagesLoading || companiesLoading}
      actions={canManage && packages?.length ? <Button variant="primary" onClick={openCreate}>Paket anlegen</Button> : undefined}
      className="sponsor-packages"
    >
      {packagesError || companyError ? (
        <Alert tone="danger" action={retry}>{packagesError || companyError}</Alert>
      ) : null}

      {packagesLoading && !packages ? (
        <Card flush><SkeletonRows rows={3} label="Pakete werden geladen …" /></Card>
      ) : null}

      {!packagesLoading && !packages && packagesError ? (
        <Card>
          <EmptyState size="sm" title="Pakete konnten nicht geladen werden" description="Prüfe deine Verbindung und lade die Pakete erneut." action={retry} />
        </Card>
      ) : null}

      {packages && packages.length === 0 ? (
        <Card>
          <EmptyState
            title="Noch keine Pakete"
            description={canManage ? "Lege fest, was eine Firma für welchen Beitrag bekommt. Die Standard-Pakete lassen sich danach ändern." : "Die Sponsoring-Leitung hat noch keine Pakete angelegt."}
            action={canManage ? (
              <>
                <Button variant="primary" onClick={addDefaults} disabled={creatingDefaults} aria-busy={creatingDefaults}>
                  {creatingDefaults ? "Pakete werden angelegt …" : "Standard-Pakete anlegen"}
                </Button>
                <Button onClick={openCreate}>Eigenes Paket anlegen</Button>
              </>
            ) : undefined}
          />
        </Card>
      ) : null}

      {packages && packages.length > 0 ? (
        <>
          <Section title="Aktive Pakete" count={activePackages.length}>
            {activePackages.length ? (
              <div className="sponsor-package-grid">
                {activePackages.map((packageItem, index) => {
                  const values = stats.get(packageItem.id);
                  return (
                    <PackageCard
                      key={packageItem.id}
                      packageItem={packageItem}
                      companyCount={data ? values?.count ?? 0 : null}
                      pledgedMinor={data ? values?.pledgedMinor ?? 0 : null}
                      canManage={canManage}
                      position={index}
                      totalActive={activePackages.length}
                      pending={pendingId === packageItem.id}
                      onOffer={canOffer && data ? () => openOffer(undefined, packageItem.id) : undefined}
                      onEdit={() => openEdit(packageItem)}
                      onMove={(direction) => { void move(packageItem, direction); }}
                      onArchive={() => { void archive(packageItem); }}
                    />
                  );
                })}
              </div>
            ) : (
              <Card>
                <EmptyState
                  size="sm"
                  title="Keine aktiven Pakete"
                  description="Archivierte Pakete bleiben bei den Firmen sichtbar, können aber nicht neu ausgewählt werden."
                  action={canManage ? <Button variant="primary" onClick={openCreate}>Paket anlegen</Button> : undefined}
                />
              </Card>
            )}
          </Section>

          {archivedPackages.length ? (
            <Section title="Archiviert" count={archivedPackages.length}>
              <div className="sponsor-package-grid">
                {archivedPackages.map((packageItem) => {
                  const values = stats.get(packageItem.id);
                  return (
                    <PackageCard
                      key={packageItem.id}
                      packageItem={packageItem}
                      companyCount={data ? values?.count ?? 0 : null}
                      pledgedMinor={data ? values?.pledgedMinor ?? 0 : null}
                      canManage={false}
                      pending={false}
                      onEdit={() => {}}
                      onMove={() => {}}
                      onArchive={() => {}}
                    />
                  );
                })}
              </div>
            </Section>
          ) : null}
        </>
      ) : null}

      {dialogs}
      {dialogOpen ? (
        <PackageDialog
          packageItem={dialogPackage}
          onClose={() => setDialogOpen(false)}
          onSaved={reloadAll}
        />
      ) : null}
    </Page>
  );
}
