"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useId,
  type ComponentProps,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { usePresentationMode } from "@/hooks/use-presentation-mode";
import { cn } from "@/lib/utils";

/* Matches the exit keyframes in styles/overlays.css. */
const EXIT_MS = 220;
/* A drag past this distance, or a fast flick, dismisses the sheet. */
const SHEET_DISMISS_PX = 96;
const SHEET_FLICK_PX_PER_MS = 0.6;
const SNAP_BACK_MS = 260;
const subscribeToNothing = () => () => {};
const getServerPortalSnapshot = () => null;

type DialogProps = {
  children: ReactNode;
  onClose: () => void;
  label: string;
  overlayClassName?: string;
  dialogClassName?: string;
  size?: "sm" | "md" | "lg" | "xl";
};

const DialogCloseContext = createContext<(() => void) | null>(null);
const DialogOverlayContext = createContext<string | null>(null);

export function createDialogOverlayStack<T>() {
  const overlays: T[] = [];

  function unregister(overlay: T) {
    const index = overlays.lastIndexOf(overlay);
    if (index !== -1) overlays.splice(index, 1);
  }

  return {
    register(overlay: T) {
      unregister(overlay);
      overlays.push(overlay);
      return () => unregister(overlay);
    },
    unregister,
    topmost() {
      return overlays.at(-1);
    },
    isTopmost(overlay: T) {
      return overlays.at(-1) === overlay;
    },
  };
}

const dialogOverlayStack = createDialogOverlayStack<HTMLElement>();

type ScrollLockSnapshot = {
  body: Pick<CSSStyleDeclaration, "position" | "top" | "left" | "width" | "overflow" | "paddingRight">;
  rootOverflow: string;
  scrollX: number;
  scrollY: number;
};

let activeScrollLocks = 0;
let scrollLockSnapshot: ScrollLockSnapshot | null = null;

function lockDocumentScroll() {
  if (activeScrollLocks === 0) {
    const body = document.body;
    const root = document.documentElement;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const scrollbarGap = Math.max(0, window.innerWidth - root.clientWidth);
    const paddingRight = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;

    scrollLockSnapshot = {
      body: {
        position: body.style.position,
        top: body.style.top,
        left: body.style.left,
        width: body.style.width,
        overflow: body.style.overflow,
        paddingRight: body.style.paddingRight,
      },
      rootOverflow: root.style.overflow,
      scrollX,
      scrollY,
    };

    root.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `${-scrollY}px`;
    body.style.left = `${-scrollX}px`;
    body.style.width = "100%";
    body.style.overflow = "hidden";
    if (scrollbarGap > 0) body.style.paddingRight = `${paddingRight + scrollbarGap}px`;
  }

  activeScrollLocks += 1;
  let released = false;

  return () => {
    if (released) return;
    released = true;
    activeScrollLocks = Math.max(0, activeScrollLocks - 1);
    if (activeScrollLocks !== 0 || !scrollLockSnapshot) return;

    const snapshot = scrollLockSnapshot;
    const body = document.body;
    const root = document.documentElement;
    body.style.position = snapshot.body.position;
    body.style.top = snapshot.body.top;
    body.style.left = snapshot.body.left;
    body.style.width = snapshot.body.width;
    body.style.overflow = snapshot.body.overflow;
    body.style.paddingRight = snapshot.body.paddingRight;
    root.style.overflow = snapshot.rootOverflow;
    scrollLockSnapshot = null;
    if (window.scrollX !== snapshot.scrollX || window.scrollY !== snapshot.scrollY) {
      window.scrollTo(snapshot.scrollX, snapshot.scrollY);
    }
  };
}

function getOpenPopups(overlayId: string) {
  return [...document.querySelectorAll<HTMLElement>('[data-dialog-owner][data-open]')]
    .filter((popup) => popup.dataset.dialogOwner === overlayId);
}

export function getFocusableElements(dialog: HTMLElement) {
  return [...dialog.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]',
  )].filter((element) => {
    if (element.matches(':disabled, [tabindex="-1"]') || element.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
    const style = window.getComputedStyle(element);
    return style.visibility !== "hidden" && style.display !== "none" && element.getClientRects().length > 0;
  });
}

