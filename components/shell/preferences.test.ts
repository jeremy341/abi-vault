import { describe, expect, it, vi } from "vitest";
import { BOOT_SCRIPT, PRIVACY_KEY, SIDEBAR_KEY, resolveSidebar } from "./preferences";

function boot(stored: Record<string, string> | "blocked", wide: boolean) {
  const attributes: Record<string, string> = {};
  const document = { documentElement: { setAttribute: (name: string, value: string) => { attributes[name] = value; } } };
  const localStorage = { getItem: (key: string) => { if (stored === "blocked") throw new Error("blocked"); return stored[key] ?? null; } };
  new Function("document", "localStorage", "window", BOOT_SCRIPT)(document, localStorage, { matchMedia: () => ({ matches: wide }) });
  return attributes;
}

describe("sidebar width", () => {
  it("follows the screen until the person chooses", () => {
    expect(resolveSidebar(null, true)).toBe("expanded");
    expect(resolveSidebar(null, false)).toBe("rail");
    expect(resolveSidebar("rail", true)).toBe("rail");
    expect(resolveSidebar("expanded", false)).toBe("expanded");
    expect(resolveSidebar("nonsense", false)).toBe("rail");
  });
});

describe("before first paint", () => {
  it("applies the stored choices", () => {
    expect(boot({ [SIDEBAR_KEY]: "rail", [PRIVACY_KEY]: "1" }, true)).toEqual({ "data-sidebar": "rail", "data-private": "" });
    expect(boot({ [PRIVACY_KEY]: "0" }, false)).toEqual({ "data-sidebar": "rail" });
  });

  it("works with blocked storage", () => {
    expect(boot("blocked", true)).toEqual({ "data-sidebar": "expanded" });
  });
});

it("updates both privacy controls from one stored choice without changing the rail", async () => {
  vi.resetModules();
  const { readPrivacy, readSidebar, subscribePreferences, togglePrivacy } = await import("./preferences");
  const attributes = new Map([["data-sidebar", "rail"]]);
  const stored = new Map([[SIDEBAR_KEY, "rail"]]);
  vi.stubGlobal("document", { documentElement: {
    getAttribute: (name: string) => attributes.get(name) ?? null,
    hasAttribute: (name: string) => attributes.has(name),
    toggleAttribute: (name: string, value: boolean) => value ? attributes.set(name, "") : attributes.delete(name),
  } });
  vi.stubGlobal("window", { matchMedia: () => ({ matches: true }), localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  } });
  const shortcut = vi.fn(readPrivacy);
  const accountMenu = vi.fn(readPrivacy);
  const unsubscribeShortcut = subscribePreferences(shortcut);
  const unsubscribeMenu = subscribePreferences(accountMenu);

  try {
    togglePrivacy();
    expect(stored.get(PRIVACY_KEY)).toBe("1");
    expect(readPrivacy()).toBe(true);
    togglePrivacy();
    expect(stored.get(PRIVACY_KEY)).toBe("0");
    expect(readPrivacy()).toBe(false);
    expect(readSidebar()).toBe("rail");
    expect(shortcut.mock.results.map(({ value }) => value)).toEqual([true, false]);
    expect(accountMenu.mock.results.map(({ value }) => value)).toEqual([true, false]);
  } finally {
    unsubscribeShortcut();
    unsubscribeMenu();
    vi.unstubAllGlobals();
  }
});
