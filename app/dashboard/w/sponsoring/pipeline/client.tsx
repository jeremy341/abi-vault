"use client";

import { Plus } from "lucide-react";
import { Alert, Button, Card, EmptyState, Page, SkeletonRows } from "@/components/kit";
import { useAccess } from "@/components/auth/AccessProvider";
import { PipelineBoard } from "@/components/sponsoring/pipeline/PipelineBoard";
import { useSponsoring } from "@/components/sponsoring/shared";
import { useSponsorDialogs } from "@/components/sponsoring/useDialogs";
import type { SponsoringData } from "@/features/sponsoring/types";

export default function SponsoringPipelinePage({ initialData }: { initialData: SponsoringData | null }) {
  const { can } = useAccess();
  const { data, error, loading, reload } = useSponsoring(initialData);
  const { openDetail, openNew, dialogs } = useSponsorDialogs(data, () => { void reload(); });
  const canEdit = can("sponsoring:edit");

  return (
    <Page
      className="sponsoring-pipeline-page"
      title="Pipeline"
      eyebrow="Sponsoring"
      aria-busy={loading}
      actions={canEdit ? <Button variant="primary" onClick={openNew}><Plus aria-hidden="true" /> Firma hinzufügen</Button> : undefined}
    >
      {error ? (
        <Alert tone="danger" action={<Button size="sm" onClick={() => { void reload(); }}>Erneut laden</Button>}>
          {error}
        </Alert>
      ) : null}

      {loading && !data ? (
        <Card flush><SkeletonRows rows={5} label="Pipeline wird geladen …" /></Card>
      ) : !data ? (
        <Card><EmptyState title="Pipeline nicht verfügbar" description="Die Firmen konnten nicht geladen werden. Bitte lade die Seite erneut." /></Card>
      ) : data.companies.length === 0 ? (
        <Card>
          <EmptyState
            title="Noch keine Firma in der Pipeline"
            description="Trage Firmen ein, die ihr anfragen wollt. Danach könnt ihr sie hier durch die Sponsoring-Schritte bewegen."
            action={canEdit ? <Button variant="primary" onClick={openNew}>Firma hinzufügen</Button> : undefined}
          />
        </Card>
      ) : (
        <PipelineBoard
          companies={data.companies}
          canEdit={canEdit}
          onOpenDetail={openDetail}
          onReload={() => { void reload(); }}
        />
      )}
      {dialogs}
    </Page>
  );
}
