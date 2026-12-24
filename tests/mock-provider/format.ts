/** What a provider format file has to offer. The server does the rest. */
import type { ErrorCode } from "@/shared/messaging/errors";

export type MockRequest = Readonly<{ method: string; path: string; body: unknown }>;

/** What the made-up model says. */
export type MockAnswer = Readonly<{
  /** An object is sent as JSON text, which is how structured output arrives. */
  content: unknown;
  /** What a web search finds. Used only when the request allows a search. */
  sources: readonly Readonly<{ url: string; title: string }>[];
  /** `cut-off`: the model reached its limit. `refusal`: it declined, and `content` says why. */
  end: "complete" | "cut-off" | "refusal";
}>;

/** An answer in parts. The scenarios delay, break or repeat them. */
export type MockReply = Readonly<{
  status: number;
  contentType: string;
  chunks: readonly string[];
  /** One more part of the same answer, for an answer that does not end. */
  filler?: string;
}>;

export type MockFormat = Readonly<{
  name: string;
  /** Paths tell the formats apart, because custom endpoints have no fixed host. */
  matches: (request: MockRequest) => boolean;
  /**
   * What the server says about itself, for example its models. Scenarios do not change it, and it
   * does not use one up. Null: the request is a question to the model.
   */
  facts?: (request: MockRequest) => MockReply | null;
  answer: (request: MockRequest, answer: MockAnswer) => MockReply;
  /** The errors that this provider has, by the code that Luddy must show. */
  errors: Partial<Record<ErrorCode, Readonly<{ status: number; body: unknown }>>>;
}>;

/** For a format that its own task still has to write. A test that uses it by mistake fails. */
export const notWrittenYet = (name: string, path: RegExp): MockFormat => ({
  name,
  matches: (request) => path.test(request.path),
  answer: () => ({
    status: 501,
    contentType: "text/plain",
    chunks: [`The mock format ${name} is not written yet.`],
  }),
  errors: {},
});
