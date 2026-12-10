"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ContentListController } from "./listController";
import { buildContentListUrl, parseListParams, writeStoredListUrl } from "./listParams";

export function useContentList() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const state = useMemo(() => parseListParams(new URLSearchParams(search)), [search]);
  const [query, setQuery] = useState(state.q);
  const [controller] = useState(() => new ContentListController(router, setQuery, pathname));

  useEffect(() => {
    controller.mount();
    return () => controller.cancelPending();
  }, [controller]);

  useEffect(() => {
    controller.observe(search);
  }, [controller, search]);

  useEffect(() => {
    if (pathname === "/content") {
      const current = new URLSearchParams(search);
      const currentState = parseListParams(current);
      writeStoredListUrl(buildContentListUrl("/content", currentState));
    }
  }, [pathname, search]);

  return { state, query, controller };
}
