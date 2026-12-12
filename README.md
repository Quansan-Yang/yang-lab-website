# The Yang Lab Website (`quansanyang.com`)

Editorial static website for **The Yang Lab** (Department of Materials Science and Engineering, University of Washington).

## Architecture (Zero Dependencies, 1-Command Build)
- `data/site.json` - Lab identity, address, email, navigation, social/academic links
- `data/highlights.json` - 8 selected published research highlights on the Home page
- `data/team.json` - PI, postdocs, Ph.D./visiting students, master's, undergraduates, and alumni
- `data/publications.json` - Complete bibliography with verified Crossref/PubMed volume/issue/page locators, permanent slugs, topic tags, press/cover badges, and auto-generated BibTeX
- `data/news.json` - Chronological news archive with stable anchors, category tags, RSS dates, and lightbox photos
- `data/gallery.json` - Lab photos, showcase albums, and reciprocal news links
- `data/join.json` - Open positions, UW MSE/MolES admissions guidance, mentoring philosophy, and recommended reading
- `assets/images/` - Self-hosted original high-resolution photographs, figures, and progressive-enhancement `.webp` renditions
- `src/styles.css` & `src/app.js` - v3.2 Quiet Prestige editorial design system + progressive-enhancement multi-token/DOI filtering, BibTeX/Plain-Citation modal, and keyboard/touch lightbox
- `build.mjs` - Zero-dependency Node static site generator with built-in quality gates (ASCII `-` & soft-hyphen check, asset/locator/fragment integrity, legacy `mit.edu` guard, RSS/sitemap/JSON-LD, and automatic redirects `/research`, `/team-3`, `/media`, `/about-1`, `/contact-3`)

## Local Build & Preview
```bash
node build.mjs
python3 -m http.server 4321 --directory dist
```

## Updating Content (Routine Workflow)
1. Edit the relevant JSON file in `data/` (and drop any new photo into `assets/images/`).
2. Run `node build.mjs` to rebuild and run automated compliance checks.
3. Commit and push to `main` - GitHub Actions deploys to GitHub Pages in ~15 seconds.

## Connecting `quansanyang.com` from Wix Domains (Zero Domain Transfer Required)
Keep `quansanyang.com` registered at Wix (renewed through `2028-08-24`). In Wix Dashboard -> **Domains -> Manage DNS Records**:
1. Point apex `A` records (`@`) to GitHub Pages IPs:
   - `185.199.108.153`
   - `185.199.109.153`
   - `185.199.110.153`
   - `185.199.111.153`
2. Point `CNAME` record for `www` to `<your-github-username>.github.io`.
3. In GitHub repo **Settings -> Pages**, set Custom Domain to `www.quansanyang.com` and check **Enforce HTTPS**.
