#!/usr/bin/env node
/**
 * Zero-dependency static site generator for The Yang Lab (University of Washington MSE) - v3.2
 * Editorial Monograph Architecture ("Seattle Monograph - Quiet Prestige").
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");
const SRC_DIR = path.join(__dirname, "src");
const ASSETS_DIR = path.join(__dirname, "assets");
const DIST_DIR = path.join(__dirname, "dist");
const TMP_DIST = path.join(__dirname, ".dist_staging");

const rawBase = (process.env.BASE_PATH || "").trim();
const BASE = rawBase === "/" ? "" : rawBase.replace(/\/+$/, "");

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), "utf8"));
const site = readJson("site.json");
const highlights = readJson("highlights.json");
const team = readJson("team.json");
const publications = readJson("publications.json");
const news = readJson("news.json");
const gallery = readJson("gallery.json");
const join = readJson("join.json");

const currentYear = Math.max(2026, new Date().getFullYear());

const esc = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const xmlEsc = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const fileHash8 = (absPath) =>
  fs.existsSync(absPath)
    ? crypto.createHash("sha256").update(fs.readFileSync(absPath)).digest("hex").slice(0, 8)
    : "";

const CSS_VER = fileHash8(path.join(SRC_DIR, "styles.css"));
const JS_VER = fileHash8(path.join(SRC_DIR, "app.js"));
const assetImgUrl = (relPath) => {
  const h = fileHash8(path.join(__dirname, relPath));
  return h ? `${urlPath(relPath)}?v=${h}` : urlPath(relPath);
};

const safeJsonLd = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");

const renderPicture = (relPath, { alt = "", className = "", loading = "lazy", decoding = "async", fetchpriority = "", style = "" } = {}) => {
  const webpRel = relPath.replace(/\.(jpe?g|png)$/i, ".webp");
  const hasWebp = webpRel !== relPath && fs.existsSync(path.join(__dirname, webpRel));
  const attrs = [
    className ? `class="${esc(className)}"` : "",
    `src="${assetImgUrl(relPath)}"`,
    `alt="${esc(alt)}"`,
    dimAttrs(relPath).trim(),
    loading ? `loading="${loading}"` : "",
    decoding ? `decoding="${decoding}"` : "",
    fetchpriority ? `fetchpriority="${fetchpriority}"` : "",
    style ? `style="${esc(style)}"` : ""
  ]
    .filter(Boolean)
    .join(" ");
  const imgTag = `<img ${attrs} />`;
  return hasWebp
    ? `<picture><source srcset="${assetImgUrl(webpRel)}" type="image/webp" />${imgTag}</picture>`
    : imgTag;
};

const urlPath = (p) => {
  if (!p) return BASE || "/";
  if (/^https?:\/\/|^mailto:/i.test(p)) return p;
  const clean = p.startsWith("/") ? p : "/" + p;
  return `${BASE}${clean}`;
};

/* Crisp inline vector micro-icons (zero external icon fonts, Retina-sharp) */
const ICON_ARROW_RIGHT =
  '<svg class="link-arrow link-arrow--right" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2 6h8M6.5 2.5L10 6l-3.5 3.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const ICON_ARROW_EXT =
  '<svg class="link-arrow link-arrow--ext" width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3.25 8.75L8.75 3.25M4.25 3.25h4.5v4.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const ICON_EXPAND =
  '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5L8.8 7.2M2.5 13.5l4.7-4.7" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const ICON_ARROW_UP =
  '<svg class="link-arrow link-arrow--up" width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 10V2M2.5 5.5L6 2l3.5 3.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* Zero-dependency PNG & JPEG intrinsic pixel dimension reader (guarantees CLS = 0.000) */
const dimCache = new Map();
const getImageDims = (relAssetPath) => {
  if (!relAssetPath) return null;
  if (dimCache.has(relAssetPath)) return dimCache.get(relAssetPath);
  const full = path.join(__dirname, relAssetPath);
  if (!fs.existsSync(full)) return null;
  const buf = fs.readFileSync(full);
  let dims = null;
  // PNG: signature 89 50 4E 47, IHDR width@16, height@20
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    dims = { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  } else if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    // JPEG: scan SOF0..SOF3 / SOF5..SOF7 / SOF9..SOF11 / SOF13..SOF15 markers
    let off = 2;
    while (off + 9 < buf.length) {
      if (buf[off] !== 0xff) break;
      while (off < buf.length && buf[off] === 0xff) off++;
      const marker = buf[off++];
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (off + 2 > buf.length) break;
      const segLen = buf.readUInt16BE(off);
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (off + 7 <= buf.length) {
          dims = { height: buf.readUInt16BE(off + 3), width: buf.readUInt16BE(off + 5) };
          break;
        }
      }
      if (segLen < 2) break;
      off += segLen;
    }
  }
  dimCache.set(relAssetPath, dims);
  return dims;
};

const dimAttrs = (relAssetPath) => {
  const d = getImageDims(relAssetPath);
  return d ? ` width="${d.width}" height="${d.height}"` : "";
};

const formatAuthors = (authorsStr) => {
  const safe = esc(authorsStr);
  return safe.replace(/\b(Q\.?\s*Yang\*?)/g, "<strong>$1</strong>");
};

const texEscape = (s = "") =>
  String(s)
    .replace(/&/g, "\\&")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_");

/* Build deterministic, globally unique, standards-compliant BibTeX entries */
const bibtexKeyMap = new Map();
const usedBibKeys = new Map();
for (const p of publications) {
  const firstAuthor = (p.authors.split(",")[0] || "yang")
    .replace(/\*/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z\s]/g, "")
    .trim();
  const firstLast = (firstAuthor.split(/\s+/).pop() || "yang").toLowerCase();
  const firstWord = (
    p.title.split(/\s+/).find((w) => w.replace(/[^a-zA-Z0-9]/g, "").length > 3) || "paper"
  )
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
  const baseKey = `${firstLast}${p.year}${firstWord}`;
  const count = usedBibKeys.get(baseKey) || 0;
  usedBibKeys.set(baseKey, count + 1);
  const key = count === 0 ? baseKey : `${baseKey}${String.fromCharCode(97 + count)}`;
  bibtexKeyMap.set(p.number, key);
}

const protectBibtexTitle = (title = "") =>
  texEscape(title).replace(/\b([A-Za-z0-9-]*[A-Z][A-Za-z0-9-]*)\b/g, (word, _g, offset) => {
    // Keep sentence-initial normal capitalized word bare; protect acronyms, mixed-case, or mid-title caps like 3D, D2NNs, QuATON
    const hasInternalUpper = /[a-z0-9][A-Z]|[A-Z]{2,}/.test(word);
    if (hasInternalUpper || offset > 0) return `{${word}}`;
    return word;
  });

const makeBibtex = (p) => {
  const key = bibtexKeyMap.get(p.number);
  const authorsList = Array.isArray(p.bibtexAuthors) && p.bibtexAuthors.length
    ? p.bibtexAuthors
    : p.authors
        .replace(/\*/g, "")
        .split(/\s*,\s*/)
        .filter(Boolean);
  const pType = p.publicationType || "journal";
  const isConf = pType === "conference" || pType === "presentation";
  const entryType = isConf ? "inproceedings" : pType === "preprint" ? "misc" : "article";
  const venueField = isConf ? "booktitle" : pType === "preprint" ? "howpublished" : "journal";

  const fields = [
    `  author = {${authorsList.join(" and ")}}`,
    `  title = {${protectBibtexTitle(p.title)}}`,
    `  ${venueField} = {${texEscape(p.venue)}}`,
    `  year = {${p.year}}`
  ];
  if (p.volume) fields.push(`  volume = {${texEscape(p.volume)}}`);
  if (p.issue) fields.push(`  number = {${texEscape(p.issue)}}`);
  if (p.pages) {
    fields.push(`  pages = {${texEscape(String(p.pages).replace(/-/g, "--"))}}`);
  } else if (p.articleNumber) {
    fields.push(`  pages = {${texEscape(p.articleNumber)}}`);
  }
  if (pType === "presentation" && p.paperId) {
    fields.push(`  note = {Conference presentation, Paper ${texEscape(p.paperId)}}`);
  } else if (pType === "conference" && p.paperId) {
    fields.push(`  note = {Paper ${texEscape(p.paperId)}}`);
  } else if (pType === "abstract") {
    fields.push(`  note = {Meeting abstract}`);
  }
  if (p.doi) fields.push(`  doi = {${p.doi}}`);
  if (p.url) fields.push(`  url = {${p.url}}`);
  return `@${entryType}{${key},\n${fields.join(",\n")}\n}`;
};

