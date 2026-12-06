import { afterEach, describe, expect, it, vi } from "vitest";
import { GETTING_STARTED_KEY, createDeviceFlag, gettingStartedFlag, restoreGettingStarted } from "./device-flag";

function fakeWindow(storage: Record<string, string> | "blocked") {
  const handlers = new Set<(event: StorageEvent) => void>();
  const localStorage = {
    getItem: (key: string) => { if (storage === "blocked") throw new Error("blocked"); return storage[key] ?? null; },
    setItem: (key: string, value: string) => { if (storage === "blocked") throw new Error("blocked"); storage[key] = value; },
    removeItem: (key: string) => { if (storage === "blocked") throw new Error("blocked"); delete storage[key]; },
  };
  vi.stubGlobal("window", {
    localStorage,
    addEventListener: (_: string, handler: (event: StorageEvent) => void) => handlers.add(handler),
    removeEventListener: (_: string, handler: (event: StorageEvent) => void) => handlers.delete(handler),
  });
  return { handlers };
}

afterEach(() => vi.unstubAllGlobals());

describe("device flag", () => {
  it("is hidden on the server and in the first browser render, whatever is stored", () => {
    fakeWindow({});
    expect(createDeviceFlag("k").serverValue).toBe(true);
  });

  it("reads what is stored on this device", () => {
    fakeWindow({ k: "1" });
    expect(createDeviceFlag("k").read()).toBe(true);
    fakeWindow({});
    expect(createDeviceFlag("k").read()).toBe(false);
  });

  it("remembers a choice and tells subscribers", () => {
    const storage: Record<string, string> = {};
    fakeWindow(storage);
    const flag = createDeviceFlag("k");
    const listener = vi.fn();
    const stop = flag.subscribe(listener);
    flag.set(true);
    expect(storage.k).toBe("1");
    expect(flag.read()).toBe(true);
    flag.set(false);
    expect(storage.k).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    flag.set(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("survives blocked storage: the choice lasts for this page view", () => {
    fakeWindow("blocked");
    const flag = createDeviceFlag("k");
    expect(flag.read()).toBe(false);
    expect(() => flag.set(true)).not.toThrow();
    expect(flag.read()).toBe(true);
  });

  it("follows a change made in another tab", () => {
    const storage: Record<string, string> = {};
    const { handlers } = fakeWindow(storage);
    const flag = createDeviceFlag("k");
    flag.set(true);
    const listener = vi.fn();
    flag.subscribe(listener);
    delete storage.k;
    handlers.forEach((handler) => handler({ key: "k" } as StorageEvent));
    expect(flag.read()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    handlers.forEach((handler) => handler({ key: "other" } as StorageEvent));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("brings Erste Schritte back for the Hilfe page", () => {
    const storage: Record<string, string> = { [GETTING_STARTED_KEY]: "1" };
    fakeWindow(storage);
    expect(gettingStartedFlag.read()).toBe(true);
    restoreGettingStarted();
    expect(gettingStartedFlag.read()).toBe(false);
    expect(storage[GETTING_STARTED_KEY]).toBeUndefined();
  });
});
