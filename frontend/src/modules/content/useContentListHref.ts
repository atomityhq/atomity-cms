"use client";

import { useSyncExternalStore } from "react";
import { readStoredListUrl } from "./listParams";

const subscribe = () => () => {};

export function useContentListHref(): string {
  return useSyncExternalStore(subscribe, readStoredListUrl, () => "/content");
}
