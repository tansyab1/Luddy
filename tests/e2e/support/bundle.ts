/** Bundles code of Luddy for a test, so that it can run alone in a real browser. */
import { fileURLToPath } from "node:url";
import { build } from "vite";

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** `entry` is a file beside this one. Its exports become the global `name`. */
export async function createBundle(entry: string, name: string): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    resolve: { alias: { "@": file("../../../src") } },
    build: {
      write: false,
      minify: false,
      lib: { entry: file(entry), formats: ["iife"], name },
    },
  });
  const [first] = [result].flat();
  if (!first || !("output" in first)) throw new Error("Vite built nothing");
  return `${first.output[0].code}\nglobalThis.${name} = ${name};`;
}
