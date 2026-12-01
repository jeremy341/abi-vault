import { beforeEach, expect, it, vi } from "vitest";
import { changeSponsorTask } from "./tasks";

const { auth, db, query } = vi.hoisted(() => {
  const builder = {
    update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), maybeSingle: vi.fn(),
  };
  return { auth: vi.fn(), db: vi.fn(() => builder), query: builder };
});
vi.mock("@/lib/auth/permissions-server", () => ({ requireWorkspacePermission: auth }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ from: db }) }));
const task = { companyId: "01b013ac-2402-4f3d-acae-c0247e11d27d", step: "Anrufen", date: "2026-12-01", dueOn: null };

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ organizationId: "synthetic" });
  query.maybeSingle.mockResolvedValue({ data: { id: task.companyId }, error: null });
});

it("completes only the shown task, clearing its text and due date together", async () => {
  expect(await changeSponsorTask(task)).toEqual({ ok: true });
  expect(auth).toHaveBeenCalledWith("sponsoring:edit");
  expect(query.update).toHaveBeenCalledWith({ next_step: null, next_step_on: null });
  expect(query.eq.mock.calls).toEqual([["organization_id", "synthetic"], ["id", task.companyId], ["next_step", task.step], ["next_step_on", task.date]]);
  expect(query.is).toHaveBeenCalledWith("archived_at", null);
});

it("reschedules only the date and reports a conflict if another editor changed the task", async () => {
  query.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
  expect(await changeSponsorTask({ ...task, dueOn: "2026-12-08" })).toEqual({ ok: false, error: "STALE_TASK" });
  expect(query.update).toHaveBeenCalledWith({ next_step_on: "2026-12-08" });
});

it("cannot complete or move tasks with view access only", async () => {
  auth.mockRejectedValueOnce(new Error("denied"));
  expect(await changeSponsorTask(task)).toEqual({ ok: false, error: "FORBIDDEN" });
  expect(db).not.toHaveBeenCalled();
});
