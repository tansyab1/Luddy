/**
 * One for each text of the disclosure, so that a consent to the text of a build without in-page mode
 * never counts for a build that has it. Raise a number whenever the meaning of its text changes, to one
 * that neither text has had. Without the constants of a build, so that browser tests can load it.
 */
export const DISCLOSURE_VERSIONS = { withoutInPage: 2, withInPage: 3 } as const;
