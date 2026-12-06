"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, Check, Upload } from "lucide-react";
import { Alert, Button, EmptyState, Facts, Meter, ModalBody, ModalCancel, ModalFooter, ModalHeader, SkeletonRows } from "@/components/kit";
import { prepareReceiptFile } from "@/components/receipts/prepare-file";
import { useTouchDevice } from "@/components/receipts/use-touch-device";
import { Dialog } from "@/components/ui/dialog";
import { getTransactionPageForCurrentOrganization, type TransactionListItem } from "@/features/finance/actions/queries";
import { formatEuro } from "@/lib/ledger/format";
import { uploadReceipt } from "../actions/receipts";
import { walkthroughProgress, walkthroughQueue, walkthroughSummary, type WalkResult } from "../logic/walkthrough";

const germanDate = (value: string) => value.slice(0, 10).split("-").reverse().join(".");

type Phase =
  | { name: "loading" }
  | { name: "failed" }
  | { name: "steps"; queue: TransactionListItem[]; index: number }
  | { name: "done"; queue: TransactionListItem[] };

/**
 * Goes through the bookings that still lack a receipt, one at a time: camera first, then the next one.
 * The list is fixed when the walk starts, so it does not shuffle while receipts arrive.
 */
export function ReceiptWalkthrough({ mayUpload, onClose }: {
  mayUpload: boolean;
  /** Called once, with what happened, when the dialog goes away. */
  onClose: (result: WalkResult) => void;
}) {
  const touch = useTouchDevice();
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [uploaded, setUploaded] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [lastDone, setLastDone] = useState("");

  useEffect(() => {
    let active = true;
    getTransactionPageForCurrentOrganization({ page: 1, pageSize: 100, missingReceiptOnly: true })
      .then((result) => {
        if (!active) return;
        if (!result.ok) return setPhase({ name: "failed" });
        const queue = walkthroughQueue(result.items, mayUpload);
        setRemaining(Math.max(0, result.totalCount - result.items.length));
        setPhase({ name: "steps", queue, index: 0 });
      })
      .catch(() => { if (active) setPhase({ name: "failed" }); });
    return () => { active = false; };
  }, [attempt, mayUpload]);

  const result: WalkResult = { uploaded, skipped, remaining };
  const finish = () => onClose(result);

  function next(current: Extract<Phase, { name: "steps" }>) {
    setProblem("");
    setPhase(current.index + 1 >= current.queue.length ? { name: "done", queue: current.queue } : { ...current, index: current.index + 1 });
  }

  function skip(current: Extract<Phase, { name: "steps" }>) {
    if (inFlight.current) return;
    setSkipped((value) => value + 1);
    setLastDone("");
    next(current);
  }

  async function upload(event: ChangeEvent<HTMLInputElement>, current: Extract<Phase, { name: "steps" }>) {
    const chosen = event.target.files?.[0];
    /* The same file may be chosen again after an error. */
    event.target.value = "";
    if (!chosen || inFlight.current) return;
    const booking = current.queue[current.index];
    inFlight.current = true;
    setBusy(true);
    setProblem("");
    try {
      const prepared = await prepareReceiptFile(chosen);
      if (!prepared.ok) return setProblem(prepared.error);
      const data = new FormData();
      data.set("file", prepared.file);
      data.set("transactionId", booking.id);
      const response = await uploadReceipt(data);
      if (!response.success) return setProblem(response.error.message);
      setUploaded((value) => value + 1);
      setLastDone(`Beleg zu „${booking.title}“ hochgeladen.`);
      next(current);
    } catch {
      setProblem("Der Beleg konnte nicht hochgeladen werden. Prüfe die Verbindung und versuche es noch einmal.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const steps = phase.name === "steps" ? phase : null;
  const booking = steps?.queue[steps.index];

  return (
    <Dialog label="Belege der Reihe nach nachreichen" size="md" onClose={() => { if (!busy) finish(); }}>
      <ModalHeader
        title="Belege nachreichen"
        description={steps && booking ? `Buchung ${walkthroughProgress(steps.index, steps.queue.length)}. Mach ein Foto vom Beleg, danach kommt die nächste Buchung.` : "Fotografiere die fehlenden Belege einen nach dem anderen."}
        closeDisabled={busy}
      />
      <ModalBody className="ui-form">
        {phase.name === "loading" ? <SkeletonRows rows={3} label="Fehlende Belege werden geladen…" /> : null}
        {phase.name === "failed" ? <Alert tone="danger" action={<Button size="sm" onClick={() => { setPhase({ name: "loading" }); setAttempt((value) => value + 1); }}>Erneut laden</Button>}>Die fehlenden Belege konnten nicht geladen werden.</Alert> : null}
        {steps && !steps.queue.length ? <EmptyState icon={<Check />} title="Hier gibt es nichts nachzureichen" description="Für jede Buchung ist ein Beleg da oder wartet schon auf die Prüfung." /> : null}
        {phase.name === "done" ? (
          <EmptyState icon={<Check />} title={uploaded ? "Runde geschafft" : "Runde beendet"} description={walkthroughSummary(result)} />
        ) : null}
        {steps && booking ? (
          <>
            <Meter value={(steps.index / steps.queue.length) * 100} label={`Fortschritt: ${walkthroughProgress(steps.index, steps.queue.length)}`} />
            <input ref={camera} type="file" accept="image/jpeg,image/png" capture="environment" hidden onChange={(event) => { void upload(event, steps); }} />
            <input ref={files} type="file" accept=".pdf,image/jpeg,image/png" hidden onChange={(event) => { void upload(event, steps); }} />
            {lastDone ? <p className="ui-muted receipt-walk-done" role="status">{lastDone}</p> : null}
            <div className="receipt-walk-booking" aria-live="polite">
              <b>{booking.title}</b>
              <strong className="ui-amount">{formatEuro(booking.amountMinor, { sign: "always" })}</strong>
            </div>
            <Facts items={[
              { label: "Datum", value: germanDate(booking.date) },
              { label: "Kategorie", value: booking.category },
              { label: "Kasse", value: booking.account },
            ]} />
            {touch ? (
              <div className="receipt-capture">
                <button type="button" className="ui-dropzone" onClick={() => camera.current?.click()} disabled={busy}>
                  <Camera aria-hidden="true" />
                  <b>{busy ? "Wird hochgeladen …" : "Foto aufnehmen"}</b>
                </button>
                <button type="button" className="ui-dropzone" onClick={() => files.current?.click()} disabled={busy}>
                  <Upload aria-hidden="true" />
                  <b>Datei wählen</b>
                </button>
              </div>
            ) : (
              <button type="button" className="ui-dropzone" onClick={() => files.current?.click()} disabled={busy}>
                <Upload aria-hidden="true" />
                <b>{busy ? "Wird hochgeladen …" : "Foto oder Datei wählen"}</b>
                <span>PDF, JPG oder PNG bis 5 MB</span>
              </button>
            )}
            {problem ? <Alert tone="danger">{problem} Du kannst es noch einmal versuchen oder die Buchung überspringen.</Alert> : null}
          </>
        ) : null}
      </ModalBody>
      <ModalFooter>
        {steps && booking ? (
          <>
            <ModalCancel disabled={busy}>Beenden</ModalCancel>
            <Button onClick={() => skip(steps)} disabled={busy}>Überspringen</Button>
          </>
        ) : phase.name === "done" ? (
          <Button variant="primary" onClick={finish}>Fertig</Button>
        ) : (
          <ModalCancel>Schließen</ModalCancel>
        )}
      </ModalFooter>
    </Dialog>
  );
}