const formatVenueLocator = (p) => {
  const parts = [];
  if (p.volume) {
    parts.push(p.issue ? `${p.volume}(${p.issue})` : `${p.volume}`);
  }
  if (p.pages) parts.push(p.pages);
  else if (p.articleNumber) parts.push(p.articleNumber);
  else if (p.paperId) parts.push(p.paperId);
  return parts.length ? `, ${parts.join(", ")}` : "";
};

const makePlainCitation = (p) => {
  const doiTail = p.doi ? ` https://doi.org/${p.doi}` : p.url ? ` ${p.url}` : "";
  const loc = formatVenueLocator(p);
  const typeTag =
    p.publicationType === "presentation"
      ? " [Conference presentation]"
      : p.publicationType === "abstract"
      ? " [Meeting abstract]"
      : "";
  return `${p.authors.replace(/\*/g, "")}. "${p.title}." ${p.venue}${loc} (${p.year})${typeTag}.${doiTail}`;
};

const linkifyEmail = (text) =>
  esc(text).replace(
    /\b([a-zA-Z0-9._%+-]+@uw\.edu)\b/g,
    '<a class="prose-link" href="mailto:$1">$1</a>'
  );

const linkifyJoinText = (text) =>
  linkifyEmail(text).replace(
    /\bpublished papers\b/g,
    `<a class="prose-link" href="${urlPath("/publications/")}">published papers</a>`
  );

const renderLayout = ({ pageId, title, description, canonicalPath, content, extraJsonLd = "", noindex = false }) => {
  const fullTitle = pageId === "home" ? site.titleSuffix : `${title} | ${site.titleSuffix}`;
  const desc = description || site.metaDescription;
  const canonicalUrl = canonicalPath ? `${site.domain}${canonicalPath}` : "";
  const ogImgRel = site.ogImage || site.heroImage;
  const ogDims = getImageDims(ogImgRel) || {
    width: site.ogImageWidth || 1200,
    height: site.ogImageHeight || 630
  };

  const navLinks = site.nav
    .map(
      (n) =>
        `<a class="nav-link" href="${urlPath(n.href)}"${
          n.id === pageId ? ' aria-current="page"' : ""
        }>${esc(n.label)}</a>`
    )
    .join("\n          ");

  const orgJsonLd =
    pageId === "home"
      ? `\n  <script type="application/ld+json">${safeJsonLd({
          "@context": "https://schema.org",
          "@type": "ResearchOrganization",
          "@id": `${site.domain}/#lab`,
          name: site.labName,
          url: site.domain,
          email: `mailto:${site.email}`,
          image: `${site.domain}/${ogImgRel}`,
          founder: {
            "@id": `${site.domain}/team/#quansan-yang`
          },
          parentOrganization: {
            "@type": "CollegeOrUniversity",
            name: site.institution,
            url: "https://www.washington.edu/"
          },
          address: {
            "@type": "PostalAddress",
            streetAddress: site.addressLines[0],
            addressLocality: "Seattle",
            addressRegion: "WA",
            postalCode: "98195",
            addressCountry: "US"
          }
        })}</script>`
      : "";

  const jsonLdScripts = `${orgJsonLd}${extraJsonLd}`;
  const robotsMeta = noindex ? `\n  <meta name="robots" content="noindex" />` : "";
  const canonicalTag = canonicalUrl ? `\n  <link rel="canonical" href="${esc(canonicalUrl)}" />` : "";
  const ogUrlTag = canonicalUrl ? `\n  <meta property="og:url" content="${esc(canonicalUrl)}" />` : "";
  const noScriptNav = `\n  <noscript><style>@media screen and (max-width:840px){.site-header{position:static}.header-inner{flex-wrap:wrap;height:auto;padding-top:12px;padding-bottom:12px;gap:8px}.menu-toggle{display:none}.site-nav{display:flex;flex:1 0 100%;flex-wrap:wrap;gap:4px 16px}}</style></noscript>`;

  return `<!DOCTYPE html>
<html lang="en" id="top">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#fcfbf9" />
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(desc)}" />${robotsMeta}${canonicalTag}
  <meta property="og:site_name" content="${esc(site.labName)}" />
  <meta property="og:title" content="${esc(fullTitle)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:type" content="website" />${ogUrlTag}
  <meta property="og:image" content="${esc(site.domain + "/" + ogImgRel)}" />
  <meta property="og:image:width" content="${ogDims.width}" />
  <meta property="og:image:height" content="${ogDims.height}" />
  <meta property="og:image:alt" content="${esc(site.heroImageCaption)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(fullTitle)}" />
  <meta name="twitter:description" content="${esc(desc)}" />
  <meta name="twitter:image" content="${esc(site.domain + "/" + ogImgRel)}" />
  <link rel="icon" type="image/svg+xml" href="${urlPath("assets/favicon.svg")}" />
  <link rel="icon" type="image/png" sizes="180x180" href="${urlPath("assets/apple-touch-icon.png")}" />
  <link rel="apple-touch-icon" href="${urlPath("assets/apple-touch-icon.png")}" />
  <link rel="manifest" href="${urlPath("assets/site.webmanifest")}" />
  <link rel="alternate" type="application/rss+xml" title="${esc(site.labName)} News" href="${urlPath("/feed.xml")}" />
  <link rel="preload" href="${urlPath("assets/fonts/cormorant-garamond-latin.woff2")}" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="${urlPath("assets/fonts/source-sans-3-latin.woff2")}" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="${urlPath("assets/styles.css")}?v=${CSS_VER}" />${noScriptNav}${jsonLdScripts}
</head>
<body>
  <a class="skip-link" href="#main">Skip to main content</a>

  <header id="site-header" class="site-header">
    <div class="container header-inner">
      <a class="brand" href="${urlPath("/")}" aria-label="${esc(site.labName)} Home">
        <img class="brand-mark" src="${assetImgUrl("assets/images/uw-logo-sm.png")}" alt="University of Washington W"${dimAttrs("assets/images/uw-logo-sm.png")} decoding="async" />
        <span class="brand-divider" aria-hidden="true"></span>
        <span class="brand-text">
          <span class="brand-title">${esc(site.labName)}</span>
          <span class="brand-sub">${esc(site.institution)}</span>
        </span>
      </a>
      <nav class="site-nav" aria-label="Primary">
        ${navLinks}
      </nav>
      <button id="menu-toggle" class="menu-toggle" type="button" aria-label="Toggle navigation menu" aria-expanded="false" aria-controls="mobile-drawer">
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
          <path d="M3 6h16M3 11h16M3 16h16" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>
        </svg>
      </button>
    </div>
    <nav id="mobile-drawer" class="mobile-drawer" aria-label="Mobile navigation">
      ${navLinks}
    </nav>
  </header>

  <main id="main" tabindex="-1">
    <p class="print-masthead" aria-hidden="true">${esc(site.labName)} - ${esc(site.department)}, ${esc(site.institution)} (${esc(site.domain)})</p>
    ${content}
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <div class="footer-brand-row">
            <img src="${assetImgUrl("assets/images/uw-logo-sm.png")}" alt="University of Washington"${dimAttrs("assets/images/uw-logo-sm.png")} loading="lazy" decoding="async" />
            <span class="footer-brand-title">${esc(site.labName)}</span>
          </div>
          <p class="footer-copy">${esc(site.department)}<br />${(site.institutesLines || [site.institutes]).map(esc).join("<br />")}<br />${esc(site.institution)}</p>
          <p class="footer-copy">${site.addressLines.map(esc).join("<br />")}${
            site.links.nanoesMap
              ? `<br /><a class="footer-inline-link" href="${esc(site.links.nanoesMap)}" target="_blank" rel="noopener noreferrer">NanoES Building Map${ICON_ARROW_EXT}</a>`
              : ""
          }</p>
        </div>
        <div>
          <h2 class="footer-col-title">Contact</h2>
          <ul class="footer-list">
            <li><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>
            <li><a href="${urlPath("/join/")}">Join the Lab</a></li>
            <li><a href="${urlPath("/team/")}">Team</a></li>
            <li><a href="${urlPath("/feed.xml")}">News Feed (RSS)</a></li>
          </ul>
        </div>
        <div>
          <h2 class="footer-col-title">Profiles</h2>
          <ul class="footer-list">
            <li><a href="${esc(site.links.googleScholar)}" target="_blank" rel="noopener noreferrer">Google Scholar${ICON_ARROW_EXT}</a></li>
            <li><a href="${esc(site.links.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn${ICON_ARROW_EXT}</a></li>
            <li><a href="${esc(site.links.twitter)}" target="_blank" rel="noopener noreferrer">X / Twitter${ICON_ARROW_EXT}</a></li>
            <li><a href="${esc(site.links.uwMse)}" target="_blank" rel="noopener noreferrer">UW Materials Science &amp; Engineering${ICON_ARROW_EXT}</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>&copy; ${currentYear} ${esc(site.labName)}, ${esc(site.institution)}</span>
        <span class="footer-bottom-right">
          <span>Seattle, Washington</span>
          <a class="footer-top-link" href="#top" aria-label="Back to top">Top${ICON_ARROW_UP}</a>
        </span>
      </div>
    </div>
  </footer>

  <script src="${urlPath("assets/app.js")}?v=${JS_VER}" defer></script>
