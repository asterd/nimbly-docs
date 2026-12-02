/**
 * Public type definitions for Nimbly Docs.
 *
 * These describe the manifest contract (v1) and the internal, normalized model
 * the viewer works with after validation.
 */
/** Semantic feature toggles. Defaults are true unless explicitly documented. */
export interface ManifestFeatures {
    search?: boolean;
    toc?: boolean;
    copyCode?: boolean;
    previousNext?: boolean;
    breadcrumbs?: boolean;
    editLink?: boolean;
    /** Offer the current Markdown source (or API description) as a download. Opt-in. */
    sourceDownload?: boolean;
    /** Open content images and diagrams in the in-page viewer. Default true. */
    lightbox?: boolean;
    sidebar?: {
        collapsible?: boolean;
        /** Section ids expanded on first load. */
        defaultExpanded?: string[];
    };
}
/** A string that may be localized as a `{ locale: value }` map. */
export type LocalizableString = string | Record<string, string>;
export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";
export type ManifestBadge = string | {
    label: LocalizableString;
    tone?: BadgeTone;
};
/** A static file. URLs follow the same safety policy as Markdown sources. */
export interface ManifestAttachment {
    id?: string;
    label: LocalizableString;
    url: string;
    description?: LocalizableString;
    group?: LocalizableString;
    mediaType?: string;
    bytes?: number;
    download?: boolean | string;
}
export interface ResolvedAttachment extends Omit<ManifestAttachment, "label" | "description" | "group"> {
    label: string;
    description?: string;
    group?: string;
}
/** Optional, declarative provenance inherited from a section. */
export interface ManifestRevision {
    branch?: string;
    branchTone?: BadgeTone;
    commit?: string;
    updatedAt?: string;
    source?: string;
    status?: ManifestBadge;
}
/** A single documentation page entry in the manifest. */
export interface ManifestPage {
    id: string;
    title: LocalizableString;
    /**
     * Source of the Markdown, resolved relative to the manifest URL. May be a
     * single path or a per-locale `{ locale: path }` map. Optional because a page
     * can rely on convention-based path resolution.
     */
    source?: LocalizableString;
    /**
     * Optional per-locale Markdown sources. When the active locale has an entry
     * here, it overrides `source`; otherwise the viewer falls back to `source`.
     */
    sources?: Record<string, string>;
    /** Optional short description used in search and metadata. */
    description?: string;
    /** Optional badge shown next to the page in the sidebar (e.g. "new", "beta"). */
    badge?: ManifestBadge;
    /** Catalog ids or inline file descriptors, appended to section attachments. */
    attachments?: (string | ManifestAttachment)[];
    revision?: ManifestRevision;
    /** Hide from the sidebar but keep routable. */
    hidden?: boolean;
    /**
     * An OpenAPI 3.x / Swagger 2.0 description (JSON or YAML, local or remote)
     * rendered as an integrated, read-only API reference instead of Markdown.
     */
    api?: LocalizableString;
    /** An external (or host-app) URL: the sidebar entry links out instead of routing. */
    link?: string;
}
/** A social or external link shown as an icon in the header. */
export interface ManifestLink {
    /** Determines the icon; unknown types fall back to a generic external icon. */
    type: "github" | "linkedin" | "external" | string;
    /** Absolute https URL. */
    url: string;
    /** Accessible label; defaults to a sensible name per type. */
    label?: string;
}
/**
 * A pinned API reference shown at the bottom of the sidebar. With `spec`, the
 * OpenAPI/Swagger description is rendered inside the docs; with only `url`, it
 * is an external link.
 */
