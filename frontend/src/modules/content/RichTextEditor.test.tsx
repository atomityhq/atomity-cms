// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ContentDoc } from "@/types/content";
import { FONT_FAMILIES, resolveFontFamily } from "./fonts";
import { RichTextEditor } from "./RichTextEditor";

vi.mock("@/modules/media/MediaPickerModal", () => ({
  MediaPickerModal: () => null,
}));

let origGetClientRects: PropertyDescriptor | undefined;
let origGetBoundingClientRect: PropertyDescriptor | undefined;
let origScrollIntoView: PropertyDescriptor | undefined;

beforeAll(() => {
  origGetClientRects = Object.getOwnPropertyDescriptor(Range.prototype, "getClientRects");
  origGetBoundingClientRect = Object.getOwnPropertyDescriptor(Range.prototype, "getBoundingClientRect");
  origScrollIntoView = Object.getOwnPropertyDescriptor(Element.prototype, "scrollIntoView");

  const zeroRect = { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  Object.defineProperty(Range.prototype, "getClientRects", {
    configurable: true,
    value: () => [zeroRect] as unknown as DOMRectList,
  });
  Object.defineProperty(Range.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () => zeroRect,
  });
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});

afterAll(() => {
  if (origGetClientRects) Object.defineProperty(Range.prototype, "getClientRects", origGetClientRects);
  else delete (Range.prototype as unknown as Record<string, unknown>).getClientRects;
  if (origGetBoundingClientRect) Object.defineProperty(Range.prototype, "getBoundingClientRect", origGetBoundingClientRect);
  else delete (Range.prototype as unknown as Record<string, unknown>).getBoundingClientRect;
  if (origScrollIntoView) Object.defineProperty(Element.prototype, "scrollIntoView", origScrollIntoView);
  else delete (Element.prototype as unknown as Record<string, unknown>).scrollIntoView;
});

afterEach(cleanup);