</body>
</html>
`;
};

const renderChronicleLinks = (links = []) => {
  if (!links.length) return "";
  return `<div class="chronicle-links">${links
    .map((l) => {
      const isExt = /^https?:/i.test(l.href);
      const href = isExt ? l.href : urlPath(l.href);
      const extAttr = isExt ? ' target="_blank" rel="noopener noreferrer"' : "";
      const arrow = isExt ? ICON_ARROW_EXT : ICON_ARROW_RIGHT;
      return `<a href="${esc(href)}"${extAttr}>${esc(l.label)}${arrow}</a>`;
    })
    .join("")}</div>`;
};

/* ---------- Page 1: Home ---------- */
const buildHome = () => {
  const plateItems = highlights
    .map((h, idx) => {
      const idxStr = String(idx + 1).padStart(2, "0");
      const targetHref = h.pubSlug ? urlPath(`/publications/#paper-${h.pubSlug}`) : h.url;
      const isExt = /^https?:/i.test(targetHref);
      const extAttr = isExt ? ' target="_blank" rel="noopener noreferrer"' : "";
      const imgHtml = h.webp
        ? `<picture><source srcset="${assetImgUrl(h.webp)}" type="image/webp" /><img src="${assetImgUrl(h.image)}" alt=""${dimAttrs(h.image)} loading="lazy" decoding="async" /></picture>`
        : `<img src="${assetImgUrl(h.image)}" alt=""${dimAttrs(h.image)} loading="lazy" decoding="async" />`;
      const plateTitleHtml = esc(h.title);
      return `
      <a class="plate-item" href="${esc(targetHref)}"${extAttr}>
        <div class="plate-stage">
          <span class="plate-index" aria-hidden="true">${idxStr}</span>
          <span class="plate-ext-cue" aria-hidden="true">${isExt ? ICON_ARROW_EXT : ICON_ARROW_RIGHT}</span>
          ${imgHtml}
        </div>
        <div class="plate-kicker">${esc(h.kicker)}</div>
        <div class="plate-venue">${esc(h.venue)}<span class="sr-only">, </span><span>${esc(h.year)}</span></div>
        <h3 class="plate-title">${plateTitleHtml}</h3>
      </a>`;
    })
    .join("\n");

  const recentNews = news
    .slice(0, 5)
    .map(
      (n) => `
      <li class="chronicle-row">
        <div class="chronicle-date">${esc(n.date)}</div>
        <div>
          <p class="chronicle-text"><span class="chronicle-cat">${esc(n.category)}<span class="sr-only">: </span></span>${esc(n.text)}</p>
          ${renderChronicleLinks(n.links)}
        </div>
      </li>`
    )
    .join("\n");

  const heroImgHtml = site.heroImageWebp
    ? `<picture><source srcset="${assetImgUrl(site.heroImageWebp)}" type="image/webp" /><img class="hero-plate-img" src="${assetImgUrl(site.heroImage)}" alt="${esc(site.heroImageCaption)}"${dimAttrs(site.heroImage)} fetchpriority="high" decoding="sync" /></picture>`
    : `<img class="hero-plate-img" src="${assetImgUrl(site.heroImage)}" alt="${esc(site.heroImageCaption)}"${dimAttrs(site.heroImage)} fetchpriority="high" decoding="sync" />`;

  const heroCaptionHtml = esc(site.heroImageCaption).replace(/\bMay 2026\b/g, "May&nbsp;2026");

  const content = `
  <section class="editorial-hero">
    <div class="container">
      <div class="hero-intro-bar">
        <div>
          <p class="hero-kicker"><span>${esc(site.department)}</span><span class="hero-kicker-sep" aria-hidden="true"></span><span>${esc(site.institution)}</span></p>
          <h1 class="hero-headline">${esc(site.heroHeadline)}</h1>
        </div>
        <div class="hero-aside-meta">
          <p class="hero-subline">${(site.institutesLines || [site.institutes]).map((l) => `<span class="hero-subline-row">${esc(l)}</span>`).join("")}</p>
          <span class="hero-location">Seattle, Washington</span>
        </div>
      </div>
      <figure class="hero-plate">
        <div class="hero-plate-frame">
          ${heroImgHtml}
        </div>
        <figcaption class="hero-plate-caption">${heroCaptionHtml}</figcaption>
      </figure>
    </div>
  </section>

  <section class="monograph-section monograph-section--mission">
    <div class="container mission-spread">
      <h2 class="section-label">Our Mission</h2>
      <div>
        <p class="mission-lead">${esc(site.heroMissionLead)} ${esc(site.heroMission)}</p>
        <div class="mission-links">
          <a class="editorial-link" href="${urlPath("/publications/")}">Publications (${publications.length})${ICON_ARROW_RIGHT}</a>
          <a class="editorial-link" href="${urlPath("/team/")}">Meet the Team${ICON_ARROW_RIGHT}</a>
          <a class="editorial-link" href="${urlPath("/join/")}">Join the Lab${ICON_ARROW_RIGHT}</a>
        </div>
      </div>
    </div>
  </section>

  <section class="monograph-section monograph-section--white">
    <div class="container">
      <div class="section-bar">
        <div>
          <h2 class="section-heading">Selected Publications</h2>
          <p class="section-subtitle">Selected publications by Prof. Yang and collaborators</p>
        </div>
        <a class="editorial-link" href="${urlPath("/publications/")}">Complete Bibliography${ICON_ARROW_RIGHT}</a>
      </div>
      <div class="plates-grid">
        ${plateItems}
      </div>
    </div>
  </section>

  <section class="monograph-section">
    <div class="container news-spread">
      <div>
        <h2 class="section-heading">Latest News</h2>
        <a class="editorial-link news-archive-link" href="${urlPath("/news/")}">Full News Archive${ICON_ARROW_RIGHT}</a>
      </div>
      <ul class="chronicle-list">
        ${recentNews}
      </ul>
    </div>
  </section>`;

  return renderLayout({
    pageId: "home",
    title: "Home",
    canonicalPath: "/",
    content
  });
};

