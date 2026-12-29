/** jsdom has no types of its own. This is all that `sanitize-fixture.mjs` uses. */
declare module "jsdom" {
  export class JSDOM {
    constructor(html: string);
    readonly window: Readonly<{ document: Document }>;
  }
}
