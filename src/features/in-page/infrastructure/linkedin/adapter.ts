import type { PageAdapter } from "../../domain/page-adapter";
import { classifyPage } from "./classify";
import { findComposer, insert } from "./composer";
import { findPosts, findTargets } from "./find-posts";
import { readPost } from "./read-post";
import { findRoom } from "./room";
import { ADAPTER_VERSION, STRUCTURE_ATTRIBUTES } from "./signals";

export const linkedInAdapter: PageAdapter = {
  version: ADAPTER_VERSION,
  structureAttributes: STRUCTURE_ATTRIBUTES,
  classifyPage,
  findPosts,
  findTargets,
  findRoom,
  readPost,
  findComposer,
  insert,
};
