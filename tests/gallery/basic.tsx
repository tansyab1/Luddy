/**
 * Every variant, size and state of Button, Badge, Alert and Skeleton. Hover, focus and active are
 * real browser states: a test reaches them through the `data-gallery` names.
 */
import { Copy, X } from "lucide-react";
import type { ReactNode } from "react";
import { Alert } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";

const BUTTON_VARIANTS = ["default", "outline", "ghost", "destructive", "link"] as const;
const ALERT_VARIANTS = ["info", "warning", "danger", "success"] as const;
const LONG_WORD = "Donaudampfschifffahrtsgesellschaftskapitänsmütze";

const Group = ({ name, children }: { name: string; children: ReactNode }) => (
  <section aria-label={name} data-gallery={name} className="flex flex-col gap-4">
    <h2 className="text-lg font-semibold">{name}</h2>
    {children}
  </section>
);

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <div data-gallery={name} className="flex flex-wrap items-center gap-3">
    {children}
  </div>
);

const Buttons = () => (
  <Group name="button">
    {BUTTON_VARIANTS.map((variant) => (
      <Row key={variant} name={`button-${variant}`}>
        <Button variant={variant}>Draft comments</Button>
        <Button variant={variant} isLoading>
          Draft comments
        </Button>
        <Button variant={variant} disabled aria-describedby="button-reason">
          Draft comments
        </Button>
      </Row>
    ))}
    <p id="button-reason" className="text-sm text-muted-foreground">
      The third button in each row is off because no AI is connected.
    </p>
    <Row name="button-sizes">
      <Button size="sm">Copy query</Button>
      <Button>Copy query</Button>
      <Button size="lg">Copy query</Button>
      <Button size="icon" variant="ghost" aria-label="Close">
        <X aria-hidden="true" strokeWidth={1.75} />
      </Button>
      <Button variant="outline">
        <Copy aria-hidden="true" strokeWidth={1.75} />
        Copy query
      </Button>
    </Row>
    <div data-gallery="button-wrapping" className="flex max-w-compact flex-col items-start gap-3">
      <Button size="lg">I am 18 or older and I agree to what is written above this button</Button>
      <Button variant="outline">{LONG_WORD}</Button>
    </div>
  </Group>
);

const Badges = () => (
  <Group name="badge">
    <Row name="badge-variants">
      <Badge>Cloud</Badge>
      <Badge variant="active">Active</Badge>
    </Row>
  </Group>
);

const Alerts = () => (
  <Group name="alert">
    {ALERT_VARIANTS.map((variant) => (
      <Alert key={variant} variant={variant} title={`Title of the ${variant} alert`}>
        Using visible text only. This post is shortened on the page.
      </Alert>
    ))}
    <Alert
      variant="danger"
      actions={
        <>
          <Button size="sm">Check key</Button>
          <Button size="sm" variant="outline">
            Switch provider
          </Button>
        </>
      }
    >
      OpenAI did not accept your key. It may be mistyped, expired or removed.
    </Alert>
    <Alert variant="success" onDismiss={() => undefined}>
      Saved. Used from the next draft.
    </Alert>
    <Alert variant="info">{LONG_WORD.repeat(2)}</Alert>
  </Group>
);

export const BasicSection = () => (
  <>
    <Buttons />
    <Badges />
    <Alerts />
    <Group name="skeleton">
      <p className="text-sm text-muted-foreground">Writing three drafts</p>
      <Skeleton />
      <Skeleton lines={3} />
    </Group>
  </>
);
