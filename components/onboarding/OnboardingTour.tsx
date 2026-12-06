"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useAccess } from "@/components/auth/AccessProvider";
import { Button, ModalBody, ModalFooter } from "@/components/kit";
import { visibleSections } from "@/components/presentation/navigation";
import { Dialog, DialogCloseButton } from "@/components/ui/dialog";
import { browserStores, markLater, markSeen, shouldAutoShow, snoozeVisit } from "@/features/onboarding/progress";
import { tourSteps, type TourStep } from "@/features/onboarding/tour";
import TourPicture from "./TourPicture";
import { TOUR_START_EVENT, hasOpenOverlay, isAutomatedBrowser } from "./tour-events";

/*
 * The welcome tour ("Willkommens-Rundgang").
 *
 * It renders nothing on the server and nothing on the first render in the browser, so the
 * markup always matches. Whether it opens by itself is decided in an effect after mount.
 *
 * How it ends:
 *   Überspringen, "Los geht's", "Zeig mir"   -> saved as "gesehen" on this device
 *   Später, Escape, the × or a tap beside it -> hidden for this visit; it counts (see progress.ts)
 * Starting it from the menu, the sheet or quick search never changes what is saved as "Später".
 */

/** Waits for the page to settle, so the tour does not fight the first paint. */
const AUTO_START_DELAY_MS = 900;

type Run = { auto: boolean; origin: HTMLElement | null };
type Ending = { reason: "seen" | "later"; leaving?: boolean };

/**
 * The close buttons are the dialog's own (they play its exit motion). This only notes, before the
 * click reaches the button, why the tour is closing.
 */
function Closing({ on, children }: { on: () => void; children: ReactNode }) {
  return <span className="onb-closing" onClickCapture={on}>{children}</span>;
}

function TourDialog({ steps, onEnd }: { steps: TourStep[]; onEnd: (ending: Ending) => void }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const ending = useRef<Ending>({ reason: "later" });
  const step = steps[index];
  const last = index === steps.length - 1;
  const position = `Schritt ${index + 1} von ${steps.length}`;

  /* Focus rests on the main button, also after "Weiter" turned into "Los geht's". The dialog
     chooses its own first control one frame later, so this waits two. */
  useEffect(() => {
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-onb-primary]")?.focus({ preventScroll: true }));
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [index]);

  function go(next: number) {
    setIndex(Math.min(Math.max(next, 0), steps.length - 1));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "ArrowRight" && !last) go(index + 1);
    else if (event.key === "ArrowLeft" && index > 0) go(index - 1);
    else return;
    event.preventDefault();
  }

  return (
    <Dialog label="Willkommens-Rundgang" size="md" dialogClassName="onb-dialog" overlayClassName="onb-overlay" onClose={() => onEnd(ending.current)}>
      <div className="onb" ref={root} onKeyDown={onKeyDown}>
        <div className="onb-top">
          <p className="onb-position">{position}</p>
          <Closing on={() => { ending.current = { reason: "seen" }; }}>
            <DialogCloseButton className="ui-btn" data-variant="ghost" data-size="md" data-onb-skip="" aria-label="Rundgang überspringen">
              Überspringen
            </DialogCloseButton>
          </Closing>
        </div>
        <ModalBody className="onb-body">
          <TourPicture spec={step.picture} />
          <div className="onb-copy" key={step.id}>
            <h2 className="onb-title">{step.title}</h2>
            <p className="onb-text">{step.text}</p>
            {step.go ? (
              <Closing on={() => {
                ending.current = { reason: "seen", leaving: true };
                router.push(step.go!.href);
              }}>
                <DialogCloseButton className="ui-btn onb-show" data-variant="secondary" data-size="md" aria-label={`Zeig mir ${step.go.target}`}>
                  Zeig mir
                </DialogCloseButton>
              </Closing>
            ) : null}
          </div>
          {/* The one place a screen reader hears the new step; the buttons keep their focus. */}
          <p className="onb-live" role="status">{`${position}: ${step.title}`}</p>
        </ModalBody>
        <ModalFooter className="onb-foot">
          <ol className="onb-dots" aria-hidden="true">
            {steps.map((entry, dot) => <li key={entry.id} data-state={dot === index ? "now" : dot < index ? "done" : undefined} />)}
          </ol>
          <div className="onb-actions">
            <Closing on={() => { ending.current = { reason: "later" }; }}>
              <DialogCloseButton className="ui-btn" data-variant="ghost" data-size="md">Später</DialogCloseButton>
            </Closing>
            {index > 0 ? (
              <Button variant="secondary" onClick={() => go(index - 1)}>
                <ChevronLeft aria-hidden="true" />Zurück
              </Button>
            ) : null}
            {last ? (
              <Closing on={() => { ending.current = { reason: "seen" }; }}>
                <DialogCloseButton className="ui-btn" data-variant="primary" data-size="md" data-onb-primary="">Los geht’s</DialogCloseButton>
              </Closing>
            ) : (
              <Button variant="primary" data-onb-primary="" onClick={() => go(index + 1)}>
                Weiter<ChevronRight aria-hidden="true" />
              </Button>
            )}
          </div>
        </ModalFooter>
      </div>
    </Dialog>
  );
}

