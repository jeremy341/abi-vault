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

/* A drag past this distance, or a fast flick, dismisses the sheet. */
const SHEET_DISMISS_PX = 96;
const SHEET_FLICK_PX_PER_MS = 0.6;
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

export function getOverlayViewportInsets(
  layoutHeight: number,
  viewport: Pick<VisualViewport, "height" | "offsetTop" | "scale">,
) {
  // At pinch zoom the user can pan around the layout viewport.
  if (Math.abs(viewport.scale - 1) > 0.01 || viewport.height >= layoutHeight) return null;
  const top = Math.max(0, viewport.offsetTop);
  const bottom = Math.max(0, layoutHeight - top - viewport.height);
  return { top, bottom };
}

/** Keep fixed overlays within the visual viewport when the keyboard opens or the browser pans. */
export function trackOverlayViewport(anchor: HTMLElement, panel: HTMLElement) {
  const viewport = window.visualViewport;
  if (!viewport) return;

  let frame = 0;
  let previousTop = 0;
  let previousBottom = 0;

  function update() {
    frame = 0;
    if (!viewport) return;
    const layoutHeight = document.documentElement.clientHeight;
    const insets = getOverlayViewportInsets(layoutHeight, viewport);
    const top = insets?.top ?? 0;
    const bottom = insets?.bottom ?? 0;
    if (top !== previousTop || bottom !== previousBottom) {
      anchor.style.setProperty("--overlay-viewport-top", `${top}px`);
      anchor.style.setProperty("--overlay-viewport-bottom", `${bottom}px`);
      previousTop = top;
      previousBottom = bottom;
    }

    const visibleHeight = insets ? viewport.height : layoutHeight;
    const constrained = visibleHeight < 360;
    panel.toggleAttribute("data-constrained-viewport", constrained);
    panel.toggleAttribute("data-short-viewport", visibleHeight < 200);
    if (!insets && !constrained) return;

    const field = document.activeElement;
    if (!(field instanceof HTMLElement) || !panel.contains(field)) return;
    const scrollBody = field.closest<HTMLElement>(".ui-modal-body");
    if (!scrollBody || !panel.contains(scrollBody)) return;

    // Scroll only the body. scrollIntoView can also pan the document and restart
    // the browser's own keyboard-avoidance scroll.
    const bodyRect = scrollBody.getBoundingClientRect();
    const fieldRect = field.getBoundingClientRect();
    const gap = Math.min(8, Math.max(0, (bodyRect.height - fieldRect.height) / 2));
    const visibleTop = bodyRect.top + gap;
    const visibleBottom = bodyRect.bottom - gap;
    if (fieldRect.top < visibleTop || fieldRect.height > bodyRect.height) {
      scrollBody.scrollTop += fieldRect.top - visibleTop;
    } else if (fieldRect.bottom > visibleBottom) {
      scrollBody.scrollTop += fieldRect.bottom - visibleBottom;
    }
  }

  function scheduleUpdate() {
    if (!frame) frame = window.requestAnimationFrame(update);
  }

  update();
  viewport.addEventListener("resize", scheduleUpdate);
  viewport.addEventListener("scroll", scheduleUpdate);
  window.addEventListener("resize", scheduleUpdate);
  panel.addEventListener("focusin", scheduleUpdate);
  return () => {
    window.cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", scheduleUpdate);
    viewport.removeEventListener("scroll", scheduleUpdate);
    window.removeEventListener("resize", scheduleUpdate);
    panel.removeEventListener("focusin", scheduleUpdate);
    anchor.style.removeProperty("--overlay-viewport-top");
    anchor.style.removeProperty("--overlay-viewport-bottom");
    panel.removeAttribute("data-constrained-viewport");
    panel.removeAttribute("data-short-viewport");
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
    const duration = window.getComputedStyle(document.documentElement).getPropertyValue("--t-snap").trim();
    const exitMs = Number.parseFloat(duration) * (duration.endsWith("ms") ? 1 : 1000);
    timerRef.current = window.setTimeout(
      () => {
        timerRef.current = null;
        closingRef.current = false;
        dialogRef.current?.style.removeProperty("translate");
        overlayRef.current?.style.removeProperty("--dialog-drag-opacity");
        onCloseRef.current();
        // The parent decides whether this dialog stays; if it does, it appears again.
        setPhase("enter");
      },
      reducedMotion ? 0 : exitMs,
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
    const stopViewportTracking = trackOverlayViewport(overlay, dialog);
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
      stopViewportTracking?.();
      releaseScrollLock();

      window.requestAnimationFrame(() => {
        /* The button that opened the dialog may be gone by now (a row that moved after the action):
           then focus lands on the page content instead of being lost on the body. */
        const opener = previouslyFocused?.isConnected ? previouslyFocused : null;
        const topmostOverlay = dialogOverlayStack.topmost();
        if (topmostOverlay) {
          if (opener && topmostOverlay.contains(opener)) {
            opener.focus({ preventScroll: true });
            return;
          }
          const topmostDialog = topmostOverlay.querySelector<HTMLElement>(".ui-dialog-panel");
          const first = topmostDialog ? getFocusableElements(topmostDialog)[0] : null;
          (first ?? topmostDialog)?.focus({ preventScroll: true });
          return;
        }
        if (opener) opener.focus({ preventScroll: true });
        else document.getElementById("dashboard-content")?.focus({ preventScroll: true });
      });
    };
  }, [overlayId, portalTarget, requestClose]);

  function moveSheet(offset: number) {
    if (dialogRef.current) dialogRef.current.style.translate = `0 ${offset}px`;
    overlayRef.current?.style.setProperty("--dialog-drag-opacity", String(Math.max(0, 1 - offset / 360)));
  }

  function snapSheetBack() {
    const panel = dialogRef.current;
    const overlay = overlayRef.current;
    panel?.style.removeProperty("translate");
    overlay?.style.removeProperty("--dialog-drag-opacity");
  }

  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (closingRef.current || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id: event.pointerId,
      startY: event.clientY,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      velocity: 0,
    };
    overlayRef.current?.setAttribute("data-dragging", "");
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
    overlayRef.current?.removeAttribute("data-dragging");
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
            onLostPointerCapture={(event) => endDrag(event, true)}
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
