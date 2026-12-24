import { wordsFor } from "@/features/drafting/ui/draft-error";
import { type ErrorAction, errors } from "@/shared/i18n/en/errors";
import { type FocusPlan, useOutcomeFocus } from "@/shared/lib/use-focus-plan";
import type { Destination, PostContext } from "@/shared/messaging/contracts";
import type { AppError } from "@/shared/messaging/errors";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import type { SetupRoute, WaysOut } from "./use-ways-out";

/** These are about the settings of the one provider that failed. */
const ABOUT_PROVIDER: ReadonlySet<ErrorAction> = new Set<ErrorAction>([
  ...(["checkKey", "chooseModel", "showFix", "testAgain", "openSettings"] as const),
]);

const PROVIDER_ROUTES = {
  openai: "providers/openai",
  gemini: "providers/gemini",
  anthropic: "providers/anthropic",
  ollama: "providers/ollama",
  compatible: "providers/compatible",
} as const satisfies Record<string, SetupRoute>;

function routeFor(action: ErrorAction, error: AppError): SetupRoute {
  if (action === "reviewAndDecide") return "consent";
  const provider = error.code === "policy" ? undefined : error.provider;
  const route = Object.entries(PROVIDER_ROUTES).find(([name]) => name === provider)?.[1];
  return (ABOUT_PROVIDER.has(action) && route) || "providers";
}

type CardErrorProps = Readonly<{
  error: AppError;
  destination: Destination;
  /** What the side panel gets if the user goes on there. */
  source: PostContext;
  planRef: FocusPlan;
  describedBy: string;
  isForDraft?: boolean;
  isBlocked: boolean;
  ways: WaysOut;
  onTryAgain: () => void;
  onEditDraft?: () => void;
  onClose: () => void;
}>;

function follow(action: ErrorAction, props: CardErrorProps): void {
  const { ways, source, error } = props;
  if (action === "tryAgain") return props.onTryAgain();
  if (action === "close") return props.onClose();
  if (action === "editDraft") return props.onEditDraft?.();
  if (action === "openSidePanel" || action === "editInSidePanel") return ways.openPanel(source);
  ways.openSetup(routeFor(action, error));
}

/** Why there is no new text, with the one way on that a page has (RS-23). */
export function CardError(props: CardErrorProps) {
  const { error, destination, planRef, isForDraft = false, isBlocked } = props;
  const title = useOutcomeFocus<HTMLSpanElement>(planRef);
  const { message, action } = wordsFor(error, destination, { isForDraft, surface: "page" });
  const isRepeat = action === "tryAgain";
  return (
    <>
      <Alert
        variant="danger"
        title={
          <span ref={title} tabIndex={-1} className="outline-none">
            {message}
          </span>
        }
        actions={
          action && (
            <Button
              data-action={isRepeat ? "retry" : undefined}
              disabled={isRepeat && isBlocked}
              size={isRepeat ? "default" : "sm"}
              variant={isRepeat ? "default" : "outline"}
              aria-describedby={isRepeat ? props.describedBy : undefined}
              onClick={() => follow(action, props)}
            >
              {errors.buttons[action]}
            </Button>
          )
        }
      />
      {props.ways.failure}
    </>
  );
}
