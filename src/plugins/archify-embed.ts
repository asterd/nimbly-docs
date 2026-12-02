/**
 * Optional plugin: show Archify diagrams inside a page.
 *
 * Archify (https://github.com/tt-a1i/archify) turns a typed JSON description
 * into ONE standalone, interactive HTML file. That file contains a script, so
 * it can never be inlined into Markdown (the sanitizer removes scripts and
 * iframes by design). This plugin is the narrow, explicit exception:
 *
 *   [Architecture map](./diagrams/app.html "archify ratio=1080:640")
 *
 * A normal Markdown link whose title starts with `archify` becomes a framed,
 * sandboxed viewer. Without the plugin the same line is just a working link, so
 * the Markdown stays portable and degrades gracefully.
 *
 * Guard rails (all enforced here, none configurable):
 *  - the host must opt in with `archify-base="./diagrams/"` on <nimbly-docs>;
 *  - only same-origin `.html` files under that folder are ever framed;
 *  - the frame is `sandbox="allow-scripts allow-downloads allow-popups"`, with
 *    NO `allow-same-origin`: the diagram runs in an opaque origin and cannot
 *    read the host page, its storage or its cookies;
 *  - the frame URL is rebuilt from validated parts (embed + theme parameters).
 *
 * Inline mode (`archify-mode="inline"` on <nimbly-docs>) is for hosts that cannot
 * serve the diagram folder as navigable URLs (an app shell that feeds pages
 * through `fetch`, a single-file bundle, an extension...). The plugin validates
 * the link exactly as above, fetches the file and hands it to the SAME sandboxed
 * frame through `srcdoc`. A short preamble gives the document what the URL would
 * have given it: the colour scheme, the embed flag, an in-memory storage (the
 * opaque origin has none) and drill-down links routed back to the plugin, which
 * validates them again before loading the next diagram.
 *
 * This file is a separate build artifact. The core bundle does not import it.
 */
import type { NimblyPlugin } from "../types.js";

export interface ArchifyEmbedSpec {
  /** Fixed frame height in px (used when there is no ratio). */
  height: number;
  /** Width:height of the diagram canvas; the frame follows the column width. */
  ratio: [number, number] | null;
}

const MARKER = /^archify(?:\s+(.*))?$/i;
const DEFAULT_HEIGHT = 560;
const MIN_HEIGHT = 240;
const MAX_HEIGHT = 1600;
const SANDBOX = "allow-scripts allow-downloads allow-popups";

/** Parse a link title. Returns null when the link is not an Archify embed. */
export function parseSpec(title: string | null | undefined): ArchifyEmbedSpec | null {
  const m = MARKER.exec((title ?? "").trim());
  if (!m) return null;
  const spec: ArchifyEmbedSpec = { height: DEFAULT_HEIGHT, ratio: null };
  for (const part of (m[1] ?? "").split(/\s+/)) {
    const h = /^height=(\d{3,4})$/.exec(part);
    if (h) spec.height = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Number(h[1])));
    const r = /^ratio=(\d{2,4})[:x](\d{2,4})$/.exec(part);
    if (r) spec.ratio = [Number(r[1]), Number(r[2])];
  }
  return spec;
}

/**
 * Validate a link target. Returns the URL that may be framed, or null.
 * `base` is the host-approved folder (the `archify-base` attribute).
 */
export function resolveEmbedUrl(href: string, base: string, location: { href: string; origin: string }): URL | null {
  let url: URL;
  let folder: URL;
  try {
    url = new URL(href, location.href);
    folder = new URL(base, location.href);
  } catch {
    return null;
  }
  if (url.origin !== location.origin || folder.origin !== location.origin) return null;
  if (url.username || url.password) return null;
  if (!/\.html$/i.test(url.pathname)) return null;
  const prefix = folder.pathname.endsWith("/") ? folder.pathname : folder.pathname + "/";
  if (!url.pathname.startsWith(prefix)) return null;
  return url;
}

/** Build the final frame URL: Archify's own embed mode plus the host's colour scheme. */
export function frameUrl(url: URL, scheme: "light" | "dark"): string {
  const out = new URL(url.href);
  out.search = "";
  out.searchParams.set("embed", "1");
  out.searchParams.set("theme", scheme);
  return out.href;
}

