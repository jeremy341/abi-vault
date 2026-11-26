"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { usePresentationMode } from "@/hooks/use-presentation-mode";
import { cn } from "@/lib/utils";

/* Matches the exit keyframes in styles/overlays.css. */
const EXIT_MS = 220;
/* A drag past this distance, or a fast flick, dismisses the sheet. */
const SHEET_DISMISS_PX = 96;
const SHEET_FLICK_PX_PER_MS = 0.6;
const SNAP_BACK_MS = 260;

type DialogProps = {
  children: ReactNode;
  onClose: () => void;
  label: string;
  overlayClassName?: string;
  dialogClassName?: string;
  size?: "sm" | "md" | "lg" | "xl";
};

const DialogCloseContext = createContext<(() => void) | null>(null);

/**
 * A modal on desktop and tablet, a bottom sheet on phone. Escape, the backdrop, a drag-down
 * on the sheet handle and any DialogCloseButton play the exit motion first, then call onClose.
 */
export function Dialog({
  children,
  onClose,
  label,
  overlayClassName,
  dialogClassName,
  size = "md",
}: DialogProps) {
  const mode = usePresentationMode();
  const sheet = mode === "phone";
  const variant = sheet ? "sheet" : "modal";
  const [phase, setPhase] = useState<"enter" | "exit">("enter");
  const dialogRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const closingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const dragRef = useRef<{
    id: number;
    startY: number;
    lastY: number;
    lastTime: number;
    velocity: number;
  } | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setPhase("exit");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timerRef.current = window.setTimeout(
      () => {
        timerRef.current = null;
        closingRef.current = false;
        if (dialogRef.current) {
          dialogRef.current.style.translate = "";
          dialogRef.current.style.setProperty("--sheet-drag", "0px");
        }
        if (overlayRef.current) overlayRef.current.style.opacity = "";
        onCloseRef.current();
        // The parent decides whether this dialog stays; if it does, it appears again.
        setPhase("enter");
      },
      reducedMotion ? 0 : EXIT_MS,
    );
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const focusable = dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable?.[0];
    const last = focusable?.[focusable.length - 1];

    window.requestAnimationFrame(() => (first ?? dialog)?.focus());

    const handleKeyDown = (event: KeyboardEvent) => {
      /* With a dropdown or calendar open, Escape belongs to that popup, not to the dialog.
         A closed dropdown stays in the page, so only popups marked as open count. */
      if (event.key === "Escape" && !document.querySelector(".ui-popup[data-open], [data-popup-layer][data-open]")) requestClose();
      if (event.key !== "Tab" || !first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    /* Capture phase: this runs before an open popup closes itself, so the popup is still there to be seen. */
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      previouslyFocused?.focus();
    };
  }, [requestClose]);

  function moveSheet(offset: number) {
    dialogRef.current?.style.setProperty("--sheet-drag", `${offset}px`);
    if (dialogRef.current) dialogRef.current.style.translate = `0 ${offset}px`;
    if (overlayRef.current) overlayRef.current.style.opacity = String(Math.max(0, 1 - offset / 360));
  }

  function snapSheetBack() {
    const panel = dialogRef.current;
    const overlay = overlayRef.current;
    if (!panel) return;
    panel.style.transition = "translate var(--t-snap) var(--ease-sheet)";
    panel.style.translate = "0 0";
    if (overlay) {
      overlay.style.transition = "opacity var(--t-snap) var(--ease-snap)";
      overlay.style.opacity = "1";
    }
    window.setTimeout(() => {
      panel.style.transition = "";
      panel.style.translate = "";
      panel.style.setProperty("--sheet-drag", "0px");
      if (overlay) {
        overlay.style.transition = "";
        overlay.style.opacity = "";
      }
    }, SNAP_BACK_MS);
  }

  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (closingRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      velocity: 0,
    };
    if (dialogRef.current) dialogRef.current.style.transition = "none";
  }

  function trackDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    drag.velocity = Math.max(0, event.clientY - drag.lastY) / Math.max(1, event.timeStamp - drag.lastTime);
    drag.lastY = event.clientY;
    drag.lastTime = event.timeStamp;
    moveSheet(Math.max(0, event.clientY - drag.startY));
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    if (dialogRef.current) dialogRef.current.style.transition = "";
    const offset = Math.max(0, event.clientY - drag.startY);
    if (!cancelled && (offset > SHEET_DISMISS_PX || drag.velocity > SHEET_FLICK_PX_PER_MS)) {
      requestClose();
      return;
    }
    snapSheetBack();
  }

  return (
    <div
      ref={overlayRef}
      className={cn("ui-dialog-overlay", overlayClassName)}
      role="presentation"
      data-phase={phase}
      data-variant={variant}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        className={cn("ui-dialog-panel", dialogClassName)}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        data-size={size}
        data-phase={phase}
        data-variant={variant}
      >
        {sheet ? (
          <div
            className="ui-dialog-grab"
            aria-hidden="true"
            onPointerDown={startDrag}
            onPointerMove={trackDrag}
            onPointerUp={(event) => endDrag(event, false)}
            onPointerCancel={(event) => endDrag(event, true)}
          >
            <span />
          </div>
        ) : null}
        <DialogCloseContext.Provider value={requestClose}>{children}</DialogCloseContext.Provider>
      </div>
    </div>
  );
}

/** A close control that plays the dialog's exit motion before the dialog unmounts. */
export function DialogCloseButton({
  children,
  disabled,
  ...props
}: Omit<ComponentProps<"button">, "onClick" | "type">) {
  const close = useContext(DialogCloseContext);
  return (
    <button type="button" {...props} disabled={disabled} onClick={() => close?.()}>
      {children}
    </button>
  );
}
