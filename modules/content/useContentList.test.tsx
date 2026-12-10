// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contentListHarness } from "./contentListRouterHarness";
import { useContentList } from "./useContentList";

vi.mock("next/navigation", async () => {
  const React = await import("react");
  const { contentListHarness: harness } = await import("./contentListRouterHarness");
  const subscribe = (onChange: () => void) => harness.subscribe(onChange);
  const getSearch = () => new URL(harness.href(), "http://localhost").search;

  return {
    useRouter: () => harness.router,
    usePathname: () => harness.pathname(),
    useSearchParams: () => {
      const search = React.useSyncExternalStore(subscribe, getSearch, () => "");
      return new URLSearchParams(search);
    },
  };
});

describe("useContentList router history integration", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    contentListHarness.reset({
      stack: ["/content?type=news&q=audit&page=1", "/content?type=news&q=audit&page=2"],
      index: 1,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("tracks Back and Forward and cancels pending search when history changes", () => {
    const { result } = renderHook(() => useContentList());
    expect(result.current.state.page).toBe(2);

    act(() => result.current.controller.setDraft("new search"));
    act(() => contentListHarness.router.back());

    expect(result.current.state.page).toBe(1);
    expect(result.current.state.type).toBe("news");
    expect(result.current.query).toBe("audit");

    act(() => vi.advanceTimersByTime(300));
    expect(contentListHarness.href()).toBe("/content?type=news&q=audit&page=1");
    expect(contentListHarness.replaceCalls).toHaveLength(0);

    act(() => contentListHarness.router.forward());
    expect(result.current.state.page).toBe(2);
    expect(result.current.query).toBe("audit");
  });

  it("keeps a newer search draft through a delayed router echo", () => {
    contentListHarness.reset({ mode: "deferred" });
    const { result } = renderHook(() => useContentList());

    act(() => result.current.controller.setDraft("old"));
    act(() => vi.advanceTimersByTime(250));
    act(() => result.current.controller.setDraft("new"));
    act(() => contentListHarness.flushNext());
    expect(result.current.query).toBe("new");

    act(() => vi.advanceTimersByTime(250));
    act(() => contentListHarness.flush());
    expect(contentListHarness.href()).toBe("/content?q=new");
    expect(result.current.state.q).toBe("new");
  });
});
