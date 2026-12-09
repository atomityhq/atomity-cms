import { afterEach, describe, expect, it, vi } from "vitest";
import { ContentListController } from "./listController";

describe("ContentListController", () => {
  afterEach(() => vi.useRealTimers());

  it("debounces search into a canonical URL", () => {
    vi.useFakeTimers();
    const replace = vi.fn();
    const drafts: string[] = [];
    const controller = new ContentListController({ replace }, (value) => drafts.push(value));
    controller.mount();
    controller.observe("");
    controller.setDraft(" audit ");
    vi.advanceTimersByTime(249);
    expect(replace).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(replace).toHaveBeenCalledWith("/content?q=audit", { scroll: false });
  });

  it("carries an uncommitted search into a filter action in one write", () => {
    vi.useFakeTimers();
    const replace = vi.fn();
    const controller = new ContentListController({ replace }, () => {});
    controller.mount();
    controller.observe("");
    controller.setDraft("audit");
    controller.act({ type: "news", page: 0 });
    vi.advanceTimersByTime(300);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenLastCalledWith("/content?type=news&q=audit", { scroll: false });
  });

  it("drops a pending draft on external navigation and cancels its timer", () => {
    vi.useFakeTimers();
    const replace = vi.fn();
    const draft = vi.fn();
    const controller = new ContentListController({ replace }, draft);
    controller.mount();
    controller.observe("page=2");
    controller.setDraft("audit");
    controller.observe("page=3");
    vi.advanceTimersByTime(300);
    expect(replace).not.toHaveBeenCalled();
    expect(draft).toHaveBeenLastCalledWith("");
  });

  it("clear cancels pending search and commits the bare URL", () => {
    vi.useFakeTimers();
    const replace = vi.fn();
    const controller = new ContentListController({ replace }, () => {});
    controller.mount();
    controller.observe("q=old");
    controller.setDraft("new");
    controller.clear();
    vi.advanceTimersByTime(300);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/content", { scroll: false });
    expect(controller.getDraft()).toBe("");
  });
});
