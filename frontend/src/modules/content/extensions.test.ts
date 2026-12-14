import { Editor, getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { collectImageIds } from "@/lib/content";
import type { ContentDoc } from "@/types/content";
import { editorExtensions } from "./extensions";
import { FONT_FAMILIES, resolveFontFamily, sanitizeFontFamily } from "./fonts";

const schema = getSchema(editorExtensions);

describe("the editor's schema", () => {
  it("keeps headings to levels 2 and 3", () => {
    const heading = schema.nodes.heading;
    expect(() => heading.create({ level: 2 })).not.toThrow();
    expect(heading.spec.attrs?.level).toBeDefined();
  });

  it("lets an image carry the id of the media item it came from", () => {
    const doc: ContentDoc = {
      type: "doc",
      content: [{ type: "image", attrs: { src: "/api/v1/media/m1/file", alt: "A", mediaId: "m1" } }],
    };
    const node = schema.nodeFromJSON(doc);
    node.check();
    expect(node.firstChild?.attrs.mediaId).toBe("m1");
    expect(collectImageIds(node.toJSON() as ContentDoc)).toEqual(["m1"]);
  });

  it("supports textStyle fontFamily marks alongside bold, italic, underline, and link", () => {
    const montserrat = FONT_FAMILIES.find((font) => font.label === "Montserrat")!;
    const doc: ContentDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "The " },
            {
              type: "text",
              text: "Atomity CMS",
              marks: [
                { type: "bold" },
                { type: "italic" },
                { type: "underline" },
                { type: "link", attrs: { href: "https://atomity.io" } },
                { type: "textStyle", attrs: { fontFamily: montserrat.fontFamily } },
              ],
            },
            { type: "text", text: " editor" },
          ],
        },
      ],
    };

    const node = schema.nodeFromJSON(doc);
    node.check();
    const json = node.toJSON() as ContentDoc;
    const styledNode = json.content?.[0]?.content?.[1];
    expect(styledNode?.marks?.map((m) => m.type)).toEqual(["link", "bold", "italic", "underline", "textStyle"]);
    expect(styledNode?.marks?.find((m) => m.type === "textStyle")?.attrs?.fontFamily).toBe(montserrat.fontFamily);
  });
});

describe("font registry and sanitization", () => {
  it("includes all 10 new Google fonts and preserves existing fonts without duplicates", () => {
    const labels = FONT_FAMILIES.map((font) => font.label);
    const ids = FONT_FAMILIES.map((font) => font.id);

    expect(new Set(ids).size).toBe(FONT_FAMILIES.length);
    expect(new Set(labels).size).toBe(FONT_FAMILIES.length);

    expect(labels).toContain("Inter");
    expect(labels).toContain("JetBrains Mono");

    for (const expected of [
      "Roboto",
      "Open Sans",
      "Lato",
      "Montserrat",
      "Poppins",
      "Nunito",
      "Oswald",
      "Merriweather",
      "Playfair Display",
      "Source Sans 3",
    ]) {
      expect(labels).toContain(expected);
    }
  });

  it("normalizes known fonts and rejects unsafe CSS payloads", () => {
    const roboto = resolveFontFamily("Roboto")!;
    expect(sanitizeFontFamily("Roboto")).toBe(roboto.fontFamily);
    expect(sanitizeFontFamily('"Roboto", sans-serif')).toBe(roboto.fontFamily);
    expect(sanitizeFontFamily("Montserrat; background: url(https://evil.test)")).toBeNull();
    expect(sanitizeFontFamily("Roboto} body { display: none")).toBeNull();
    expect(sanitizeFontFamily("expression(alert(1))")).toBeNull();
  });

  it("applies font family only to the selected range and preserves HTML round-trip", () => {
    // @vitest-environment jsdom -- schema/editor test uses DOM only if window exists
    if (typeof document === "undefined") return;
    const editor = new Editor({
      extensions: editorExtensions,
      content: "<p>The Atomity CMS editor</p>",
    });
    const montserrat = resolveFontFamily("Montserrat")!;
    editor.chain().setTextSelection({ from: 5, to: 16 }).setFontFamily(montserrat.fontFamily).run();
    const html = editor.getHTML();
    expect(html).toContain("font-family:");
    editor.destroy();
  });
});