/* ---------- Page 2: Team ---------- */
const buildTeam = () => {
  const pi = team.pi;

  const groupStatusText = (g) => {
    const incoming = g.members.filter((m) => m.status === "incoming").length;
    if (incoming > 0) {
      return `${g.members.length - incoming} active + ${incoming} incoming`;
    }
    return `${g.members.length} ${g.members.length === 1 ? "member" : "members"}`;
  };

  const groupJumpBadge = (g) => {
    const incoming = g.members.filter((m) => m.status === "incoming").length;
    if (incoming > 0) {
      return `${g.members.length - incoming} active + ${incoming} incoming`;
    }
    return String(g.members.length);
  };

  const jumpLinks = [
    ...team.groups.map(
      (g) =>
        `<a href="#${esc(g.id)}">${esc(g.shortLabel || g.title)}<span class="jump-count">${esc(groupJumpBadge(g))}</span></a>`
    ),
    (team.alumni || []).length
      ? `<a href="#alumni">Alumni<span class="jump-count">${team.alumni.length}</span></a>`
      : ""
  ]
    .filter(Boolean)
    .join("");

  const groupsHtml = team.groups
    .map((g) => {
      const colClass =
        g.cols === 2
          ? " portrait-grid--cols-2"
          : g.cols === 3
          ? " portrait-grid--cols-3"
          : "";

      const cards = g.members
        .map((m) => {
          const timeLabel =
            m.status === "incoming"
              ? `Joining ${esc(m.startYear)}`
              : `Since ${esc(m.startYear)}`;

          const subtitle =
            m.plateSubtitle ||
            (m.status === "incoming" ? `Joining ${m.startYear}` : "University of Washington");

          const mediaHtml = m.photo
            ? `<div class="person-photo-wrap">
                ${renderPicture(m.photo, {
                  alt: m.name,
                  className: `person-photo${m.whiteBg ? " person-photo--white-bg" : ""}`,
                  loading: "lazy",
                  decoding: "async",
                  style: `object-position: ${m.photoPosition || "50% 20%"};`
                })}
              </div>`
            : `<div class="person-monogram-plate" aria-hidden="true">
                <span class="person-monogram-letters">${esc(m.initials || "")}</span>
                <span class="person-monogram-rule"></span>
                <span class="person-monogram-note">${esc(subtitle)}</span>
              </div>`;

          const eduHtml = (m.education || []).length
            ? `<ul class="person-edu">${m.education.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>`
            : "";

          const outHtml = m.outside
            ? `<p class="person-outside"><span class="person-outside-label">Outside the lab:</span> ${esc(
                m.outside
              )}</p>`
            : "";

          return `
          <article class="person-editorial">
            ${mediaHtml}
            <h3 class="person-name">${esc(m.name)}</h3>
            <p class="person-role">${esc(m.role)}</p>
            <p class="person-since">${timeLabel}</p>
            ${eduHtml}
            ${outHtml}
          </article>`;
        })
        .join("\n");

      return `
      <section class="roster-group" id="${esc(g.id)}">
        <div class="roster-group-head">
          <h2 class="roster-group-title">${esc(g.title)}</h2>
          <span class="roster-group-count">${esc(groupStatusText(g))}</span>
        </div>
        <div class="portrait-grid${colClass}">${cards}</div>
      </section>`;
    })
    .join("\n");

  const alumniHtml = (team.alumni || []).length
    ? `
      <section class="roster-group" id="alumni">
        <div class="roster-group-head">
          <h2 class="roster-group-title">Alumni</h2>
          <span class="roster-group-count">${team.alumni.length} ${team.alumni.length === 1 ? "alumnus" : "alumni"}</span>
        </div>
        <ul class="alumni-ledger">
          ${team.alumni
            .map(
              (a) => `
            <li class="alumni-item">
              <span class="alumni-name">${esc(a.name)}</span>
              <span class="alumni-detail">${esc(a.degree)} (${esc(a.years)})</span>
            </li>`
            )
            .join("")}
        </ul>
      </section>`
    : "";

  const content = `
  <section class="sub-hero">
    <div class="container">
      <h1 class="sub-title">Team</h1>
      <nav class="sub-jump-nav" aria-label="Team sections">${jumpLinks}</nav>
    </div>
  </section>

  <section class="monograph-section monograph-section--compact">
    <div class="container">
      <article class="pi-spread" id="quansan-yang">
        <div class="pi-portrait-frame">
          ${renderPicture(pi.photo, { alt: pi.name, className: "pi-portrait", loading: "", fetchpriority: "high", decoding: "sync" })}
        </div>
        <div>
          <h2 class="pi-heading">${esc(pi.name)}</h2>
          <ul class="pi-role-list">
            ${pi.appointments.map((a) => `<li>${esc(a)}</li>`).join("")}
          </ul>
          <div class="pi-meta-grid">
            <div>
              <h3 class="pi-meta-label">Academic Training</h3>
              <ul class="pi-meta-list">
                ${pi.training.map((t) => `<li>${esc(t)}</li>`).join("")}
              </ul>
            </div>
            <div>
              <h3 class="pi-meta-label">Selected Honors</h3>
              <ul class="pi-meta-list">
                ${pi.honors.map((h) => `<li>${esc(h)}</li>`).join("")}
              </ul>
            </div>
          </div>
          <div class="pi-links">
            <span class="email-copy-cluster">
              <a class="editorial-link" href="mailto:${esc(pi.email)}">${esc(pi.email)}</a>
              <button class="micro-copy-btn" type="button" data-copy-text="${esc(pi.email)}" aria-label="Copy email address ${esc(pi.email)}">Copy</button>
              <span class="sr-only" role="status" aria-live="polite" data-copy-status></span>
            </span>
            <a class="editorial-link" href="${urlPath("/publications/")}">Publications (${publications.length})${ICON_ARROW_RIGHT}</a>
            <a class="editorial-link" href="${esc(site.links.googleScholar)}" target="_blank" rel="noopener noreferrer">Google Scholar${ICON_ARROW_EXT}</a>
            <a class="editorial-link" href="${esc(site.links.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn${ICON_ARROW_EXT}</a>
            <a class="editorial-link" href="${esc(site.links.twitter)}" target="_blank" rel="noopener noreferrer">X / Twitter${ICON_ARROW_EXT}</a>
          </div>
        </div>
      </article>

      ${groupsHtml}
      ${alumniHtml}
    </div>
  </section>`;

  const piJsonLd = `\n  <script type="application/ld+json">${safeJsonLd({
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": `${site.domain}/team/#quansan-yang`,
    name: "Quansan Yang",
    honorificSuffix: "Ph.D.",
    jobTitle: pi.appointments[0],
    email: `mailto:${pi.email}`,
    image: `${site.domain}/${pi.photo}`,
    url: `${site.domain}/team/#quansan-yang`,
    worksFor: {
      "@type": "CollegeOrUniversity",
      name: site.institution,
      url: "https://www.washington.edu/"
    },
    affiliation: {
      "@type": "ResearchOrganization",
      "@id": `${site.domain}/#lab`,
      name: site.labName,
      url: site.domain
    },
    sameAs: [
      site.links.googleScholar,
      site.links.linkedin,
      site.links.twitter,
      site.links.uwMseFaculty
    ].filter(Boolean)
  })}</script>`;

  return renderLayout({
    pageId: "team",
    title: "Team",
    description: "Meet Principal Investigator Prof. Quansan Yang and the members of The Yang Lab at the University of Washington.",
    canonicalPath: "/team/",
    content,
    extraJsonLd: piJsonLd
  });
};

/* ---------- Page 3: Publications ---------- */
const buildPublications = () => {
  const years = Array.from(new Set(publications.map((p) => p.year))).sort((a, b) => b - a);
  const topicOrder = [
    "Bioresorbable Systems",
    "Bioelectronics",
    "Photonics & Nanofabrication",
    "Soft Matter & Hydrogels"
  ];
  const presentTopics = Array.from(new Set(publications.map((p) => p.topic).filter(Boolean)));
  const topics = [
    ...topicOrder.filter((t) => presentTopics.includes(t)),
    ...presentTopics.filter((t) => !topicOrder.includes(t))
  ];
  const topicCounts = new Map(topics.map((t) => [t, publications.filter((p) => p.topic === t).length]));

  const yearBlocks = years
    .map((yr) => {
      const yrPubs = publications.filter((p) => p.year === yr);
      const items = yrPubs
        .map((p) => {
          const bib = makeBibtex(p);
          const bibKey = bibtexKeyMap.get(p.number);
          const plainCite = makePlainCitation(p);
          const pressHtml = (p.press || [])
            .map(
              (pr) =>
                `<a class="bib-press-link" href="${esc(pr.href)}" target="_blank" rel="noopener noreferrer">${esc(
                  pr.label
                )}${ICON_ARROW_EXT}</a>`
            )
            .join("");
          const linkLabel =
            p.publicationType === "preprint"
              ? "Preprint"
              : p.publicationType === "presentation"
              ? "Presentation"
              : p.publicationType === "abstract"
              ? "Abstract"
              : p.publicationType === "conference"
              ? "Proceedings"
              : "Article";
          const locText = formatVenueLocator(p);
          const printDoiHtml = p.doi
            ? `<span class="print-doi">DOI: ${esc(p.doi)}</span>`
            : "";
          const searchBlob = `${p.title} ${p.authors} ${p.venue} ${p.year} ${p.topic} ${p.doi || ""}`;
          return `
          <li class="bib-entry" id="paper-${esc(p.slug)}" data-year="${p.year}" data-topic="${esc(p.topic)}" data-first="${
            p.firstOrCoFirst ? "true" : "false"
          }" data-search="${esc(searchBlob)}">
            <div class="bib-num">${p.number}.</div>
            <div>
              <h3 class="bib-title"><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(
            p.title
          )}</a></h3>
              <p class="bib-authors">${formatAuthors(p.authors)}</p>
              <div class="bib-meta-line">
                <span class="bib-venue">${esc(p.venue)}${esc(locText)}, ${p.year}</span>
                <span class="bib-actions">
                  <a class="bib-text-link" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${linkLabel}${ICON_ARROW_EXT}</a>
                  <button class="bib-text-link" type="button" data-bibtex="${esc(bib)}" data-bibkey="${esc(
            bibKey
          )}" data-plain-cite="${esc(plainCite)}" aria-label="BibTeX and citation for ${esc(p.title)}">BibTeX</button>
                  <a class="bib-text-link bib-permalink" href="#paper-${esc(p.slug)}" aria-label="Direct link to ${esc(p.title)}">Link</a>
                </span>
                ${pressHtml}
              </div>
              ${printDoiHtml}
            </div>
          </li>`;
        })
        .join("\n");

      return `
      <section class="pub-year-block" data-year-group="${yr}">
        <div class="pub-year-rail">
          <h2 class="pub-year-num">${yr}</h2>
        </div>
        <ol class="bib-list">${items}</ol>
      </section>`;
    })
    .join("\n");

  const coverPath = "assets/images/news-nature-electronics-cover.png";
  const content = `
  <section class="sub-hero">
    <div class="container pub-hero-spread">
      <div>
        <h1 class="sub-title">Publications</h1>
        <p class="sub-lead">Journal articles, reviews, and conference contributions (*&nbsp;denotes equal contribution). Full citation metrics are updated continuously on <a class="prose-link" href="${esc(
          site.links.googleScholar
        )}" target="_blank" rel="noopener noreferrer">Google Scholar</a>.</p>
      </div>
      <a class="pub-cover-aside" href="https://www.nature.com/natelectron/volumes/5/issues/8" target="_blank" rel="noopener noreferrer">
        ${renderPicture(coverPath, { alt: "Nature Electronics August 2022 issue cover", loading: "lazy", decoding: "async" })}
        <span class="pub-cover-meta">
          <span class="pub-cover-kicker">Issue Cover</span>
          <span class="pub-cover-journal">Nature Electronics</span>
          <span class="pub-cover-sub">Vol. 5, Issue 8 (Aug 2022)</span>
        </span>
      </a>
    </div>
  </section>

  <section class="monograph-section monograph-section--compact">
    <div class="container">
      <div class="inline-toolbar" role="region" aria-label="Filter publications">
        <div class="inline-search-group">
          <input id="pub-search" class="minimal-input" type="search" placeholder="Search title, author, topic, DOI..." aria-label="Search publications" />
          <select id="pub-topic" class="minimal-select" aria-label="Filter publications by topic">
            <option value="all">All topics</option>
            ${topics.map((t) => `<option value="${esc(t)}">${esc(t)} (${topicCounts.get(t)})</option>`).join("")}
          </select>
          <select id="pub-year" class="minimal-select" aria-label="Filter by year">
            <option value="all">All years</option>
            ${years.map((y) => `<option value="${y}">${y}</option>`).join("")}
          </select>
          <button id="pub-first-toggle" class="tab-toggle-btn" type="button" aria-pressed="false">Yang first / co-first</button>
          <button id="pub-toolbar-reset" class="bib-text-link toolbar-reset-btn" type="button" hidden>Reset</button>
          <span id="pub-count" class="pub-meta-count" role="status" aria-live="polite">${publications.length} publications</span>
        </div>
      </div>

      ${yearBlocks}

      <div id="pub-empty" class="empty-filter-state" role="status" aria-live="polite">
        <span>No publications match your current filters.</span>
        <button id="pub-reset" class="editorial-link editorial-link--btn" type="button">Reset filters</button>
      </div>
    </div>
  </section>

  <dialog id="bibtex-modal" class="modal" aria-labelledby="bibtex-modal-title">
    <div class="modal-header">
      <h2 id="bibtex-modal-title" class="modal-title">BibTeX Citation</h2>
      <button id="bibtex-close" class="modal-close" type="button" aria-label="Close modal">&times;</button>
    </div>
    <div class="modal-body">
      <pre id="bibtex-content" class="bibtex-pre"></pre>
      <div id="bibtex-plain-fallback" class="bibtex-plain-fallback" hidden>
        <label class="bibtex-plain-label" for="bibtex-plain-input">Plain citation (select and copy):</label>
        <textarea id="bibtex-plain-input" class="bibtex-plain-input" readonly rows="3"></textarea>
      </div>
      <p id="bibtex-status" class="sr-only" role="status" aria-live="polite"></p>
    </div>
    <div class="modal-footer">
      <button id="bibtex-copy-plain" class="modal-action" type="button">Copy Plain Citation</button>
      <button id="bibtex-download" class="modal-action" type="button">Download .bib</button>
      <button id="bibtex-copy" class="modal-action modal-action--primary" type="button">Copy BibTeX</button>
    </div>
  </dialog>`;

  return renderLayout({
    pageId: "publications",
    title: "Publications",
    description: "Complete list of journal articles, reviews, and conference contributions by Prof. Quansan Yang and The Yang Lab.",
    canonicalPath: "/publications/",
    content
  });
};

/* ---------- Page 4: News ---------- */
const buildNews = () => {
  const categoryOrder = ["Awards", "Grants", "People", "Media & Service"];
  const categories = categoryOrder.filter((c) => news.some((n) => n.category === c));
  const uwItems = news.filter((n) => !n.prior);
  const priorItems = news.filter((n) => n.prior);

  const newsTabsHtml = [
    `<button class="tab-btn active" type="button" data-news-filter="all" aria-pressed="true">All<span class="tab-count">${news.length}</span></button>`,
    ...categories.map((cat) => {
      const cnt = news.filter((n) => n.category === cat).length;
      return `<button class="tab-btn" type="button" data-news-filter="${esc(cat)}" aria-pressed="false">${esc(
        cat
      )}<span class="tab-count">${cnt}</span></button>`;
    })
  ].join("");

  const singleSize = (file) => {
    const { width, height } = getImageDims(file);
    const imageWidth = Math.min(width, 420, (320 * width) / height);
    return `--single-width: ${imageWidth.toFixed(3)}px; --single-ratio: ${width} / ${height};`;
  };

  const renderRows = (list, eagerFirst = false) =>
    list
      .map(
        (n, rowIdx) => `
      <li class="chronicle-row" id="${esc(n.id)}" data-cat="${esc(n.category)}">
        <div class="chronicle-date">${esc(n.date)}</div>
        <div>
          <p class="chronicle-text"><span class="chronicle-cat">${esc(n.category)}<span class="sr-only">: </span></span>${esc(n.text)}</p>
          ${renderChronicleLinks(n.links)}
          ${
            (n.images || []).length
              ? `<div class="chronicle-gallery chronicle-gallery--count-${n.images.length}">${n.images
                  .map(
                    (ph, imgIdx) => `<figure class="album-fig chronicle-gallery-fig">
                <button class="album-trigger chronicle-gallery-trigger" type="button" aria-label="Enlarge ${esc(
                  ph.caption || ph.alt
                )}">
                  ${renderPicture(ph.src, {
                    alt: ph.alt,
                    loading: eagerFirst && rowIdx === 0 && imgIdx === 0 ? "eager" : "lazy",
                    decoding: "async",
                    style: `object-position: ${ph.position || "50% 35%"};`
                  })}
                  <span class="album-zoom-cue" aria-hidden="true">${ICON_EXPAND}</span>
                </button>
                <figcaption>${esc(ph.caption || ph.alt)}</figcaption>
              </figure>`
                  )
                  .join("")}</div>${
                  n.imageCredit
                    ? `<p class="chronicle-credit">${esc(n.imageCredit)}</p>`
                    : ""
                }`
              : n.image
              ? `<figure class="album-fig chronicle-figure"><button class="album-trigger chronicle-single-trigger" type="button" style="${singleSize(n.image)}" aria-label="Enlarge ${esc(
                  n.imageCaption || n.headline || n.text
                )}">${renderPicture(n.image, {
                  alt: n.imageCaption || n.text,
                  loading: "lazy",
                  decoding: "async"
                })}<span class="album-zoom-cue" aria-hidden="true">${ICON_EXPAND}</span></button>${
                  n.imageCaption ? `<figcaption>${esc(n.imageCaption)}</figcaption>` : ""
                }</figure>`
              : ""
          }
        </div>
      </li>`
      )
      .join("\n");

  const content = `
  <section class="sub-hero">
    <div class="container">
      <h1 class="sub-title">News</h1>
    </div>
  </section>

  <section class="monograph-section monograph-section--compact">
    <div class="container">
      <div class="inline-toolbar" role="region" aria-label="Filter news by category">
        <div class="inline-tabs">
          ${newsTabsHtml}
        </div>
        <span id="news-status" class="sr-only" role="status" aria-live="polite"></span>
      </div>

      <section class="news-group-section" id="uw-news-section" aria-label="University of Washington news">
        <ul class="chronicle-list" role="list">
          ${renderRows(uwItems, true)}
        </ul>
      </section>

      <section class="news-group-section" id="prior-news-section">
        <div class="news-prior-head">
          <h2 class="roster-group-title">Prior Honors &amp; Media Highlights (Before UW)</h2>
        </div>
        <ul class="chronicle-list" role="list">
          ${renderRows(priorItems, false)}
        </ul>
      </section>

      <div id="news-empty" class="empty-filter-state" role="status" aria-live="polite">
        <span>No news entries in this category.</span>
      </div>
    </div>
  </section>

  <dialog id="gallery-lightbox" class="lightbox" aria-label="Photograph viewer">
    <div class="lightbox-wrap">
      <img id="lightbox-img" alt="" />
      <div class="lightbox-bar">
        <span id="lightbox-caption" role="status" aria-live="polite"></span>
        <div class="lightbox-controls">
          <span id="lightbox-counter" class="lightbox-counter"></span>
          <button id="lightbox-prev" class="lightbox-btn" type="button" aria-label="Previous photograph">Prev</button>
          <button id="lightbox-next" class="lightbox-btn" type="button" aria-label="Next photograph">Next</button>
          <button id="lightbox-close" class="lightbox-btn" type="button" aria-label="Close viewer">Close</button>
        </div>
      </div>
    </div>
  </dialog>`;

  return renderLayout({
    pageId: "news",
    title: "News",
    description: "News, awards, grants, publications, and media coverage from The Yang Lab at UW.",
    canonicalPath: "/news/",
    content
  });
};

/* ---------- Page 5: Gallery ---------- */
const buildGallery = () => {
  const albumIndexLinks = gallery.collections
    .map(
      (c) =>
        `<a href="#${esc(c.id)}"><span class="gallery-index-date">${esc(c.date)}</span><span class="gallery-index-title">${esc(
          c.title
        )}</span><span class="jump-count">${(c.photos || []).length}</span></a>`
    )
    .join("");

  const sections = gallery.collections
    .map((c, colIdx) => {
      const albumLinks = [];
      if (c.link) {
        albumLinks.push(
          `<a class="editorial-link" href="${esc(c.link.href)}" target="_blank" rel="noopener noreferrer">${esc(
            c.link.label
          )}${ICON_ARROW_EXT}</a>`
        );
      }
      if (c.newsLink) {
        albumLinks.push(
          `<a class="editorial-link" href="${esc(urlPath(c.newsLink.href))}">${esc(
            c.newsLink.label
          )}${ICON_ARROW_RIGHT}</a>`
        );
      }
      const linkHtml = albumLinks.length
        ? `<div class="album-ext-link">${albumLinks.join("")}</div>`
        : "";
      const nPhotos = (c.photos || []).length;
      const countClass =
        c.layout === "grid-8"
          ? " album-photos--grid-8"
          : c.layout === "grid-5"
          ? " album-photos--grid-5"
          : c.layout === "grid-3-banner"
          ? " album-photos--grid-3-banner"
          : nPhotos === 1
          ? " album-photos--count-1"
          : nPhotos === 2
          ? " album-photos--count-2"
          : "";
      const photosHtml = nPhotos
        ? `<div class="album-photos${countClass}">${c.photos
            .map(
              (ph, phIdx) => `
            <figure class="album-fig">
              <button class="album-trigger" type="button" aria-label="Enlarge ${esc(ph.caption || ph.alt)}">
                ${renderPicture(ph.src, {
                  alt: ph.alt,
                  loading: colIdx === 0 && phIdx < 2 ? "eager" : "lazy",
                  decoding: "async",
                  style: `object-position: ${ph.position || "50% 25%"};`
                })}
                <span class="album-zoom-cue" aria-hidden="true">${ICON_EXPAND}</span>
              </button>
              <figcaption>${esc(ph.caption || ph.alt)}</figcaption>
            </figure>`
            )
            .join("")}</div>${
            c.credit ? `<p class="chronicle-credit">${esc(c.credit)}</p>` : ""
          }`
        : "";
      return `
      <section class="album-block" id="${esc(c.id)}">
        <div class="album-date">${esc(c.date)}</div>
        <div>
          <h2 class="album-title">${esc(c.title)}</h2>
          <p class="album-desc">${esc(c.description)}</p>
          ${linkHtml}
          ${photosHtml}
        </div>
      </section>`;
    })
    .join("\n");

  const content = `
  <section class="sub-hero">
    <div class="container">
      <h1 class="sub-title">Gallery</h1>
      <details class="gallery-index">
        <summary class="gallery-index-summary">Browse ${gallery.collections.length} albums</summary>
        <nav class="gallery-index-nav" aria-label="Gallery albums">${albumIndexLinks}</nav>
      </details>
    </div>
  </section>

  <section class="monograph-section monograph-section--tight">
    <div class="container">
      ${sections}
    </div>
  </section>

  <dialog id="gallery-lightbox" class="lightbox" aria-label="Photograph viewer">
    <div class="lightbox-wrap">
      <img id="lightbox-img" alt="" />
      <div class="lightbox-bar">
        <span id="lightbox-caption" role="status" aria-live="polite"></span>
        <div class="lightbox-controls">
          <span id="lightbox-counter" class="lightbox-counter"></span>
          <button id="lightbox-prev" class="lightbox-btn" type="button" aria-label="Previous photograph">Prev</button>
          <button id="lightbox-next" class="lightbox-btn" type="button" aria-label="Next photograph">Next</button>
          <button id="lightbox-close" class="lightbox-btn" type="button" aria-label="Close viewer">Close</button>
        </div>
      </div>
    </div>
  </dialog>`;

  return renderLayout({
    pageId: "gallery",
    title: "Gallery",
    description: "Photographs from The Yang Lab at the University of Washington.",
    canonicalPath: "/gallery/",
    content
  });
};

/* ---------- Page 6: Join ---------- */
const buildJoin = () => {
  const shortTrackLabels = {
    phd: "Ph.D.",
    postdocs: "Postdocs",
    "uw-students": "Students & Visitors"
  };
  const joinJumpLinks = [
    ...join.tracks.map(
      (t) => `<a href="#${esc(t.id)}">${esc(shortTrackLabels[t.id] || t.title)}</a>`
    ),
    `<a href="#mentoring">Culture &amp; Teaching</a>`,
    join.recommendedReading
      ? `<a href="#recommended-reading">${esc(join.recommendedReading.title)}</a>`
      : ""
  ]
    .filter(Boolean)
    .join("");

  const sections = join.tracks
    .map(
      (t) => `
      <section class="join-essay-section" id="${esc(t.id)}">
        <div class="join-essay-kicker">${esc(t.status)}</div>
        <h2 class="join-essay-title">${esc(t.title)}</h2>
        <p>${linkifyJoinText(t.summary)}</p>
        <p>${linkifyJoinText(t.details)}</p>
        ${
          (t.links || []).length
            ? `<div class="join-essay-links">${t.links
                .map((l) => {
                  const isExt = /^https?:/i.test(l.href);
                  const extAttr = isExt ? ' target="_blank" rel="noopener noreferrer"' : "";
                  const arrow = isExt ? ICON_ARROW_EXT : ICON_ARROW_RIGHT;
                  return `<a class="editorial-link" href="${esc(l.href)}"${extAttr}>${esc(l.label)}${arrow}</a>`;
                })
                .join("")}</div>`
            : ""
        }
      </section>`
    )
    .join("\n");

  const sidebarPhoto = "assets/images/gallery-showcase-2026-3.jpg";
  const content = `
  <section class="sub-hero">
    <div class="container">
      <h1 class="sub-title">${esc(join.headline)}</h1>
      <p class="sub-lead">${esc(join.intro)}</p>
      <nav class="sub-jump-nav" aria-label="Opportunities">${joinJumpLinks}</nav>
    </div>
  </section>

  <section class="monograph-section monograph-section--compact">
    <div class="container join-layout">
      <div class="join-tracks">
        ${sections}
        <section class="join-essay-section" id="mentoring">
          <div class="join-essay-kicker">Culture &amp; Teaching</div>
          <h2 class="join-essay-title">${esc(join.teachingHighlight.title)}</h2>
          <p>${esc(join.teachingHighlight.text)}</p>
        </section>${
          join.recommendedReading
            ? `
        <section class="join-essay-section" id="recommended-reading">
          <div class="join-essay-kicker">${esc(join.recommendedReading.kicker)}</div>
          <h2 class="join-essay-title">${esc(join.recommendedReading.title)}</h2>
          <p>${esc(join.recommendedReading.text)}</p>
          ${
            join.recommendedReading.primaryLink
              ? `<div class="join-essay-links"><a class="editorial-link" href="${esc(
                  join.recommendedReading.primaryLink.href
                )}" target="_blank" rel="noopener noreferrer">${esc(
                  join.recommendedReading.primaryLink.label
                )}${ICON_ARROW_EXT}</a></div>`
              : ""
          }
          ${
            (join.recommendedReading.featuredLinks || []).length
              ? `<div class="join-reading-list"><span class="join-reading-label">${esc(
                  join.recommendedReading.featuredLabel || "Selected essays:"
                )}</span>${join.recommendedReading.featuredLinks
                  .map(
                    (l) =>
                      `<a href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(
                        l.label
                      )}${ICON_ARROW_EXT}</a>`
                  )
                  .join("")}</div>`
              : ""
          }
        </section>`
            : ""
        }
      </div>

      <aside class="join-sidebar">
        <div class="join-sidebar-block">
          <h2 class="join-sidebar-label">Direct Inquiries</h2>
          <p>${linkifyEmail(join.applicationNote)}</p>
          <p class="join-sidebar-action">
            <span class="email-copy-cluster">
              <a class="editorial-link" href="mailto:${esc(site.email)}">${esc(site.email)}</a>
              <button class="micro-copy-btn" type="button" data-copy-text="${esc(site.email)}" aria-label="Copy email address ${esc(site.email)}">Copy</button>
              <span class="sr-only" role="status" aria-live="polite" data-copy-status></span>
            </span>
          </p>
        </div>
        <div class="join-sidebar-block">
          <h2 class="join-sidebar-label">Location</h2>
          <p>${site.addressLines.map(esc).join("<br />")}</p>
          ${
            site.links.nanoesMap
              ? `<p class="join-sidebar-action"><a class="editorial-link" href="${esc(
                  site.links.nanoesMap
                )}" target="_blank" rel="noopener noreferrer">View on Map${ICON_ARROW_EXT}</a></p>`
              : ""
          }
        </div>
        <div class="join-sidebar-block">
          <figure class="join-sidebar-photo">
            ${renderPicture(sidebarPhoto, { alt: "Yang Lab students at the UW MSE Research & Industry Showcase", loading: "lazy", decoding: "async" })}
            <figcaption>Yang Lab students, UW MSE Showcase</figcaption>
          </figure>
        </div>
      </aside>
    </div>
  </section>`;

  return renderLayout({
    pageId: "join",
    title: "Join",
    description: "Ph.D., postdoctoral, master's, undergraduate, and visiting opportunities in The Yang Lab at the University of Washington.",
    canonicalPath: "/join/",
    content
  });
};

/* ---------- RSS 2.0 Feed for Lab News (Stable Content-Hashed GUIDs & RFC-822 pubDate) ---------- */
const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
};
const toRfc822Date = (dateStr = "", fallbackYear = 2026, isoDate = "") => {
  if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const [y, m, d] = isoDate.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toUTCString();
  }
  const m = String(dateStr).trim().match(/^([A-Za-z]{3})\s+(\d{4})$/);
  if (m && m[1].toLowerCase() in MONTHS) {
    return new Date(Date.UTC(Number(m[2]), MONTHS[m[1].toLowerCase()], 1, 12, 0, 0)).toUTCString();
  }
  const ym = String(dateStr).trim().match(/^(\d{4})$/);
  const yr = ym ? Number(ym[1]) : Number(fallbackYear) || 2026;
  return new Date(Date.UTC(yr, 0, 1, 12, 0, 0)).toUTCString();
};

const buildRssFeed = () => {
  const dateMs = (n) => Date.parse(toRfc822Date(n.date, n.year, n.isoDate || ""));
  const itemsXml = [...news]
    .sort((a, b) => dateMs(b) - dateMs(a))
    .slice(0, 20)
    .map((n) => {
      const localUrl = n.id ? `${site.domain}/news/#${n.id}` : `${site.domain}/news/`;
      const guid = n.feedGuid || `${site.domain}/news/#${n.id}`;
      const pubDate = toRfc822Date(n.date, n.year, n.isoDate || "");
      const rssTitle = n.headline
        ? `[${n.date}] ${n.headline}`
        : `[${n.date}] ${n.category}: ${n.text.slice(0, 110)}${n.text.length > 110 ? "..." : ""}`;
      const linkSummary = (n.links || [])
        .map((l) => {
          const href = /^https?:/i.test(l.href) ? l.href : `${site.domain}${l.href}`;
          return `${l.label}: ${href}`;
        })
        .join(" | ");
      const descText = linkSummary ? `${n.text} (${linkSummary})` : n.text;
      return `    <item>
      <title>${xmlEsc(rssTitle)}</title>
      <link>${xmlEsc(localUrl)}</link>
      <guid isPermaLink="false">${xmlEsc(guid)}</guid>
      <pubDate>${xmlEsc(pubDate)}</pubDate>
      <category>${xmlEsc(n.category)}</category>
      <description>${xmlEsc(descText)}</description>
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xmlEsc(site.labName)} - News</title>
    <link>${xmlEsc(site.domain + "/news/")}</link>
    <atom:link href="${xmlEsc(site.domain + "/feed.xml")}" rel="self" type="application/rss+xml" />
    <description>${xmlEsc(site.metaDescription)}</description>
    <language>en-us</language>
${itemsXml}
  </channel>
</rss>
`;
};

