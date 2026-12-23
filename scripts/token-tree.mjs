/**
 * Reads design/tokens.json (DTCG format): walks the groups and follows aliases.
 *
 * @typedef {{ [key: string]: unknown }} TokenTree
 * @typedef {{ path: string, type: string, value: unknown }} Token
 */

import { readFileSync } from "node:fs";

const ALIAS = /^\{(.+)\}$/;

/** @type {(node: unknown) => node is TokenTree} */
const isGroup = (node) => typeof node === "object" && node !== null && !Array.isArray(node);

/** @returns {TokenTree} */
export function readTokenTree() {
  const source = readFileSync(new URL("../design/tokens.json", import.meta.url), "utf8");
  /** @type {unknown} */
  const tree = JSON.parse(source);
  if (!isGroup(tree)) throw new Error("design/tokens.json must hold an object");
  return tree;
}

/**
 * Finds one token. A group's `$type` applies to the tokens inside it.
 * @param {TokenTree} tree
 * @param {string} path
 * @returns {Token}
 */
function findToken(tree, path) {
  let type = "";
  /** @type {unknown} */
  let node = tree;
  for (const key of path.split(".")) {
    node = isGroup(node) ? node[key] : undefined;
    if (isGroup(node) && typeof node.$type === "string") type = node.$type;
  }
  if (!isGroup(node) || !("$value" in node)) throw new Error(`Unknown design token: ${path}`);
  return { path, type, value: node.$value };
}

/**
 * Returns a token with its aliases followed, under its own path.
 * @param {TokenTree} tree
 * @param {string} path
 * @returns {Token}
 */
export function resolveToken(tree, path) {
  const visited = [path];
  let token = findToken(tree, path);
  while (typeof token.value === "string") {
    const target = ALIAS.exec(token.value)?.[1];
    if (!target) throw new Error(`Design token ${path} has an unreadable value: ${token.value}`);
    if (visited.includes(target)) {
      throw new Error(`Design token alias goes in a circle: ${[...visited, target].join(" -> ")}`);
    }
    visited.push(target);
    token = findToken(tree, target);
  }
  return { ...token, path };
}

/**
 * Lists the resolved tokens of a group, at any depth.
 * @param {TokenTree} tree
 * @param {string} groupPath
 * @returns {Token[]}
 */
export function listTokens(tree, groupPath) {
  /** @type {unknown} */
  const group = groupPath
    .split(".")
    .reduce((/** @type {unknown} */ node, key) => (isGroup(node) ? node[key] : undefined), tree);
  if (!isGroup(group)) throw new Error(`Unknown design token group: ${groupPath}`);
  return Object.entries(group)
    .filter(([key, node]) => !key.startsWith("$") && isGroup(node))
    .flatMap(([key, node]) => {
      const path = `${groupPath}.${key}`;
      return isGroup(node) && "$value" in node
        ? [resolveToken(tree, path)]
        : listTokens(tree, path);
    });
}
