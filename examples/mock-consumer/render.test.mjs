import assert from "node:assert/strict";
import { test } from "node:test";
import { esc, renderNode, safeImageUrl, safeLinkUrl } from "./render.mjs";

const doc = (...content) => ({ type: "doc", content });
const p = (...content) => ({ type: "paragraph", content });
const text = (value, marks) => ({ type: "text", text: value, ...(marks ? { marks } : {}) });

test("renders paragraphs, headings and lists", () => {
  const html = renderNode(doc(
    { type: "heading", attrs: { level: 2 }, content: [text("Title")] },
    p(text("Hello "), text("world", [{ type: "bold" }])),
    { type: "bulletList", content: [{ type: "listItem", content: [p(text("one"))] }] },
  ));
  assert.equal(html, "<h2>Title</h2><p>Hello <strong>world</strong></p><ul><li><p>one</p></li></ul>");
});

test("renders marks, code blocks and links", () => {
  assert.equal(renderNode(p(text("a", [{ type: "italic" }, { type: "bold" }]))), "<p><strong><em>a</em></strong></p>");
  assert.equal(renderNode({ type: "codeBlock", content: [text("x < y")] }), "<pre><code>x &lt; y</code></pre>");
  assert.equal(
    renderNode(p(text("site", [{ type: "link", attrs: { href: "https://atomity.de" } }]))),
    '<p><a href="https://atomity.de" rel="noopener noreferrer">site</a></p>',
  );
});

test("escapes text so content cannot inject markup", () => {
  const html = renderNode(p(text('<script>alert("x")</script>')));
  assert.equal(html, "<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</p>");
  assert.equal(esc(`a&b'c`), "a&amp;b&#39;c");
});

test("dangerous link schemes are neutralised", () => {
  assert.equal(safeLinkUrl("javascript:alert(1)"), "#");
  assert.equal(safeLinkUrl("data:text/html,x"), "#");
  assert.equal(safeLinkUrl("//evil.example"), "#");
  assert.equal(safeLinkUrl("/docs/x"), "/docs/x");
  assert.equal(safeLinkUrl("mailto:jobs@example.org"), "mailto:jobs@example.org");
  assert.match(renderNode(p(text("x", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]))), /href="#"/);
});

test("images use the CMS address for site-relative URLs", () => {
  const image = { type: "image", attrs: { src: "/api/v1/media/abc/file", alt: 'a "pic"' } };
  assert.equal(
    renderNode(image, { cmsUrl: "http://localhost:8080/" }),
    '<img src="http://localhost:8080/api/v1/media/abc/file" alt="a &quot;pic&quot;" style="max-width:100%">',
  );
});

test("unknown nodes keep their text and bad input renders nothing", () => {
  assert.equal(renderNode({ type: "futureWidget", content: [p(text("kept"))] }), "<p>kept</p>");
  assert.equal(renderNode(null), "");
  assert.equal(renderNode("nope"), "");
});

test("renders standalone underline mark", () => {
  assert.equal(renderNode(p(text("note", [{ type: "underline" }]))), "<p><u>note</u></p>");
});

test("composes underline with bold, italic, strike and code in exact mark order", () => {
  assert.equal(
    renderNode(p(text("a", [{ type: "underline" }, { type: "bold" }]))),
    "<p><strong><u>a</u></strong></p>",
  );
  assert.equal(
    renderNode(p(text("a", [{ type: "bold" }, { type: "underline" }]))),
    "<p><u><strong>a</strong></u></p>",
  );
  assert.equal(
    renderNode(p(text("a", [{ type: "underline" }, { type: "italic" }]))),
    "<p><em><u>a</u></em></p>",
  );
  assert.equal(
    renderNode(p(text("a", [{ type: "italic" }, { type: "underline" }]))),
    "<p><u><em>a</em></u></p>",
  );
  assert.equal(
    renderNode(p(text("a", [{ type: "underline" }, { type: "strike" }]))),
    "<p><s><u>a</u></s></p>",
  );
  assert.equal(
    renderNode(p(text("a", [{ type: "code" }, { type: "underline" }]))),
    "<p><u><code>a</code></u></p>",
  );
});