/* ---------- Legacy Wix URL Redirects ---------- */
const buildRedirect = (target) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="refresh" content="0; url=${esc(urlPath(target))}" />
  <link rel="canonical" href="${esc(site.domain + target)}" />
  <title>Redirecting - ${esc(site.labName)}</title>
</head>
<body>
  <p>Redirecting to <a href="${esc(urlPath(target))}">${esc(target)}</a>...</p>
</body>
</html>
`;

/* ---------- Atomic Staging & Full-Bundle Quality Gate ---------- */
fs.rmSync(TMP_DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(TMP_DIST, "assets/images"), { recursive: true });

fs.copyFileSync(path.join(SRC_DIR, "styles.css"), path.join(TMP_DIST, "assets/styles.css"));
fs.copyFileSync(path.join(SRC_DIR, "app.js"), path.join(TMP_DIST, "assets/app.js"));
for (const rootAsset of ["favicon.svg", "apple-touch-icon.png", "site.webmanifest"]) {
  const srcA = path.join(ASSETS_DIR, rootAsset);
  if (fs.existsSync(srcA)) {
    fs.copyFileSync(srcA, path.join(TMP_DIST, "assets", rootAsset));
  }
}
const fontsSrcDir = path.join(ASSETS_DIR, "fonts");
if (fs.existsSync(fontsSrcDir)) {
  fs.mkdirSync(path.join(TMP_DIST, "assets/fonts"), { recursive: true });
  for (const fontFile of fs.readdirSync(fontsSrcDir).filter((f) => f.endsWith(".woff2"))) {
    fs.copyFileSync(path.join(fontsSrcDir, fontFile), path.join(TMP_DIST, "assets/fonts", fontFile));
  }
}

const writePage = (relPath, html) => {
  const full = path.join(TMP_DIST, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html, "utf8");
};

const pageOutputs = [
  ["index.html", buildHome()],
  ["team/index.html", buildTeam()],
  ["publications/index.html", buildPublications()],
  ["news/index.html", buildNews()],
  ["gallery/index.html", buildGallery()],
  ["join/index.html", buildJoin()]
];
for (const [relP, html] of pageOutputs) writePage(relP, html);

// Copy ONLY referenced image assets (prevents any unreferenced legacy images from shipping publicly)
const referencedImgs = new Set([site.heroImage, site.ogImage].filter(Boolean));
for (const [, html] of pageOutputs) {
  for (const m of html.matchAll(/assets\/images\/[a-zA-Z0-9._-]+/g)) {
    referencedImgs.add(m[0]);
  }
}
for (const relImg of referencedImgs) {
  const bn = path.basename(relImg);
  const srcF = path.join(ASSETS_DIR, "images", bn);
  if (fs.existsSync(srcF) && fs.statSync(srcF).isFile()) {
    fs.copyFileSync(srcF, path.join(TMP_DIST, "assets/images", bn));
  }
}

writePage("team-3/index.html", buildRedirect("/team/"));
writePage("media/index.html", buildRedirect("/news/"));
writePage("about-1/index.html", buildRedirect("/gallery/"));
writePage("contact-3/index.html", buildRedirect("/join/"));
writePage("research/index.html", buildRedirect("/publications/"));

writePage(
  "404.html",
  renderLayout({
    pageId: "404",
    title: "Page Not Found",
    description: "The requested page on The Yang Lab website could not be found.",
    canonicalPath: "",
    noindex: true,
    content: `<section class="monograph-section"><div class="container"><h1 class="sub-title">Page not found</h1><p class="sub-lead">The page you requested has moved or does not exist.</p><div class="mission-links not-found-action"><a class="editorial-link" href="${urlPath(
      "/"
    )}">Home${ICON_ARROW_RIGHT}</a><a class="editorial-link" href="${urlPath(
      "/publications/"
    )}">Publications${ICON_ARROW_RIGHT}</a><a class="editorial-link" href="${urlPath(
      "/team/"
    )}">Team${ICON_ARROW_RIGHT}</a><a class="editorial-link" href="${urlPath(
      "/join/"
    )}">Join the Lab${ICON_ARROW_RIGHT}</a></div></div></section>`
  })
);

