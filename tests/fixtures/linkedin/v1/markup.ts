/**
 * The parts of the made-up pages. ASSUMPTION: nobody on this project has looked at LinkedIn's real
 * markup (open risk C1). Roles, labels, attributes and nesting are guesses from general web practice.
 * Nothing is copied, and all people, posts and numbers are made up.
 */

/** The only names that occur. A name found anywhere else than in a post's own text is a fault. */
export const PEOPLE = {
  author: { name: "Testa Markername", path: "/in/marker-testa-1/" },
  second: { name: "Samplo Fixtureson", path: "/in/marker-samplo-2/" },
  third: { name: "Exempla Placeholder", path: "/in/marker-exempla-3/" },
  fourth: { name: "Dummia Standin", path: "/in/marker-dummia-4/" },
  company: { name: "Made-up Marker Works", path: "/company/marker-works/" },
} as const;
export type Person = keyof typeof PEOPLE;
export const MARKER_NAMES: readonly string[] = Object.values(PEOPLE).map(({ name }) => name);
/** Stands beside each name in a page's details, and must not leave the page either. */
export const MARKER_HEADLINE = "Marker headline of a made-up person";

/** Looks like what a build tool makes. The page adapter must not know any of these. */
export const CLASS = {
  bar: "x1a9q",
  main: "q7d2z",
  side: "m4k8w",
  post: "b9r3t",
  header: "h2v6n",
  name: "n5c1y",
  body: "t8j4s",
  clamp: "l3g7p",
  media: "f6w2k",
  counts: "c1m9x",
  actions: "a7z5h",
  spread: "s2e8d",
  comments: "d4y6r",
  comment: "e8b1u",
  form: "o3p7f",
  editor: "w5t9j",
  chat: "g1h4c",
  modal: "v6n2m",
  hidden: "z9x3l",
  dark: "u7q5a",
  away: "k2v8r",
  tiny: "j6b3f",
  clear: "y1m7c",
  unpainted: "p4d9n",
  cutOut: "i8s2w",
  onePixel: "r5x6t",
  noWidth: "e3g8h",
  shifted: "o9l1a",
} as const;

const link = (person: Person, content: string, extra = "") =>
  `<a href="${PEOPLE[person].path}"${extra}>${content}</a>`;

export const header = (person: Person): string => `
    <div class="${CLASS.header}">
      ${link(person, `<img src="/__picture.svg" width="40" height="40" alt="">`, ' tabindex="-1" aria-hidden="true"')}
      <div class="${CLASS.name}">
        ${link(person, `<span dir="ltr">${PEOPLE[person].name}</span>`)}
        <span dir="ltr">${MARKER_HEADLINE}</span>
      </div>
      <button type="button" aria-label="More about this post">...</button>
    </div>`;

type EditorOptions = Readonly<{ label: string; text?: string; kind?: string }>;
/** `kind` chooses how `page.js` makes the editor behave. */
export const editor = ({ label, text = "", kind = "plain" }: EditorOptions): string =>
  kind === "textarea"
    ? `<textarea class="${CLASS.editor}" data-editor="textarea" aria-label="${label}" name="comment">${text}</textarea>`
    : `<div class="${CLASS.editor}" data-editor="${kind}" role="textbox" contenteditable="true" aria-multiline="true" aria-label="${label}">${text}</div>`;

export const commentBox = (options: EditorOptions & { id?: string }): string => `
      <form class="${CLASS.form}" action="/comment" method="post" aria-label="${options.label} form"${options.id ? ` id="${options.id}"` : ""}>
        ${editor(options)}
        <div class="${CLASS.actions}">
          <button type="button" aria-label="Add an emoji">+</button>
          <button type="submit">Post</button>
        </div>
      </form>`;

export type CommentOptions = Readonly<{
  id: number;
  person: Person;
  text: string;
  /** The `id` of the box that the Reply button has opened. */
  opens?: string;
  isReplyOpen?: boolean;
  inside?: string;
}>;
export const comment = ({
  id,
  person,
  text,
  opens,
  isReplyOpen = Boolean(opens),
  inside = "",
}: CommentOptions): string => `
      <article class="${CLASS.comment}" data-id="urn:li:comment:(activity:1,${id})">
        <div class="${CLASS.name}">
          ${link(person, `<span dir="ltr">${PEOPLE[person].name}</span>`)}
          <span dir="ltr">${MARKER_HEADLINE}</span>
        </div>
        <div class="${CLASS.body}"><span dir="auto">${text}</span></div>
        <div class="${CLASS.actions}" role="group" aria-label="Comment actions">
          <button type="button" aria-pressed="false">Like</button>
          <button type="button" aria-expanded="${isReplyOpen}"${opens ? ` aria-controls="${opens}"` : ""}>Reply</button>
        </div>${inside}
      </article>`;

