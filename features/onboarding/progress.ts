/*
 * What this device remembers about the welcome tour. Plain functions that take the storage as an
 * argument, so a storage that throws (private window, blocked site data) is easy to test.
 *
 * Rules:
 *   - "gesehen" is saved per device and per tour version. A new version of the tour shows again.
 *   - "Später" (and Escape, the close button, a tap beside the tour) only hides it for this visit.
 *     After MAX_LATER of those it stops asking by itself; the person can still start it any time.
 *   - If nothing can be saved, the tour never opens by itself. Otherwise it would come back on every page.
 */

/** Raise this number when the tour changes so much that people should see it again. */
export const TOUR_VERSION = 1;
export const TOUR_STORAGE_KEY = "abi-vault:tour";
export const TOUR_LATER_KEY = "abi-vault:tour-later";
/** How often "Später" is accepted before the tour stops opening by itself. */
export const MAX_LATER = 2;

export type TourStore = Pick<Storage, "getItem" | "setItem">;
export type TourProgress = { seen: number; later: number };

const EMPTY: TourProgress = { seen: 0, later: 0 };

function count(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

/** Whatever is stored, as a safe value. Broken or foreign data counts as "never seen". */
export function parseProgress(raw: string | null): TourProgress {
  if (!raw) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return EMPTY;
    const record = value as Record<string, unknown>;
    return { seen: count(record.seen), later: count(record.later) };
  } catch {
    return EMPTY;
  }
}

/** null when this device cannot remember anything. */
export function readProgress(store: TourStore | null): TourProgress | null {
  if (!store) return null;
  try {
    return parseProgress(store.getItem(TOUR_STORAGE_KEY));
  } catch {
    return null;
  }
}

function write(store: TourStore | null, progress: TourProgress) {
  if (!store) return false;
  try {
    store.setItem(TOUR_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

/** The person saw the tour, or chose to skip it. */
export function markSeen(store: TourStore | null, version = TOUR_VERSION) {
  const current = readProgress(store) ?? EMPTY;
  return write(store, { seen: Math.max(current.seen, version), later: current.later });
}

/** The person closed it without finishing: hidden for this visit, and counted. */
export function markLater(store: TourStore | null, session: TourStore | null) {
  const current = readProgress(store) ?? EMPTY;
  write(store, { seen: current.seen, later: current.later + 1 });
  snoozeVisit(session);
}

/** Hidden for this visit only, without counting: for a tour the person started themselves. */
export function snoozeVisit(session: TourStore | null) {
  try {
    session?.setItem(TOUR_LATER_KEY, "1");
  } catch {
    /* Nothing to do. */
  }
}

export function isSnoozed(session: TourStore | null) {
  try {
    return session?.getItem(TOUR_LATER_KEY) === "1";
  } catch {
    return false;
  }
}

/** May the tour open by itself right now? Starting it from the menu never asks this. */
export function shouldAutoShow(store: TourStore | null, session: TourStore | null, version = TOUR_VERSION) {
  const progress = readProgress(store);
  if (!progress) return false;
  if (progress.seen >= version) return false;
  if (progress.later >= MAX_LATER) return false;
  return !isSnoozed(session);
}

/** The browser's storages, or null where the browser refuses access. */
export function browserStores(): { local: TourStore | null; session: TourStore | null } {
  let local: TourStore | null = null;
  let session: TourStore | null = null;
  try {
    local = window.localStorage;
  } catch {
    local = null;
  }
  try {
    session = window.sessionStorage;
  } catch {
    session = null;
  }
  return { local, session };
}