fs.writeFileSync(path.join(TMP_DIST, ".nojekyll"), "");
if (!BASE) {
  fs.writeFileSync(path.join(TMP_DIST, "CNAME"), "www.quansanyang.com\n");
}
fs.writeFileSync(
  path.join(TMP_DIST, "robots.txt"),
  `User-agent: *\nAllow: /\nSitemap: ${site.domain}/sitemap.xml\n`
);

const sitemapUrls = ["/", "/team/", "/publications/", "/news/", "/gallery/", "/join/"];
fs.writeFileSync(
  path.join(TMP_DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls
    .map((u) => `  <url><loc>${site.domain}${u}</loc></url>`)
    .join("\n")}\n</urlset>\n`
);
fs.writeFileSync(path.join(TMP_DIST, "feed.xml"), buildRssFeed(), "utf8");

/* Hardened Quality Gate across ALL emitted artifacts (zero hardcoded personal names) */
const walkFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) =>
    ent.isDirectory() ? walkFiles(path.join(dir, ent.name)) : [path.join(dir, ent.name)]
  );

const NON_ASCII_DASH =
  /[\u00AD\u2010-\u2015\u2212\u2E3A\u2E3B\uFE58\uFE63\uFF0D]|&(?:ndash|mdash|minus|shy|#173|#8211|#8212|#x00ad|#x2013|#x2014);/i;

const violations = [];
const pageIdsByRoute = new Map();

for (const filePath of walkFiles(TMP_DIST).filter((f) =>
  /\.(html|css|js|xml|txt|svg|webmanifest)$/i.test(f)
)) {
  const rel = path.relative(TMP_DIST, filePath);
  const txt = fs.readFileSync(filePath, "utf8");
  if (NON_ASCII_DASH.test(txt)) violations.push(`${rel}: contains non-ASCII dash, soft hyphen, or dash entity`);
  if (/mailto:[^"']*mit\.edu/i.test(txt)) violations.push(`${rel}: contains legacy mit.edu mailto`);
  if (/fonts\.(?:googleapis|gstatic)\.com/i.test(txt)) violations.push(`${rel}: contains external Google Fonts dependency`);
  if (
    rel.endsWith(".html") &&
    !rel.startsWith("team-3") &&
    !rel.startsWith("media") &&
    !rel.startsWith("about-1") &&
    !rel.startsWith("contact-3") &&
    !rel.startsWith("research")
  ) {
    const route = rel === "index.html" ? "/" : `/${rel.replace(/index\.html$/, "")}`;
    const idSet = new Set();
    for (const m of txt.matchAll(/\bid="([^"]+)"/g)) {
      if (idSet.has(m[1])) violations.push(`${rel}: duplicate id="${m[1]}"`);
      idSet.add(m[1]);
    }
    pageIdsByRoute.set(route, idSet);

    // Verify all referenced local assets (including cache-busted ?v= URLs) exist in TMP_DIST
    for (const m of txt.matchAll(/(?:src|srcset|href)="(\/assets\/[^"?#]+)(?:[?#][^"]*)?"/g)) {
      const targetFile = path.join(TMP_DIST, m[1].replace(/^\/+/, ""));
      if (!fs.existsSync(targetFile)) {
        violations.push(`${rel}: missing referenced local asset ${m[1]}`);
      }
    }

    const imgTags = txt.match(/<img\b[^>]*>/gi) || [];
    for (const tag of imgTags) {
      if (tag.includes('id="lightbox-img"')) continue;
      if (!/\bwidth="/i.test(tag) || !/\bheight="/i.test(tag)) {
        violations.push(`${rel}: img missing explicit width/height -> ${tag.slice(0, 90)}`);
      }
    }
  }
}

// Verify all internal cross-page #fragment links resolve to real IDs
for (const [relP, html] of pageOutputs) {
  const curRoute = relP === "index.html" ? "/" : `/${relP.replace(/index\.html$/, "")}`;
  for (const m of html.matchAll(/\bhref="([^"]*#[^"]+)"/g)) {
    const href = m[1];
    if (/^https?:|^mailto:/i.test(href)) continue;
    const [rawPath, frag] = href.split("#");
    const targetRoute = rawPath ? (rawPath.endsWith("/") ? rawPath : `${rawPath}/`) : curRoute;
    const idSet = pageIdsByRoute.get(targetRoute);
    if (!idSet || !idSet.has(frag)) {
      violations.push(`${relP}: broken internal fragment link ${href}`);
    }
  }
}

// Verify required root assets, fonts, and OG image exist in TMP_DIST
for (const reqRel of [
  "assets/favicon.svg",
  "assets/apple-touch-icon.png",
  "assets/site.webmanifest",
  "assets/fonts/cormorant-garamond-latin.woff2",
  "assets/fonts/source-sans-3-latin.woff2",
  site.ogImage,
  site.heroImage,
  site.heroImageWebp
].filter(Boolean)) {
  if (!fs.existsSync(path.join(TMP_DIST, reqRel))) {
    violations.push(`missing required asset in dist: ${reqRel}`);
  }
}

// Structural & data integrity assertions
const expectedNav = "Home|Team|Publications|News|Gallery|Join";
if (site.nav.map((n) => n.label).join("|") !== expectedNav) {
  violations.push(`nav mismatch: got ${site.nav.map((n) => n.label).join("|")}`);
}
const allMembers = team.groups.flatMap((g) => g.members);
const incomingCount = allMembers.filter((m) => m.status === "incoming").length;
const activeCount = 1 + allMembers.length - incomingCount;
const alumniCount = (team.alumni || []).length;
if (activeCount !== 19 || incomingCount !== 1 || alumniCount !== 8) {
  violations.push(
    `roster mismatch: active=${activeCount}, incoming=${incomingCount}, alumni=${alumniCount}`
  );
}
if (new Set(bibtexKeyMap.values()).size !== publications.length) {
  violations.push("duplicate BibTeX citation keys detected");
}
const pubSlugs = new Set();
const pubDois = new Set();
for (const p of publications) {
  if (/[,.]\s*$/.test(p.title)) violations.push(`pub #${p.number}: trailing punctuation in title`);
  if (!p.slug) violations.push(`pub #${p.number}: missing slug`);
  else if (pubSlugs.has(p.slug)) violations.push(`pub #${p.number}: duplicate slug ${p.slug}`);
  else pubSlugs.add(p.slug);
  if (!p.doi) violations.push(`pub #${p.number}: missing DOI`);
  else if (/\.(short|full|abstract)$/i.test(p.doi)) {
    violations.push(`pub #${p.number}: malformed DOI ${p.doi}`);
  } else if (pubDois.has(p.doi.toLowerCase())) {
    violations.push(`pub #${p.number}: duplicate DOI ${p.doi}`);
  } else pubDois.add(p.doi.toLowerCase());
  const pt = p.publicationType || "journal";
  if ((pt === "journal" || pt === "abstract") && (!p.volume || (!p.pages && !p.articleNumber))) {
    violations.push(`pub #${p.number}: missing volume or pages/articleNumber`);
  }
  if ((pt === "conference" || pt === "presentation") && !p.paperId && !p.pages) {
    violations.push(`pub #${p.number}: missing conference paperId/pages`);
  }
}
for (const h of highlights) {
  if (!h.pubSlug || !pubSlugs.has(h.pubSlug)) {
    violations.push(`highlight ${h.id}: invalid pubSlug ${h.pubSlug}`);
  }
}
const newsIds = new Set();
const feedGuids = new Set();
for (const n of news) {
  if (!n.id || newsIds.has(n.id)) violations.push(`news: missing or duplicate id ${n.id}`);
  else newsIds.add(n.id);
  const g = n.feedGuid || `${site.domain}/news/#${n.id}`;
  if (feedGuids.has(g)) violations.push(`news: duplicate feedGuid ${g}`);
  else feedGuids.add(g);
}

if (violations.length) {
  fs.rmSync(TMP_DIST, { recursive: true, force: true });
  console.error("QUALITY GATE FAILED:\n" + violations.join("\n"));
  process.exit(1);
}

const OLD_DIST = path.join(__dirname, ".dist_old");
fs.rmSync(OLD_DIST, { recursive: true, force: true });
if (fs.existsSync(DIST_DIR)) fs.renameSync(DIST_DIR, OLD_DIST);
fs.renameSync(TMP_DIST, DIST_DIR);
fs.rmSync(OLD_DIST, { recursive: true, force: true });
console.log(
  `Built v3.2 Seattle Monograph (6 pages + 5 redirects + RSS feed + SVG favicon + 1200x630 OG, ${publications.length} complete BibTeX/DOI/locator records, ${activeCount} active + ${incomingCount} incoming + ${alumniCount} ${alumniCount === 1 ? "alumnus" : "alumni"}). Quality gate: PASS.`
);
