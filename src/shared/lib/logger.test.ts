import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { createLogger, type LogEntry } from "./logger";

const addDiagnostic = vi.fn<(entry: object) => Promise<void>>();
const consentStatus = vi.fn<() => Promise<"given" | "missing" | "outdated">>();
const logger = createLogger({ state: { consentStatus }, session: { addDiagnostic } });

beforeEach(() => {
  addDiagnostic.mockReset().mockResolvedValue();
  consentStatus.mockReset().mockResolvedValue("given");
});

describe("the logger", () => {
  it("writes to diagnostics, with nothing in the fields that were not given", async () => {
    await logger.log({ event: "message_refused", code: "busy" });

    expect(addDiagnostic).toHaveBeenCalledExactlyOnceWith({
      event: "message_refused",
      requestId: null,
      providerType: null,
      code: "busy",
      status: null,
      durationMs: null,
    });
  });

  it.each(["missing", "outdated"] as const)("writes nothing with consent %s", async (status) => {
    consentStatus.mockResolvedValue(status);

    await logger.log({ event: "subscriber_failed" });

    expect(addDiagnostic).not.toHaveBeenCalled();
  });

  it("never fails, because its caller has something more important to do", async () => {
    addDiagnostic.mockRejectedValue(new Error("made up"));
    await expect(logger.log({ event: "job_finished" })).resolves.toBeUndefined();

    consentStatus.mockRejectedValue(new Error("made up"));
    await expect(logger.log({ event: "job_finished" })).resolves.toBeUndefined();
  });

  it("takes no text: type", () => {
    expectTypeOf<keyof LogEntry>().toEqualTypeOf<
      "event" | "requestId" | "providerType" | "code" | "status" | "durationMs"
    >();
    expectTypeOf<string>().not.toExtend<LogEntry["event"]>();
    expectTypeOf<string>().not.toExtend<LogEntry["code"]>();
    expectTypeOf<string>().not.toExtend<LogEntry["requestId"]>();
  });
});
