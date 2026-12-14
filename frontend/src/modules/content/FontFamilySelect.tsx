"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { Check, ChevronDown, RotateCcw, Search, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import { FONT_FAMILIES, type FontOption, type SelectionFontStatus } from "./fonts";

export interface FontFamilySelectProps {
  editor: Editor;
  fontStatus: SelectionFontStatus;
  fontId: string;
  disabled?: boolean;
}

type DropdownItem =
  | { kind: "default"; key: string; label: string; subtitle: string }
  | { kind: "font"; key: string; label: string; subtitle: string; font: FontOption };

export function FontFamilySelect({ editor, fontStatus, fontId, disabled }: FontFamilySelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [alignRight, setAlignRight] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const savedSelectionRef = useRef<{ from: number; to: number } | null>(null);

  const listboxId = useId();

  const activeFont = useMemo(
    () => (fontStatus === "single" ? FONT_FAMILIES.find((font) => font.id === fontId) ?? null : null),
    [fontStatus, fontId],
  );

  const items = useMemo<DropdownItem[]>(() => {
    const needle = search.trim().toLowerCase();
    const list: DropdownItem[] = [];

    if (!needle || "default".includes(needle) || "reset".includes(needle)) {
      list.push({
        kind: "default",
        key: "default",
        label: "Default",
        subtitle: "Reset font",
      });
    }

    for (const font of FONT_FAMILIES) {
      if (!needle || font.label.toLowerCase().includes(needle) || font.category.toLowerCase().includes(needle)) {
        list.push({
          kind: "font",
          key: font.id,
          label: font.label,
          subtitle: font.category,
          font,
        });
      }
    }

    return list;
  }, [search]);

  const closeDropdown = (returnFocusToTrigger: boolean) => {
    setOpen(false);
    setSearch("");
    if (returnFocusToTrigger) {
      triggerRef.current?.focus();
    }
  };

  const openDropdown = () => {
    if (disabled) return;
    const { from, to } = editor.state.selection;
    savedSelectionRef.current = { from, to };

    if (typeof window !== "undefined" && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setAlignRight(rect.left + 260 > window.innerWidth - 16);
    }

    const activeIdx = items.findIndex((item) =>
      item.kind === "default" ? fontStatus === "default" : fontStatus === "single" && item.font.id === fontId,
    );
    setSearch("");
    setHighlightedIndex(activeIdx >= 0 ? activeIdx : 0);
    setOpen(true);
  };

  const applyItem = (item: DropdownItem) => {
    const range = savedSelectionRef.current;
    setOpen(false);
    setSearch("");

    const chain = editor.chain().focus();
    if (range) {
      chain.setTextSelection(range);
    }
    if (item.kind === "font") {
      chain.setFontFamily(item.font.fontFamily).run();
    } else {
      chain.unsetFontFamily().run();
    }
  };

  useEffect(() => {
    if (!open) return;
    searchInputRef.current?.focus();

    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDropdown(true);
      } else if (event.key === "Tab") {
        setOpen(false);
        setSearch("");
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const clampedIndex = items.length === 0 ? -1 : Math.min(highlightedIndex, items.length - 1);

  useEffect(() => {
    if (!open || clampedIndex < 0) return;
    optionRefs.current[clampedIndex]?.scrollIntoView?.({ block: "nearest" });
  }, [open, clampedIndex]);

  const onDropdownKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (items.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((current) => (current + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((current) => (current - 1 + items.length) % items.length);
    } else if (event.key === "Enter" && clampedIndex >= 0) {
      event.preventDefault();
      applyItem(items[clampedIndex]);
    }
  };

  const triggerLabel =
    fontStatus === "mixed" ? "Mixed" : activeFont ? activeFont.label : fontStatus === "single" ? "Custom" : "Default";
  const activeOptionId = clampedIndex >= 0 ? `${listboxId}-opt-${items[clampedIndex].key}` : undefined;

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        title="Font family"
        aria-label={`Font family: ${triggerLabel}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        // Keep editor selection intact before the popover captures it on click.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (open ? closeDropdown(false) : openDropdown())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            openDropdown();
          }
        }}
        className={cn(
          "flex h-7 max-w-[148px] cursor-pointer items-center gap-1.5 rounded-sm px-2 text-[12px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35 sm:max-w-[172px]",
          fontStatus === "single"
            ? "bg-green-tint text-ink"
            : fontStatus === "mixed"
              ? "bg-hover text-ink"
              : "text-secondary hover:bg-hover hover:text-ink",
        )}
      >
        <Type size={13} className="shrink-0 text-muted" aria-hidden />
        <span
          className="truncate"
          style={activeFont ? { fontFamily: activeFont.fontFamily } : undefined}
        >
          {triggerLabel}
        </span>
        <ChevronDown size={12} className="shrink-0 text-muted" aria-hidden />
      </button>

      {open && (
        <div
          role="region"
          aria-label="Font family options"
          onKeyDown={onDropdownKeyDown}
          className={cn(
            "absolute top-[calc(100%+6px)] z-[var(--z-dropdown)] w-[256px] max-w-[calc(100vw-2rem)] rounded-md border-[1.5px] border-line bg-card shadow-popover",
            alignRight ? "right-0" : "left-0",
          )}
        >
          <div className="border-b border-line p-2">
            <div className="relative">
              <Search
                size={12}
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setHighlightedIndex(0);
                }}
                placeholder="Search fonts…"
                aria-label="Search fonts"
                aria-controls={listboxId}
                aria-activedescendant={activeOptionId}
                className="input h-7 w-full pr-2.5 pl-7 text-[12px] [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-label="Font families"
            className="max-h-[264px] overflow-y-auto p-1"
          >
            {items.length === 0 ? (
              <div className="px-2.5 py-4 text-center text-[12px] text-muted">No fonts match</div>
            ) : (
              items.map((item, index) => {
                const isSelected =
                  item.kind === "default"
                    ? fontStatus === "default"
                    : fontStatus === "single" && item.font.id === fontId;
                const isHighlighted = index === clampedIndex;
                const fontStyle = item.kind === "font" ? { fontFamily: item.font.fontFamily } : undefined;

                return (
                  <button
                    key={item.key}
                    ref={(el) => {
                      optionRefs.current[index] = el;
                    }}
                    id={`${listboxId}-opt-${item.key}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onClick={() => applyItem(item)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 text-left transition-colors",
                      isSelected
                        ? "bg-green-tint text-ink"
                        : isHighlighted
                          ? "bg-hover text-ink"
                          : "text-ink hover:bg-hover",
                    )}
                  >
                    <span
                      aria-hidden
                      style={fontStyle}
                      className="flex h-6 w-7 shrink-0 items-center justify-center rounded-sm border border-line bg-input text-[12px] font-semibold text-secondary"
                    >
                      {item.kind === "default" ? <RotateCcw size={12} /> : "Aa"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] leading-snug" style={fontStyle}>
                        {item.label}
                      </span>
                      <span className="block truncate text-[10.5px] text-muted">{item.subtitle}</span>
                    </span>
                    {isSelected && <Check size={13} className="shrink-0 text-ink" aria-hidden />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
