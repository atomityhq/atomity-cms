import {
  buildContentListUrl,
  contentListKey,
  DEFAULT_CONTENT_LIST_STATE,
  parseListParams,
  type ContentListState,
} from "./listParams";

export interface ListRouter {
  replace: (href: string, options?: { scroll?: boolean }) => void;
}

/** Owns the search draft and serializes every list URL write through commit(). */
export class ContentListController {
  private draft = "";
  private intended: ContentListState = DEFAULT_CONTENT_LIST_STATE;
  private observed: ContentListState = DEFAULT_CONTENT_LIST_STATE;
  // Router updates may be delayed or merged. Keep normalized whole-view keys
  // so an echo is not mistaken for Back/Forward, even when only page or sort changed.
  private pending: string[] = [];
  // Older debounce callbacks become inert after external navigation or Clear.
  private epoch = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private alive = false;

  constructor(
    private readonly router: ListRouter,
    private readonly onDraft: (value: string) => void,
    private readonly pathname = "/content",
  ) {}

  mount(): void { this.alive = true; }

  cancelPending(): void {
    this.alive = false;
    this.clearTimer();
    this.pending = [];
  }

  observe(search: string): ContentListState {
    const state = parseListParams(new URLSearchParams(search));
    const key = contentListKey(state);
    const pendingAt = this.pending.indexOf(key);
    if (pendingAt >= 0) {
      // Consume this write and any earlier writes skipped by a coalesced router update.
      this.pending.splice(0, pendingAt + 1);
      this.observed = state;
      // An older request can arrive after Clear (or another newer commit). Reassert
      // the latest intended URL so that a stale own echo cannot become the final view.
      if (key !== contentListKey(this.intended)) this.writeIntended();
      return state;
    }
    if (key !== contentListKey(this.intended)) {
      // A URL we did not request is authoritative: discard pending typing and writes.
      this.epoch++;
      this.clearTimer();
      this.pending = [];
      this.intended = state;
      this.draft = state.q;
      this.onDraft(state.q);
    }
    this.observed = state;
    return state;
  }

  setDraft(value: string): void {
    this.draft = value;
    this.onDraft(value);
    this.clearTimer();
    const epoch = this.epoch;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.alive || epoch !== this.epoch) return;
      // The router can update location before React delivers useSearchParams. Re-read
      // at fire time so stale typing cannot replace external navigation; if this is
      // our own delayed echo, continue with the newer draft after observing it.
      const current = typeof window === "undefined" ? this.observed : parseListParams(new URLSearchParams(window.location.search));
      if (contentListKey(current) !== contentListKey(this.observed)) {
        const previousEpoch = this.epoch;
        this.observe(typeof window === "undefined" ? "" : window.location.search);
        // A delayed own echo can update location before React delivers the
        // corresponding searchParams render. Keep the newer draft in that case.
        if (previousEpoch !== this.epoch) return;
      }
      const q = this.draft.trim();
      if (q !== this.intended.q) this.commit({ q, page: 0 });
    }, 250);
  }

  act(patch: Partial<ContentListState>): void {
    const q = this.draft.trim();
    const changesQuery = q !== this.intended.q;
    this.clearTimer();
    this.commit({ ...patch, q, page: changesQuery ? 0 : (patch.page ?? this.intended.page) });
  }

  clear(): void {
    this.clearTimer();
    this.draft = "";
    this.onDraft("");
    this.epoch++;
    this.commit({ ...DEFAULT_CONTENT_LIST_STATE });
  }

  getDraft(): string { return this.draft; }

  private commit(patch: Partial<ContentListState>): void {
    const next = { ...this.intended, ...patch };
    const key = contentListKey(next);
    if (key === contentListKey(this.intended)) return;
    this.intended = next;
    this.draft = next.q;
    this.onDraft(next.q);
    this.pending.push(key);
    this.router.replace(buildContentListUrl(this.pathname, next), { scroll: false });
  }

  private writeIntended(): void {
    const key = contentListKey(this.intended);
    this.pending.push(key);
    // replace keeps list interactions out of browser history; Back returns to the editor/list route.
    this.router.replace(buildContentListUrl(this.pathname, this.intended), { scroll: false });
  }

  private clearTimer(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }
}
