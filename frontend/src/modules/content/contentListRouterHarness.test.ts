import { describe, expect, it } from "vitest";
import { createContentListHarness } from "./contentListRouterHarness";

describe("content list router harness", () => {
  it("models replace, push, back, and forward history", () => {
    const harness = createContentListHarness();
    harness.router.replace("/content?q=one", { scroll: false });
    harness.router.push("/content/p1");
    harness.router.back();
    expect(harness.href()).toBe("/content?q=one");
    harness.router.forward();
    expect(harness.href()).toBe("/content/p1");
    expect(harness.history().stack).toEqual(["/content?q=one", "/content/p1"]);
  });

  it("applies deferred writes in order and coalesced writes with the last one winning", () => {
    const harness = createContentListHarness();
    harness.reset({ mode: "deferred" });
    harness.router.replace("/content?q=one");
    harness.router.replace("/content?q=two");
    expect(harness.href()).toBe("/content");
    harness.flush();
    expect(harness.href()).toBe("/content?q=two");

    harness.reset({ mode: "coalesced" });
    harness.router.replace("/content?q=one");
    harness.router.replace("/content?q=two");
    harness.flush();
    expect(harness.href()).toBe("/content?q=two");
  });
});
