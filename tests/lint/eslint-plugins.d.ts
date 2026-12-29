// These two plugins ship without types. Only what eslint.config.js uses is declared.
declare module "eslint-plugin-jsx-a11y" {
  import type { Linter } from "eslint";
  const plugin: { flatConfigs: { recommended: Linter.Config } };
  export default plugin;
}

declare module "eslint-plugin-no-unsanitized" {
  import type { Linter } from "eslint";
  const plugin: { configs: { recommended: Linter.Config } };
  export default plugin;
}