/** Link to the same diagram as a full page (Archify's own toolbar included). */
export function standaloneUrl(url: URL, scheme: "light" | "dark"): string {
  const out = new URL(url.href);
  out.search = "";
  out.searchParams.set("theme", scheme);
  return out.href;
}

/** How diagrams reach the frame: by URL (default) or as fetched text through `srcdoc`. */
export type ArchifyMode = "frame" | "inline";

export function parseMode(value: string | null | undefined): ArchifyMode {
  return (value ?? "").trim().toLowerCase() === "inline" ? "inline" : "frame";
}

/** Message a diagram in inline mode posts to ask for another diagram. */
export const NAVIGATE = "nimbly-archify:navigate";

const escapeAttr = (v: string): string => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * Script that runs before Archify's own scripts in an inline document. It stands
 * in for `?theme=` (prefers-color-scheme answers with the host scheme and no
 * stored preference exists), for `?embed=1` (the attribute Archify sets itself)
 * and turns relative `.html` links into a request to the plugin.
 */
export function inlinePreamble(scheme: "light" | "dark", embed: boolean): string {
  const js = `(function(){try{var t=${JSON.stringify(scheme)};var mm=window.matchMedia?window.matchMedia.bind(window):null;` +
    `var fake=function(q,m){return{matches:m,media:q,onchange:null,addListener:function(){},removeListener:function(){},addEventListener:function(){},removeEventListener:function(){},dispatchEvent:function(){return false}}};` +
    `window.matchMedia=function(q){q=String(q);if(/prefers-color-scheme/.test(q))return fake(q,/light/.test(q)?t==="light":/dark/.test(q)?t==="dark":false);return mm?mm(q):fake(q,false)};` +
    `var s={};var mem={getItem:function(k){return Object.prototype.hasOwnProperty.call(s,k)?s[k]:null},setItem:function(k,v){s[String(k)]=String(v)},removeItem:function(k){delete s[k]},clear:function(){s={}},key:function(i){return Object.keys(s)[i]||null},get length(){return Object.keys(s).length}};` +
    `try{Object.defineProperty(window,"localStorage",{configurable:true,value:mem})}catch(e){}` +
    `var d=document.documentElement;d.setAttribute("data-theme",t);${embed ? 'd.setAttribute("data-embed","true");' : ""}` +
    `document.addEventListener("click",function(e){var n=e.target;var a=n&&n.closest?n.closest("a[href]"):null;if(!a)return;` +
    `var h=a.getAttribute("href")||"";if(!h||h.charAt(0)==="#"||a.getAttribute("target")==="_blank"||a.hasAttribute("download")||/^[a-z][a-z0-9+.-]*:/i.test(h)||!/\\.html(?:[?#]|$)/i.test(h))return;` +
    `e.preventDefault();e.stopImmediatePropagation();try{parent.postMessage({type:${JSON.stringify(NAVIGATE)},href:new URL(h,document.baseURI).href},"*")}catch(x){}},true)` +
    `}catch(e){}})();`;
  return `<script>${js}</script>`;
}

/**
 * The diagram document for `srcdoc`: preamble and `<base>` first in <head>, so
 * the preamble runs before any Archify script and relative links resolve
 * against the file's real address.
 */
export function inlineDocument(html: string, opts: { scheme: "light" | "dark"; embed: boolean; baseHref: string }): string {
  const inject = `<base href="${escapeAttr(opts.baseHref)}">` + inlinePreamble(opts.scheme, opts.embed);
  const head = /<head(?:\s[^>]*)?>/i.exec(html);
  if (head) return html.slice(0, head.index + head[0].length) + inject + html.slice(head.index + head[0].length);
  const root = /<html(?:\s[^>]*)?>/i.exec(html);
  if (root) return html.slice(0, root.index + root[0].length) + "<head>" + inject + "</head>" + html.slice(root.index + root[0].length);
  return "<!doctype html><head>" + inject + "</head>" + html;
}

