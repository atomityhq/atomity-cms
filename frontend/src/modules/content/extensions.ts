import { Mark, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extensions";
import { sanitizeFontFamily } from "./fonts";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    fontFamily: {
      /** Apply a font family to the active selection without altering other marks. */
      setFontFamily: (fontFamily: string) => ReturnType;
      /** Remove custom font family formatting from the active selection. */
      unsetFontFamily: () => ReturnType;
    };
  }
}

/**
 * Inline `textStyle` mark carrying `fontFamily`, matching Tiptap's standard JSON schema
 * so font-family formatting stays selection-scoped and coexists with bold/italic/underline/links.
 */
const TextStyle = Mark.create({
  name: "textStyle",

  addAttributes() {
    return {
      fontFamily: {
        default: null,
        parseHTML: (element) => sanitizeFontFamily(element.style.fontFamily),
        renderHTML: (attributes) => {
          const safe = sanitizeFontFamily(attributes.fontFamily);
          return safe ? { style: `font-family: ${safe}` } : {};
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (element) => {
          if (typeof element === "string") return false;
          const fontFamily = sanitizeFontFamily(element.style.fontFamily);
          return fontFamily ? { fontFamily } : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setFontFamily:
        (fontFamily: string) =>
        ({ chain }) => {
          const safe = sanitizeFontFamily(fontFamily);
          if (!safe) return false;
          return chain().setMark(this.name, { fontFamily: safe }).run();
        },
      unsetFontFamily:
        () =>
        ({ chain }) => {
          return chain().unsetMark(this.name).run();
        },
    };
  },
});

/**
 * Image node that also remembers which media-library item it came from
 * (`attrs.mediaId`), so the backend can tell which images an item uses — e.g. to
 * stop one being deleted from the library while it's still in use.
 */
const ContentImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      mediaId: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-media-id"),
        renderHTML: (attributes) => (attributes.mediaId ? { "data-media-id": attributes.mediaId } : {}),
      },
    };
  },
});

/** The content editor's extensions; shared with the tests so they check the same schema the editor uses. */
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
  }),
  TextStyle,
  ContentImage,
  Placeholder.configure({ placeholder: "Start writing…" }),
];
