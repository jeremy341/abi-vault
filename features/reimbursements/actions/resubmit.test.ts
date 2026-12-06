import { beforeEach, describe, expect, it, vi } from "vitest";
import { resubmitReimbursement } from "./mutations";

const id = "10000000-0000-4000-8000-000000000001";
const state = vi.hoisted(() => ({
  row: { is_own: true, status: "needs_correction", revision: 3, amount_cents: 1200, receipt_revision: null, receipt_mime_type: "application/pdf" },
  rpc: vi.fn(), upload: vi.fn(), remove: vi.fn(), revalidate: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: state.revalidate }));
vi.mock("../data/access", () => ({
  REIMBURSEMENT_ID: /^[0-9a-f-]{36}$/, REIMBURSEMENT_RECEIPT_BUCKET: "reimbursement-receipts",
  requireReimbursementAccess: async () => ({ organizationId: "test-org" }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc: (name: string, args: unknown) =>
    name === "list_reimbursements" ? { maybeSingle: async () => ({ data: state.row }) } : state.rpc(name, args) }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ storage: { from: () => ({ upload: state.upload, remove: state.remove }) } }),
}));
function form(receipt = true) {
  const data = new FormData(); data.set("amount", "14,00");
  if (receipt) data.set("receipt", new File(["%PDF-1.6 Test"], "new.pdf", { type: "application/pdf" }));
  return data;
}
beforeEach(() => {
  vi.clearAllMocks(); state.row.is_own = true; state.row.status = "needs_correction";
  state.rpc.mockResolvedValue({ data: true, error: null }); state.upload.mockResolvedValue({ error: null }); state.remove.mockResolvedValue({});
});
describe("private receipt revision handoff", () => {
  it("rejects foreign, stale or closed requests before touching storage", async () => {
    state.row.is_own = false;
    expect((await resubmitReimbursement(id, 3, form())).ok).toBe(false);
    state.row.is_own = true;
    expect((await resubmitReimbursement(id, 2, form())).ok).toBe(false);
    state.row.status = "completed";
    expect((await resubmitReimbursement(id, 3, form())).ok).toBe(false);
    expect(state.upload).not.toHaveBeenCalled(); expect(state.rpc).not.toHaveBeenCalled();
  });
  it("keeps the existing file when only the amount changes", async () => {
    expect((await resubmitReimbursement(id, 3, form(false))).ok).toBe(true);
    expect(state.upload).not.toHaveBeenCalled(); expect(state.remove).not.toHaveBeenCalled();
    expect(state.rpc).toHaveBeenCalledWith("resubmit_reimbursement", expect.objectContaining({ p_amount_cents: 1400, p_receipt_revision: null }));
  });
  it("uses a fresh non-overwriting object and removes the old one only after success", async () => {
    expect((await resubmitReimbursement(id, 3, form())).ok).toBe(true);
    const token = state.rpc.mock.calls[0][1].p_receipt_revision;
    expect(state.upload).toHaveBeenCalledWith(`test-org/${id}/${token}.pdf`, expect.any(ArrayBuffer), { contentType: "application/pdf", upsert: false });
    expect(state.remove).toHaveBeenCalledWith([`test-org/${id}.pdf`]);
    expect(state.rpc.mock.invocationCallOrder[0]).toBeLessThan(state.remove.mock.invocationCallOrder[0]);
  });
  it("removes the staged replacement only after definite rejection, never on an ambiguous response", async () => {
    state.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect((await resubmitReimbursement(id, 3, form())).ok).toBe(false);
    expect(state.remove).toHaveBeenCalledWith([state.upload.mock.calls[0][0]]);
    state.remove.mockClear();
    state.rpc.mockResolvedValueOnce({ data: null, error: { code: "NETWORK" } });
    expect((await resubmitReimbursement(id, 3, form())).ok).toBe(false);
    expect(state.remove).not.toHaveBeenCalled();
  });
  it("rejects empty or mislabelled replacement content before upload", async () => {
    const data = form(false); data.set("receipt", new File(["wrong"], "bad.png", { type: "image/png" }));
    expect((await resubmitReimbursement(id, 3, data)).ok).toBe(false);
    expect(state.upload).not.toHaveBeenCalled();
  });
});
