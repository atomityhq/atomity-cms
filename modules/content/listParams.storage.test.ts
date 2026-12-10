// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { readStoredListUrl, writeStoredListUrl } from "./listParams";

const storageDescriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage");

afterEach(() => {
  if (storageDescriptor) Object.defineProperty(window, "sessionStorage", storageDescriptor);
});

describe("session storage availability", () => {
  it("falls back safely when the browser blocks sessionStorage", () => {
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      get() {
        throw new DOMException("Storage access denied", "SecurityError");
      },
    });

    expect(readStoredListUrl()).toBe("/content");
    expect(() => writeStoredListUrl("/content?q=audit")).not.toThrow();
  });
});
