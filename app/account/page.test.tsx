import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AccountPage from "./page";

const state = vi.hoisted(() => ({ local: false, signedIn: false }));
vi.mock("@/lib/auth/local", () => ({ isLocalMode: () => state.local }));
vi.mock("@clerk/nextjs/server", () => ({ auth: () => Promise.resolve({ isAuthenticated: state.signedIn }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error("REDIRECT " + url); } }));
vi.mock("@clerk/nextjs", () => ({ UserProfile: ({ routing }: { routing: string }) => <section data-profile-routing={routing} /> }));

describe("account page", () => {
  beforeEach(() => { state.local = false; state.signedIn = false; });

  it("requires a real session and preserves the return destination", async () => {
    await expect(AccountPage()).rejects.toThrow("REDIRECT /sign-in?redirect_url=%2Faccount");
  });

  it("renders Clerk's own profile with navigable sections for a signed-in user", async () => {
    state.signedIn = true;
    const html = renderToStaticMarkup(await AccountPage());
    expect(html).toContain('data-profile-routing="hash"');
    expect(html).toContain('href="/dashboard"');
  });

  it("does not start any Clerk profile flow for the local administrator", async () => {
    state.local = true;
    const html = renderToStaticMarkup(await AccountPage());
    expect(html).toContain("kein Clerk-Konto verbunden");
    expect(html).not.toContain("data-profile-routing");
  });
});
