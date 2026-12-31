// Renders the small subset of Tiptap/ProseMirror JSON that the CMS editor produces to HTML.
// Every piece of text is escaped and only a few link schemes are kept, so content can never inject markup.

export function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Shared core for link and image URL policy (#101).
 *
 * Links and images have different backend contracts
 * (ContentAnalyzer.SAFE_LINK vs SAFE_IMAGE_SRC), so the check is split by
 * caller instead of widening one shared regex: fragments and mailto: are
 * link-only, and images are limited to http(s):// and site-relative paths.
 *
 * Both wrappers return the trimmed value verbatim if allowed, "#" if not.
 * No URL normalisation, so fragments, casing and cmsUrl prefixing behave
 * exactly as before. Backslashes and C0/DEL control characters are
 * rejected anywhere: browsers strip tab/CR/LF before parsing and treat
 * "\" as "/" in special schemes, so forms like "/\evil.example" or
 * "/<TAB>/evil.example" would otherwise resolve protocol-relative.
 */
function safeUrlCore(url, { allowFragment, allowMailto }) {
  const value = String(url ?? "").trim();
  if (!value) return "#";
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return "#";
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  if (allowMailto && /^mailto:/i.test(value)) return value;
  if (allowFragment && value.startsWith("#")) return value;
  return "#";
}

/** Link hrefs: http(s)://, mailto:, site-relative paths and #fragments survive. */
export function safeLinkUrl(url) {
  return safeUrlCore(url, { allowFragment: true, allowMailto: true });
}

/** Image srcs: only http(s):// and site-relative paths survive. */
export function safeImageUrl(url) {
  return safeUrlCore(url, { allowFragment: false, allowMailto: false });
}

/**
 * @param {object} node a Tiptap node
 * @param {{cmsUrl?: string}} options cmsUrl is prefixed to site-relative image URLs such as /api/v1/media/<id>/file
 */
export function renderNode(node, options = {}) {
  if (!node || typeof node !== "object") return "";
  const children = () => (node.content ?? []).map((child) => renderNode(child, options)).join("");
  switch (node.type) {
    case "doc":
      return children();
    case "paragraph":
      return `<p>${children()}</p>`;
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 2));
      return `<h${level}>${children()}</h${level}>`;
    }
    case "bulletList":
      return `<ul>${children()}</ul>`;
    case "orderedList": {
      // attrs.start is not validated by the backend, so only a real integer reaches the HTML.
      const start = node.attrs?.start;
      const attr = Number.isSafeInteger(start) && start !== 1 ? ` start="${start}"` : "";
      return `<ol${attr}>${children()}</ol>`;
    }
    case "listItem":
      return `<li>${children()}</li>`;
    case "blockquote":
      return `<blockquote>${children()}</blockquote>`;
    case "codeBlock":
      return `<pre><code>${children()}</code></pre>`;
    case "horizontalRule":
      return "<hr>";
    case "hardBreak":
      return "<br>";
    case "image": {
      const src = safeImageUrl(node.attrs?.src);
      const absolute = src.startsWith("/") && options.cmsUrl ? options.cmsUrl.replace(/\/$/, "") + src : src;
      return `<img src="${esc(absolute)}" alt="${esc(node.attrs?.alt ?? "")}" style="max-width:100%">`;
    }
    case "text":
      return renderMarks(esc(node.text), node.marks ?? []);
    default:
      // A node type this example doesn't know: keep its text, drop the wrapper.
      return children();
  }
}

function renderMarks(html, marks) {
  return marks.reduce((inner, mark) => {
    switch (mark.type) {
      case "bold":
        return `<strong>${inner}</strong>`;
      case "italic":
        return `<em>${inner}</em>`;
      case "strike":
        return `<s>${inner}</s>`;
      case "code":
        return `<code>${inner}</code>`;
      case "link":
        return `<a href="${esc(safeLinkUrl(mark.attrs?.href))}" rel="noopener noreferrer">${inner}</a>`;
      case "underline":
        return `<u>${inner}</u>`;
      default:
        return inner;
    }
  }, html);
}
