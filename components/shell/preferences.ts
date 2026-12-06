/*
 * Per-device display choices: sidebar width and hidden amounts. As with the theme, the
 * <html> element is the source of truth, so CSS paints the right frame before React runs.
 * Storage is optional: without it a choice lasts until the page is reloaded.
 */

export type SidebarState = "expanded" | "rail";

export const SIDEBAR_KEY = "abi-vault:sidebar";
export const PRIVACY_KEY = "abi-vault:hide-amounts";
/* Landscape tablets and desktops have room for labels; portrait tablets start slim. */
export const SIDEBAR_WIDE_QUERY = "(min-width: 1100px), (min-width: 1024px) and (orientation: landscape)";

export function resolveSidebar(stored: string | null | undefined, wide: boolean): SidebarState {
  if (stored === "expanded" || stored === "rail") return stored;
  return wide ? "expanded" : "rail";
}

/** Runs while the HTML is parsed, before anything is painted. */
export const BOOT_SCRIPT = `try{var d=document.documentElement,s=null,p=null;try{s=localStorage.getItem(${JSON.stringify(SIDEBAR_KEY)});p=localStorage.getItem(${JSON.stringify(PRIVACY_KEY)})}catch(e){}d.setAttribute("data-sidebar",s==="expanded"||s==="rail"?s:window.matchMedia(${JSON.stringify(SIDEBAR_WIDE_QUERY)}).matches?"expanded":"rail");if(p==="1")d.setAttribute("data-private","")}catch(e){}`;

/* What was chosen during this page view; it also covers blocked storage. */
const chosen: { sidebar?: SidebarState; privacy?: boolean } = {};
const listeners = new Set<() => void>();

function read(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* The choice then lasts for this page view. */
  }
}

function apply() {
  const root = document.documentElement;
  const sidebar = chosen.sidebar ?? resolveSidebar(read(SIDEBAR_KEY), window.matchMedia(SIDEBAR_WIDE_QUERY).matches);
  const privacy = chosen.privacy ?? read(PRIVACY_KEY) === "1";
  if (root.getAttribute("data-sidebar") !== sidebar) root.setAttribute("data-sidebar", sidebar);
  if (root.hasAttribute("data-private") !== privacy) root.toggleAttribute("data-private", privacy);
  listeners.forEach((listener) => listener());
}

/** Applies the stored choices and follows rotation and other open tabs. */
export function watchPreferences() {
  const wide = window.matchMedia(SIDEBAR_WIDE_QUERY);
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key === SIDEBAR_KEY) delete chosen.sidebar;
    else if (event.key === PRIVACY_KEY) delete chosen.privacy;
    else if (event.key !== null) return;
    apply();
  };
  wide.addEventListener("change", apply);
  window.addEventListener("storage", fromOtherTab);
  apply();
  return () => {
    wide.removeEventListener("change", apply);
    window.removeEventListener("storage", fromOtherTab);
  };
}

export function subscribePreferences(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readSidebar(): SidebarState {
  return document.documentElement.getAttribute("data-sidebar") === "rail" ? "rail" : "expanded";
}

export function readPrivacy() {
  return document.documentElement.hasAttribute("data-private");
}

export function toggleSidebar() {
  chosen.sidebar = readSidebar() === "rail" ? "expanded" : "rail";
  write(SIDEBAR_KEY, chosen.sidebar);
  apply();
}

export function togglePrivacy() {
  chosen.privacy = !readPrivacy();
  write(PRIVACY_KEY, chosen.privacy ? "1" : "0");
  apply();
}
