"use client";

import { ArrowRightLeft, GripVertical } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { Alert, Button, Field, ModalBody, ModalFooter, ModalHeader, ModalCancel, Tabs } from "@/components/kit";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { moveCompany } from "@/features/sponsoring/actions/pipeline";
import type { SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { SPONSOR_STATUSES, SPONSOR_STATUS_LABELS, type SponsorStatus } from "@/features/sponsoring/schemas/sponsoring";
import { daysUntil, dateOrDash, euroOrDash, isOpen, minorFromText } from "@/components/sponsoring/shared";
import { formatEuro } from "@/lib/ledger/format";

type PendingMove = {
  company: SponsorCompany;
  status: SponsorStatus;
  kind: "amount" | "ledger";
};

type PipelineBoardProps = {
  companies: SponsorCompany[];
  canEdit: boolean;
  onOpenDetail: (id: string) => void;
  onReload: () => void;
};

const isPledgeStatus = (status: SponsorStatus) => status === "pledged" || status === "paid";

function moveError(error: string) {
  if (error === "FORBIDDEN") return "Du darfst den Sponsoring-Status nicht ändern.";
  if (error === "PLEDGE_REQUIRED") return "Für eine Zusage oder Zahlung fehlt der zugesagte Betrag.";
  if (error === "COMPANY_NOT_FOUND") return "Diese Firma ist nicht mehr verfügbar. Lade die Pipeline neu.";
  return "Der Status konnte nicht gespeichert werden. Bitte versuche es erneut.";
}

function MoveAmountDialog({
  company,
  status,
  busy,
  onCancel,
  onConfirm,
}: {
  company: SponsorCompany;
  status: SponsorStatus;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (amount: number) => void;
}) {
  const [amountText, setAmountText] = useState("");
  const [amountError, setAmountError] = useState("");

  function submit() {
    const amount = minorFromText(amountText);
    if (amount === null) {
      setAmountError("Bitte gib den zugesagten Betrag ein.");
      return;
    }
    if (amount === undefined) {
      setAmountError("Bitte gib einen gültigen Betrag ein, zum Beispiel 250,00.");
      return;
    }
    setAmountError("");
    onConfirm(amount);
  }

  return (
    <Dialog dialogClassName="sponsor-dialog" label="Zugesagten Betrag ergänzen" size="sm" onClose={onCancel}>
      <ModalHeader title="Zugesagten Betrag ergänzen" description={`${company.name} · ${SPONSOR_STATUS_LABELS[status].label}`} closeDisabled={busy} />
      <ModalBody className="ui-form">
        <p className="ui-muted">Für diesen Status braucht ihr einen zugesagten Betrag. Status und Betrag werden zusammen gespeichert.</p>
        <Field label="Zugesagter Betrag in Euro" error={amountError}>
          <input
            className="ui-input"
            inputMode="decimal"
            autoComplete="off"
            placeholder="z. B. 250,00"
            value={amountText}
            aria-invalid={amountError ? true : undefined}
            onChange={(event) => { setAmountText(event.target.value); setAmountError(""); }}
            disabled={busy}
          />
        </Field>
      </ModalBody>
      <ModalFooter>
        <ModalCancel disabled={busy}>Abbrechen</ModalCancel>
        <Button variant="primary" onClick={submit} disabled={busy}>{busy ? "Speichern …" : "Betrag speichern"}</Button>
      </ModalFooter>
    </Dialog>
  );
}

function LedgerMoveDialog({
  company,
  status,
  busy,
  onCancel,
  onConfirm,
}: {
  company: SponsorCompany;
  status: SponsorStatus;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog dialogClassName="sponsor-dialog" label="Verknüpfte Buchung bestätigen" size="sm" onClose={onCancel}>
      <ModalHeader title="Firma ist mit Finanzen verknüpft" closeDisabled={busy} />
      <ModalBody>
        <p>{company.name} hat bereits eine verknüpfte Finanzen-Buchung. Soll der Sponsoring-Status trotzdem auf „{SPONSOR_STATUS_LABELS[status].label}“ geändert werden?</p>
      </ModalBody>
      <ModalFooter>
        <ModalCancel disabled={busy}>Abbrechen</ModalCancel>
        <Button variant="primary" onClick={onConfirm} disabled={busy}>{busy ? "Speichern …" : "Status ändern"}</Button>
      </ModalFooter>
    </Dialog>
  );
}

export function PipelineBoard({ companies, canEdit, onOpenDetail, onReload }: PipelineBoardProps) {
  const [statusOverrides, setStatusOverrides] = useState<Record<string, SponsorStatus>>({});
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState("");
  const [activeStatus, setActiveStatus] = useState<SponsorStatus>(SPONSOR_STATUSES[0]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropStatus, setDropStatus] = useState<SponsorStatus | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const visibleCompanies = useMemo(
    () => companies.map((company) => ({ ...company, status: statusOverrides[company.id] ?? company.status })),
    [companies, statusOverrides],
  );
  const companyById = useMemo(() => new Map(visibleCompanies.map((company) => [company.id, company])), [visibleCompanies]);
  const counts = useMemo(() => new Map(SPONSOR_STATUSES.map((status) => [
    status,
    visibleCompanies.filter((company) => company.status === status).length,
  ])), [visibleCompanies]);

  const clearOverride = useCallback((id: string) => {
    setStatusOverrides((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);

  async function persistMove(move: PendingMove, pledgedMinor?: number) {
    const { company, status } = move;
    setMovingId(company.id);
    const result = await moveCompany({
      id: company.id,
      status,
      ...(isPledgeStatus(status) ? { pledgedMinor: pledgedMinor ?? company.pledgedMinor ?? undefined } : {}),
    }).catch(() => null);
    setMovingId(null);
    setPendingMove(null);

    if (!result?.ok) {
      clearOverride(company.id);
      setSaveError(moveError(result?.error ?? "SPONSORING_FAILED"));
      return;
    }

    clearOverride(company.id);
    setSaveError("");
    onReload();
  }

  function requestMove(id: string, status: SponsorStatus) {
    if (!canEdit || pendingMove || movingId) return;
    const company = companyById.get(id);
    if (!company || company.status === status) return;

    const move: PendingMove = {
      company,
      status,
      kind: isPledgeStatus(status) && company.pledgedMinor === null ? "amount" : "ledger",
    };
    setSaveError("");
    setStatusOverrides((current) => ({ ...current, [company.id]: status }));

    if (isPledgeStatus(status) && company.pledgedMinor === null) {
      setPendingMove({ ...move, kind: "amount" });
      return;
    }
    if (company.status === "paid" && company.ledgerTransactionId) {
      setPendingMove({ ...move, kind: "ledger" });
      return;
    }
    void persistMove(move, company.pledgedMinor ?? undefined);
  }

  function cancelPendingMove() {
    if (movingId || !pendingMove) return;
    clearOverride(pendingMove.company.id);
    setPendingMove(null);
  }

  function selectStatus(status: SponsorStatus) {
    setActiveStatus(status);
    const board = boardRef.current;
    const column = board?.querySelector<HTMLElement>(`[data-status="${status}"]`);
    if (!board || !column) return;
    const left = column.getBoundingClientRect().left - board.getBoundingClientRect().left + board.scrollLeft;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    board.scrollTo({ left, behavior: reducedMotion ? "auto" : "smooth" });
  }

  const syncActiveStatus = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const boardLeft = board.getBoundingClientRect().left;
    const columns = [...board.querySelectorAll<HTMLElement>("[data-status]")];
    const closest = columns.reduce<HTMLElement | null>((current, column) => {
      if (!current) return column;
      const distance = (item: HTMLElement) => Math.abs(item.getBoundingClientRect().left - boardLeft);
      return distance(column) < distance(current) ? column : current;
    }, null);
    const status = closest?.dataset.status as SponsorStatus | undefined;
    if (status) setActiveStatus((current) => current === status ? current : status);
  }, []);

  function handleDrop(status: SponsorStatus, event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    setDropStatus(null);
    setDraggingId(null);
    const id = event.dataTransfer.getData("text/plain");
    if (id) requestMove(id, status);
  }

  const tabItems = SPONSOR_STATUSES.map((status) => ({
    value: status,
    label: ({ idea: "Idee", contacted: "Angeschrieben", replied: "Antwort", negotiating: "Gespräch", pledged: "Zugesagt", paid: "Bezahlt", declined: "Abgesagt" })[status],
    count: counts.get(status) ?? 0,
  }));

  return (
    <section className="pipeline-shell" aria-label="Sponsoring-Pipeline">
      {saveError ? <Alert tone="danger">{saveError}</Alert> : null}

      <div className="pipeline-status-switcher">
        <Tabs label="Pipeline-Spalte auswählen" items={tabItems} value={activeStatus} onChange={selectStatus} />
      </div>

      <div ref={boardRef} className="pipeline-board" onScroll={syncActiveStatus}>
        <div className="pipeline-columns">
          {SPONSOR_STATUSES.map((status) => {
            const columnCompanies = visibleCompanies.filter((company) => company.status === status);
            const usePledged = isPledgeStatus(status) || status === "declined";
            const sum = columnCompanies.reduce((total, company) => total + (usePledged ? company.pledgedMinor ?? 0 : company.askedMinor ?? 0), 0);
            return (
              <section
                key={status}
                className="pipeline-column"
                data-status={status}
                data-drop-active={dropStatus === status || undefined}
                aria-labelledby={`pipeline-column-${status}`}
                onDragEnter={canEdit ? (event) => { event.preventDefault(); setDropStatus(status); } : undefined}
                onDragOver={canEdit ? (event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDropStatus(status); } : undefined}
                onDragLeave={canEdit ? (event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropStatus((current) => current === status ? null : current); } : undefined}
                onDrop={canEdit ? (event) => handleDrop(status, event) : undefined}
              >
                <header className="pipeline-column-head">
                  <div className="pipeline-column-title-row">
                    <h2 id={`pipeline-column-${status}`}>{SPONSOR_STATUS_LABELS[status].label}</h2>
                    <span className="pipeline-count">{counts.get(status) ?? 0}</span>
                  </div>
                  <p className="pipeline-column-sum"><b>{formatEuro(sum)}</b><span>{usePledged ? "Zugesagt" : "Angefragt"}</span></p>
                  {dropStatus === status ? <p className="pipeline-drop-hint">Hier ablegen</p> : null}
                </header>

                <div className="pipeline-column-body" role="list" aria-label={`${SPONSOR_STATUS_LABELS[status].label}: Firmen`}>
                  {columnCompanies.length ? columnCompanies.map((company) => {
                    const late = Boolean(company.nextStepOn && isOpen(company) && daysUntil(company.nextStepOn) < 0);
                    const amount = company.pledgedMinor !== null ? company.pledgedMinor : company.askedMinor;
                    return (
                      <article
                        key={company.id}
                        className="pipeline-company"
                        data-pipeline-card=""
                        data-dragging={draggingId === company.id || undefined}
                        draggable={canEdit && !pendingMove && !movingId}
                        role="listitem"
                        onDragStart={canEdit ? (event) => {
                          if (event.target instanceof HTMLElement && event.target.closest("[data-pipeline-control]")) {
                            event.preventDefault();
                            return;
                          }
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", company.id);
                          setDraggingId(company.id);
                        } : undefined}
                        onDragEnd={canEdit ? () => { setDraggingId(null); setDropStatus(null); } : undefined}
                      >
                        <div className="pipeline-company-topline">
                          <div className="pipeline-company-title-area">
                            {canEdit ? <GripVertical className="pipeline-drag-grip" aria-hidden="true" /> : null}
                            <button type="button" className="pipeline-company-open" onClick={() => onOpenDetail(company.id)}>
                              <span className="pipeline-company-name">{company.name}</span>
                              <span className="pipeline-company-branch">{company.branch || "Branche nicht angegeben"}</span>
                            </button>
                          </div>
                          {canEdit ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                className="pipeline-move-trigger"
                                aria-label={`Firma ${company.name} verschieben`}
                                data-pipeline-control=""
                                disabled={Boolean(pendingMove || movingId)}
                              >
                                <ArrowRightLeft aria-hidden="true" />
                                <span>Verschieben</span>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="pipeline-move-menu">
                                {SPONSOR_STATUSES.map((target) => (
                                  <DropdownMenuItem
                                    key={target}
                                    className="pipeline-move-option"
                                    disabled={company.status === target || Boolean(pendingMove || movingId)}
                                    onClick={() => requestMove(company.id, target)}
                                  >
                                    {SPONSOR_STATUS_LABELS[target].label}
                                    {company.status === target ? <span aria-hidden="true"> · aktuell</span> : null}
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : null}
                        </div>

                        <button type="button" className="pipeline-company-details" onClick={() => onOpenDetail(company.id)}>
                          <span className="pipeline-company-amount">
                            <span>{company.pledgedMinor !== null ? "Zugesagt" : "Angefragt"}</span>
                            <b>{euroOrDash(amount)}</b>
                          </span>
                          <span className="pipeline-company-owner"><span>Zuständig</span><b>{company.ownerName ?? "Niemand"}</b></span>
                          <span className="pipeline-next-step" data-overdue={late || undefined}>
                            <span>{late ? "Überfällig" : "Nächster Schritt"}</span>
                            <b>{company.nextStep || (company.nextStepOn ? "Termin" : "Kein nächster Schritt")}{company.nextStepOn ? ` · ${dateOrDash(company.nextStepOn)}` : ""}</b>
                          </span>
                        </button>
                      </article>
                    );
                  }) : (
                    <p className="pipeline-empty-column">Noch keine Firmen in dieser Spalte.</p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {pendingMove?.kind === "amount" ? (
        <MoveAmountDialog
          key={`${pendingMove.company.id}-${pendingMove.status}`}
          company={pendingMove.company}
          status={pendingMove.status}
          busy={movingId === pendingMove.company.id}
          onCancel={cancelPendingMove}
          onConfirm={(amount) => { void persistMove(pendingMove, amount); }}
        />
      ) : null}
      {pendingMove?.kind === "ledger" ? (
        <LedgerMoveDialog
          key={`${pendingMove.company.id}-${pendingMove.status}`}
          company={pendingMove.company}
          status={pendingMove.status}
          busy={movingId === pendingMove.company.id}
          onCancel={cancelPendingMove}
          onConfirm={() => { void persistMove(pendingMove, pendingMove.company.pledgedMinor ?? undefined); }}
        />
      ) : null}
    </section>
  );
}
