import { FIXED_ORIGINS } from "@/features/providers/domain/addresses";
import { type ErrorAction, errors } from "@/shared/i18n/en/errors";
import type { Destination } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { type FocusPlan, useOutcomeFocus } from "@/shared/lib/use-focus-plan";

/** The address that belongs to the error, if it is one that never changes. */
const originOf = (error: AppError): string | null => {
  const provider = error.code === "policy" ? undefined : error.provider;
  return Object.entries(FIXED_ORIGINS).find(([name]) => name === provider)?.[1] ?? null;
};

function wordsFor(error: AppError, { providerLabel, model }: Destination, isForDraft = false) {
  if (error.code === "policy") {
    const { message, action } = errors.policy[error.reason];
    return { message: message ?? errors.policy.invalid_request.message, action };
  }
  const { message, action } = errors.requests[error.code];
  const origin = originOf(error);
  const host = origin ? new URL(origin).host : providerLabel;
  const names = { provider: providerLabel, model, host, address: origin ?? providerLabel };
  const forDraft = isForDraft && "draft" in action ? action.draft : null;
  return { message: message(names), action: forDraft ?? action.panel };
}

/** Whether the action of this error sends the same request again. */
export const isRepeated = (error: AppError, destination: Destination): boolean =>
  wordsFor(error, destination).action === "tryAgain";

type Ways = Readonly<{
  onTryAgain: () => void;
  onEditText: () => void;
  onOpenApp: (route: "providers" | "consent") => void;
  /** The user has given Luddy the access that was missing. */
  onAllowed: () => void;
}>;

function follow(action: ErrorAction, error: AppError, ways: Ways): void {
  const origin = originOf(error);
  if (action === "tryAgain") return ways.onTryAgain();
  if (action === "editText" || action === "editDraft") return ways.onEditText();
  if (action === "reviewAndDecide") return ways.onOpenApp("consent");
  if (action !== "allowAccess" || !origin) return ways.onOpenApp("providers");
  // Chrome asks the user only in the call of a click, so nothing may be waited for before this.
  chrome.permissions.request({ origins: [`${origin}/*`] }).then(
    (isAllowed) => {
      if (isAllowed) ways.onAllowed();
    },
    () => undefined, // Not allowed: the message with its button stays.
  );
}

type DraftErrorProps = Ways &
  Readonly<{
    error: AppError;
    destination: Destination;
    planRef: FocusPlan;
    /** The destination and the note, for an action that sends. */
    describedBy: string;
    /** The request was to change one draft, and the error stands at it. */
    isForDraft?: boolean;
    /** Nothing can be sent now. */
    isBlocked?: boolean;
  }>;

/** Why there is no new text, with the one way on. */
export function DraftError(props: DraftErrorProps) {
  const { error, destination, planRef, describedBy, isForDraft, isBlocked = false } = props;
  const title = useOutcomeFocus<HTMLSpanElement>(planRef);
  const { message, action } = wordsFor(error, destination, isForDraft);
  const isRepeat = action === "tryAgain";
  const actions = action && (
    <Button
      data-action={isRepeat ? "retry" : undefined}
      disabled={isRepeat && isBlocked}
      size={isRepeat ? "default" : "sm"}
      variant={isRepeat ? "default" : "outline"}
      aria-describedby={isRepeat ? describedBy : undefined}
      onClick={() => follow(action, error, props)}
    >
      {errors.buttons[action]}
    </Button>
  );
  return (
    <Alert
      variant="danger"
      title={
        <span ref={title} tabIndex={-1} className="outline-none">
          {message}
        </span>
      }
      actions={actions}
    />
  );
}
