import { describe, expect, it } from "vitest";
import { MAX_LATER, TOUR_LATER_KEY, TOUR_STORAGE_KEY, TOUR_VERSION, isSnoozed, markLater, markSeen, parseProgress, readProgress, shouldAutoShow, type TourStore } from "./progress";

function memory(): TourStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}
const broken: TourStore = {
  getItem: () => { throw new Error("blocked"); },
  setItem: () => { throw new Error("blocked"); },
};

describe("tour progress", () => {
  it("opens by itself on a first visit and not after it was seen", () => {
    const local = memory();
    const session = memory();
    expect(shouldAutoShow(local, session)).toBe(true);
    markSeen(local);
    expect(shouldAutoShow(local, session)).toBe(false);
    expect(JSON.parse(local.data.get(TOUR_STORAGE_KEY) ?? "{}")).toEqual({ seen: TOUR_VERSION, later: 0 });
  });

  it("shows a new version of the tour again, once", () => {
    const local = memory();
    markSeen(local, 1);
    expect(shouldAutoShow(local, memory(), 1)).toBe(false);
    expect(shouldAutoShow(local, memory(), 2)).toBe(true);
    markSeen(local, 2);
    expect(shouldAutoShow(local, memory(), 2)).toBe(false);
  });

  it("hides it for this visit after Später and stops asking after a few times", () => {
    const local = memory();
    const session = memory();
    markLater(local, session);
    expect(session.data.get(TOUR_LATER_KEY)).toBe("1");
    expect(isSnoozed(session)).toBe(true);
    expect(shouldAutoShow(local, session)).toBe(false);
    expect(shouldAutoShow(local, memory())).toBe(true);
    for (let time = 1; time < MAX_LATER; time += 1) markLater(local, memory());
    expect(shouldAutoShow(local, memory())).toBe(false);
  });

  it("never opens by itself where nothing can be saved", () => {
    expect(shouldAutoShow(null, null)).toBe(false);
    expect(shouldAutoShow(broken, memory())).toBe(false);
    expect(readProgress(broken)).toBeNull();
  });

  it("survives a storage that throws on every access", () => {
    expect(() => markSeen(broken)).not.toThrow();
    expect(() => markLater(broken, broken)).not.toThrow();
    expect(isSnoozed(broken)).toBe(false);
    expect(markSeen(null)).toBe(false);
  });

  it("treats broken stored values as never seen", () => {
    expect(parseProgress("not json")).toEqual({ seen: 0, later: 0 });
    expect(parseProgress("[1]")).toEqual({ seen: 0, later: 0 });
    expect(parseProgress("null")).toEqual({ seen: 0, later: 0 });
    expect(parseProgress(JSON.stringify({ seen: "x", later: -3 }))).toEqual({ seen: 0, later: 0 });
    expect(parseProgress(JSON.stringify({ seen: 2.9, later: 1 }))).toEqual({ seen: 2, later: 1 });
    expect(parseProgress(null)).toEqual({ seen: 0, later: 0 });
  });

  it("keeps the highest seen version when marking an older one", () => {
    const local = memory();
    markSeen(local, 3);
    markSeen(local, 1);
    expect(readProgress(local)?.seen).toBe(3);
  });
});
