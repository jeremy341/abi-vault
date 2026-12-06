import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ROLE_LABEL, canDo } from "@/features/people/roles";
import JoinPage from "./page";

const mocks = vi.hoisted(() => ({ from: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() }));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ from: mocks.from }),
}));
vi.mock("@/features/people/actions/invite-links", () => ({ acceptRoleInviteLink: vi.fn() }));
vi.mock("@/components/EntryBar", () => ({ default: () => null }));

vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true }),
  useOrganizationList: () => ({ setActive: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

const token = "A".repeat(43);
const valid = {
  role: "admin",
  max_uses: 2,
  uses: 1,
  expires_at: "2099-12-01T10:00:00Z",
  revoked_at: null,
  committees: { name: "Abi 2028" },
};

async function render(token: string) {
  const params: ComponentProps<typeof JoinPage>["params"] = Promise.resolve({ token });
  return renderToStaticMarkup(await JoinPage({ params }));
}

describe("invitation preview", () => {
  beforeEach(() => {
    mocks.from.mockReset().mockReturnValue({
      select: () => ({ eq: mocks.eq }),
    });
    mocks.eq.mockReset().mockReturnValue({ maybeSingle: mocks.maybeSingle });
    mocks.maybeSingle.mockReset().mockResolvedValue({ data: valid, error: null });
  });

  it("shows a generic message for malformed links without a lookup", async () => {
    const html = await render("fake");
    expect(html).toContain("Einladungslink ist ungültig");
    expect(html).not.toContain("Abi 2028");
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it.each([
    { revoked_at: "2026-01-01T00:00:00Z" },
    { expires_at: "2026-01-01T00:00:00Z" },
    { uses: 2 },
    { role: "unknown" },
    { committees: null },
  ])("omits class and role for an unusable link (%j)", async (fields) => {
    mocks.maybeSingle.mockResolvedValue({ data: { ...valid, ...fields }, error: null });
    const html = await render(token);
    expect(html).toContain("Einladungslink ist ungültig");
    expect(html).not.toContain("Abi 2028");
    expect(html).not.toContain("Einladung annehmen");
  });

  it("omits class and role when no link matches", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    const html = await render(token);
    expect(html).toContain("Einladungslink ist ungültig");
    expect(html).not.toContain("eingeladen als");
    expect(mocks.eq).toHaveBeenCalledWith(
      "token_hash", "0f007385b6f9d4b7eeb2748605afe1a984a0a3bfa3f014d09e2a784ce9e5cd1a",
    );
  });

  it.each([
    ["admin", "admin"], ["supervisor", "supervisor"], ["student", "supervisor"],
  ] as const)("shows the role the existing acceptance flow grants for a %s link", async (stored, role) => {
    mocks.maybeSingle.mockResolvedValue({ data: { ...valid, role: stored }, error: null });
    const html = await render(token);
    expect(html).toContain(`Du wurdest zu Abi 2028 eingeladen als ${ROLE_LABEL[role]}.`);
    for (const capability of canDo(role)) expect(html).toContain(capability);
    expect(html).toContain("Einladung annehmen");
  });
});