export default function OnboardingTour({ showReimbursements }: { showReimbursements: boolean }) {
  const { role, can, workspaces } = useAccess();
  const pathname = usePathname();
  const [run, setRun] = useState<Run | null>(null);
  const steps = useMemo(() => tourSteps({
    role,
    can,
    workspaces,
    visibleSectionLabels: visibleSections("finance", { can, showReimbursements }).map((section) => section.label),
  }), [role, can, workspaces, showReimbursements]);
  const available = steps.length > 0;

  /* The first visit, and a later one while a dialog was in the way. */
  useEffect(() => {
    if (!available || run || !pathname.startsWith("/dashboard")) return;
    const timer = window.setTimeout(() => {
      if (window.matchMedia("print").matches || hasOpenOverlay() || isAutomatedBrowser()) return;
      const { local, session } = browserStores();
      if (shouldAutoShow(local, session)) setRun({ auto: true, origin: null });
    }, AUTO_START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [available, run, pathname]);

  /* "Rundgang starten" from the sidebar, the sheet and quick search. */
  useEffect(() => {
    if (!available) return;
    function onStart(event: Event) {
      if (hasOpenOverlay()) return;
      const origin = (event as CustomEvent<{ origin?: HTMLElement | null }>).detail?.origin ?? null;
      setRun((current) => current ?? { auto: false, origin });
    }
    window.addEventListener(TOUR_START_EVENT, onStart);
    return () => window.removeEventListener(TOUR_START_EVENT, onStart);
  }, [available]);

  /* An address with ?rundgang=1 starts it, for example from a link on the help page. */
  useEffect(() => {
    if (!available) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("rundgang")) return;
    url.searchParams.delete("rundgang");
    window.history.replaceState(window.history.state, "", url);
    const timer = window.setTimeout(() => { if (!hasOpenOverlay()) setRun((current) => current ?? { auto: false, origin: null }); }, 400);
    return () => window.clearTimeout(timer);
  }, [available, pathname]);

  const end = useCallback(({ reason, leaving }: Ending) => {
    const { local, session } = browserStores();
    const current = run;
    if (reason === "seen") markSeen(local);
    else if (current?.auto) markLater(local, session);
    else snoozeVisit(session);
    setRun(null);
    const origin = current?.origin;
    if (leaving) {
      window.setTimeout(() => document.getElementById("dashboard-content")?.focus({ preventScroll: true }), 80);
    } else if (origin) {
      /* The dialog hands focus back to what had it before; a closed menu left nothing there. */
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        if (origin.isConnected) origin.focus({ preventScroll: true });
      }));
    }
  }, [run]);

  if (!run || !available) return null;
  return <TourDialog steps={steps} onEnd={end} />;
}
