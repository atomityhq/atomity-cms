import { POST_STATUSES, type PostSortKey, type PostStatus } from "@/types/post";

/**
 * Committed content-list view. The URL is the source of truth; this object is
 * just the parsed form of that URL. Defaults are the view at bare `/content`.
 */
export interface ContentListState {
  type: string;
  status: PostStatus | "";
  q: string;
  sort: PostSortKey;
  direction: "asc" | "desc";
  page: number;
}

export const DEFAULT_CONTENT_LIST_STATE: ContentListState = {
  type: "",
  status: "",
  q: "",
  sort: "updatedAt",
  direction: "desc",
  page: 0,
};

/** sessionStorage key for the last list URL. Only the editor's Content link reads it. */
export const CONTENT_LIST_URL_KEY = "atomity.contentList.url";

const SORT_KEYS: readonly PostSortKey[] = ["updatedAt", "title", "publishedAt"];
/** Same shape as content-type keys the API uses. Unknown keys are dropped once types have loaded. */
const TYPE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

function isSortKey(value: string): value is PostSortKey {
  return (SORT_KEYS as readonly string[]).includes(value);
}

function isStatus(value: string): value is PostStatus {
  return (POST_STATUSES as readonly string[]).includes(value);
}

/**
 * Reads a list URL. Unknown or malformed values become defaults and never throw.
 * `type=banana` is kept here when it is a well-formed key: the real type list
 * arrives asynchronously, and dropping it before that list loads would wipe a
 * valid `?type=news` on the first render. The list clears a key that is not in
 * the loaded catalogue through `commit`.
 */
export function parseListParams(searchParams: URLSearchParams): ContentListState {
  const typeRaw = searchParams.get("type") ?? "";
  const statusRaw = searchParams.get("status") ?? "";
  const sortRaw = searchParams.get("sort") ?? "";
  const directionRaw = searchParams.get("direction");
  const pageRaw = searchParams.get("page");
  const pageNum = pageRaw === null ? 0 : Number(pageRaw);

  return {
    type: TYPE_PATTERN.test(typeRaw) ? typeRaw : "",
    status: isStatus(statusRaw) ? statusRaw : "",
    q: (searchParams.get("q") ?? "").trim(),
    sort: isSortKey(sortRaw) ? sortRaw : DEFAULT_CONTENT_LIST_STATE.sort,
    direction: directionRaw === "asc" || directionRaw === "desc" ? directionRaw : DEFAULT_CONTENT_LIST_STATE.direction,
    page: Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 0,
  };
}

/**
 * Fingerprint of a list view. Defaults are omitted and `q` is trimmed, so
 * `?page=0&q=audit%20` and `?q=audit` are the same key. The ledger compares
 * these keys, not raw URL strings.
 */
export function serializeListParams(state: ContentListState): string {
  const params = new URLSearchParams();
  const q = state.q.trim();
  // Keep the common view address short while preserving every non-default choice.
  if (state.type) params.set("type", state.type);
  if (state.status) params.set("status", state.status);
  if (q) params.set("q", q);
  if (state.sort !== DEFAULT_CONTENT_LIST_STATE.sort) params.set("sort", state.sort);
  if (state.direction !== DEFAULT_CONTENT_LIST_STATE.direction) params.set("direction", state.direction);
  if (state.page > 0) params.set("page", String(state.page));
  return params.toString();
}

export function buildContentListUrl(pathname: string, state: ContentListState): string {
  const query = serializeListParams(state);
  return query ? `${pathname}?${query}` : pathname;
}

export function contentListKey(state: ContentListState): string {
  return serializeListParams(state);
}

export function readStoredListUrl(): string {
  // Storage is consulted only by the editor return link; list mounts never restore it.
  if (typeof window === "undefined") return "/content";
  try {
    return sanitizeStoredListUrl(window.sessionStorage.getItem(CONTENT_LIST_URL_KEY));
  } catch {
    // Browsers can disable storage for private or sandboxed contexts.
    return "/content";
  }
}

export function writeStoredListUrl(url: string): void {
  if (typeof window === "undefined") return;
  // Rebuild from parsed list fields so storage cannot supply an arbitrary navigation target.
  try {
    const safe = sanitizeStoredListUrl(url);
    if (safe === "/content") window.sessionStorage.removeItem(CONTENT_LIST_URL_KEY);
    else window.sessionStorage.setItem(CONTENT_LIST_URL_KEY, safe);
  } catch {
    // The list remains URL-backed when storage is unavailable; only editor return is lost.
  }
}

/**
 * Turns whatever was stored into a safe list href. The raw string is never
 * trusted: it is parsed and serialised again, and anything that is not a
 * `/content` list URL becomes plain `/content`.
 */
export function sanitizeStoredListUrl(raw: string | null | undefined): string {
  if (!raw || !raw.trim().startsWith("/content")) return "/content";
  try {
    const url = new URL(raw.trim(), "http://localhost");
    if (url.pathname !== "/content") return "/content";
    return buildContentListUrl("/content", parseListParams(url.searchParams));
  } catch {
    return "/content";
  }
}
