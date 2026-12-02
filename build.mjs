#!/usr/bin/env node
/**
 * Zero-dependency static site generator for The Yang Lab (University of Washington MSE) - v2.1
 * Editorial Monograph Architecture ("Seattle Monograph").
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

const urlPath = (p) => {
  if (!p) return BASE || "/";
  if (/^https?:\/\/|^mailto:/i.test(p)) return p;
  const clean = p.startsWith("/") ? p : "/" + p;
  return `${BASE}${clean}`;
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
  const firstWord = (p.title.split(/\s+/).find((w) => w.replace(/[^a-zA-Z0-9]/g, "").length > 3) || "paper")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
  const baseKey = `${firstLast}${p.year}${firstWord}`;
  const count = usedBibKeys.get(baseKey) || 0;
  usedBibKeys.set(baseKey, count + 1);
  const key = count === 0 ? baseKey : `${baseKey}${String.fromCharCode(97 + count)}`;
  bibtexKeyMap.set(p.number, key);
}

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
    `  author       = {${authorsList.join(" and ")}},`,
    `  title        = {${texEscape(p.title)}},`,
    `  ${venueField.padEnd(12)} = {${texEscape(p.venue)}},`,
    `  year         = {${p.year}},`
  ];
  if (p.doi) lines.push(`  doi          = {${p.doi}},`);
  if (p.url) lines.push(`  url          = {${p.url}}`);
  lines.push("}");
  return lines.join("\n");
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
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(desc)}" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <meta property="og:title" content="${esc(fullTitle)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:image" content="${esc(site.domain + "/" + site.heroImage)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/png" href="${urlPath("assets/images/uw-logo.png")}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500&family=Source+Sans+3:ital,wght@0,400;0,500;0,600;1,400&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="${urlPath("assets/styles.css")}" />${orgJsonLd}
</head>
<body>
  <a class="skip-link" href="#main">Skip to main content</a>

  <header id="site-header" class="site-header">
    <div class="container header-inner">
      <a class="brand" href="${urlPath("/")}" aria-label="${esc(site.labName)} Home">
        <img class="brand-mark" src="${urlPath("assets/images/uw-logo.png")}" alt="University of Washington W" width="36" height="25" />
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
    ${content}
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <div class="footer-brand-row">
            <img src="${urlPath("assets/images/uw-logo.png")}" alt="University of Washington" width="34" height="24" />
            <span class="footer-brand-title">${esc(site.labName)}</span>
          </div>
          <p class="footer-copy">${esc(site.department)}<br />${esc(site.institutes)}<br />${esc(site.institution)}</p>
          <p class="footer-copy">${site.addressLines.map(esc).join("<br />")}</p>
        </div>
        <div>
          <h2 class="footer-col-title">Contact</h2>
          <ul class="footer-list">
            <li><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>
            <li><a href="${urlPath("/join/")}">Join the Lab</a></li>
            <li><a href="${urlPath("/team/")}">Team</a></li>
          </ul>
        </div>
        <div>
          <h2 class="footer-col-title">Profiles</h2>
          <ul class="footer-list">
            <li><a href="${esc(site.links.googleScholar)}" target="_blank" rel="noopener noreferrer">Google Scholar</a></li>
            <li><a href="${esc(site.links.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a></li>
            <li><a href="${esc(site.links.twitter)}" target="_blank" rel="noopener noreferrer">X / Twitter</a></li>
            <li><a href="${esc(site.links.uwMse)}" target="_blank" rel="noopener noreferrer">UW Materials Science &amp; Engineering</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>&copy; ${currentYear} ${esc(site.labName)}, ${esc(site.institution)}</span>
        <span>Seattle, Washington</span>
      </div>
    </div>
  </footer>

  <script src="${urlPath("assets/app.js")}" defer></script>
</body>
</html>
`;
};

const renderChronicleLinks = (links = []) => {
  if (!links.length) return "";
  return `<div class="chronicle-links">${links
    .map(
      (l) =>
        `<a href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`
    )
    .join("")}</div>`;
};

/* ---------- Page 1: Home ---------- */
const buildHome = () => {
  const plateItems = highlights
    .map(
      (h) => `
      <a class="plate-item" href="${esc(h.url)}" target="_blank" rel="noopener noreferrer">
        <div class="plate-stage">
          <img src="${urlPath(h.image)}" alt="" />
        </div>
        <div class="plate-kicker">${esc(h.kicker)}</div>
        <div class="plate-venue">${esc(h.venue)}<span>${esc(h.year)}</span></div>
        <h3 class="plate-title">${esc(h.title)}</h3>
      </a>`
    )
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
          <p class="hero-subline">${esc(site.institutes)}</p>
          <span class="hero-location">Seattle, Washington</span>
        </div>
      </div>
      <figure class="hero-plate">
        <div class="hero-plate-frame">
          <img class="hero-plate-img" src="${urlPath(site.heroImage)}" alt="${esc(site.heroImageCaption)}" fetchpriority="high" />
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
          <a class="editorial-link" href="${urlPath("/publications/")}">Publications (${publications.length})</a>
          <a class="editorial-link" href="${urlPath("/team/")}">Meet the Team</a>
          <a class="editorial-link" href="${urlPath("/join/")}">Join the Lab</a>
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
        <a class="editorial-link" href="${urlPath("/publications/")}">Complete Bibliography</a>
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
        <a class="editorial-link" href="${urlPath("/news/")}">Full News Archive</a>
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
    ...team.groups.map((g) => `<a href="#${esc(g.id)}">${esc(g.shortLabel || g.title)}</a>`),
    (team.alumni || []).length ? '<a href="#alumni">Alumni</a>' : ""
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

          const mediaHtml = m.photo
            ? `<div class="person-photo-wrap">
                <img class="person-photo${m.whiteBg ? " person-photo--white-bg" : ""}" src="${urlPath(
                m.photo
              )}" alt="${esc(m.name)}" style="object-position: ${esc(m.photoPosition || "50% 20%")};" />
              </div>`
            : `<div class="person-monogram-plate" aria-hidden="true">
                <span class="person-monogram-letters">${esc(m.initials || "")}</span>
                <span class="person-monogram-note">${
                  m.status === "incoming" ? `Joining ${esc(m.startYear)}` : "Portrait forthcoming"
                }</span>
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
            <p class="person-role">${esc(m.role)}<span class="person-since">${timeLabel}</span></p>
            ${eduHtml}
            ${outHtml}
          </article>`;
        })
        .join("\n");

      return `
      <section class="roster-group" id="${esc(g.id)}">
        <div class="roster-group-head">
          <h2 class="roster-group-title">${esc(g.title)}</h2>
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
        <img class="pi-portrait" src="${urlPath(pi.photo)}" alt="${esc(pi.name)}" />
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
            <a class="editorial-link" href="mailto:${esc(pi.email)}">${esc(pi.email)}</a>
            <a class="editorial-link" href="${esc(site.links.googleScholar)}" target="_blank" rel="noopener noreferrer">Google Scholar</a>
            <a class="editorial-link" href="${esc(site.links.linkedin)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <a class="editorial-link" href="${esc(site.links.twitter)}" target="_blank" rel="noopener noreferrer">X / Twitter</a>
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
  const topics = Array.from(new Set(publications.map((p) => p.topic)));

  const yearBlocks = years
    .map((yr) => {
      const items = publications
        .filter((p) => p.year === yr)
        .map((p) => {
          const bib = makeBibtex(p);
          const pressHtml = (p.press || [])
            .map(
              (pr) =>
                `<a class="bib-press-link" href="${esc(pr.href)}" target="_blank" rel="noopener noreferrer">${esc(
                  pr.label
                )}</a>`
            )
            .join("");
          const typeTag =
            p.publicationType === "preprint"
              ? '<span class="bib-type-note">Preprint</span>'
              : p.publicationType === "conference"
              ? '<span class="bib-type-note">Conference</span>'
              : "";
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
                ${typeTag}
                <a class="bib-text-link" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Article</a>
                <button class="bib-text-link" type="button" data-bibtex="${esc(bib)}">BibTeX</button>
                ${pressHtml}
              </div>
            </div>
          </li>`;
        })
        .join("\n");

      return `
      <section class="pub-year-block" data-year-group="${yr}">
        <h2 class="pub-year-num">${yr}</h2>
        <ol class="bib-list">${items}</ol>
      </section>`;
    })
    .join("\n");

  const content = `
  <section class="sub-hero">
    <div class="container pub-hero-spread">
      <div>
        <h1 class="sub-title">Publications</h1>
        <p class="sub-lead">Journal articles, reviews, preprints, and conference contributions (* denotes equal contribution). Full citation metrics are updated continuously on <a class="prose-link" href="${esc(
          site.links.googleScholar
        )}" target="_blank" rel="noopener noreferrer">Google Scholar</a>.</p>
      </div>
      <a class="pub-cover-aside" href="https://www.nature.com/natelectron/volumes/5/issues/8" target="_blank" rel="noopener noreferrer">
        <img src="${urlPath("assets/images/news-nature-electronics-cover.png")}" alt="Nature Electronics August 2022 issue cover" />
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
        <button id="pub-reset" class="editorial-link" type="button" style="background:transparent;border-top:0;border-left:0;border-right:0;cursor:pointer;">Reset filters</button>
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
      <button id="bibtex-close-footer" class="modal-action" type="button">Close</button>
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
            n.image
              ? `<figure class="chronicle-figure"><img src="${urlPath(n.image)}" alt="${esc(
                  n.imageCaption || n.text
                )}" />${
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
    </div>
  </section>`;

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
          )}" target="_blank" rel="noopener noreferrer">${esc(c.link.label)}</a></div>`
        : "";
      const nPhotos = (c.photos || []).length;
      const countClass =
        nPhotos === 1 ? " album-photos--count-1" : nPhotos === 2 ? " album-photos--count-2" : "";
      const photosHtml = nPhotos
        ? `<div class="album-photos${countClass}">${c.photos
            .map(
              (ph) => `
            <figure class="album-fig">
              <button class="album-trigger" type="button" aria-label="Enlarge ${esc(ph.caption || ph.alt)}">
                <img src="${urlPath(ph.src)}" alt="${esc(ph.alt)}" style="object-position: ${esc(
                ph.position || "50% 25%"
              )};" />
              </button>
              <figcaption>${esc(ph.caption || ph.alt)}</figcaption>
            </figure>`
            )
            .join("")}</div>`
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
                  const ext = /^https?:/i.test(l.href)
                    ? ' target="_blank" rel="noopener noreferrer"'
                    : "";
                  return `<a class="editorial-link" href="${esc(l.href)}"${ext}>${esc(l.label)}</a>`;
                })
                .join("")}</div>`
            : ""
        }
      </section>`
    )
    .join("\n");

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
          <p style="margin-top: 12px;"><a class="editorial-link" href="mailto:${esc(site.email)}">${esc(site.email)}</a></p>
        </div>
        <div class="join-sidebar-block">
          <h2 class="join-sidebar-label">Location</h2>
          <p>${site.addressLines.map(esc).join("<br />")}</p>
        </div>
        <div class="join-sidebar-block">
          <figure class="join-sidebar-photo">
            <img src="${urlPath("assets/images/group-may-2026-alt.jpg")}" alt="The Yang Lab at NanoES, University of Washington" />
            <figcaption>NanoES Laboratory, Seattle</figcaption>
          </figure>
        </div>
      </aside>

      <div>
        ${sections}
        <section class="join-essay-section">
          <div class="join-essay-kicker">Culture &amp; Teaching</div>
          <h2 class="join-essay-title">${esc(join.teachingHighlight.title)}</h2>
          <p>${esc(join.teachingHighlight.text)}</p>
        </section>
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
for (const file of fs.readdirSync(path.join(ASSETS_DIR, "images"))) {
  const srcF = path.join(ASSETS_DIR, "images", file);
  if (fs.statSync(srcF).isFile()) {
    fs.copyFileSync(srcF, path.join(TMP_DIST, "assets/images", file));
  }
}

