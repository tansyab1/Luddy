import { expect, it, vi } from "vitest";
import { ask } from "@/shared/messaging/client";
import type { AppError } from "@/shared/messaging/errors";
import { mayRun } from "./may-run";

vi.mock("@/shared/messaging/client");

const refused = (error: AppError) => vi.mocked(ask).mockResolvedValue({ v: 1, ok: false, error });

it("yes if the worker answers", async () => {
  vi.mocked(ask).mockResolvedValue({ v: 1, ok: true, data: {} } as never);
  expect(await mayRun()).toBe(true);
});

it.each(["consent_missing", "mode_off"] as const)("no after %s", async (reason) => {
  refused({ code: "policy", reason });
  expect(await mayRun()).toBe(false);
});

it.each<AppError>([
  { code: "policy", reason: "rate_limited" },
  { code: "policy", reason: "messaging_page" },
  { code: "E9", reason: "internal_error" },
])("no answer after $reason (L2 of the review)", async (error) => {
  refused(error);
  expect(await mayRun()).toBeNull();
});
