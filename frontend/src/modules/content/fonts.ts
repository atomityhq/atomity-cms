import type { Editor } from "@tiptap/core";

export interface FontOption {
  id: string;
  label: string;
  category: "Sans-serif" | "Serif" | "Monospace";
  /** Full CSS `font-family` stack, preferring the self-hosted `next/font` variable with clean fallbacks. */
  fontFamily: string;
}

const RAW_FONT_FAMILIES: FontOption[] = [
  // Existing CMS fonts (preserved)
  {
    id: "inter",
    label: "Inter",
    category: "Sans-serif",
    fontFamily: "var(--font-inter, 'Inter'), ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: "jetbrains-mono",
    label: "JetBrains Mono",
    category: "Monospace",
    fontFamily: "var(--font-jetbrains-mono, 'JetBrains Mono'), ui-monospace, monospace",
  },
  // 10 Google Font families
  {
    id: "roboto",
    label: "Roboto",
    category: "Sans-serif",
    fontFamily: "var(--font-roboto, 'Roboto'), ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: "open-sans",
    label: "Open Sans",
    category: "Sans-serif",
    fontFamily: "var(--font-open-sans, 'Open Sans'), ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: "lato",
    label: "Lato",
    category: "Sans-serif",
    fontFamily: "var(--font-lato, 'Lato'), ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: "montserrat",
    label: "Montserrat",
    category: "Sans-serif",
    fontFamily: "var(--font-montserrat, 'Montserrat'), ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: "poppins",
    label: "Poppins",
    category: "Sans-serif",
    fontFamily: "var(--font-poppins, 'Poppins'), ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: "nunito",
    label: "Nunito",
    category: "Sans-serif",
    fontFamily: "var(--font-nunito, 'Nunito'), ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: "oswald",
    label: "Oswald",
    category: "Sans-serif",
    fontFamily: "var(--font-oswald, 'Oswald'), ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: "merriweather",
    label: "Merriweather",
    category: "Serif",
    fontFamily: "var(--font-merriweather, 'Merriweather'), ui-serif, Georgia, serif",
  },
  {
    id: "playfair-display",
    label: "Playfair Display",
    category: "Serif",
    fontFamily: "var(--font-playfair-display, 'Playfair Display'), ui-serif, Georgia, serif",
  },
  {
    id: "source-sans-3",
    label: "Source Sans 3",
    category: "Sans-serif",
    fontFamily: "var(--font-source-sans-3, 'Source Sans 3'), ui-sans-serif, system-ui, sans-serif",
  },
];

/** Deduplicated list of all available editor font families. */
export const FONT_FAMILIES: readonly FontOption[] = Array.from(
  new Map(RAW_FONT_FAMILIES.map((font) => [font.id, font])).values(),
);

const SAFE_LEGACY_FONT_PATTERN = /^[a-zA-Z0-9\s,'"-]+$/;
const UNSAFE_CSS_PATTERN = /[;{}<>\\\n\r]|url\s*\(|expression\s*\(|javascript:/i;

function normalizeToken(value: string): string {
  return value.trim().replace(/^['"]+|['"]+$/g, "").toLowerCase();
}

/** Matches a stored `fontFamily` string, font id, or display name back to a known `FontOption`. */
export function resolveFontFamily(raw: unknown): FontOption | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const exact = FONT_FAMILIES.find(
    (font) =>
      font.fontFamily === trimmed ||
      font.id === normalizeToken(trimmed) ||
      font.label.toLowerCase() === normalizeToken(trimmed),
  );
  if (exact) return exact;

  // Handle CSS declarations like `"Montserrat", sans-serif` or `var(--font-montserrat, 'Montserrat'), ...`
  const primarySegment = trimmed.split(",")[0]?.trim() ?? "";
  const varMatch = /^var\(\s*(--font-[a-z0-9-]+)\s*(?:,\s*([^)]+))?\)$/i.exec(primarySegment);
  if (varMatch) {
    const varName = varMatch[1].toLowerCase();
    const byVar = FONT_FAMILIES.find((font) => font.fontFamily.toLowerCase().includes(varName));
    if (byVar) return byVar;
  }

  const normalizedPrimary = normalizeToken(primarySegment);
  return FONT_FAMILIES.find((font) => font.label.toLowerCase() === normalizedPrimary) ?? null;
}

/**
 * Validates and normalizes a `font-family` value for safe inline style rendering.
 * Known fonts resolve to their canonical stack; unknown legacy values must pass strict CSS character validation.
 */
export function sanitizeFontFamily(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 200 || UNSAFE_CSS_PATTERN.test(trimmed)) return null;

  const known = resolveFontFamily(trimmed);
  if (known) return known.fontFamily;

  return SAFE_LEGACY_FONT_PATTERN.test(trimmed) ? trimmed : null;
}

export type SelectionFontStatus = "default" | "single" | "mixed";

export interface SelectionFontState {
  status: SelectionFontStatus;
  font: FontOption | null;
  /** Stable identifier for `useEditorState` shallow comparison (`"default"`, `"mixed"`, or `font.id` / raw value). */
  key: string;
}

/**
 * Inspects the active ProseMirror selection to report whether the selected text has
 * no custom font (`default`), a single consistent font (`single`), or spans multiple fonts (`mixed`).
 */
export function getSelectionFontState(editor: Editor): SelectionFontState {
  const { state } = editor;
  const { selection } = state;

  if (selection.empty) {
    const marks = state.storedMarks ?? selection.$from.marks();
    const mark = marks.find((m) => m.type.name === "textStyle");
    const font = resolveFontFamily(mark?.attrs.fontFamily);
    if (font) return { status: "single", font, key: font.id };
    const raw = sanitizeFontFamily(mark?.attrs.fontFamily);
    if (raw) return { status: "single", font: null, key: `custom:${raw}` };
    return { status: "default", font: null, key: "default" };
  }

  const found = new Map<string, FontOption | null>();
  state.doc.nodesBetween(selection.from, selection.to, (node) => {
    if (!node.isText) return;
    const mark = node.marks.find((m) => m.type.name === "textStyle");
    const font = resolveFontFamily(mark?.attrs.fontFamily);
    if (font) {
      found.set(font.id, font);
    } else {
      const raw = sanitizeFontFamily(mark?.attrs.fontFamily);
      found.set(raw ? `custom:${raw}` : "default", null);
    }
    if (found.size > 1) return false;
  });

  if (found.size === 0) return { status: "default", font: null, key: "default" };
  if (found.size > 1) return { status: "mixed", font: null, key: "mixed" };

  const [onlyKey, onlyFont] = found.entries().next().value as [string, FontOption | null];
  if (onlyKey === "default") return { status: "default", font: null, key: "default" };
  return { status: "single", font: onlyFont, key: onlyKey };
}
