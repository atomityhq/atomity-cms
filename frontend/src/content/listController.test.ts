import { afterEach, describe, expect, it, vi } from "vitest";
import { ContentListController } from "./listController";
import { createContentListHarness, type ContentListEchoMode } from "./contentListRouterHarness";

function createSetup(options: { stack?: string[]; index?: number; mode?: ContentListEchoMode } = {}) {
  const harness = createContentListHarness();
  harness.reset(options);
  let controller: ContentListController | undefined;
  harness.subscribe(() => {
    if (!controller) return;
    controller.observe(new URL(harness.href(), "http://localhost").searchParams.toString());
  });
  const initialSearch = new URL(harness.href(), "http://localhost").searchParams.toString();
  controller = new ContentListController(harness.router, () => {}, harness.pathname());
  controller.mount();
  controller.observe(initialSearch);
  return { harness, controller };
}

describe("ContentListController with router history", () => {
  afterEach(() => vi.useRealTimers());

  it("debounces search into the resulting URL", () => {
    vi.useFakeTimers();
    const { harness, controller } = createSetup();
    controller.setDraft(" audit ");
    vi.advanceTimersByTime(249);
    expect(harness.href()).toBe("/content");
    vi.advanceTimersByTime(1);
    expect(harness.href()).toBe("/content?q=audit");
  });

  it("carries uncommitted search into a filter action in one URL write", () => {
    vi.useFakeTimers();
    const { harness, controller } = createSetup();
    controller.setDraft("audit");
    controller.act({ type: "news", page: 0 });
    vi.advanceTimersByTime(300);
    expect(harness.href()).toBe("/content?type=news&q=audit");
    expect(harness.replaceCalls).toHaveLength(1);
  });

  it("cancels a pending draft on Back and Forward even when q is unchanged", () => {
    vi.useFakeTimers();
    const { harness, controller } = createSetup({
      stack: ["/content?q=audit&page=1", "/content?q=audit&page=2"],
      index: 1,
    });
    controller.setDraft("audit2");
    harness.router.back();
    vi.advanceTimersByTime(300);
    expect(harness.href()).toBe("/content?q=audit&page=1");
    expect(harness.replaceCalls).toHaveLength(0);

    harness.router.forward();
    expect(harness.href()).toBe("/content?q=audit&page=2");
  });

  it("keeps newer typing when an earlier deferred router echo arrives", () => {
    vi.useFakeTimers();
    const { harness, controller } = createSetup({ mode: "deferred" });
    controller.setDraft("au");
    vi.advanceTimersByTime(250);
    expect(harness.href()).toBe("/content");
    controller.setDraft("aud");
    harness.flush();
    vi.advanceTimersByTime(250);
    harness.flush();
    expect(harness.href()).toBe("/content?q=aud");
  });

  it("recognizes a coalesced echo as its own latest write", () => {
    const { harness, controller } = createSetup({ mode: "coalesced" });
    controller.act({ type: "news" });
    controller.act({ status: "DRAFT" });
    harness.flush();
    expect(harness.href()).toBe("/content?type=news&status=DRAFT");
  });

  it("Clear prevents an earlier pending URL update from restoring the old view", () => {
    vi.useFakeTimers();
    const { harness, controller } = createSetup({ mode: "deferred" });
    controller.setDraft("old");
    vi.advanceTimersByTime(250);
    controller.clear();
    expect(controller.getDraft()).toBe("");
    // Deliver the old router echo before the Clear echo to model an out-of-order update.
    harness.flushNext();
    expect(harness.href()).toBe("/content?q=old");
    // The controller must reassert Clear after observing that stale update.
    harness.flush();
    expect(harness.href()).toBe("/content");
    expect(controller.getDraft()).toBe("");
  });

  it("Clear cancels an uncommitted search debounce", () => {
    vi.useFakeTimers();
    const { harness, controller } = createSetup();
    controller.setDraft("still pending");
    controller.clear();
    vi.advanceTimersByTime(300);
    expect(harness.href()).toBe("/content");
    expect(harness.replaceCalls).toHaveLength(0);
  });

  it("cancels the debounce when the list unmounts", () => {
    vi.useFakeTimers();
    const { harness, controller } = createSetup();
    controller.setDraft("audit");
    controller.cancelPending();
    vi.advanceTimersByTime(300);
    expect(harness.href()).toBe("/content");
  });
});
