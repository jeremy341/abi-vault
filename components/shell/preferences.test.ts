import { describe, expect, it } from "vitest";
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