test("composes underline with valid and unsafe links", () => {
  assert.equal(
    renderNode(p(text("site", [{ type: "underline" }, { type: "link", attrs: { href: "https://atomity.de" } }]))),
    '<p><a href="https://atomity.de" rel="noopener noreferrer"><u>site</u></a></p>',
  );
  assert.equal(
    renderNode(p(text("site", [{ type: "link", attrs: { href: "https://atomity.de" } }, { type: "underline" }]))),
    '<p><u><a href="https://atomity.de" rel="noopener noreferrer">site</a></u></p>',
  );
  assert.equal(
    renderNode(p(text("x", [{ type: "underline" }, { type: "link", attrs: { href: "javascript:alert(1)" } }]))),
    '<p><a href="#" rel="noopener noreferrer"><u>x</u></a></p>',
  );
});

test("preserves HTML escaping inside underline marks", () => {
  assert.equal(
    renderNode(p(text('<script>&"a\'</script>', [{ type: "underline" }]))),
    "<p><u>&lt;script&gt;&amp;&quot;a&#39;&lt;/script&gt;</u></p>",
  );
});

test("ignores unknown marks when combined with underline", () => {
  assert.equal(
    renderNode(p(text("kept", [{ type: "underline" }, { type: "futureMark" }]))),
    "<p><u>kept</u></p>",
  );
  assert.equal(
    renderNode(p(text("kept", [{ type: "futureMark" }, { type: "underline" }]))),
    "<p><u>kept</u></p>",
  );
});

test("keeps a custom ordered list start number", () => {
  for (const start of [3, 0, -2]) {
    assert.equal(renderNode({ type: "orderedList", attrs: { start } }), `<ol start="${start}"></ol>`);
  }
});

test("renders a plain ordered list for default or invalid start values", () => {
  assert.equal(renderNode({ type: "orderedList" }), "<ol></ol>");
  for (const start of [1, null, 2.5, "3", '3" onclick="alert(1)', 1e21]) {
    assert.equal(renderNode({ type: "orderedList", attrs: { start } }), "<ol></ol>");
  }
});

test("renders list items inside a numbered list with a start", () => {
  const list = {
    type: "orderedList",
    attrs: { start: 3 },
    content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Save" }] }] }],
  };
  assert.equal(renderNode(list), '<ol start="3"><li><p>Save</p></li></ol>');
});

test("fragment links survive rendering (#101)", () => {
  assert.equal(safeLinkUrl("#getting-started"), "#getting-started");
  assert.equal(safeLinkUrl("#a b"), "#a b");
  assert.equal(safeLinkUrl("#/route"), "#/route");
  assert.equal(safeLinkUrl("#"), "#");
  assert.equal(
    renderNode(p(text("jump", [{ type: "link", attrs: { href: "#getting-started" } }]))),
    '<p><a href="#getting-started" rel="noopener noreferrer">jump</a></p>',
  );
  assert.match(renderNode(p(text("x", [{ type: "link", attrs: { href: '#a"b' } }]))), /href="#a&quot;b"/);
});

test("slashless and separator-variant schemes are rejected for links and images", () => {
  for (const bad of ["http:foo", "https:foo", "HTTP:foo", "https:/evil.example", "https:\\\\evil.example", "http:\\\\evil.example"]) {
    assert.equal(safeLinkUrl(bad), "#", bad);
    assert.equal(safeImageUrl(bad), "#", bad);
  }
});

test("images reject fragments and mailto, links keep mailto", () => {
  assert.equal(safeImageUrl("#x"), "#");
  assert.equal(safeImageUrl("mailto:jobs@example.org"), "#");
  assert.equal(safeImageUrl("MAILTO:jobs@example.org"), "#");
  assert.equal(safeLinkUrl("mailto:jobs@example.org"), "mailto:jobs@example.org");
  assert.equal(safeLinkUrl("MAILTO:jobs@example.org"), "MAILTO:jobs@example.org");
  assert.match(renderNode({ type: "image", attrs: { src: "mailto:x@y.z", alt: "" } }), /src="#"/);
});

test("protocol-relative forms with backslashes or controls are rejected", () => {
  for (const bad of ["/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/\r\\evil.example", "\\\\evil.example", "\\/evil.example", "//evil.example"]) {
    assert.equal(safeLinkUrl(bad), "#", JSON.stringify(bad));
    assert.equal(safeImageUrl(bad), "#", JSON.stringify(bad));
  }
  assert.equal(safeLinkUrl("https://example.org/a\tb"), "#");
  assert.equal(safeLinkUrl("https://example.org/a\u0001b"), "#");
  assert.equal(safeLinkUrl("java\tscript:alert(1)"), "#");
});