export type PostOptions = Readonly<{
  id: number;
  person?: Person;
  /** HTML inside the text block. Null: the post has no text. */
  text: string | null;
  dir?: "ltr" | "rtl";
  isClamped?: boolean;
  /** The page's own link that shows the rest of the text. */
  hasMore?: boolean;
  media?: string;
  box?: string;
  comments?: string;
  isSpread?: boolean;
  attributes?: string;
}>;

const textBlock = ({ text, dir = "ltr", isClamped, hasMore }: PostOptions): string => {
  if (text === null) return "";
  const more = hasMore ? `<button type="button" aria-expanded="false">...see more</button>` : "";
  const clamp = isClamped ? ` ${CLASS.clamp}` : "";
  return `
    <div class="${CLASS.body}"><div class="${CLASS.body}${clamp}" dir="${dir}">${text}</div>${more}</div>`;
};

export const actionBar = ({ isOpen = false, isSpread = false } = {}): string => `
    <div class="${CLASS.actions}${isSpread ? ` ${CLASS.spread}` : ""}" role="group" aria-label="Post actions">
      <button type="button" aria-pressed="false">Like</button>
      <button type="button" aria-expanded="${isOpen}">Comment</button>
      <button type="button">Share</button>
    </div>`;

/** What is inside a post, whatever element holds it. */
export const postContent = (options: PostOptions): string => {
  const { person = "author", media = "", box = "", comments = "", isSpread } = options;
  const more =
    box || comments
      ? `
    <section class="${CLASS.comments}" aria-label="Comments">${box}${comments}
    </section>`
      : "";
  return `${header(person)}${textBlock(options)}${media}
    <div class="${CLASS.counts}"><button type="button">12</button></div>${actionBar({ isOpen: Boolean(box), isSpread })}${more}`;
};

export const post = (options: PostOptions): string => `
  <article class="${CLASS.post}" data-urn="urn:li:activity:${options.id}"${options.attributes ?? ""}>${postContent(options)}
  </article>`;

export const picture = `
    <div class="${CLASS.media}"><img src="/__picture.svg" width="320" height="180" alt="A grey area"></div>`;

export const chatWindow = (text: string): string => `
  <div class="${CLASS.chat}" role="dialog" aria-label="Messaging with ${PEOPLE.fourth.name}">
    <div role="log"><article data-urn="urn:li:activity:900"><p dir="ltr">${text}</p>
      ${link("fourth", PEOPLE.fourth.name)}
      <div role="group"><button type="button">Like</button><button type="button">Reply</button><button type="button">Share</button></div>
    </article></div>
    <form action="/message" method="post" aria-label="Message form">
      ${editor({ label: "Write a message", text: "PRIVATE-DRAFT" })}
      <button type="submit">Send</button>
    </form>
  </div>`;

const HIDDEN = ["away", "tiny", "clear", "unpainted", "cutOut", "onePixel", "noWidth", "shifted"];
/** Words that nobody sees, each hidden in another way. */
export const hiddenWords = (words: string): string =>
  HIDDEN.map((way) => `<span class="${CLASS[way as keyof typeof CLASS]}">${words}</span>`).join(
    " ",
  );

type DocumentOptions = Readonly<{ title: string; main: string; beside?: string; isDark?: boolean }>;
export const htmlDocument = ({ title, main, beside = "", isDark }: DocumentOptions): string =>
  `<!doctype html>
<!-- A made-up page. Its structure is an assumption and not taken from any real site (C1). -->
<html lang="en"${isDark ? ` class="${CLASS.dark}"` : ""}>
<head><meta charset="utf-8"><title>${title}</title>
<meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="/__page.css"><script src="/__spy.js"></script><script src="/__page.js" defer></script></head>
<body>
<div class="${CLASS.bar}"><a href="/feed/" data-route>Home</a> <a href="/messaging/" data-route>Messages</a>
  <input type="search" aria-label="Search"></div>
<main class="${CLASS.main}">
<h1>${title}</h1>${main}
</main>
<aside class="${CLASS.side}" aria-label="More"><p>Made-up news</p><a href="/news/">All news</a></aside>${beside}
</body>
</html>
`;
