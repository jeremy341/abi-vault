/*
 * A yes/no choice kept per device in localStorage, for "Ausblenden" on the overview's help blocks.
 * Storage is optional: if it is blocked, the choice lasts until the page is reloaded.
 * Read it with `useDeviceFlag` (use-device-flag.ts): the server and the first browser render both
 * see the server snapshot, so what is hidden never changes the first render.
 */

export type DeviceFlag = {
  readonly key: string;
  /** The current choice in the browser. */
  read: () => boolean;
  /** What the server and the first browser render assume. */
  readonly serverValue: boolean;
  set: (hidden: boolean) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createDeviceFlag(key: string): DeviceFlag {
  /* What was chosen during this page view; it also covers blocked storage. */
  let chosen: boolean | undefined;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  function stored() {
    try {
      return window.localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  }

  return {
    key,
    /* Hidden until the browser has looked: the block then appears, instead of appearing and vanishing. */
    serverValue: true,
    read: () => chosen ?? stored(),
    set(hidden) {
      chosen = hidden;
      try {
        if (hidden) window.localStorage.setItem(key, "1");
        else window.localStorage.removeItem(key);
      } catch {
        /* The choice then lasts for this page view. */
      }
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      /* Another tab changed the choice. */
      const fromOtherTab = (event: StorageEvent) => {
        if (event.key !== key && event.key !== null) return;
        chosen = undefined;
        listener();
      };
      try {
        window.addEventListener("storage", fromOtherTab);
      } catch {
        /* No window: nothing to follow. */
      }
      return () => {
        listeners.delete(listener);
        try {
          window.removeEventListener("storage", fromOtherTab);
        } catch {
          /* Same. */
        }
      };
    },
  };
}

/** "Erste Schritte" on the overview of admins and supervisors. */
export const GETTING_STARTED_KEY = "abi-vault:getting-started-hidden";
export const gettingStartedFlag = createDeviceFlag(GETTING_STARTED_KEY);

/** "So liest du diese Seite" on the overview of students. */
export const STUDENT_GUIDE_KEY = "abi-vault:student-guide-hidden";
export const studentGuideFlag = createDeviceFlag(STUDENT_GUIDE_KEY);

/** For the Hilfe page: shows "Erste Schritte" on the overview again on this device. */
export function restoreGettingStarted() {
  gettingStartedFlag.set(false);
}

/** For the Hilfe page: shows "So liest du diese Seite" again on this device. */
export function restoreStudentGuide() {
  studentGuideFlag.set(false);
}
