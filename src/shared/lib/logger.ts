import type { StateRepository } from "@/shared/storage/state-repository";
import type { Diagnostic, SessionStore } from "@/shared/storage/session-store";

/** What may be logged (SR-19): names from fixed lists, numbers and a random ID. Never text. */
export type LogEntry = Pick<Diagnostic, "event"> & Partial<Diagnostic>;

const NOTHING_ELSE = {
  requestId: null,
  providerType: null,
  code: null,
  status: null,
  durationMs: null,
} as const;

type Options = Readonly<{
  state: Pick<StateRepository, "consentStatus">;
  session: Pick<SessionStore, "addDiagnostic">;
}>;

/**
 * Writes to the diagnostics of this session, and only while the user agrees: Luddy keeps nothing
 * before that or after "Delete everything". Nothing goes to the console or leaves the computer.
 */
export const createLogger = ({ state, session }: Options) => ({
  /** Never fails: a full session store must not take away the answer that is being logged. */
  log: async (entry: LogEntry): Promise<void> => {
    try {
      if ((await state.consentStatus()) !== "given") return;
      await session.addDiagnostic({ ...NOTHING_ELSE, ...entry });
    } catch {
      // There is no other place to report to.
    }
  },
});

export type Logger = ReturnType<typeof createLogger>;
