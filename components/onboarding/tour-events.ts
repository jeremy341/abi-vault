/*
 * How other parts of the shell ask for the tour without owning it: the sidebar entry, the "Mehr"
 * sheet and quick search all call requestTour(). Nothing here runs on the server.
 */

export const TOUR_START_EVENT = "abi-vault:start-tour";

/** Anything that is a dialog or sheet already. The tour never opens on top of one. */
export const OVERLAY_SELECTOR = ".ui-dialog-overlay, .ui-sheet-content, .cl-modalBackdrop, .av-account-dialog-overlay";

/** True while a dialog is open. One that is already playing its exit motion does not count. */
export function hasOpenOverlay(root: ParentNode = document) {
  return [...root.querySelectorAll(OVERLAY_SELECTOR)].some((element) => element.getAttribute("data-phase") !== "exit" && element.getAttribute("data-closed") === null);
}

/** Ask for the tour. `origin` is where keyboard focus returns when it closes. */
export function requestTour(origin?: HTMLElement | null) {
  window.dispatchEvent(new CustomEvent(TOUR_START_EVENT, { detail: { origin: origin ?? null } }));
}

/**
 * Automated browsers (screenshots, end-to-end checks) open every page as a first visit.
 * The tour must not cover those pages, so it does not open by itself for them.
 * `?rundgang=1` in the address, or the sidebar entry, still starts it.
 */
export function isAutomatedBrowser() {
  return navigator.webdriver === true && !new URLSearchParams(window.location.search).has("rundgang");
}
