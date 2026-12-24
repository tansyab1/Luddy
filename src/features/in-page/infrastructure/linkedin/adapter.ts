import type { PageAdapter } from "../../domain/page-adapter";
import { findCardPlace, topInset } from "./card-place";
import { classifyPage } from "./classify";
import { findComposer, insert } from "./composer";
import { findPosts, findTargets, isAnotherNow } from "./find-posts";
import { readPost } from "./read-post";
import { findRoom } from "./room";
import { readSelection } from "./selection";
import { ADAPTER_VERSION, STRUCTURE_ATTRIBUTES } from "./signals";

export const linkedInAdapter: PageAdapter = {
  version: ADAPTER_VERSION,
  structureAttributes: STRUCTURE_ATTRIBUTES,
  classifyPage,
  findPosts,
  findTargets,
  findRoom,
  findCardPlace,
  topInset,
  readPost,
  readSelection,
  findComposer,
  insert,
  isAnotherNow,
};
