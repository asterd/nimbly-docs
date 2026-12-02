import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { load } from "./helpers.mjs";

const { parseSpec, resolveEmbedUrl, frameUrl, standaloneUrl, parseMode, inlineDocument, inlinePreamble, messageDocument, downloadName, NAVIGATE } =
  await load("src/plugins/archify-embed.ts");

const here = { href: "https://docs.example.com/index.html", origin: "https://docs.example.com" };

test("only links titled 'archify' are embeds", () => {
  assert.equal(parseSpec(null), null);
  assert.equal(parseSpec("A normal title"), null);
  assert.equal(parseSpec("archifyx"), null);
  assert.deepEqual(parseSpec("archify"), { height: 560, ratio: null });
  assert.deepEqual(parseSpec("Archify height=700"), { height: 700, ratio: null });
});

test("height is clamped and junk options are ignored", () => {
  assert.equal(parseSpec("archify height=9999").height, 1600);
  assert.equal(parseSpec("archify height=100").height, 240);
  assert.equal(parseSpec("archify height=abc onload=alert(1)").height, 560);
});

test("embeds must be same-origin .html files inside the approved folder", () => {
  const ok = resolveEmbedUrl("https://docs.example.com/diagrams/a.html", "./diagrams/", here);
  assert.equal(ok?.pathname, "/diagrams/a.html");
  assert.ok(resolveEmbedUrl("/diagrams/sub/b.html#focus=api", "./diagrams", here));
  assert.equal(resolveEmbedUrl("https://evil.example.org/diagrams/a.html", "./diagrams/", here), null);
  assert.equal(resolveEmbedUrl("/other/a.html", "./diagrams/", here), null);
  assert.equal(resolveEmbedUrl("/diagrams/a.svg", "./diagrams/", here), null);
  assert.equal(resolveEmbedUrl("/diagrams/a.html.js", "./diagrams/", here), null);
  assert.equal(resolveEmbedUrl("/diagrams/../secret/a.html", "./diagrams/", here), null);
  assert.equal(resolveEmbedUrl("/diagrams-private/a.html", "./diagrams/", here), null);
  assert.equal(resolveEmbedUrl("javascript:alert(1)", "./diagrams/", here), null);
  assert.equal(resolveEmbedUrl("data:text/html,<script>1</script>", "./diagrams/", here), null);
  assert.equal(resolveEmbedUrl("https://user:pw@docs.example.com/diagrams/a.html", "./diagrams/", here), null);
});

test("frame URL is rebuilt from validated parts", () => {
  const url = resolveEmbedUrl("/diagrams/a.html?x=1&theme=evil#focus=api", "./diagrams/", here);
  assert.equal(frameUrl(url, "dark"), "https://docs.example.com/diagrams/a.html?embed=1&theme=dark#focus=api");
  assert.equal(standaloneUrl(url, "light"), "https://docs.example.com/diagrams/a.html?theme=light#focus=api");
});

test("ratio accepts W:H or WxH and ignores anything else", () => {
  assert.deepEqual(parseSpec("archify ratio=1080:640").ratio, [1080, 640]);
  assert.deepEqual(parseSpec("archify ratio=1440x900 height=700"), { height: 700, ratio: [1440, 900] });
  assert.equal(parseSpec("archify ratio=1:1").ratio, null);
  assert.equal(parseSpec("archify ratio=wide").ratio, null);
  assert.equal(parseSpec("archify ratio=99999:5").ratio, null);
});

// ── Inline mode (archify-mode="inline") ─────────────────────────────────────

test("inline mode is opt-in and anything else means frame", () => {
  assert.equal(parseMode("inline"), "inline");
  assert.equal(parseMode(" INLINE "), "inline");
  assert.equal(parseMode(null), "frame");
  assert.equal(parseMode("frame"), "frame");
  assert.equal(parseMode("srcdoc"), "frame");
});

