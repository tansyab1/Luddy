/**
 * How the made-up pages look. ASSUMPTION: a guess like the rest (open risk C1). The colours are not
 * LinkedIn's. Classes come from `markup.ts` and look generated on purpose.
 */
import { CLASS } from "./markup";

export const STYLE = `
* { box-sizing: border-box; }
body { margin: 0; font: 14px/1.4 sans-serif; background: #f1f1ec; color: #222; }
button, input { font: inherit; padding: 6px 10px; border: 0; background: #ddd; color: inherit; }
a { color: inherit; }
.${CLASS.bar} { position: sticky; top: 0; z-index: 10; display: flex; gap: 12px; padding: 10px; background: #fff; }
.${CLASS.main} { width: 560px; margin: 0 0 0 40px; }
[data-width="280"] { width: 280px; }
[data-width="306"] { width: 306px; }
[data-width="426"] { width: 426px; }
[data-width="586"] { width: 586px; }
[data-width="288"] { width: 288px; }
[data-width="400"] { width: 400px; }
[data-width="560"] { width: 560px; }
.${CLASS.side} { position: absolute; top: 60px; left: 640px; width: 240px; }
.${CLASS.post} { display: block; margin: 0 0 12px; padding: 12px; background: #fff; border: 1px solid #ccc; overflow: hidden; }
.${CLASS.header} { display: flex; gap: 8px; align-items: center; min-height: 48px; }
.${CLASS.header} img { display: block; border-radius: 50%; }
.${CLASS.name} { display: flex; flex-direction: column; min-width: 0; }
.${CLASS.header} > button { margin-inline-start: auto; }
.${CLASS.body} { margin: 8px 0; }
.${CLASS.clamp} { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.${CLASS.media} img { display: block; max-width: 100%; }
.${CLASS.counts} { margin: 4px 0; }
.${CLASS.actions} { display: flex; gap: 4px; padding: 4px 0; }
.${CLASS.spread} > * { flex: 1; min-height: 36px; margin: 0; text-align: center; background: #ddd; }
.${CLASS.header}.${CLASS.spread} { gap: 0; }
.${CLASS.comments} { margin-top: 8px; }
.${CLASS.comment} { display: block; margin: 8px 0 0 12px; }
.${CLASS.form} { padding: 8px; border: 1px solid #ccc; }
.${CLASS.editor} { display: block; width: 100%; min-height: 40px; padding: 8px; border: 1px solid #999; white-space: pre-wrap; font: inherit; background: inherit; color: inherit; }
.${CLASS.chat} { position: fixed; right: 16px; bottom: 0; width: 280px; padding: 8px; background: #fff; border: 1px solid #999; }
.${CLASS.main} .${CLASS.chat} { position: static; width: auto; }
.${CLASS.modal} { position: fixed; inset: 40px auto auto 80px; width: 480px; z-index: 20; padding: 12px; background: #fff; border: 2px solid #555; }
[hidden] { display: none; }
.${CLASS.away} { position: absolute; left: -9999px; }
.${CLASS.tiny} { font-size: 0; }
.${CLASS.clear} { color: transparent; }
.${CLASS.unpainted} { display: inline-block; content-visibility: hidden; }
.${CLASS.cutOut} { clip-path: inset(100%); }
.${CLASS.onePixel} { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
.${CLASS.noWidth} { display: inline-block; width: 0; overflow: hidden; white-space: nowrap; }
.${CLASS.shifted} { display: inline-block; transform: translateX(-9999px); }
html.${CLASS.dark} body { background: #101214; color: #eee; }
html.${CLASS.dark} :is(.${CLASS.bar}, .${CLASS.post}) { background: #1c2024; border-color: #444; }
html.${CLASS.dark} button { background: #343a40; }
/* What a page can do to any element that it finds. Luddy's own look must not change. */
div, span { letter-spacing: 0.01em; }
`;
