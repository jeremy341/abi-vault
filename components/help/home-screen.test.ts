import { describe, expect, it } from "vitest";
import { canShowHomeScreenHint } from "./home-screen";

const safari = "Mozilla/5.0 (CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const desktopSafari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const phone = { userAgent: safari, maxTouchPoints: 5 };

describe("canShowHomeScreenHint", () => {
  it("recognizes iPhone and iPad Safari, including iPad's desktop user agent", () => {
    expect(canShowHomeScreenHint(phone, false)).toBe(true);
    expect(canShowHomeScreenHint({ ...phone, userAgent: safari.replace("CPU iPhone", "iPad; CPU") }, false)).toBe(true);
    expect(canShowHomeScreenHint({ ...phone, userAgent: desktopSafari }, false)).toBe(true);
  });

  it("hides the hint in standalone mode and on other browsers or devices", () => {
    expect(canShowHomeScreenHint(phone, true)).toBe(false);
    expect(canShowHomeScreenHint({ ...phone, standalone: true }, false)).toBe(false);
    expect(canShowHomeScreenHint({ userAgent: desktopSafari, maxTouchPoints: 0 }, false)).toBe(false);
    expect(canShowHomeScreenHint({ ...phone, userAgent: safari.replace("Version/18.5", "CriOS/132.0.0.0") }, false)).toBe(false);
    expect(canShowHomeScreenHint({ ...phone, userAgent: safari.replace("Version/18.5", "Version/18.5 FxiOS/132.0") }, false)).toBe(false);
    expect(canShowHomeScreenHint({ ...phone, userAgent: safari.replace(" Safari/604.1", "") }, false)).toBe(false);
  });
});
