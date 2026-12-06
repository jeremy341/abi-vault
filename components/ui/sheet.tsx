"use client";

import * as React from "react";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { getFocusableElements, trackOverlayViewport, useDialogOverlayId } from "@/components/ui/dialog";
import { XIcon } from "lucide-react";

type SheetPointerEvent = Parameters<NonNullable<SheetPrimitive.Popup.Props["onPointerDown"]>>[0];

const SheetModalContext = React.createContext<SheetPrimitive.Root.Props["modal"]>(true);

function Sheet({ modal = true, ...props }: SheetPrimitive.Root.Props) {
  return (
    <SheetModalContext.Provider value={modal}>
      <SheetPrimitive.Root data-slot="sheet" modal={modal} {...props} />
    </SheetModalContext.Provider>
  );
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn("ui-sheet-overlay", className)}
      {...props}
    />
  );
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  dragDismiss = false,
  dragHandleClassName,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: "top" | "right" | "bottom" | "left";
  showCloseButton?: boolean;
  dragDismiss?: boolean;
  dragHandleClassName?: string;
}) {
  const modal = React.useContext(SheetModalContext);
  const dialogOwner = useDialogOverlayId();
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const dragRef = React.useRef<{ pointerId: number; startY: number; lastY: number; lastTime: number; velocity: number } | null>(null);
  const popupRef = React.useRef<HTMLDivElement>(null);
  const attachPopup = React.useCallback((panel: HTMLDivElement | null) => {
    popupRef.current = panel;
    if (!panel) return;
    const stopViewportTracking = trackOverlayViewport(panel, panel);
    return () => {
      stopViewportTracking?.();
      popupRef.current = null;
    };
  }, []);
  const frameRef = React.useRef<number | null>(null);
  const dragOffsetRef = React.useRef(0);
  const didDragRef = React.useRef(false);
  const { style, onKeyDown, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, ...popupProps } = props;

  const handleKeyDown: NonNullable<SheetPrimitive.Popup.Props["onKeyDown"]> = (event) => {
    onKeyDown?.(event);
    const panel = event.currentTarget;
    if (!modal || event.defaultPrevented || event.key !== "Tab" || !(event.target instanceof Node) || !panel.contains(event.target)) return;

    // Wrap before focus reaches Base UI's focus guards, which are outside the panel.
    const focusable = getFocusableElements(panel);
    const first = focusable[0];
    const last = focusable.at(-1);
    const boundary = event.shiftKey ? first : last;
    if (event.target !== boundary && event.target !== panel) return;
    event.preventDefault();
    ((event.shiftKey ? last : first) ?? panel).focus({ preventScroll: true });
  };

  function handlePointerDown(event: SheetPointerEvent) {
    onPointerDown?.(event);
    if (!dragDismiss || side !== "bottom" || !(event.target instanceof Element) || !event.target.closest("[data-sheet-drag-handle]")) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.target.closest("button")?.setPointerCapture(event.pointerId);
    didDragRef.current = false;
    dragRef.current = { pointerId: event.pointerId, startY: event.clientY, lastY: event.clientY, lastTime: performance.now(), velocity: 0 };
    popupRef.current?.style.setProperty("transition", "none");
    popupRef.current?.style.setProperty("will-change", "transform");
  }

  function handlePointerMove(event: SheetPointerEvent) {
    onPointerMove?.(event);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const now = performance.now();
    drag.velocity = Math.max(0, event.clientY - drag.lastY) / Math.max(1, now - drag.lastTime);
    drag.lastY = event.clientY;
    drag.lastTime = now;
    dragOffsetRef.current = Math.min(Math.max(0, event.clientY - drag.startY), window.innerHeight * 0.8);
    if (frameRef.current === null) {
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        popupRef.current?.style.setProperty("transform", `translate3d(0, ${dragOffsetRef.current}px, 0)`);
      });
    }
  }

  function finishDrag(event: SheetPointerEvent) {
    onPointerUp?.(event);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - drag.startY);
    didDragRef.current = distance >= 8;
    dragRef.current = null;
    if (distance >= 72 || drag.velocity >= 0.11) {
      resetDragStyles();
      closeRef.current?.click();
    } else {
      settleDragStyles();
    }
  }

  function cancelDrag(event: SheetPointerEvent) {
    onPointerCancel?.(event);
    dragRef.current = null;
    settleDragStyles();
  }

  function resetDragStyles() {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    dragOffsetRef.current = 0;
    if (popupRef.current) {
      popupRef.current.style.removeProperty("transform");
      popupRef.current.style.removeProperty("transition");
      popupRef.current.style.removeProperty("will-change");
    }
  }

  function settleDragStyles() {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    dragOffsetRef.current = 0;
    if (!popupRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      resetDragStyles();
      return;
    }
    popupRef.current.style.setProperty("transition", "transform var(--t-snap) var(--ease-sheet)");
    popupRef.current.style.setProperty("transform", "translate3d(0, 0, 0)");
    window.setTimeout(resetDragStyles, 220);
  }

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Popup
        ref={attachPopup}
        data-slot="sheet-content"
        data-dialog-owner={dialogOwner ?? undefined}
        data-side={side}
        data-has-close={showCloseButton || undefined}
        className={cn("ui-sheet-content", className)}
        aria-modal={modal === true}
        {...popupProps}
        style={style}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
      >
        {dragDismiss && side === "bottom" ? (
          <>
            <SheetPrimitive.Close render={<button ref={closeRef} type="button" className="sr-only" tabIndex={-1} aria-hidden="true" />} />
            <button
              type="button"
              data-sheet-drag-handle
              className={cn("ui-sheet-drag-handle", dragHandleClassName)}
              aria-label="Schließen"
              onClick={(event) => {
                if (!didDragRef.current || event.detail === 0) closeRef.current?.click();
              }}
            />
          </>
        ) : null}
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button variant="ghost" size="sm" iconOnly className="ui-sheet-close" />
            }
          >
            <XIcon />
            <span className="sr-only">Schließen</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Popup>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("ui-sheet-header", className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("ui-sheet-footer", className)}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("ui-sheet-title", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("ui-sheet-description", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
