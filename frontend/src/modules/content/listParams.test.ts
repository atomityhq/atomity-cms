import { describe, expect, it } from "vitest";
import {
  buildContentListUrl,
  parseListParams,
  sanitizeStoredListUrl,
  serializeListParams,
  type ContentListState,
} from "./listParams";

function state(overrides: Partial<ContentListState> = {}): ContentListState {
  return {
    type: "",
    status: "",
    q: "",
    sort: "updatedAt",
    direction: "desc",
    page: 0,
    ...overrides,
  };
}

describe("listParams", () => {
  it("omits defaults and trims q so equivalent URLs share a key", () => {
    const fromBare = parseListParams(new URLSearchParams());
    const fromExplicit = parseListParams(new URLSearchParams("page=0&q=audit%20&sort=updatedAt&direction=desc"));

    expect(serializeListParams(fromBare)).toBe("");
    expect(serializeListParams(fromExplicit)).toBe("q=audit");
    expect(serializeListParams(fromExplicit)).toBe(serializeListParams(state({ q: "audit" })));
    expect(buildContentListUrl("/content", fromExplicit)).toBe("/content?q=audit");
  });

  it("keeps a non-default view in a stable order", () => {
    const parsed = parseListParams(new URLSearchParams("page=2&direction=asc&sort=title&q=audit&status=DRAFT&type=news"));
    expect(parsed).toEqual(state({ type: "news", status: "DRAFT", q: "audit", sort: "title", direction: "asc", page: 2 }));
    expect(serializeListParams(parsed)).toBe("type=news&status=DRAFT&q=audit&sort=title&direction=asc&page=2");
  });

  it("falls back to defaults for malformed values", () => {
    const parsed = parseListParams(new URLSearchParams("page=-3&sort=zzz&status=nope&type=has%20space&direction=sideways&q=%20%20"));
    expect(parsed).toEqual(state());
    expect(serializeListParams(parsed)).toBe("");
  });

  it("keeps a well-formed unknown type for the catalogue check", () => {
    expect(parseListParams(new URLSearchParams("type=banana")).type).toBe("banana");
  });

  it("normalizes malformed page values and ignores unrelated parameters", () => {
    for (const value of ["-3", "1.5", "abc"]) {
      expect(parseListParams(new URLSearchParams(`page=${value}`)).page).toBe(0);
    }
    expect(serializeListParams(parseListParams(new URLSearchParams("q=audit&page=0&unknown=x")))).toBe("q=audit");
  });

  it("sanitises stored values back to a list href", () => {
    expect(sanitizeStoredListUrl(null)).toBe("/content");
    expect(sanitizeStoredListUrl("")).toBe("/content");
    expect(sanitizeStoredListUrl("https://evil.example/phish")).toBe("/content");
    expect(sanitizeStoredListUrl("/content/p1")).toBe("/content");
    expect(sanitizeStoredListUrl("not a url")).toBe("/content");
    expect(sanitizeStoredListUrl("/content?page=-3&sort=zzz&q=audit%20")).toBe("/content?q=audit");
    expect(sanitizeStoredListUrl("/content?type=news&status=DRAFT&q=audit&page=2")).toBe(
      "/content?type=news&status=DRAFT&q=audit&page=2",
    );
  });
});
