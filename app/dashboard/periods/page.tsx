"use client";

import { CalendarClock, Check, Info, Lock, Unlock, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import { LoadingStatus } from "@/components/ui/loading-state";
import {
  listAccountingPeriodsForCurrentOrganization,
  type AccountingPeriodListItem,
} from "@/features/finance/actions/queries";
import { lockAccountingPeriod, unlockAccountingPeriod } from "@/features/finance/actions/wallets";
import { InlineError, LedgerList, LedgerRow, LedgerRowsSkeleton, StatusMark } from "@/components/ledger";
import { usePresentationMode } from "@/hooks/use-presentation-mode";
import styles from "./periods.module.css";
import phoneStyles from "./periods-phone.module.css";

const monthFormatter = new Intl.DateTimeFormat("de-DE", {
  month: "long",
  year: "numeric",
});

function periodLabel(period: AccountingPeriodListItem) {
  return monthFormatter.format(new Date(period.year, period.month - 1, 1));
}

function statusLabel(period: AccountingPeriodListItem) {
  if (period.status === "open") return "Offen";
  return period.lockedByName ? `Gesperrt von ${period.lockedByName}` : "Gesperrt";
}

export default function PeriodsPage() {
  const mode = usePresentationMode();
  const phone = mode === "phone";
  const ui = phone ? phoneStyles : styles;
  const [periods, setPeriods] = useState<AccountingPeriodListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [target, setTarget] = useState<AccountingPeriodListItem | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const activePeriod = periods.find((period) => period.status === "open") ?? null;
  const openCount = periods.filter((period) => period.status === "open").length;
  const lockedCount = periods.filter((period) => period.status === "locked").length;

  useEffect(() => {
    let active = true;
    listAccountingPeriodsForCurrentOrganization()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setError("Die Buchungszeiträume konnten nicht geladen werden.");
          return;
        }
        setPeriods(result.items);
      })
      .catch(() => {
        if (active) {
          setError("Die Buchungszeiträume konnten nicht geladen werden.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openPeriodAction(period: AccountingPeriodListItem) {
    setTarget(period);
    setReason("");
    setMessage("");
  }

  async function confirmPeriodAction() {
    if (!target || saving || !reason.trim()) return;
    setSaving(true);
    const action = target.status === "open" ? lockAccountingPeriod : unlockAccountingPeriod;
    const result = await action({ periodId: target.id, reason: reason.trim() });
    if (!result.success) {
      setMessage(result.error.message);
    } else {
      setPeriods((current) =>
        current.map((period) =>
          period.id === target.id
            ? {
                ...period,
                status: target.status === "open" ? "locked" : "open",
              }
            : period,
        ),
      );
      setTarget(null);
      setMessage(`${periodLabel(target)} wurde ${target.status === "open" ? "gesperrt" : "entsperrt"}.`);
    }
    setSaving(false);
  }

  const yearGroups = new Map<number, AccountingPeriodListItem[]>();
  for (const period of periods) {
    yearGroups.set(period.year, [...(yearGroups.get(period.year) ?? []), period]);
  }

  const actionDialog = target ? (
<Dialog
          label={target.status === "open" ? "Buchungszeitraum sperren" : "Buchungszeitraum entsperren"}
          onClose={() => {
            if (!saving) setTarget(null);
          }}
          overlayClassName={ui.overlay}
          dialogClassName={ui.dialog}
        >
          <header className={ui.dialogHeader}>
            <div>
              <h2>
                {target.status === "open"
                  ? "Buchungszeitraum sperren?"
                  : "Buchungszeitraum entsperren?"}
              </h2>
              <p>{periodLabel(target)}</p>
            </div>
            <DialogCloseButton
              className={ui.closeButton}
              disabled={saving}
              aria-label="Dialog schließen"
            >
              <X />
            </DialogCloseButton>
          </header>
          <div className={ui.dialogBody}>
            <span className={ui.dialogIcon}>
              {target.status === "open" ? <Lock /> : <Unlock />}
            </span>
            <p>
              {target.status === "open"
                ? "Gebuchte Transaktionen können nach dem Sperren nicht mehr geändert werden."
                : "Der Zeitraum wird wieder für berechtigte Änderungen geöffnet."}
            </p>
            <label>
              <span>Grund</span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="z. B. Monatsabschluss geprüft …"
                rows={3}
              />
            </label>
            {message ? (
              <p className={ui.dialogError} role="alert">
                {message}
              </p>
            ) : null}
          </div>
          <footer className={ui.dialogFooter}>
            <DialogCloseButton
              className={ui.cancelButton}
              disabled={saving}
            >
              Abbrechen
            </DialogCloseButton>
            <button
              type="button"
              className={ui.confirmButton}
              onClick={confirmPeriodAction}
              disabled={saving || !reason.trim()}
              aria-busy={saving}
            >
              {saving
                ? "Wird gespeichert …"
                : target.status === "open"
                  ? "Zeitraum sperren"
                  : "Zeitraum entsperren"}
            </button>
          </footer>
        </Dialog>
  ) : null;

  if (phone) {
    return (
      <section className={phoneStyles.page} aria-busy={loading}>
        <LoadingStatus loading={loading} label="Buchungszeiträume werden geladen…" />
        {error ? <InlineError message={error} /> : null}
        <p className={phoneStyles.lead}>
          <Lock aria-hidden="true" /> Nur Administratoren können Zeiträume sperren.
        </p>
        <dl className={phoneStyles.summary}>
          <div className={phoneStyles.active}>
            <dt>Aktiver Zeitraum</dt>
            <dd>{activePeriod ? periodLabel(activePeriod) : "Keiner"}</dd>
          </div>
          <div className={phoneStyles.counts}>
            <div>
              <dt>Offen</dt>
              <dd>{openCount}</dd>
            </div>
            <div>
              <dt>Gesperrt</dt>
              <dd>{lockedCount}</dd>
            </div>
          </div>
        </dl>
        {loading && !periods.length ? (
          <LedgerRowsSkeleton rows={6} lead={false} label="Buchungszeiträume werden geladen" />
        ) : null}
        {!loading && !periods.length ? (
          <p className={phoneStyles.empty}>Keine Buchungszeiträume gefunden.</p>
        ) : null}
        {Array.from(yearGroups.entries()).map(([year, items]) => (
          <section key={year} className={phoneStyles.year} aria-labelledby={`periods-${year}`}>
            <header className={phoneStyles.yearHead}>
              <h2 id={`periods-${year}`}>{year}</h2>
              <span>{items.length} Monate</span>
            </header>
            <LedgerList>
              {items.map((period) => (
                <LedgerRow
                  key={period.id}
                  title={periodLabel(period)}
                  meta={
                    <StatusMark
                      kind={period.status === "open" ? "open" : "done"}
                      label={statusLabel(period)}
                    />
                  }
                  value={
                    <span className={phoneStyles.action}>
                      {period.status === "open" ? <Lock aria-hidden="true" /> : <Unlock aria-hidden="true" />}
                      {period.status === "open" ? "Sperren" : "Entsperren"}
                    </span>
                  }
                  onClick={() => openPeriodAction(period)}
                />
              ))}
            </LedgerList>
          </section>
        ))}
        <p className={phoneStyles.note}>
          <Info aria-hidden="true" />
          <span>Gesperrte Zeiträume schützen abgeschlossene Buchungen vor unbeabsichtigten Änderungen.</span>
        </p>
        <p className={phoneStyles.message} role="status" aria-live="polite">
          {message}
        </p>
        {actionDialog}
      </section>
    );
  }

  return (
    <section className={styles.page} aria-busy={loading}>
      <LoadingStatus loading={loading} label="Buchungszeiträume werden geladen…" />
      {error ? <InlineError message={error} /> : null}
      <header className={styles.pageBanner} data-ui-slot="page-banner">
        <div className={styles.headerCopy}>
          <span className={styles.eyebrow}>Arbeitsbereich</span>
          <h1>Buchungszeiträume</h1>
          <p>Schließe geprüfte Monate ab, damit gebuchte Transaktionen nachvollziehbar bleiben.</p>
        </div>
        <div className={styles.bannerActions}>
          {activePeriod ? (
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => openPeriodAction(activePeriod)}
              disabled={loading}
              data-ui-slot="primary-action"
            >
              <Lock aria-hidden="true" /> Sperren
            </button>
          ) : null}
          <span className={styles.adminBadge}>
            <Lock aria-hidden="true" /> Nur für Administratoren
          </span>
        </div>
      </header>

      <div className={styles.toolbar} data-ui-slot="toolbar">
        <dl className={styles.statusSegments} aria-label="Zeitraumstatus">
          <div className={styles.statusSegment}>
            <dt>Offene Zeiträume</dt>
            <dd>{openCount}</dd>
          </div>
          <div className={styles.statusSegment}>
            <dt>Gesperrte Zeiträume</dt>
            <dd>{lockedCount}</dd>
          </div>
        </dl>
      </div>

      <div className={styles.contentGrid} data-ui-slot="content">
        <article className={styles.listPanel} data-ui-slot="primary-panel">
          {!loading && !periods.length ? (
            <p className={styles.empty}>Keine Buchungszeiträume gefunden.</p>
          ) : null}
          {Array.from(yearGroups.entries()).map(([year, items]) => (
            <section className={styles.yearGroup} key={year} aria-labelledby={`periods-${year}`}>
              <header className={styles.listHeader}>
                <h2 id={`periods-${year}`}>{year}</h2>
              </header>
              <div className={styles.tableHeader}>
                <span>Zeitraum</span>
                <span>Status</span>
                <span>Aktion</span>
              </div>
              <div className={styles.rows}>
                {items.map((period) => (
                  <div className={styles.row} key={period.id}>
                    <strong>{periodLabel(period)}</strong>
                    <span
                      className={`${styles.status} ${period.status === "open" ? styles.open : styles.locked}`}
                    >
                      {period.status === "open" ? (
                        <Check aria-hidden="true" />
                      ) : (
                        <Lock aria-hidden="true" />
                      )}
                      <span>{period.status === "open" ? "Offen" : "Gesperrt"}</span>
                      {period.lockedByName ? <small>von {period.lockedByName}</small> : null}
                    </span>
                    <button
                      type="button"
                      className={styles.actionButton}
                      onClick={() => openPeriodAction(period)}
                    >
                      {period.status === "open" ? (
                        <Lock aria-hidden="true" />
                      ) : (
                        <Unlock aria-hidden="true" />
                      )}
                      {period.status === "open" ? "Sperren" : "Entsperren"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </article>

        <aside className={styles.sideRail} data-ui-slot="secondary-panel">
          <section className={styles.activePeriodPanel} aria-label="Aktiver Zeitraum">
            <span className={styles.activePeriodIcon}>
              <CalendarClock aria-hidden="true" />
            </span>
            <span>
              <small>Aktiver Zeitraum</small>
              <strong>{activePeriod ? periodLabel(activePeriod) : "Keiner"}</strong>
            </span>
          </section>
          <p className={styles.infoNote}>
            <Info aria-hidden="true" />
            <span>Gesperrte Zeiträume schützen abgeschlossene Buchungen vor unbeabsichtigten Änderungen.</span>
          </p>
        </aside>
      </div>
      <p className={styles.message} role="status" aria-live="polite">
        {message}
      </p>
      {actionDialog}
    </section>
  );
}