export interface ManifestApiReference {
    url?: string;
    spec?: string;
    /** Route id of the integrated reference page. Default "api-reference". */
    id?: string;
    label?: LocalizableString;
}
/** A validated API reference: an external `url`, or the id of the integrated page. */
export interface ResolvedApiReference {
    url: string;
    label?: string;
    pageId?: string;
}
/** A "return to the host application" link rendered at the start of the header. */
export interface ManifestBackLink {
    /** Absolute or relative URL of the host application. */
    url: string;
    /** Localizable label; defaults to a translated "Back to app". */
    label?: LocalizableString;
}
/** A UI language the documentation is available in. */
export interface ManifestLanguage {
    /** BCP-47-ish code, e.g. "en", "it". */
    code: string;
    /** Human label shown in the language selector, e.g. "English". */
    label: string;
}
/** A navigable group of pages. Up to four nested subsection levels. */
export interface ManifestSection {
    id: string;
    title: LocalizableString;
    /** Optional icon key (a small built-in glyph set). */
    icon?: string;
    /** Optional badge shown next to the section title, at any nesting level. */
    badge?: ManifestBadge;
    pages?: ManifestPage[];
    /** Optional, independently collapsible nested sections. */
    sections?: ManifestSection[];
    attachments?: (string | ManifestAttachment)[];
    revision?: ManifestRevision;
    /** Collapse this section by default. */
    collapsed?: boolean;
}
/** A theme override that may only tweak a validated allow-list of CSS tokens. */
export interface ManifestThemeTokens {
    [token: string]: string;
}
/** A named custom theme defined in the manifest. */
export interface ManifestTheme {
    name: string;
    /** Base theme to extend: one of the built-ins. */
    base?: BuiltInTheme;
    /** Token overrides for light mode. */
    light?: ManifestThemeTokens;
    /** Token overrides for dark mode. */
    dark?: ManifestThemeTokens;
}
export type BuiltInTheme = "nimbly" | "nimbus" | "midnight" | "paper" | "sabbia" | "material" | "stellar" | "evergreen" | "cobalt";
/** Lifecycle status of a documentation version, used for the selector and banners. */
export type VersionStatus = "current" | "legacy" | "unreleased";
/** A documentation version declared by the root manifest. */
export interface ManifestVersion {
    /** Stable id used in routes (`#/@<id>/page`). */
    id: string;
    /** Label shown in the version selector, e.g. "v2.x". */
    label?: string;
    /**
     * Manifest of this version, relative to the root manifest. Omit it (or point
     * it at the root manifest) for the version the root manifest itself describes.
     */
    manifest?: string;
    status?: VersionStatus;
}
/** A validated version entry with an absolute manifest URL. */
export interface ResolvedVersion {
    id: string;
    label: string;
    manifestUrl: string;
    status: VersionStatus;
    /** True for the version described by the root manifest (routes carry no `@id` prefix). */
    isDefault: boolean;
}
/** The raw manifest as authored (before normalization). */
export interface Manifest {
    $schema?: string;
    version: string;
    title: string;
    description?: string;
    language?: string;
    /** Default theme: a built-in name, a custom theme name, or "auto". */
    theme?: string;
    /**
     * Show a header palette selector for live theme switching. `true` offers all
     * built-in themes; an array narrows the offered palette names.
     */
    chooseThemes?: boolean | string[];
    /** Logo URL (relative to manifest) or inline text handled by `title`. */
    logo?: string;
    /** id of the page shown when the route is empty. */
    home?: string;
    /** Default appearance when no attribute/stored preference exists. */
    appearance?: "light" | "dark" | "auto";
    /** A "back to application" link shown in the header when embedded in a host app. */
    backLink?: ManifestBackLink;
    /** Base URL used to build "edit this page" links, e.g. a repo tree URL. */
    editBase?: string;
    /** Footer HTML-free text rendered at the bottom of the content. */
    footer?: string;
    /** Social/external links rendered as header icons. */
    links?: ManifestLink[];
    /** Pinned API reference (Swagger/OpenAPI) link in the sidebar footer. */
    apiReference?: ManifestApiReference;
    /** Available UI/content languages. The first entry is the default. */
    languages?: ManifestLanguage[];
    /** Documentation versions. Only read from the root manifest. */
    versions?: ManifestVersion[];
    features?: ManifestFeatures;
    themes?: ManifestTheme[];
    /** Shared download catalog. Catalog entries require a unique id. */
    attachments?: ManifestAttachment[];
    sections: ManifestSection[];
}
/** A page flattened into a lookup table with its resolved absolute source URL. */
export interface ResolvedPage extends Omit<ManifestPage, "title" | "source" | "attachments" | "api"> {
    /** True when the page renders an API description rather than Markdown. */
    api?: boolean;
    /** Title resolved to the active locale. */
    title: string;
    /** Primary absolute URL (first candidate) for the active locale. */
    url: string;
    /**
     * Ordered candidate URLs to try for the active locale. The loader fetches the
     * first that responds successfully (convention-over-configuration fallback:
     * explicit path → pages/<file> → pages/<locale>/<file>).
     */
    candidates: string[];
    /** Section path (titles) for breadcrumbs. */
    sectionPath: string[];
    attachments: ResolvedAttachment[];
}
/** The normalized manifest the viewer operates on. */
export interface ResolvedManifest {
    raw: Manifest;
    manifestUrl: string;
    title: string;
    language: string;
    theme: string;
    homeId: string;
    features: Required<Omit<ManifestFeatures, "sidebar">> & {
        sidebar: {
            collapsible: boolean;
            defaultExpanded: string[];
        };
    };
    /** Ordered list of all pages, for previous/next navigation. */
    order: ResolvedPage[];
    /** id -> page lookup. */
    pages: Map<string, ResolvedPage>;
    sections: ManifestSection[];
    themes: Map<string, ManifestTheme>;
    logo?: string;
    editBase?: string;
    footer?: string;
    /** Validated header links. */
    links: ManifestLink[];
    /** Validated API reference link, if any. */
    apiReference?: ResolvedApiReference;
    /** Default appearance from the manifest, if declared. */
    appearance?: "light" | "dark" | "auto";
    /** When true (or a non-empty list), show a header palette selector. */
    chooseThemes: boolean;
    /** The palette names offered in the selector (built-ins, unless narrowed). */
    themeChoices: string[];
    /** Resolved back-to-app link (url + resolved label), if declared. */
    backLink?: {
        url: string;
        label: string;
    };
    /** Available languages; empty when the docs are single-language. */
    languages: ManifestLanguage[];
    /** Default language code (first declared, else manifest `language`). */
    defaultLanguage: string;
    /** Validated documentation versions; empty when the docs are unversioned. */
    versions: ResolvedVersion[];
}
/** Structured error emitted through the `docs-error` event. */
export interface DocsError {
    code: "manifest-fetch" | "manifest-invalid" | "page-not-found" | "page-fetch" | "page-too-large" | "api-invalid" | "network-timeout" | "offline" | "unknown";
    message: string;
    cause?: unknown;
}
/** A heading extracted from rendered Markdown, used for the TOC. */
export interface TocEntry {
    id: string;
    text: string;
    level: number;
}
/** The result of rendering a Markdown document. */
export interface RenderedDoc {
    html: string;
    toc: TocEntry[];
    /** Plain text extracted for the search index. */
    text: string;
}
/** A single entry in the search index. */
export interface SearchDoc {
    id: string;
    title: string;
    sectionPath: string[];
    headings: string[];
    body: string;
}
/** A search hit with a relevance score and a contextual snippet. */
export interface SearchHit {
    id: string;
    title: string;
    sectionPath: string[];
    snippet: string;
    score: number;
}
/** Options passed to the viewer, merged from attributes and defaults. */
export interface ViewerOptions {
    manifest: string;
    theme: string;
    locale: string;
    router: "hash";
    search: boolean;
    toc: "auto" | "on" | "off";
    sidebar: "auto" | "open" | "closed";
    debug: boolean;
    /** Network timeout in milliseconds. */
    timeout: number;
    /** Max Markdown size accepted, in bytes. */
    maxPageBytes: number;
    /** Enable optional, lazily-loaded Mermaid diagram rendering. */
    mermaid: boolean;
    /** Pinned Mermaid ESM URL used only when `mermaid` is enabled. */
    mermaidSrc: string;
}
/** A locally registered plugin. Plugins are never loaded from the manifest. */
export interface NimblyPlugin {
    name: string;
    /** Called once after the manifest is resolved. */
    setup?(ctx: PluginContext): void;
    /** Transform the parsed HTML string before sanitization. Must return HTML. */
    transformHtml?(html: string, page: ResolvedPage): string;
    /** Called after a page node is mounted in the DOM. */
    onPageRendered?(root: DocumentFragment | HTMLElement, page: ResolvedPage): void;
}
/** Context handed to plugins during setup. */
export interface PluginContext {
    manifest: ResolvedManifest;
    navigate(id: string): void;
    setTheme(name: string): void;
}
