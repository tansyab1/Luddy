import { useId, useState } from "react";
import { common } from "@/shared/i18n/en/common";
import { drafting } from "@/shared/i18n/en/drafting";
import { inPage } from "@/shared/i18n/en/in-page";
import type { PostContext } from "@/shared/messaging/contracts";
import { Button } from "@/shared/ui/button";

type Part = Readonly<{ name: string; text: string }>;

const partsOf = ({ text, target, comments }: PostContext): readonly Part[] => [
  ...(text === "" ? [] : [{ name: drafting.postText, text }]),
  ...(target ? [{ name: drafting.replyTarget, text: target.text }] : []),
  ...comments.map((comment) => ({ name: comment.role, text: comment.text })),
];

const Parts = ({ id, source }: { id: string; source: PostContext }) => (
  <dl id={id} className="mt-2 flex flex-col gap-3 text-sm">
    {partsOf(source).map(({ name, text }, index) => (
      // Two comments can be the same, and the list never changes in place.
      <div key={index}>
        <dt className="font-semibold">{name}</dt>
        <dd dir="auto" className="wrap-anywhere whitespace-pre-line">
          {text}
        </dd>
      </div>
    ))}
  </dl>
);

type SentTextProps = Readonly<{
  source: PostContext;
  /** Null: there is nothing to choose, or not now. */
  onChangeTarget: (() => void) | null;
}>;

/**
 * The text that Luddy sends, in two lines, and all of it on request. Luddy cannot always tell what
 * is a post's text on a page that it does not know, so the user must be able to check.
 */
export function SentText({ source, onChangeTarget }: SentTextProps) {
  const [isOpen, setOpen] = useState(false);
  const id = useId();
  const { showSent, hideSent } = inPage.buttons;
  const { text, target } = source;
  return (
    <div className="border-l-2 border-border pl-3">
      <blockquote dir="auto" className="line-clamp-2 text-sm wrap-anywhere">
        {target ? inPage.card.replyingTo({ excerpt: target.text }) : text}
      </blockquote>
      <div className="flex flex-wrap gap-x-4">
        {onChangeTarget && (
          <Button
            variant="link"
            size="sm"
            className="px-0"
            aria-label={inPage.buttons.changeTarget}
            onClick={onChangeTarget}
          >
            {common.buttons.change}
          </Button>
        )}
        <Button
          variant="link"
          size="sm"
          className="px-0"
          aria-expanded={isOpen}
          aria-controls={isOpen ? id : undefined}
          onClick={() => setOpen(!isOpen)}
        >
          {isOpen ? hideSent : showSent}
        </Button>
      </div>
      {isOpen && <Parts id={id} source={source} />}
    </div>
  );
}
