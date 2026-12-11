#!/usr/bin/env node
/**
 * Zero-dependency static site generator for The Yang Lab (University of Washington MSE) - v3.0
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
  const authorsList = p.authors
    .replace(/\*/g, "")
    .split(/\s*,\s*/)
    .filter(Boolean);
  const pType = p.publicationType || "journal";
  const entryType =
    pType === "conference" ? "inproceedings" : pType === "preprint" ? "misc" : "article";
  const venueField =
    pType === "conference" ? "booktitle" : pType === "preprint" ? "howpublished" : "journal";

  const lines = [
    `@${entryType}{${key},`,
    `  author = {${authorsList.join(" and ")}},`,
    `  title = {${protectBibtexTitle(p.title)}},`,
    `  ${venueField} = {${texEscape(p.venue)}},`,
    `  year = {${p.year}},`
  ];
  if (p.doi) lines.push(`  doi = {${p.doi}},`);
  if (p.url) lines.push(`  url = {${p.url}}`);
  lines.push("}");
  return lines.join("\n");
};

const makePlainCitation = (p) => {
  const doiTail = p.doi ? ` https://doi.org/${p.doi}` : p.url ? ` ${p.url}` : "";
  return `${p.authors.replace(/\*/g, "")}. "${p.title}." ${p.venue} (${p.year}).${doiTail}`;
};

const linkifyEmail = (text) =>
  esc(text).replace(
    /\b([a-zA-Z0-9._%+-]+@uw\.edu)\b/g,
    '<a class="prose-link" href="mailto:$1">$1</a>'
  );

const renderLayout = ({ pageId, title, description, canonicalPath, content }) => {
  const fullTitle = pageId === "home" ? site.titleSuffix : `${title} | ${site.titleSuffix}`;
  const desc = description || site.metaDescription;
  const canonicalUrl = `${site.domain}${canonicalPath}`;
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
      ? `\n  <script type="application/ld+json">${JSON.stringify({
          "@context": "https://schema.org",
          "@type": "ResearchOrganization",
          name: site.labName,
          url: site.domain,
          email: site.email,
          image: `${site.domain}/${ogImgRel}`,
          parentOrganization: {
            "@type": "CollegeOrUniversity",
            name: site.institution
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

  return `<!DOCTYPE html>
<html lang="en" id="top">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#fcfbf9" />
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(desc)}" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <meta property="og:site_name" content="${esc(site.labName)}" />
  <meta property="og:title" content="${esc(fullTitle)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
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
  <link rel="stylesheet" href="${urlPath("assets/styles.css")}?v=${CSS_VER}" />${orgJsonLd}
</head>
<body>
  <a class="skip-link" href="#main">Skip to main content</a>

  <header id="site-header" class="site-header">
    <div class="container header-inner">
      <a class="brand" href="${urlPath("/")}" aria-label="${esc(site.labName)} Home">
        <img class="brand-mark" src="${urlPath("assets/images/uw-logo.png")}" alt="University of Washington W" width="36" height="25" decoding="async" />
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

  <main id="main">
    <p class="print-masthead" aria-hidden="true">${esc(site.labName)} - ${esc(site.department)}, ${esc(site.institution)} (${esc(site.domain)})</p>
    ${content}
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <div class="footer-brand-row">
            <img src="${urlPath("assets/images/uw-logo.png")}" alt="University of Washington" width="34" height="24" loading="lazy" decoding="async" />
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
      return `
      <a class="plate-item" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer">
        <div class="plate-stage">
          <span class="plate-index" aria-hidden="true">${idxStr}</span>
          <span class="plate-ext-cue" aria-hidden="true">${ICON_ARROW_EXT}</span>
          <img src="${urlPath(h.image)}" alt=""${dimAttrs(h.image)} loading="lazy" decoding="async" />
        </div>
        <div class="plate-kicker">${esc(h.kicker)}</div>
        <div class="plate-venue">${esc(h.venue)}<span>${esc(h.year)}</span></div>
        <h3 class="plate-title">${esc(h.title)}</h3>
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
          <p class="chronicle-text"><span class="chronicle-cat">${esc(n.category)}</span>${esc(n.text)}</p>
          ${renderChronicleLinks(n.links)}
        </div>
      </li>`
    )
    .join("\n");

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
          <img class="hero-plate-img" src="${assetImgUrl(site.heroImage)}" alt="${esc(site.heroImageCaption)}"${dimAttrs(site.heroImage)} fetchpriority="high" decoding="sync" />
        </div>
        <figcaption class="hero-plate-caption">${esc(site.heroImageCaption)}</figcaption>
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

  const jumpLinks = [
    ...team.groups.map(
      (g) =>
        `<a href="#${esc(g.id)}">${esc(g.shortLabel || g.title)}<span class="jump-count">${g.members.length}</span></a>`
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
                <img class="person-photo${m.whiteBg ? " person-photo--white-bg" : ""}" src="${urlPath(
                m.photo
              )}" alt="${esc(m.name)}"${dimAttrs(m.photo)} loading="lazy" decoding="async" style="object-position: ${esc(
                m.photoPosition || "50% 20%"
              )};" />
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
          <span class="roster-group-count">${g.members.length} ${g.members.length === 1 ? "member" : "members"}</span>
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
      <article class="pi-spread">
        <div class="pi-portrait-frame">
          <img class="pi-portrait" src="${assetImgUrl(pi.photo)}" alt="${esc(pi.name)}"${dimAttrs(pi.photo)} fetchpriority="high" decoding="sync" />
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
            </span>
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

  return renderLayout({
    pageId: "team",
    title: "Team",
    description: "Meet Principal Investigator Prof. Quansan Yang and the members of The Yang Lab at the University of Washington.",
    canonicalPath: "/team/",
    content
  });
};