test("inline document gets <base> and the preamble before any other script", () => {
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><script>window.first=1</script></head><body></body></html>';
  const out = inlineDocument(html, { scheme: "dark", embed: true, baseHref: "https://docs.example.com/diagrams/a.html" });
  const head = out.indexOf("<head>") + "<head>".length;
  assert.ok(out.startsWith('<base href="https://docs.example.com/diagrams/a.html"><script>', head));
  assert.ok(out.indexOf("data-embed") < out.indexOf("window.first"));
  assert.ok(out.endsWith("<body></body></html>"));
  // documents without <head> or <html> still get it first
  assert.ok(inlineDocument("<html><body>x</body></html>", { scheme: "light", embed: false, baseHref: "/d/a.html" }).startsWith('<html><head><base href="/d/a.html">'));
  assert.ok(inlineDocument("<p>x</p>", { scheme: "light", embed: false, baseHref: "/d/a.html" }).startsWith("<!doctype html><head><base"));
  // the base address cannot break out of its attribute
  assert.ok(inlineDocument("<head></head>", { scheme: "light", embed: false, baseHref: '/d/"><script>x</script>.html' }).includes('<base href="/d/&quot;>&lt;script>x&lt;/script>.html">'));
});

function runPreamble(scheme, embed) {
  const attrs = {};
  let click = null;
  const posted = [];
  const window = {
    matchMedia: (q) => ({ matches: q.includes("dark"), media: q }),
  };
  const sandbox = {
    window,
    document: {
      baseURI: "https://docs.example.com/diagrams/a.html",
      documentElement: { setAttribute: (k, v) => { attrs[k] = v; } },
      addEventListener: (type, fn) => { if (type === "click") click = fn; },
    },
    parent: { postMessage: (m, o) => posted.push([m, o]) },
    URL,
  };
  window.window = window;
  const script = inlinePreamble(scheme, embed).replace(/^<script>|<\/script>$/g, "");
  vm.runInNewContext(script, sandbox);
  return { window, attrs, posted, click: (link) => {
    let prevented = false;
    const el = { closest: () => link };
    click({ target: el, preventDefault: () => { prevented = true; }, stopImmediatePropagation() {} });
    return prevented;
  } };
}

const link = (href, extra = {}) => ({ getAttribute: (k) => (k === "href" ? href : extra[k] ?? null), hasAttribute: (k) => k in extra });

test("preamble answers prefers-color-scheme with the host scheme and sets the embed flag", () => {
  const light = runPreamble("light", true);
  assert.equal(light.window.matchMedia("(prefers-color-scheme: light)").matches, true);
  assert.equal(light.window.matchMedia("(prefers-color-scheme: dark)").matches, false);
  assert.equal(light.window.matchMedia("(min-width: 1px)").media, "(min-width: 1px)");
  assert.deepEqual(light.attrs, { "data-theme": "light", "data-embed": "true" });
  const dark = runPreamble("dark", false);
  assert.equal(dark.window.matchMedia("(prefers-color-scheme: dark)").matches, true);
  assert.deepEqual(dark.attrs, { "data-theme": "dark" });
});

test("preamble provides an in-memory storage with no stored theme", () => {
  const { window } = runPreamble("dark", true);
  assert.equal(window.localStorage.getItem("archify-theme"), null);
  window.localStorage.setItem("archify-theme", "light");
  assert.equal(window.localStorage.getItem("archify-theme"), "light");
  assert.equal(window.localStorage.length, 1);
});

test("preamble routes relative .html links to the host and leaves the rest alone", () => {
  const p = runPreamble("light", true);
  assert.equal(p.click(link("sub/b.html?from=a.html#focus=x")), true);
  assert.deepEqual(p.posted.map(([m, o]) => [m.type, m.href, o]), [[NAVIGATE, "https://docs.example.com/diagrams/sub/b.html?from=a.html#focus=x", "*"]]);
  for (const href of ["#focus=api", "https://github.com/x", "javascript:alert(1)", "notes.md", ""]) assert.equal(p.click(link(href)), false, href);
  assert.equal(p.click(link("b.html", { target: "_blank" })), false);
  assert.equal(p.click(link("b.html", { download: "" })), false);
  assert.equal(p.click(null), false);
  assert.equal(p.posted.length, 1);
});

test("message documents escape their text; download names are file-safe", () => {
  const doc = messageDocument("<img src=x onerror=alert(1)> & co", "dark");
  assert.ok(doc.includes("&lt;img src=x onerror=alert(1)&gt; &amp; co"));
  assert.ok(doc.includes('data-theme="dark"'));
  assert.equal(downloadName(new URL("https://d.example/diagrams/app%20map.html")), "app-map.html");
  assert.equal(downloadName(new URL("https://d.example/diagrams/")), "diagram.html");
});
