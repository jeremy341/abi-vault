"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, SkeletonRows } from "@/components/kit";
import { AuditList, type AuditListRow } from "@/components/audit/AuditList";
import { getAdminProtocol, type AdminAuditEntry } from "@/features/admin/actions/admin";

const when = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const time = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const HEADERS = ["Zeit", "Bereich", "Änderung", "Person", "Grund"];

function protocolRow(entry: AdminAuditEntry): AuditListRow {
  const at = new Date(entry.at);
  return {
    id: entry.id,
    date: entry.at,
    kind: entry.area,
    person: entry.actor,
    cells: [when.format(at), entry.area, entry.title, entry.actor, entry.reason ?? "–"],
    title: entry.title,
    subtitle: [`${time.format(at)} Uhr`, entry.actor, entry.reason].filter(Boolean).join(" · "),
  };
}

/** The complete log with names and reasons. It is read only once the view is opened. */
export function AdminProtocol() {
  const [protocol, setProtocol] = useState<{ rows: AuditListRow[]; capped: boolean; automatic: boolean } | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await getAdminProtocol();
      if (!result.ok) throw new Error("load");
      setProtocol({ rows: result.entries.map(protocolRow), capped: result.capped, automatic: result.entries.some((entry) => !entry.actorId) });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  if (failed) return <Alert tone="danger" action={<Button size="sm" onClick={() => { setFailed(false); void load(); }}>Erneut laden</Button>}>Das Protokoll konnte nicht geladen werden.</Alert>;
  if (!protocol) return <Card flush><SkeletonRows rows={6} label="Protokoll wird geladen…" /></Card>;

  return (
    <>
      <AuditList
        label="Protokoll"
        noun="Einträge"
        headers={HEADERS}
        rows={protocol.rows}
        kindLabel="Bereich"
        emptyTitle="Noch keine Einträge"
        emptyDescription="Änderungen erscheinen hier."
        csvName="admin-protokoll.csv"
        capped={protocol.capped}
      />
      {protocol.automatic ? <p className="ui-label-muted">„System“ steht bei automatischen Änderungen und bei Einträgen von früher, bei denen noch keine Person gespeichert wurde.</p> : null}
    </>
  );
}
