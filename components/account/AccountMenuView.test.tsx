import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountMenuView } from "./AccountMenuView";

describe("account loading feedback", () => {
  it("keeps account loading visible and announced while Clerk initializes", () => {
    const markup = renderToStaticMarkup(<AccountMenuView
      placement="sidebar"
      state="loading"
      name=""
      otherSessions={[]}
      switchSession={async () => undefined}
      signOut={async () => undefined}
      onProfile={() => undefined}
    />);

    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain("Konto wird geladen");
  });

  it("keeps the signed-out tablet trigger compact and named", () => {
    const markup = renderToStaticMarkup(<AccountMenuView
      placement="sidebar"
      state="signed-out"
      name=""
      otherSessions={[]}
      switchSession={async () => undefined}
      signOut={async () => undefined}
      onProfile={() => undefined}
    />);

    expect(markup).toContain('aria-label="Anmelden"');
    expect(markup).toContain('class="av-account-label">Anmelden</span>');
  });
});