/** A plain message document shown while loading or when a file cannot be read. */
export function messageDocument(text: string, scheme: "light" | "dark"): string {
  const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<!doctype html><html data-theme="${scheme}"><head><meta charset="utf-8"><meta name="color-scheme" content="${scheme}"></head>` +
    `<body style="margin:0;display:grid;place-items:center;min-height:100vh;font:14px system-ui,sans-serif;opacity:.7">${safe}</body></html>`;
}

/** The file name a downloaded copy gets. */
export function downloadName(url: URL): string {
  const last = decodeURIComponent(url.pathname.split("/").pop() || "diagram.html");
  return last.replace(/[^\w.-]+/g, "-") || "diagram.html";
}

const cache = new Map<string, Promise<string>>();
const CACHE_SIZE = 8;

function fetchDiagram(url: URL): Promise<string> {
  const key = url.origin + url.pathname;
  let hit = cache.get(key);
  if (!hit) {
    hit = fetch(key, { credentials: "same-origin" }).then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    });
    hit.catch(() => cache.delete(key));
    cache.set(key, hit);
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  }
  return hit;
}

const STRINGS = {
  en: { expand: "Expand", collapse: "Close", open: "Open full page", frame: "Interactive diagram", start: "Back to start", download: "Download", loading: "Loading diagram…", failed: "The diagram could not be loaded" },
  it: { expand: "Espandi", collapse: "Chiudi", open: "Apri a pagina intera", frame: "Diagramma interattivo", start: "Torna all'inizio", download: "Scarica", loading: "Caricamento del diagramma…", failed: "Impossibile caricare il diagramma" },
};

function strings(host: Element | null): typeof STRINGS.en {
  const lang = (host?.getAttribute("locale") || document.documentElement.lang || navigator.language || "en").toLowerCase();
  return lang.startsWith("it") ? STRINGS.it : STRINGS.en;
}

function currentHost(): HTMLElement | null {
  return document.querySelector<HTMLElement>("nimbly-docs");
}

function currentScheme(host: Element | null): "light" | "dark" {
  const attr = host?.getAttribute("data-scheme");
  if (attr === "dark" || attr === "light") return attr;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** CSS is applied through the CSSOM so a strict `style-src 'self'` policy keeps working. */
function style(el: HTMLElement, props: Record<string, string>): void {
  for (const [k, v] of Object.entries(props)) el.style.setProperty(k, v);
}

interface Live { frame: HTMLIFrameElement; expanded: boolean; inline: boolean; render(): void; navigate(url: URL): void }
const live = new Set<Live>();
let watching: Element | null = null;
let listening = false;

/** Re-render framed diagrams when the reader switches between light and dark. */
function watchScheme(host: HTMLElement): void {
  if (watching === host) return;
  watching = host;
  new MutationObserver(() => {
    for (const item of Array.from(live)) {
      if (!item.frame.isConnected) { live.delete(item); continue; }
      item.render();
    }
  }).observe(host, { attributes: true, attributeFilter: ["data-scheme"] });
}

/**
 * Inline diagrams ask for another diagram with a message. The sender must be one
 * of our frames, and the address is validated against `archify-base` again.
 */
function listenForNavigation(): void {
  if (listening) return;
  listening = true;
  window.addEventListener("message", (e: MessageEvent) => {
    const data = e.data as { type?: unknown; href?: unknown } | null;
    if (!data || data.type !== NAVIGATE || typeof data.href !== "string") return;
    const item = Array.from(live).find((i) => i.inline && i.frame.contentWindow === e.source);
    const base = currentHost()?.getAttribute("archify-base");
    if (!item || !base) return;
    const next = resolveEmbedUrl(data.href, base, { href: document.baseURI, origin: location.origin });
    if (next) item.navigate(next);
  });
}

/** Normal (in-column) and expanded (whole viewport) geometry of one embed. */
function layout(figure: HTMLElement, frame: HTMLElement, spec: ArchifyEmbedSpec, expanded: boolean): void {
  if (expanded) {
    style(figure, {
      position: "fixed", inset: "0", "z-index": "1000", margin: "0", "border-radius": "0", border: "0",
      width: "auto", height: "auto", "max-width": "none",
    });
    style(frame, { flex: "1 1 auto", height: "auto", "min-height": "0", "aspect-ratio": "auto", "max-height": "none" });
    return;
  }
  style(figure, {
    position: "relative", inset: "auto", "z-index": "auto", margin: "1.5rem 0", "border-radius": "var(--dv-radius)",
    border: "1px solid var(--dv-color-border)", width: "auto", height: "auto", "max-width": "none",
  });
  style(frame, spec.ratio
    ? { flex: "none", width: "100%", height: "auto", "aspect-ratio": `${spec.ratio[0]} / ${spec.ratio[1]}`, "min-height": `${MIN_HEIGHT}px`, "max-height": "90vh" }
    : { flex: "none", width: "100%", height: `${spec.height}px`, "aspect-ratio": "auto", "min-height": "0", "max-height": "none" });
}

function build(anchor: HTMLAnchorElement, first: URL, spec: ArchifyEmbedSpec, host: HTMLElement, mode: ArchifyMode): HTMLElement {
  const t = strings(host);
  const label = anchor.textContent?.trim() || t.frame;
  const inline = mode === "inline";
  let url = first;

  const figure = document.createElement("figure");
  figure.className = "nd-archify";
  figure.setAttribute("role", "group");
  figure.setAttribute("aria-label", label);
  style(figure, {
    display: "flex", "flex-direction": "column", overflow: "hidden",
    background: "var(--dv-color-surface)", "box-sizing": "border-box",
  });

  const bar = document.createElement("figcaption");
  style(bar, {
    display: "flex", "align-items": "center", gap: ".5rem", padding: ".4rem .75rem", flex: "none",
    "border-bottom": "1px solid var(--dv-color-border)", "font-size": ".8rem", color: "var(--dv-color-muted)",
  });
  const name = document.createElement("span");
  name.textContent = label;
  style(name, { flex: "1", "font-weight": "600", color: "var(--dv-color-text)", "min-width": "0", overflow: "hidden", "text-overflow": "ellipsis", "white-space": "nowrap" });

  const expand = document.createElement("button");
  expand.type = "button";
  expand.textContent = t.expand;
  expand.setAttribute("aria-expanded", "false");

  // A link inside a diagram navigates the frame (opaque origin: its address is not readable).
  // Every `load` we did not cause is such a navigation; offer a way back to the first diagram.
  const start = document.createElement("button");
  start.type = "button";
  start.textContent = t.start;
  start.hidden = true;

  // By URL the diagram can open as a page of its own. Inline there is no such
  // address, so the reader gets the file instead.
  const open = document.createElement(inline ? "button" : "a");
  if (open instanceof HTMLAnchorElement) {
    open.href = standaloneUrl(url, currentScheme(host));
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    open.textContent = t.open;
  } else {
    (open as HTMLButtonElement).type = "button";
    open.textContent = t.download;
    open.addEventListener("click", () => {
      void fetchDiagram(url).then((html) => {
        const href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
        const a = document.createElement("a");
        a.href = href;
        a.download = downloadName(url);
        a.rel = "noopener";
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
      }).catch(() => undefined);
    });
  }

  for (const el of [start, expand, open]) {
    style(el, {
      font: "inherit", color: "var(--dv-color-brand-strong)", background: "transparent", border: "0",
      padding: ".15rem .35rem", cursor: "pointer", "text-decoration": "underline", "white-space": "nowrap",
    });
  }
  bar.append(name, start, expand, open);

  const frame = document.createElement("iframe");
  frame.title = label;
  if (!inline) frame.loading = "lazy";
  frame.referrerPolicy = "no-referrer";
  frame.setAttribute("sandbox", SANDBOX);
  frame.setAttribute("allow", "fullscreen");
  frame.setAttribute("allowfullscreen", "");
  style(frame, { display: "block", border: "0", background: "var(--dv-color-bg)" });

  // Loads caused by this code. A new assignment cancels the previous one, so one pending load at most.
  let own = 0;
  frame.addEventListener("load", () => { if (own > 0) own--; else start.hidden = false; });
  const show = (assign: () => void): void => { own = 1; assign(); };

  let shown = "";
  let ticket = 0;
  const item: Live = {
    frame, expanded: false, inline,
    render() {
      const scheme = currentScheme(host);
      start.hidden = url.href === first.href;
      if (open instanceof HTMLAnchorElement) open.href = standaloneUrl(url, scheme);
      if (!inline) {
        const next = item.expanded ? standaloneUrl(url, scheme) : frameUrl(url, scheme);
        if (next !== shown) { shown = next; show(() => { frame.src = next; }); }
        return;
      }
      const key = `${url.href}|${scheme}|${item.expanded}`;
      if (key === shown) return;
      shown = key;
      const mine = ++ticket;
      const target = url;
      if (!frame.srcdoc) show(() => { frame.srcdoc = messageDocument(t.loading, scheme); });
      fetchDiagram(target).then(
        (html) => {
          if (mine !== ticket) return;
          show(() => { frame.srcdoc = inlineDocument(html, { scheme, embed: !item.expanded, baseHref: target.href }); });
        },
        () => {
          if (mine !== ticket) return;
          shown = "";
          show(() => { frame.srcdoc = messageDocument(t.failed, scheme); });
        },
      );
    },
    navigate(next) {
      url = next;
      item.render();
    },
  };

  layout(figure, frame, spec, false);

  // Expanded view: the figure covers the viewport and loads Archify's FULL viewer
  // (toolbar, route probe, lens, search, export). Closing restores the clean
  // in-column view. Esc or the button closes it.
  let overflowBefore = "";
  const onKey = (e: KeyboardEvent): void => { if (e.key === "Escape") setExpanded(false); };
  function setExpanded(on: boolean): void {
    if (expand.getAttribute("aria-expanded") === String(on)) return;
    expand.setAttribute("aria-expanded", String(on));
    expand.textContent = on ? t.collapse : t.expand;
    layout(figure, frame, spec, on);
    item.expanded = on;
    item.render();
    const root = document.documentElement;
    if (on) {
      overflowBefore = root.style.overflow;
      root.style.setProperty("overflow", "hidden");
      document.addEventListener("keydown", onKey);
    } else {
      if (overflowBefore) root.style.setProperty("overflow", overflowBefore); else root.style.removeProperty("overflow");
      document.removeEventListener("keydown", onKey);
    }
    expand.focus();
  }
  expand.addEventListener("click", () => setExpanded(expand.getAttribute("aria-expanded") !== "true"));
  start.addEventListener("click", () => { url = first; shown = ""; item.render(); });

  figure.append(bar, frame);
  live.add(item);
  if (inline) listenForNavigation();
  // Inline documents are fetched when the figure comes near the viewport (what `loading=lazy` does by URL).
  if (inline && typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); item.render(); }
    }, { rootMargin: "400px" });
    io.observe(figure);
  } else {
    item.render();
  }
  return figure;
}

/** Upgrade every Archify link inside `root`. Safe to call repeatedly. */
export function enhance(root: ParentNode): number {
  const host = currentHost();
  const base = host?.getAttribute("archify-base");
  if (!host || !base) return 0; // not opted in: links stay plain links
  const mode = parseMode(host.getAttribute("archify-mode"));
  let count = 0;
  for (const anchor of Array.from(root.querySelectorAll<HTMLAnchorElement>("a[title]"))) {
    const spec = parseSpec(anchor.getAttribute("title"));
    if (!spec) continue;
    const url = resolveEmbedUrl(anchor.getAttribute("href") ?? "", base, { href: document.baseURI, origin: location.origin });
    if (!url) continue;
    const figure = build(anchor, url, spec, host, mode);
    const parent = anchor.parentElement;
    if (parent?.tagName === "P" && parent.childNodes.length === 1) parent.replaceWith(figure);
    else anchor.replaceWith(figure);
    count++;
  }
  if (count > 0) watchScheme(host);
  return count;
}

export const archifyEmbed: NimblyPlugin = {
  name: "archify-embed",
  onPageRendered(root) {
    enhance(root);
  },
};

// Self-register when loaded next to the viewer. If this module arrives after the
// first page was drawn, upgrade what is already on screen.
if (typeof customElements !== "undefined") {
  void customElements.whenDefined("nimbly-docs").then((El) => {
    (El as unknown as { use(p: NimblyPlugin): void }).use(archifyEmbed);
    const host = currentHost();
    if (host?.shadowRoot) enhance(host.shadowRoot);
  });
}