/* ---------- Page 3: Publications ---------- */
const buildPublications = () => {
  const years = Array.from(new Set(publications.map((p) => p.year))).sort((a, b) => b - a);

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
              : p.publicationType === "conference"
              ? "Proceedings"
              : "Article";
          const searchBlob = `${p.title} ${p.authors} ${p.venue} ${p.year} ${p.topic} ${p.doi || ""}`;
          return `
          <li class="bib-entry" data-year="${p.year}" data-topic="${esc(p.topic)}" data-first="${
            p.firstOrCoFirst ? "true" : "false"
          }" data-search="${esc(searchBlob)}">
            <div class="bib-num">${p.number}.</div>
            <div>
              <h3 class="bib-title"><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(
            p.title
          )}</a></h3>
              <p class="bib-authors">${formatAuthors(p.authors)}</p>
              <div class="bib-meta-line">
                <span class="bib-venue">${esc(p.venue)}, ${p.year}</span>
                <span class="bib-actions">
                  <a class="bib-text-link" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${linkLabel}${ICON_ARROW_EXT}</a>
                  <button class="bib-text-link" type="button" data-bibtex="${esc(bib)}" data-bibkey="${esc(
            bibKey
          )}" data-plain-cite="${esc(plainCite)}">BibTeX</button>
                </span>
                ${pressHtml}
              </div>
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
        <p class="sub-lead">Journal articles, reviews, preprints, and conference contributions (*&nbsp;denotes equal contribution). Full citation metrics are updated continuously on <a class="prose-link" href="${esc(
          site.links.googleScholar
        )}" target="_blank" rel="noopener noreferrer">Google Scholar</a>.</p>
      </div>
      <a class="pub-cover-aside" href="https://www.nature.com/natelectron/volumes/5/issues/8" target="_blank" rel="noopener noreferrer">
        <img src="${urlPath(coverPath)}" alt="Nature Electronics August 2022 issue cover"${dimAttrs(coverPath)} decoding="async" />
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
          <button id="pub-first-toggle" class="tab-toggle-btn" type="button" aria-pressed="false">First / Co-First only</button>
          <input id="pub-search" class="minimal-input" type="search" placeholder="Search title, author, journal, DOI..." aria-label="Search publications" />
          <select id="pub-year" class="minimal-select" aria-label="Filter by year">
            <option value="all">All years</option>
            ${years.map((y) => `<option value="${y}">${y}</option>`).join("")}
          </select>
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
    description: "Complete list of journal articles, reviews, preprints, and conference contributions by Prof. Quansan Yang and The Yang Lab.",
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

  const renderRows = (list) =>
    list
      .map(
        (n) => `
      <li class="chronicle-row" data-cat="${esc(n.category)}">
        <div class="chronicle-date">${esc(n.date)}</div>
        <div>
          <p class="chronicle-text"><span class="chronicle-cat">${esc(n.category)}</span>${esc(n.text)}</p>
          ${renderChronicleLinks(n.links)}
          ${
            (n.images || []).length
              ? `<div class="chronicle-gallery chronicle-gallery--count-${n.images.length}">${n.images
                  .map(
                    (ph) => `<figure class="album-fig chronicle-gallery-fig">
                <button class="album-trigger chronicle-gallery-trigger" type="button" aria-label="Enlarge ${esc(
                  ph.caption || ph.alt
                )}">
                  <img src="${urlPath(ph.src)}" alt="${esc(ph.alt)}"${dimAttrs(
                      ph.src
                    )} loading="lazy" decoding="async" style="object-position: ${esc(
                      ph.position || "50% 35%"
                    )};" />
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
              ? `<figure class="chronicle-figure"><img src="${urlPath(n.image)}" alt="${esc(
                  n.imageCaption || n.text
                )}"${dimAttrs(n.image)} loading="lazy" decoding="async" />${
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
      </div>

      <section class="news-group-section" id="uw-news-section" aria-label="University of Washington news">
        <ul class="chronicle-list">
          ${renderRows(uwItems)}
        </ul>
      </section>

      <section class="news-group-section" id="prior-news-section">
        <div class="news-prior-head">
          <h2 class="roster-group-title">Prior Honors &amp; Media Highlights (Before UW)</h2>
        </div>
        <ul class="chronicle-list">
          ${renderRows(priorItems)}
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
        <span id="lightbox-caption"></span>
        <div class="lightbox-controls">
          <span id="lightbox-counter" class="lightbox-counter"></span>
          <button id="lightbox-prev" class="lightbox-btn" type="button" aria-label="Previous photograph">Prev</button>
          <button id="lightbox-next" class="lightbox-btn" type="button" aria-label="Next photograph">Next</button>
          <button id="lightbox-close" class="lightbox-btn" type="button">Close</button>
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
  const sections = gallery.collections
    .map((c) => {
      const linkHtml = c.link
        ? `<div class="album-ext-link"><a class="editorial-link" href="${esc(
            c.link.href
          )}" target="_blank" rel="noopener noreferrer">${esc(c.link.label)}${ICON_ARROW_EXT}</a></div>`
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
              (ph) => `
            <figure class="album-fig">
              <button class="album-trigger" type="button" aria-label="Enlarge ${esc(ph.caption || ph.alt)}">
                <img src="${urlPath(ph.src)}" alt="${esc(ph.alt)}"${dimAttrs(ph.src)} loading="lazy" decoding="async" style="object-position: ${esc(
                ph.position || "50% 25%"
              )};" />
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
        <span id="lightbox-caption"></span>
        <div class="lightbox-controls">
          <span id="lightbox-counter" class="lightbox-counter"></span>
          <button id="lightbox-prev" class="lightbox-btn" type="button" aria-label="Previous photograph">Prev</button>
          <button id="lightbox-next" class="lightbox-btn" type="button" aria-label="Next photograph">Next</button>
          <button id="lightbox-close" class="lightbox-btn" type="button">Close</button>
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
  const sections = join.tracks
    .map(
      (t) => `
      <section class="join-essay-section">
        <div class="join-essay-kicker">${esc(t.status)}</div>
        <h2 class="join-essay-title">${esc(t.title)}</h2>
        <p>${linkifyEmail(t.summary)}</p>
        <p>${linkifyEmail(t.details)}</p>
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
    </div>
  </section>

  <section class="monograph-section monograph-section--compact">
    <div class="container join-layout">
      <aside class="join-sidebar">
        <div class="join-sidebar-block">
          <h2 class="join-sidebar-label">Direct Inquiries</h2>
          <p>${linkifyEmail(join.applicationNote)}</p>
          <p class="join-sidebar-action">
            <span class="email-copy-cluster">
              <a class="editorial-link" href="mailto:${esc(site.email)}">${esc(site.email)}</a>
              <button class="micro-copy-btn" type="button" data-copy-text="${esc(site.email)}" aria-label="Copy email address ${esc(site.email)}">Copy</button>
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
            <img src="${urlPath(sidebarPhoto)}" alt="Yang Lab students at the UW MSE Research & Industry Showcase"${dimAttrs(sidebarPhoto)} loading="lazy" decoding="async" />
            <figcaption>Yang Lab students, UW MSE Showcase</figcaption>
          </figure>
        </div>
      </aside>

      <div>
        ${sections}
        <section class="join-essay-section">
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
const toRfc822Date = (dateStr = "", fallbackYear = 2026) => {
  const m = String(dateStr).trim().match(/^([A-Za-z]{3})\s+(\d{4})$/);
  if (m && m[1].toLowerCase() in MONTHS) {
    return new Date(Date.UTC(Number(m[2]), MONTHS[m[1].toLowerCase()], 1, 12, 0, 0)).toUTCString();
  }
  const ym = String(dateStr).trim().match(/^(\d{4})$/);
  const yr = ym ? Number(ym[1]) : Number(fallbackYear) || 2026;
  return new Date(Date.UTC(yr, 0, 1, 12, 0, 0)).toUTCString();
};