function textDoc(text: string): ContentDoc {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

/** Selects `[startOffset, endOffset)` inside the first paragraph's text node in ProseMirror. */
function selectTextRange(textbox: HTMLElement, startOffset: number, endOffset: number) {
  const paragraph = textbox.querySelector("p");
  const textNode = paragraph?.firstChild;
  if (!textNode) throw new Error("Expected text node in paragraph");
  selectDomRange(textbox, textNode, startOffset, textNode, endOffset);
}

function selectDomRange(
  textbox: HTMLElement,
  startNode: Node,
  startOffset: number,
  endNode: Node,
  endOffset: number,
) {
  textbox.focus();
  const selection = window.getSelection();
  if (!selection) throw new Error("Expected window.getSelection()");
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  selection.removeAllRanges();
  selection.addRange(range);

  // Notify ProseMirror's selectionchange listener synchronously.
  act(() => {
    document.dispatchEvent(new Event("selectionchange"));
  });
}

async function renderEditor(initialDoc: ContentDoc) {
  let latestDoc = initialDoc;
  const onChange = vi.fn((doc: ContentDoc) => {
    latestDoc = doc;
  });

  const view = render(<RichTextEditor value={initialDoc} onChange={onChange} />);
  const textbox = await screen.findByRole("textbox", { name: "Content" });
  await waitFor(() => {
    expect(screen.getByRole("button", { name: /^Font family:/ })).toBeTruthy();
  });

  return {
    ...view,
    textbox,
    onChange,
    getLatestDoc: () => latestDoc,
  };
}

function openFontMenu() {
  const trigger = screen.getByRole("button", { name: /^Font family:/ });
  fireEvent.mouseDown(trigger);
  fireEvent.click(trigger);
  return trigger;
}

describe("RichTextEditor Font Family enhancement", () => {
  it("lists all 10 new Google fonts and preserves existing fonts in the dropdown", async () => {
    await renderEditor(textDoc("Hello world"));
    openFontMenu();

    const options = screen.getAllByRole("option").map((el) => el.textContent);
    expect(options.some((t) => t?.includes("Default"))).toBe(true);
    for (const font of FONT_FAMILIES) {
      expect(options.some((t) => t?.includes(font.label))).toBe(true);
    }
  });

  it("applies a font family only to the selected text while keeping surrounding text unchanged", async () => {
    const sentence = "The Atomity CMS editor provides powerful content management.";
    const { textbox, getLatestDoc } = await renderEditor(textDoc(sentence));

    const start = sentence.indexOf("Atomity CMS");
    const end = start + "Atomity CMS".length;
    selectTextRange(textbox, start, end);

    openFontMenu();
    const search = screen.getByRole("searchbox", { name: "Search fonts" });
    fireEvent.change(search, { target: { value: "Montserrat" } });
    fireEvent.click(screen.getByRole("option", { name: /Montserrat/ }));

    const montserrat = resolveFontFamily("Montserrat")!;
    await waitFor(() => {
      const children = getLatestDoc().content?.[0]?.content ?? [];
      expect(children).toHaveLength(3);
      expect(children[0]).toEqual({ type: "text", text: "The " });
      expect(children[1]).toEqual({
        type: "text",
        text: "Atomity CMS",
        marks: [{ type: "textStyle", attrs: { fontFamily: montserrat.fontFamily } }],
      });
      expect(children[2]).toEqual({ type: "text", text: " editor provides powerful content management." });
    });

    // Selection remains on "Atomity CMS" and trigger reflects active font.
    expect(screen.getByRole("button", { name: "Font family: Montserrat" })).toBeTruthy();
  });

  it("preserves selection across dropdown search interaction and preserves bold, italic, underline, and link marks", async () => {
    const initialDoc: ContentDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Read " },
            {
              type: "text",
              text: "Atomity",
              marks: [
                { type: "bold" },
                { type: "italic" },
                { type: "underline" },
                { type: "link", attrs: { href: "https://atomity.io" } },
              ],
            },
            { type: "text", text: " docs" },
          ],
        },
      ],
    };

    const { textbox, getLatestDoc } = await renderEditor(initialDoc);
    const linkText = textbox.querySelector("a")!;
    selectDomRange(textbox, linkText, 0, linkText, linkText.childNodes.length);

    openFontMenu();
    const search = screen.getByRole("searchbox", { name: "Search fonts" });
    expect(document.activeElement).toBe(search);

    fireEvent.change(search, { target: { value: "Merriweather" } });
    fireEvent.keyDown(search, { key: "Enter" });

    const merriweather = resolveFontFamily("Merriweather")!;
    await waitFor(() => {
      const styled = getLatestDoc().content?.[0]?.content?.[1];
      expect(styled?.text).toBe("Atomity");
      const markTypes = styled?.marks?.map((m) => m.type) ?? [];
      expect(markTypes).toContain("bold");
      expect(markTypes).toContain("italic");
      expect(markTypes).toContain("underline");
      expect(markTypes).toContain("link");
      expect(styled?.marks?.find((m) => m.type === "textStyle")?.attrs?.fontFamily).toBe(merriweather.fontFamily);
    });
  });

  it("supports multiple fonts in one paragraph, reports Mixed across boundaries, and resets with Default", async () => {
    const sentence = "Alpha Beta Gamma";
    const { textbox, getLatestDoc } = await renderEditor(textDoc(sentence));

    // Apply Roboto to "Alpha"
    selectTextRange(textbox, 0, 5);
    openFontMenu();
    fireEvent.click(screen.getByRole("option", { name: /Roboto/ }));

    // Apply Playfair Display to "Gamma"
    await waitFor(() => {
      expect(getLatestDoc().content?.[0]?.content?.[0]?.marks?.[0]?.type).toBe("textStyle");
    });
    const paragraph = textbox.querySelector("p")!;
    const gammaNode = paragraph.lastChild!;
    selectDomRange(
      textbox,
      gammaNode,
      gammaNode.textContent!.indexOf("Gamma"),
      gammaNode,
      gammaNode.textContent!.length,
    );

    openFontMenu();
    fireEvent.click(screen.getByRole("option", { name: /Playfair Display/ }));

    await waitFor(() => {
      const nodes = getLatestDoc().content?.[0]?.content ?? [];
      expect(nodes).toHaveLength(3);
      expect(nodes[0]?.marks?.[0]?.attrs?.fontFamily).toBe(resolveFontFamily("Roboto")!.fontFamily);
      expect(nodes[1]?.marks).toBeUndefined();
      expect(nodes[2]?.marks?.[0]?.attrs?.fontFamily).toBe(resolveFontFamily("Playfair Display")!.fontFamily);
    });

    // Select across the entire paragraph -> should show "Mixed"
    selectDomRange(textbox, paragraph, 0, paragraph, paragraph.childNodes.length);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Font family: Mixed" })).toBeTruthy();
    });

    // Reset with Default -> removes custom font formatting across selection
    openFontMenu();
    fireEvent.click(screen.getByRole("option", { name: /Default/ }));

    await waitFor(() => {
      const nodes = getLatestDoc().content?.[0]?.content ?? [];
      expect(nodes).toEqual([{ type: "text", text: "Alpha Beta Gamma" }]);
      expect(screen.getByRole("button", { name: "Font family: Default" })).toBeTruthy();
    });
  });

  it("retains font formatting when saved content is reloaded into a fresh editor instance", async () => {
    const sentence = "Persisted font sample";
    const { textbox, getLatestDoc, unmount } = await renderEditor(textDoc(sentence));

    selectTextRange(textbox, 0, 9);
    openFontMenu();
    fireEvent.click(screen.getByRole("option", { name: /Poppins/ }));

    await waitFor(() => {
      expect(getLatestDoc().content?.[0]?.content?.[0]?.marks?.[0]?.type).toBe("textStyle");
    });

    const savedDoc = getLatestDoc();
    unmount();

    // Reload saved JSON into a newly mounted editor
    const reloaded = await renderEditor(savedDoc);
    const styledSpan = reloaded.textbox.querySelector("span[style*='font-family']");
    expect(styledSpan).not.toBeNull();
    expect(styledSpan?.textContent).toBe("Persisted");
    expect(styledSpan?.getAttribute("style")).toContain("Poppins");
  });
});
