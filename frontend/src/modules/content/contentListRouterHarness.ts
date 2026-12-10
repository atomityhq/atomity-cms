/**
 * In-memory Next.js history for content-list tests.
 *
 * `replace` is what `commit` uses. Echo mode controls when that write becomes
 * visible to `useSearchParams`:
 * - immediate: the current entry changes before `replace` returns
 * - deferred: each `replace` is applied, in order, on `flush`
 * - coalesced: every queued `replace` becomes one write, the last one, on `flush`
 *
 * `push`, `back`, and `forward` always change the stack immediately. That is
 * external navigation, not an echo of our own write.
 */

export type ContentListEchoMode = "immediate" | "deferred" | "coalesced";

export interface ContentListReplaceCall {
  href: string;
  scroll: boolean | undefined;
}

export interface ContentListHarness {
  subscribe: (listener: () => void) => () => void;
  getHref: () => string;
  pathname: () => string;
  router: {
    replace: (href: string, options?: { scroll?: boolean }) => void;
    push: (href: string) => void;
    back: () => void;
    forward: () => void;
  };
  reset: (options?: { stack?: string[]; index?: number; mode?: ContentListEchoMode }) => void;
  setMode: (mode: ContentListEchoMode) => void;
  flush: () => void;
  flushNext: () => void;
  navigate: (href: string) => void;
  href: () => string;
  history: () => { stack: string[]; index: number };
  replaceCalls: ContentListReplaceCall[];
}

export function createContentListHarness(): ContentListHarness {
  let stack = ["/content"];
  let index = 0;
  let mode: ContentListEchoMode = "immediate";
  let queued: string[] = [];
  const listeners = new Set<() => void>();
  const replaceCalls: ContentListReplaceCall[] = [];

  const emit = () => {
    if (typeof window !== "undefined") window.history.replaceState(null, "", stack[index] ?? "/content");
    for (const listener of listeners) listener();
  };

  const apply = (kind: "replace" | "push", href: string) => {
    if (kind === "push") {
      stack = stack.slice(0, index + 1);
      stack.push(href);
      index = stack.length - 1;
    } else {
      stack[index] = href;
    }
    emit();
  };

  const harness: ContentListHarness = {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getHref: () => stack[index] ?? "/content",
    pathname: () => {
      const href = stack[index] ?? "/content";
      const queryAt = href.indexOf("?");
      return queryAt === -1 ? href : href.slice(0, queryAt);
    },
    router: {
      replace: (href, options) => {
        replaceCalls.push({ href, scroll: options?.scroll });
        if (mode === "immediate") apply("replace", href);
        else queued.push(href);
      },
      push: (href) => apply("push", href),
      back: () => {
        if (index > 0) {
          index -= 1;
          emit();
        }
      },
      forward: () => {
        if (index < stack.length - 1) {
          index += 1;
          emit();
        }
      },
    },
    reset: (options) => {
      stack = options?.stack ? [...options.stack] : ["/content"];
      index = options?.index ?? stack.length - 1;
      mode = options?.mode ?? "immediate";
      queued = [];
      replaceCalls.length = 0;
      emit();
    },
    setMode: (next) => {
      mode = next;
      queued = [];
    },
    flush: () => {
      const items = queued;
      queued = [];
      if (items.length === 0) return;
      if (mode === "coalesced") apply("replace", items[items.length - 1]);
      else for (const href of items) apply("replace", href);
    },
    flushNext: () => {
      const href = queued.shift();
      if (href !== undefined) apply("replace", href);
    },
    navigate: (href) => apply("push", href),
    href: () => stack[index] ?? "/content",
    history: () => ({ stack: [...stack], index }),
    replaceCalls,
  };

  return harness;
}

export const contentListHarness = createContentListHarness();