test("dangerous and non-allowlisted schemes stay rejected per caller", () => {
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "data:image/png;base64,x", "vbscript:x", "tel:+123", "blob:x", "file:///etc/passwd", "docs/x", "?q=1", "", null, undefined]) {
    assert.equal(safeLinkUrl(bad), "#", String(bad));
    assert.equal(safeImageUrl(bad), "#", String(bad));
  }
});

test("allowed forms are preserved verbatim", () => {
  for (const good of ["/docs/x", "/", "/path#frag", "/path?x=1#frag", "/%2f%2fevil.example", "HTTPS://example.org", "https://", "  https://example.org  "]) {
    assert.equal(safeLinkUrl(good), good.trim(), good);
    assert.equal(safeImageUrl(good), good.trim(), good);
  }
  assert.equal(safeLinkUrl("mailto:"), "mailto:");
  assert.equal(safeImageUrl("/api/v1/media/abc/file"), "/api/v1/media/abc/file");
});

test("explicit C0 and DEL controls are rejected for links and images", () => {
  for (const bad of ["https://example.org/a\u0001b", "https://example.org/a\u007fb", "/docs/\u0001x", "/docs/\u007fx", "#a\u0001b", "mailto:a\u007fb@example.org"]) {
    assert.equal(safeLinkUrl(bad), "#", JSON.stringify(bad));
    assert.equal(safeImageUrl(bad), "#", JSON.stringify(bad));
  }
});

test("rejected URLs render as href/src # in HTML, never the raw value", () => {
  for (const bad of ["http:foo", "/\\evil.example", "javascript:alert(1)", "https://example.org/a\u0001b", "https://example.org/a\u007fb"]) {
    const linkHtml = renderNode(p(text("x", [{ type: "link", attrs: { href: bad } }])));
    assert.equal(linkHtml, '<p><a href="#" rel="noopener noreferrer">x</a></p>', JSON.stringify(bad));
    const imgHtml = renderNode({ type: "image", attrs: { src: bad, alt: "pic" } });
    assert.equal(imgHtml, '<img src="#" alt="pic" style="max-width:100%">', JSON.stringify(bad));
  }
  // Image-only rejections also render as src="#", while the same value is a valid link.
  assert.equal(
    renderNode({ type: "image", attrs: { src: "#frag", alt: "" } }),
    '<img src="#" alt="" style="max-width:100%">',
  );
  assert.equal(
    renderNode(p(text("jump", [{ type: "link", attrs: { href: "#frag" } }]))),
    '<p><a href="#frag" rel="noopener noreferrer">jump</a></p>',
  );
});

test("rejected image URLs are not prefixed with cmsUrl", () => {
  // Regression: safeImageUrl() collapses rejected srcs to "#", and renderNode
  // must not treat that fallback (or the original value) as site-relative and
  // prepend cmsUrl — e.g. src="http://localhost:8080#" or
  // src="http://localhost:8080/\evil.example" would resurrect a rejected URL.
  const cmsUrl = "http://localhost:8080/";
  for (const bad of [
    "http:foo",
    "//evil.example/x.png",
    "/\\evil.example/x.png",
    "/\t/evil.example/x.png",
    "javascript:alert(1)",
    "data:image/png;base64,x",
    "mailto:x@y.z",
    "#frag",
    "https://example.org/a\u0001b.png",
    "https://example.org/a\u007fb.png",
    "",
    null,
    undefined,
  ]) {
    const html = renderNode({ type: "image", attrs: { src: bad, alt: "pic" } }, { cmsUrl });
    assert.equal(html, '<img src="#" alt="pic" style="max-width:100%">', JSON.stringify(bad));
    assert.ok(!html.includes("localhost:8080"), JSON.stringify(bad));
  }
  // Contrast: a valid site-relative image still gets the cmsUrl prefix, and a
  // valid absolute image is left alone (no double prefix).
  assert.equal(
    renderNode({ type: "image", attrs: { src: "/api/v1/media/abc/file", alt: "" } }, { cmsUrl }),
    '<img src="http://localhost:8080/api/v1/media/abc/file" alt="" style="max-width:100%">',
  );
  assert.equal(
    renderNode({ type: "image", attrs: { src: "https://cdn.example.org/x.png", alt: "" } }, { cmsUrl }),
    '<img src="https://cdn.example.org/x.png" alt="" style="max-width:100%">',
  );
});
