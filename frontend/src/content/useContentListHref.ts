"use client";

import { useSyncExternalStore } from "react";
import { readStoredListUrl } from "./listParams";

const subscribe = () => () => {};

export function useContentListHref(): string {
  // The server snapshot is always clean; storage is browser-only and only changes
  // when this editor link mounts, avoiding a hydration mismatch and cross-tab coupling.
  return useSyncExternalStore(subscribe, readStoredListUrl, () => "/content");
}
