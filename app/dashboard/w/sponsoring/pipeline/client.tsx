"use client";

import { Plus } from "lucide-react";
import { useMemo } from "react";
import { Alert, Button, Card, EmptyState, Page, SkeletonRows } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { CompanyFilterBar, useCompanyFilters } from "@/components/sponsoring/companies/CompanyFilterBar";
import { PipelineBoard } from "@/components/sponsoring/pipeline/PipelineBoard";
import { useSponsoring } from "@/components/sponsoring/shared";
import { StatusLegend } from "@/components/sponsoring/StatusLegend";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import { matchesCompany } from "@/features/sponsoring/filters";
import type { SponsoringData } from "@/features/sponsoring/types";

export default function SponsoringPipelinePage({ initialData }: { initialData: SponsoringData | null }) {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring(initialData);
  const { openDetail, openNew, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const { filters, active, reset } = useCompanyFilters();
  const canEdit = can("sponsoring:edit");
  const visible = useMemo(() => (data?.companies ?? []).filter((company) => matchesCompany(company, filters, data?.viewerId ?? "")), [data, filters]);

  return (
    <Page
      className="sponsoring-pipeline-page"
      title="Firmen"
      eyebrow="Sponsoring"
      description={canEdit ? "Jede Spalte ist ein Stand. Sobald sich bei einer Firma etwas ändert, ziehst du sie weiter oder tippst auf „Verschieben“. Mit „Rückgängig“ nimmst du es zurück." : "Jede Spalte ist ein Stand. So seht ihr, wie weit die Anfragen bei den Firmen sind."}
      aria-busy={loading}
      actions={canEdit && data?.companies.length ? <Button variant="primary" onClick={openNew}><Plus aria-hidden="true" /> Firma hinzufügen</Button> : undefined}
    >
      {error ? (
        <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>
          {error}
        </Alert>
      ) : null}

      {loading && !data ? (
        <Card flush><SkeletonRows rows={5} label="Firmen werden geladen …" /></Card>
      ) : !data ? (
        <Card><EmptyState title="Firmen nicht verfügbar" description="Die Firmen konnten nicht geladen werden. Bitte lade die Seite erneut." /></Card>
      ) : data.companies.length === 0 ? (
        <Card>
          <EmptyState
            title="Noch keine Firma eingetragen"
            description="Trage Firmen ein, die ihr anfragen wollt. Hier seht ihr dann, wie weit jede Anfrage ist."
            action={canEdit ? <Button variant="primary" onClick={openNew}>Firma hinzufügen</Button> : undefined}
          />
        </Card>
      ) : (
        <>
          <CompanyFilterBar companies={data.companies} viewerId={data.viewerId} />
          {active ? (
            <p className="sponsor-filter-note" role="status">
              {visible.length} von {data.companies.length} Firmen
              <Button size="sm" variant="ghost" onClick={reset}>Filter zurücksetzen</Button>
            </p>
          ) : null}
          <StatusLegend />
          <PipelineBoard
            companies={visible}
            canEdit={canEdit}
            onOpenDetail={openDetail}
            onReload={() => { void reload(); }}
          />
        </>
      )}
      {dialogs}
    </Page>
  );
}