const writePage = (relPath, html) => {
  const full = path.join(TMP_DIST, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html, "utf8");
};

writePage("index.html", buildHome());
writePage("team/index.html", buildTeam());
writePage("publications/index.html", buildPublications());
writePage("news/index.html", buildNews());
writePage("gallery/index.html", buildGallery());
writePage("join/index.html", buildJoin());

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
    content: `<section class="monograph-section"><div class="container"><h1 class="sub-title">Page not found</h1><p class="sub-lead">The page you requested has moved or does not exist.</p><p style="margin-top: 24px;"><a class="editorial-link" href="${urlPath(
      "/"
    )}">Return to Home</a></p></div></section>`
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

/* Hardened Quality Gate across ALL emitted artifacts (zero hardcoded personal names) */
const walkFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) =>
    ent.isDirectory() ? walkFiles(path.join(dir, ent.name)) : [path.join(dir, ent.name)]
  );

const NON_ASCII_DASH =
  /[\u2010-\u2015\u2212\u2E3A\u2E3B\uFE58\uFE63\uFF0D]|&(?:ndash|mdash|minus|#8211|#8212|#x2013|#x2014);/i;
// Privacy-preserving SHA-256 digest guard for excluded roster tokens
const EXCLUDED_TOKEN_HASHES = new Set([
  "3c5c4a80cc90cce8b41bef69ef440a4c01d45ae4db70f7e0b87f17bc9af35427"
]);

const violations = [];
for (const filePath of walkFiles(TMP_DIST).filter((f) => /\.(html|css|js|xml|txt)$/i.test(f))) {
  const rel = path.relative(TMP_DIST, filePath);
  const txt = fs.readFileSync(filePath, "utf8");
  if (NON_ASCII_DASH.test(txt)) violations.push(`${rel}: contains non-ASCII dash or dash entity`);
  if (/mailto:[^"']*mit\.edu/i.test(txt)) violations.push(`${rel}: contains legacy mit.edu mailto`);
  const tokens = txt.toLowerCase().match(/[a-z]{5,}/g) || [];
  for (const tok of new Set(tokens)) {
    const h = crypto.createHash("sha256").update(tok).digest("hex");
    if (EXCLUDED_TOKEN_HASHES.has(h)) {
      violations.push(`${rel}: matched excluded roster token hash`);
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
if (activeCount !== 16 || incomingCount !== 1 || (team.alumni || []).length !== 1) {
  violations.push(`roster mismatch: active=${activeCount}, incoming=${incomingCount}, alumni=${(team.alumni || []).length}`);
}
if (new Set(bibtexKeyMap.values()).size !== publications.length) {
  violations.push("duplicate BibTeX citation keys detected");
}
for (const p of publications) {
  if (/[,.]\s*$/.test(p.title)) violations.push(`pub #${p.number}: trailing punctuation in title`);
  if (p.doi && /\.(short|full|abstract)$/i.test(p.doi)) violations.push(`pub #${p.number}: malformed DOI ${p.doi}`);
}

if (violations.length) {
  fs.rmSync(TMP_DIST, { recursive: true, force: true });
  console.error("QUALITY GATE FAILED:\n" + violations.join("\n"));
  process.exit(1);
}

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.renameSync(TMP_DIST, DIST_DIR);
console.log(
  `Built v2.1 Seattle Monograph (6 pages + 4 redirects, ${publications.length} unique BibTeX keys, ${activeCount} active + ${incomingCount} incoming + ${(team.alumni || []).length} alumnus). Quality gate: PASS.`
);
