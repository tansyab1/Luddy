/** What every page in this folder must keep to. The pages are assumptions about LinkedIn (C1). */
import { MARKER_NAMES } from "./v1/pages";

const SOURCE_NOTE = /^<!doctype html>\n<!-- [^>]*assumption[^>]*C1/i;
const REAL_PLACE = /https?:|\/\/[a-z]|@[a-z]+\.|linkedin|microsoft|artdeco/i;
const PERSON_LINK = 'a[href^="/in/"], a[href^="/company/"]';
const INLINE_CODE = "script:not([src]), style, [style], [onclick]";

/** What breaks the rule, in words. `page` is the parsed `html`. */
export function contentProblems(html: string, page: Document): readonly string[] {
  const names: readonly string[] = MARKER_NAMES;
  const links = [...page.querySelectorAll("a[href]")].map((link) => link.getAttribute("href"));
  const people = [...page.querySelectorAll(PERSON_LINK)].map((link) => link.textContent.trim());
  return [
    ...(SOURCE_NOTE.test(html) ? [] : ["does not say that its structure is an assumption"]),
    ...(REAL_PLACE.exec(html) ?? []).map((found) => `names a real place: ${found}`),
    ...links.filter((href) => !/^[/#]/.test(href ?? "")).map((href) => `links to ${href}`),
    ...people.filter((name) => name && !names.includes(name)).map((name) => `names ${name}`),
    ...[...page.querySelectorAll(INLINE_CODE)].map((one) => `has inline code: ${one.tagName}`),
  ];
}
