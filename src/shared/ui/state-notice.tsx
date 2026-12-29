/** What a page of the app page shows until it knows what is set up. */
import { hrefOf } from "@/shared/config/routes";
import { common } from "@/shared/i18n/en/common";
import { Alert } from "./alert";
import { Button } from "./button";
import { Skeleton } from "./skeleton";
import { TextLink } from "./text-link";

export const StateLoading = () => (
  <>
    <p role="status" className="mb-3 text-sm text-muted-foreground">
      {common.loading}
    </p>
    <Skeleton lines={3} />
  </>
);

type UnreadableProps = Readonly<{
  onTryAgain: () => void;
  /** On "Privacy and data" itself, where a link to it leads nowhere. */
  isDataPage?: boolean;
}>;

export const StateUnreadable = ({ onTryAgain, isDataPage = false }: UnreadableProps) => (
  <Alert
    variant="danger"
    actions={
      <>
        <Button size="sm" variant="outline" onClick={onTryAgain}>
          {common.buttons.tryAgain}
        </Button>
        {!isDataPage && <TextLink href={hrefOf("data")}>{common.buttons.openData}</TextLink>}
      </>
    }
  >
    {common.app.cannotRead}
  </Alert>
);