const buildRssFeed = () => {
  const itemsXml = news
    .slice(0, 20)
    .map((n) => {
      const link = n.links && n.links[0] ? n.links[0].href : `${site.domain}/news/`;
      const stableHash = crypto
        .createHash("sha256")
        .update(`${n.date}|${n.category}|${n.text}`)
        .digest("hex")
        .slice(0, 12);
      const guid = `${site.domain}/news/#item-${stableHash}`;
      const pubDate = toRfc822Date(n.date, n.year);
      return `    <item>
      <title>${xmlEsc(`[${n.date}] ${n.category}: ${n.text.slice(0, 110)}${n.text.length > 110 ? "..." : ""}`)}</title>
      <link>${xmlEsc(link)}</link>
      <guid isPermaLink="false">${xmlEsc(guid)}</guid>
      <pubDate>${xmlEsc(pubDate)}</pubDate>
      <category>${xmlEsc(n.category)}</category>
      <description>${xmlEsc(n.text)}</description>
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

writePage(
  "404.html",
  renderLayout({
    pageId: "404",
    title: "Page Not Found",
    canonicalPath: "/404.html",
    content: `<section class="monograph-section"><div class="container"><h1 class="sub-title">Page not found</h1><p class="sub-lead">The page you requested has moved or does not exist.</p><p class="not-found-action"><a class="editorial-link" href="${urlPath(
      "/"
    )}">Return to Home${ICON_ARROW_RIGHT}</a></p></div></section>`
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
  /[\u2010-\u2015\u2212\u2E3A\u2E3B\uFE58\uFE63\uFF0D]|&(?:ndash|mdash|minus|#8211|#8212|#x2013|#x2014);/i;

const violations = [];
for (const filePath of walkFiles(TMP_DIST).filter((f) =>
  /\.(html|css|js|xml|txt|svg|webmanifest)$/i.test(f)
)) {
  const rel = path.relative(TMP_DIST, filePath);
  const txt = fs.readFileSync(filePath, "utf8");
  if (NON_ASCII_DASH.test(txt)) violations.push(`${rel}: contains non-ASCII dash or dash entity`);
  if (/mailto:[^"']*mit\.edu/i.test(txt)) violations.push(`${rel}: contains legacy mit.edu mailto`);
  if (/fonts\.(?:googleapis|gstatic)\.com/i.test(txt)) violations.push(`${rel}: contains external Google Fonts dependency`);
  // Verify every content <img> in main HTML has explicit width & height (zero-CLS gate)
  if (rel.endsWith(".html") && !rel.startsWith("team-3") && !rel.startsWith("media") && !rel.startsWith("about-1") && !rel.startsWith("contact-3")) {
    const imgTags = txt.match(/<img\b[^>]*>/gi) || [];
    for (const tag of imgTags) {
      if (tag.includes('id="lightbox-img"')) continue;
      if (!/\bwidth="/i.test(tag) || !/\bheight="/i.test(tag)) {
        violations.push(`${rel}: img missing explicit width/height -> ${tag.slice(0, 90)}`);
      }
    }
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
for (const p of publications) {
  if (/[,.]\s*$/.test(p.title)) violations.push(`pub #${p.number}: trailing punctuation in title`);
  if (p.doi && /\.(short|full|abstract)$/i.test(p.doi)) {
    violations.push(`pub #${p.number}: malformed DOI ${p.doi}`);
  }
}

if (violations.length) {
  fs.rmSync(TMP_DIST, { recursive: true, force: true });
  console.error("QUALITY GATE FAILED:\n" + violations.join("\n"));
  process.exit(1);
}

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.renameSync(TMP_DIST, DIST_DIR);
console.log(
  `Built v3.0 Seattle Monograph (6 pages + 4 redirects + RSS feed + SVG favicon + 1200x630 OG, ${publications.length} unique BibTeX keys, ${activeCount} active + ${incomingCount} incoming + ${alumniCount} ${alumniCount === 1 ? "alumnus" : "alumni"}). Quality gate: PASS.`
);
