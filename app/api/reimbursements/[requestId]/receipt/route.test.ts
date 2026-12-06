import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const REQUEST_ID = "00000000-0000-4000-8000-000000000001";

const state = vi.hoisted(() => ({
  denied: false,
  rpcData: null as { id: string; receipt_revision?: string | null; receipt_name: string; receipt_mime_type: string } | null,
  rpcError: false,
  blob: null as Blob | null,
  storageError: false,
  calls: [] as Array<{ name: string; args: Record<string, unknown> }>,
  downloads: [] as Array<{ bucket: string; path: string }>,
}));

vi.mock("@/features/reimbursements/data/access", () => ({
  REIMBURSEMENT_ID: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  REIMBURSEMENT_RECEIPT_BUCKET: "reimbursement-receipts",
  requireReimbursementAccess: async () => {
    if (state.denied) throw new Error("forbidden");
    return { organizationId: "org_test", clerkUserId: "user_test", role: "student" };
  },
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: (name: string, args: Record<string, unknown>) => {
      state.calls.push({ name, args });
      return {
        maybeSingle: async () => ({
          data: state.rpcData,
          error: state.rpcError ? { code: "XX000" } : null,
        }),
      };
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    storage: {
      from: (bucket: string) => ({
        download: async (path: string) => {
          state.downloads.push({ bucket, path });
          return {
            data: state.blob,
            error: state.storageError ? { message: "unavailable" } : null,
          };
        },
      }),
    },
  }),
}));

function request() {
  return new Request(`https://local.test/api/reimbursements/${REQUEST_ID}/receipt`);
}

function getReceipt(requestId = REQUEST_ID) {
  return GET(request(), { params: Promise.resolve({ requestId }) });
}

function assertPrivateHeaders(response: Response) {
  expect(response.headers.get("cache-control")).toBe("private, no-store, max-age=0");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
  expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
}

function blobWithSize(size: number) {
  const bytes = new ArrayBuffer(size);
  return new Blob([bytes], { type: "application/pdf" });
}

beforeEach(() => {
  state.denied = false;
  state.rpcData = { id: REQUEST_ID, receipt_name: "Receipt.pdf", receipt_mime_type: "application/pdf" };
  state.rpcError = false;
  state.blob = new Blob(["%PDF-1.7 synthetic receipt"], { type: "application/pdf" });
  state.storageError = false;
  state.calls.splice(0, state.calls.length);
  state.downloads.splice(0, state.downloads.length);
});

describe("private reimbursement receipt route", () => {
  it("returns the authorized receipt inline with private no-store headers", async () => {
    const response = await getReceipt();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain("inline;");
    assertPrivateHeaders(response);
    expect(await response.text()).toContain("%PDF-1.7 synthetic receipt");
    expect(state.calls).toEqual([{
      name: "list_reimbursements",
      args: { p_organization_id: "org_test", p_request_id: REQUEST_ID },
    }]);
    expect(state.downloads).toEqual([{
      bucket: "reimbursement-receipts",
      path: `org_test/${REQUEST_ID}.pdf`,
    }]);
  });

  it("serves only the current replacement from the request-scoped private path", async () => {
    const token = "00000000-0000-4000-8000-000000000099";
    state.rpcData = { ...state.rpcData!, receipt_revision: token, receipt_mime_type: "image/png", receipt_name: "New.png" };
    const response = await getReceipt();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(state.downloads).toEqual([{ bucket: "reimbursement-receipts", path: `org_test/${REQUEST_ID}/${token}.png` }]);
    assertPrivateHeaders(response);
  });

  it("uses the same cache-safe 404 when access is denied and never reads storage", async () => {
    state.denied = true;
    const response = await getReceipt();

    expect(response.status).toBe(404);
    assertPrivateHeaders(response);
    expect(state.calls).toHaveLength(0);
    expect(state.downloads).toHaveLength(0);
  });

  it("does not reveal or download a request absent from the caller's authorized RPC result", async () => {
    state.rpcData = null;
    const response = await getReceipt();

    expect(response.status).toBe(404);
    assertPrivateHeaders(response);
    expect(state.downloads).toHaveLength(0);
  });

  it("returns a cache-safe 404 without querying for malformed ids", async () => {
    const response = await getReceipt("not-a-uuid");

    expect(response.status).toBe(404);
    assertPrivateHeaders(response);
    expect(state.calls).toHaveLength(0);
    expect(state.downloads).toHaveLength(0);
  });

  it("rejects unexpected receipt MIME types and RPC/storage failures without leaking content", async () => {
    state.rpcData = { ...state.rpcData!, receipt_mime_type: "text/html" };
    const unsupported = await getReceipt();
    expect(unsupported.status).toBe(404);
    assertPrivateHeaders(unsupported);
    expect(state.downloads).toHaveLength(0);

    state.rpcData = { id: REQUEST_ID, receipt_name: "Receipt.pdf", receipt_mime_type: "application/pdf" };
    state.rpcError = true;
    const rpcFailure = await getReceipt();
    expect(rpcFailure.status).toBe(404);
    assertPrivateHeaders(rpcFailure);
    expect(state.downloads).toHaveLength(0);

    state.rpcError = false;
    state.storageError = true;
    const storageFailure = await getReceipt();
    expect(storageFailure.status).toBe(404);
    assertPrivateHeaders(storageFailure);
  });

  it("allows exactly 4 MiB outbound but refuses a larger object", async () => {
    state.blob = blobWithSize(4 * 1024 * 1024);
    const atLimit = await getReceipt();
    expect(atLimit.status).toBe(200);
    assertPrivateHeaders(atLimit);
    expect((await atLimit.arrayBuffer()).byteLength).toBe(4 * 1024 * 1024);

    state.blob = blobWithSize(4 * 1024 * 1024 + 1);
    const overLimit = await getReceipt();
    expect(overLimit.status).toBe(404);
    assertPrivateHeaders(overLimit);
  });
});
