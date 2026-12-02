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
/** Parse a link title. Returns null when the link is not an Archify embed. */
export declare function parseSpec(title: string | null | undefined): ArchifyEmbedSpec | null;
/**
 * Validate a link target. Returns the URL that may be framed, or null.
 * `base` is the host-approved folder (the `archify-base` attribute).
 */
export declare function resolveEmbedUrl(href: string, base: string, location: {
    href: string;
    origin: string;
}): URL | null;
/** Build the final frame URL: Archify's own embed mode plus the host's colour scheme. */
export declare function frameUrl(url: URL, scheme: "light" | "dark"): string;
/** Link to the same diagram as a full page (Archify's own toolbar included). */
export declare function standaloneUrl(url: URL, scheme: "light" | "dark"): string;
/** How diagrams reach the frame: by URL (default) or as fetched text through `srcdoc`. */
export type ArchifyMode = "frame" | "inline";
export declare function parseMode(value: string | null | undefined): ArchifyMode;
/** Message a diagram in inline mode posts to ask for another diagram. */
export declare const NAVIGATE = "nimbly-archify:navigate";
/**
 * Script that runs before Archify's own scripts in an inline document. It stands
 * in for `?theme=` (prefers-color-scheme answers with the host scheme and no
 * stored preference exists), for `?embed=1` (the attribute Archify sets itself)
 * and turns relative `.html` links into a request to the plugin.
 */
export declare function inlinePreamble(scheme: "light" | "dark", embed: boolean): string;
/**
 * The diagram document for `srcdoc`: preamble and `<base>` first in <head>, so
 * the preamble runs before any Archify script and relative links resolve
 * against the file's real address.
 */
export declare function inlineDocument(html: string, opts: {
    scheme: "light" | "dark";
    embed: boolean;
    baseHref: string;
}): string;
/** A plain message document shown while loading or when a file cannot be read. */
export declare function messageDocument(text: string, scheme: "light" | "dark"): string;
/** The file name a downloaded copy gets. */
export declare function downloadName(url: URL): string;
/** Upgrade every Archify link inside `root`. Safe to call repeatedly. */
export declare function enhance(root: ParentNode): number;
export declare const archifyEmbed: NimblyPlugin;
