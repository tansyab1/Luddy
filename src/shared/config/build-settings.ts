/**
 * Reads and checks the build mode and parts. Used by `wxt.config.ts` when a build starts, never by
 * the extension itself: runtime code imports `build-parts.ts`.
 */
import { z } from "zod";

const VARIABLE_PREFIX = "LUDDY_";
const SEARCH_SERVICES = ["tavily"] as const;

const buildMode = z.enum(["dev", "e2e", "production"]);
const releaseChannel = z.enum(["beta", "public"]);
const partSwitch = z.enum(["on", "off"]).transform((value) => value === "on");
const searchServices = z
  .string()
  .transform((list) => (list === "none" ? [] : list.split(",").map((name) => name.trim())))
  .pipe(z.array(z.enum(SEARCH_SERVICES)))
  .refine((names) => new Set(names).size === names.length, "names a service twice");

const settingsSchema = z
  .strictObject({
    mode: buildMode,
    LUDDY_CHANNEL: releaseChannel.optional(),
    LUDDY_SEARCH_SERVICES: searchServices.optional(),
    LUDDY_GEMINI: partSwitch.optional(),
    LUDDY_IN_PAGE: partSwitch.optional(),
    LUDDY_PRIVACY_POLICY_URL: z
      .url({ protocol: /^https$/, error: "must be an https address" })
      .optional(),
  })
  .refine(({ mode, LUDDY_CHANNEL }) => !LUDDY_CHANNEL || mode === "production", {
    path: ["LUDDY_CHANNEL"],
    error: "needs the production mode",
  })
  .refine((input) => !input.LUDDY_CHANNEL || input.LUDDY_PRIVACY_POLICY_URL, {
    path: ["LUDDY_PRIVACY_POLICY_URL"],
    error: "is needed for a release channel (RS-28)",
  })
  // The list of approved services does not exist yet. Until it does, a release can have none.
  .refine((input) => !input.LUDDY_CHANNEL || !input.LUDDY_SEARCH_SERVICES?.length, {
    path: ["LUDDY_SEARCH_SERVICES"],
    error: "must be empty: no search service has been approved for a release (RS-25)",
  });

export type BuildMode = z.infer<typeof buildMode>;
export type ReleaseChannel = z.infer<typeof releaseChannel>;
export type SearchServiceId = (typeof SEARCH_SERVICES)[number];

export type BuildSettings = Readonly<{
  mode: BuildMode;
  channel: ReleaseChannel | null;
  parts: Readonly<{
    searchServices: readonly SearchServiceId[];
    gemini: boolean;
    inPage: boolean;
  }>;
  privacyPolicyUrl: string;
}>;

type BuildInput = Readonly<{ mode: string; env: Readonly<Record<string, string | undefined>> }>;

/**
 * Validates the settings, or throws an error that names each wrong one. Without a channel every
 * part is included (RS-25), except that a production build holds a search service only if it is
 * named. A channel build holds only the parts that are switched on by name. The variables may also
 * come from a `.env` file, so the same rules hold for those.
 */
export function readBuildSettings({ mode, env }: BuildInput): BuildSettings {
  const variables = Object.entries(env).filter(
    ([name, value]) => name.startsWith(VARIABLE_PREFIX) && value !== undefined && value !== "",
  );
  const result = settingsSchema.safeParse({ ...Object.fromEntries(variables), mode });
  if (!result.success) {
    throw new Error(`Luddy cannot be built with these settings:\n${z.prettifyError(result.error)}`);
  }
  const input = result.data;
  const isIncludedByDefault = input.LUDDY_CHANNEL === undefined;
  const servicesByDefault = isIncludedByDefault && input.mode !== "production";
  return {
    mode: input.mode,
    channel: input.LUDDY_CHANNEL ?? null,
    parts: {
      searchServices: input.LUDDY_SEARCH_SERVICES ?? (servicesByDefault ? SEARCH_SERVICES : []),
      gemini: input.LUDDY_GEMINI ?? isIncludedByDefault,
      inPage: input.LUDDY_IN_PAGE ?? isIncludedByDefault,
    },
    privacyPolicyUrl: input.LUDDY_PRIVACY_POLICY_URL ?? "",
  };
}

/** The bundler's replacements for the names declared in `build-parts.ts`. */
export function compileTimeConstants(settings: BuildSettings): Record<string, string> {
  const { mode, channel, parts, privacyPolicyUrl } = settings;
  const constants = {
    __LUDDY_MODE__: mode,
    __LUDDY_CHANNEL__: channel,
    __LUDDY_SEARCH_SERVICES__: parts.searchServices,
    __LUDDY_HAS_TAVILY__: parts.searchServices.includes("tavily"),
    __LUDDY_HAS_GEMINI__: parts.gemini,
    __LUDDY_HAS_IN_PAGE__: parts.inPage,
    __LUDDY_PRIVACY_POLICY_URL__: privacyPolicyUrl,
  };
  return Object.fromEntries(
    Object.entries(constants).map(([name, value]) => [name, JSON.stringify(value)]),
  );
}

/** The version that Chrome shows. A build without a channel says that it is not a release. */
export function versionName({ channel }: BuildSettings, version: string): string {
  if (channel === "public") return version;
  return channel === "beta"
    ? `${version} (beta)`
    : `${version} (development build, not for release)`;
}

/** Printed by each build, because a forgotten `.env` can put a service into it. */
export const searchServicesLine = ({ parts }: BuildSettings): string =>
  `Search services in this build: ${parts.searchServices.join(", ") || "none"}`;
