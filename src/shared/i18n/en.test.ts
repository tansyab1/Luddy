import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ERROR_CODES, POLICY_REASONS } from "@/shared/messaging/errors";
import messages from "../../../public/_locales/en/messages.json" with { type: "json" };
import { en } from "./en";

const AREAS = [
  "common",
  "errors",
  "destination",
  "onboarding",
  "mode",
  "providers",
  "provider-settings",
  "finish",
  "panel",
  "drafting",
  "research",
  "search",
  "in-page",
  "voice",
  "data",
  "usage",
  "findings",
];
const LABEL_MAX_WORDS = 5;
/** RS-09: the only labels that do not start with a verb. */
const LABEL_EXCEPTIONS = ["I am 18 or older and I agree", "Not now", "New drafts", "Shorter"];
/** Add a verb here when a new label needs it. */
const VERBS = new Set(
  `add agree allow apply cancel change check choose clear close connect continue copy delete discard
   dismiss draft edit enter fill find finish go hide insert keep list open preview read reload remove replace
   research review save search select set show skip start switch test try undo use view withdraw`
    .trim()
    .split(/\s+/),
);

const context = {
  provider: "OpenAI",
  model: "a-model",
  host: "models.example.invalid",
  address: "http://127.0.0.1:11434",
};
/** Stands for the values of any text: each field that a text asks for is a sample word. */
const anyValues = new Proxy({}, { get: () => "sample" });

type Text = readonly [path: string, text: string];

/** Every text below a value. A text with values is a function of one object. */
function textsIn(value: unknown, path: string): Text[] {
  if (typeof value === "string") return [[path, value]];
  if (typeof value === "function")
    return textsIn((value as (values: object) => unknown)(anyValues), path);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => textsIn(child, `${path}.${key}`));
}

const allTexts: Text[] = [
  ...textsIn(en, "en"),
  ...Object.entries(messages).map(([key, { message }]): Text => [key, message]),
];
const buttonLabels = Object.entries(en).flatMap(([area, texts]) =>
  textsIn(texts.buttons, `${area}.buttons`),
);

function labelProblem(label: string): string | null {
  if (LABEL_EXCEPTIONS.includes(label)) return null;
  const words = label.split(" ");
  if (words.length > LABEL_MAX_WORDS) return "too long";
  if (!VERBS.has((words[0] ?? "").toLowerCase())) return "does not start with a verb";
  return /^[A-Z]/.test(label) ? null : "does not start with a capital";
}

describe("text resources", () => {
  /** Texts of a part that a build can leave out. Joined, they would be in every build (R-030). */
  const LEFT_OUT = ["tavily"];

  it("has one file for each area, joined under the same name", () => {
    const files = globSync("src/shared/i18n/en/*.ts").map((path) => path.split("/").pop());
    const names = AREAS.map((area) =>
      area.replace(/-(\w)/g, (_, next: string) => next.toUpperCase()),
    );

    expect(files.sort()).toEqual([...AREAS, ...LEFT_OUT].map((area) => `${area}.ts`).sort());
    expect(Object.keys(en).sort()).toEqual(names.sort());
  });

  it("has no exclamation mark and no empty text", () => {
    expect(allTexts.filter(([, text]) => text.includes("!") || text.trim() === "")).toEqual([]);
  });

  it("leaves no placeholder of the specification in a text", () => {
    expect(
      allTexts.filter(([, text]) => /\((?:provider|model|name|host|address)\)/i.test(text)),
    ).toEqual([]);
  });

  it("keeps the store description within Chrome's limit", () => {
    expect(messages.extension_description.message.length).toBeLessThanOrEqual(132);
  });
});

describe("button labels (RS-09)", () => {
  it("each label starts with a verb and has at most five words", () => {
    expect(buttonLabels.length).toBeGreaterThan(0);
    expect(buttonLabels.filter(([, label]) => labelProblem(label))).toEqual([]);
  });

  it.each(["Settings", "Open the panel and then do more", "open setup", "OK"])(
    "the rule refuses %s",
    (label) => {
      expect(labelProblem(label)).not.toBeNull();
    },
  );
});

describe("request errors", () => {
  it.each(ERROR_CODES)(
    "%s has a message and a primary action in the panel and the page",
    (code) => {
      const { message, action } = en.errors.requests[code];

      expect(message(context)).toMatch(/\.$/);
      expect(en.errors.buttons[action.panel]).toBeTruthy();
      expect(en.errors.buttons[action.page]).toBeTruthy();
    },
  );

  it.each([
    ["E1", "OpenAI did not accept your key. It may be mistyped, expired or removed."],
    ["E2", "OpenAI does not offer the model “a-model” to your account."],
    [
      "E3",
      "Your OpenAI account has reached its limit or has no credit left. Check it on OpenAI's site.",
    ],
    [
      "E11",
      "Luddy cannot reach Ollama at http://127.0.0.1:11434. Start Ollama, or check the address, then choose Test again.",
    ],
    ["E13", "Chrome has not given Luddy access to models.example.invalid."],
    ["E14", "This text is too long for a-model. Make it shorter, then try again."],
  ] as const)("%s names the real provider, model or address", (code, expected) => {
    expect(en.errors.requests[code].message(context)).toBe(expected);
  });

  it("uses the messages of ux-spec §6.2 word for word", () => {
    const spec = readFileSync("docs/design/ux-spec.md", "utf8");
    const rows = [...spec.matchAll(/^\| (E\d+) \| [^|]+ \| "([^"]+)" \|/gm)];
    const placeholders = {
      provider: "(provider)",
      model: "(name)",
      host: "(host)",
      address: "(address)",
    };

    expect(rows).toHaveLength(11);
    for (const [, code, message = ""] of rows) {
      const { message: ours } = en.errors.requests[code as (typeof ERROR_CODES)[number]];
      expect(ours(placeholders)).toBe(message.replaceAll("(Provider)", "(provider)"));
    }
  });

  it("never offers to repeat a request that is too long (RS-02)", () => {
    const { action } = en.errors.requests.E14;

    expect(action).toEqual({ panel: "editText", page: "editInSidePanel", draft: "editDraft" });
  });

  it("offers the page only what a page can do (RS-23)", () => {
    expect(en.errors.requests.E13.action).toEqual({ panel: "allowAccess", page: "openSettings" });
    expect(en.errors.requests.E10.action).toEqual({ panel: "editText", page: "close" });
  });
});

describe("policy refusals (RS-16)", () => {
  it("has a text for each reason, except the one that shows the search notice", () => {
    expect(Object.keys(en.errors.policy).sort()).toEqual([...POLICY_REASONS].sort());
    expect(POLICY_REASONS.filter((reason) => en.errors.policy[reason].message === null)).toEqual([
      "notice_needed",
    ]);
  });

  it("offers the action of RS-16", () => {
    const { buttons, policy } = en.errors;

    expect(buttons[policy.consent_missing.action]).toBe("Review and decide");
    expect(buttons[policy.mode_off.action]).toBe("Open the side panel");
  });
});

it("no code uses the whole catalogue, which would bring the in-page words into every build", () => {
  const files = globSync("src/**/*.{ts,tsx}").filter((file) => !file.includes(".test."));
  const users = files.filter((file) =>
    /from "@\/shared\/i18n\/en"/.test(readFileSync(file, "utf8")),
  );

  expect(files.length).toBeGreaterThan(50);
  expect(users).toEqual([]);
});