export function useDialogOverlayId() {
  return useContext(DialogOverlayContext);
}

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
  const overlayId = useId();
  const parentOverlayId = useContext(DialogOverlayContext);
  const [shouldPortal] = useState(() => Boolean(parentOverlayId || dialogOverlayStack.topmost()));
  const getPortalSnapshot = useCallback(() => shouldPortal ? document.body : null, [shouldPortal]);
  const portalTarget = useSyncExternalStore(subscribeToNothing, getPortalSnapshot, getServerPortalSnapshot);
  const sheet = mode === "phone";
  const variant = sheet ? "sheet" : "modal";
  const [phase, setPhase] = useState<"enter" | "exit">("enter");
  const dialogRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const closingRef = useRef(false);
  const popupDismissStartedRef = useRef(false);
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
    const overlay = overlayRef.current;
    if (!dialog || !overlay) return;

    const unregisterOverlay = dialogOverlayStack.register(overlay);
    const releaseScrollLock = lockDocumentScroll();
    const focusFirst = () => {
      if (!dialogOverlayStack.isTopmost(overlay)) return;
      const first = getFocusableElements(dialog)[0];
      (first ?? dialog).focus({ preventScroll: true });
    };
    const initialFocusFrame = window.requestAnimationFrame(focusFirst);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!dialogOverlayStack.isTopmost(overlay)) return;

      const openPopups = getOpenPopups(overlayId);
      if (event.key === "Escape") {
        if (openPopups.length > 0) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        requestClose();
        return;
      }
      if (event.key !== "Tab") return;

      const activeElement = document.activeElement;
      if (openPopups.some((popup) => popup.contains(activeElement))) return;

      const focusable = getFocusableElements(dialog);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
      } else if (event.shiftKey && (activeElement === first || !dialog.contains(activeElement))) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && (activeElement === last || !dialog.contains(activeElement))) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (!dialogOverlayStack.isTopmost(overlay)) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (dialog.contains(target) || getOpenPopups(overlayId).some((popup) => popup.contains(target))) return;
      focusFirst();
    };

    const handlePointerDown = (event: PointerEvent) => {
      popupDismissStartedRef.current =
        event.target === overlay && getOpenPopups(overlayId).length > 0;
    };

    document.addEventListener("keydown", handleKeyDown, true);
    document.addEventListener("focusin", handleFocusIn, true);
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      document.removeEventListener("focusin", handleFocusIn, true);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.cancelAnimationFrame(initialFocusFrame);
      unregisterOverlay();
      releaseScrollLock();

      if (!previouslyFocused?.isConnected) return;
      window.requestAnimationFrame(() => {
        const topmostOverlay = dialogOverlayStack.topmost();
        if (topmostOverlay) {
          if (topmostOverlay.contains(previouslyFocused)) {
            previouslyFocused.focus({ preventScroll: true });
            return;
          }
          const topmostDialog = topmostOverlay.querySelector<HTMLElement>(".ui-dialog-panel");
          const first = topmostDialog ? getFocusableElements(topmostDialog)[0] : null;
          (first ?? topmostDialog)?.focus({ preventScroll: true });
          return;
        }
        previouslyFocused.focus({ preventScroll: true });
      });
    };
  }, [overlayId, portalTarget, requestClose]);

  function moveSheet(offset: number) {
    dialogRef.current?.style.setProperty("--sheet-drag", `${offset}px`);
    if (dialogRef.current) dialogRef.current.style.translate = `0 ${offset}px`;
    if (overlayRef.current) overlayRef.current.style.opacity = String(Math.max(0, 1 - offset / 360));
  }

  function snapSheetBack() {
    const panel = dialogRef.current;
    const overlay = overlayRef.current;
    if (!panel) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      panel.style.transition = "";
      panel.style.translate = "";
      panel.style.setProperty("--sheet-drag", "0px");
      if (overlay) {
        overlay.style.transition = "";
        overlay.style.opacity = "";
      }
      return;
    }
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

  const overlay = (
    <div
      ref={overlayRef}
      className={cn("ui-dialog-overlay", overlayClassName)}
      role="presentation"
      data-overlay-id={overlayId}
      data-phase={phase}
      data-variant={variant}
      onPointerUpCapture={() => {
        window.setTimeout(() => { popupDismissStartedRef.current = false; }, 0);
      }}
      onMouseDown={(event) => {
        const popupDismissStarted = popupDismissStartedRef.current;
        popupDismissStartedRef.current = false;
        if (
          event.target === event.currentTarget &&
          dialogOverlayStack.isTopmost(event.currentTarget) &&
          !popupDismissStarted &&
          getOpenPopups(overlayId).length === 0
        ) {
          requestClose();
        }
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
        <DialogOverlayContext.Provider value={overlayId}>
          <DialogCloseContext.Provider value={requestClose}>{children}</DialogCloseContext.Provider>
        </DialogOverlayContext.Provider>
      </div>
    </div>
  );

  if (!shouldPortal) return overlay;
  return portalTarget ? createPortal(overlay, portalTarget) : null;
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
