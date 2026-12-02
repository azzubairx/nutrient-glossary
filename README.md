# The Nutrient Glossary — دليل المغذيات

An independent, bilingual (English / Arabic) reference for vitamins, minerals,
herbs and supplement topics.

**Live:** https://azzubair.ly/nutrient-glossary/

## What it covers

- 88 entries: 13 vitamins, 14 minerals, 53 herbs and botanicals, and 6 topic
  overviews, plus choline and multivitamin/mineral products as separate entries
- RDA / AI and tolerable upper limits (UL) for **every life stage** — birth through
  70+ years, including pregnancy and lactation where the source reports them
- Food sources, absorption enhancers and inhibitors, deficiency and excess symptoms
- Documented drug and herb interactions, tagged by severity
- Herbs carry cited safety notes and documented interactions instead of nutrient
  values; a field that does not apply is simply left out
- A live search of real product labels in the NIH Dietary Supplement Label Database
  (DSLD v9 API), cached for the browser session
- Full right-to-left Arabic layout, dark / light themes, offline support, and
  consent-gated Google Analytics 4 page-view tracking

## Data and verification

Every entry carries its own verification date and next review date. The current
edition was checked on **17 November 2026**, and the next full review is scheduled for
**17 November 2027**. Links are re-checked quarterly by a GitHub Actions job that opens
an issue when a URL stops resolving.

Each figure and claim links to a named government source with its access date:

- NIH Office of Dietary Supplements (ODS) professional and consumer fact sheets
- NIH National Center for Complementary and Integrative Health (NCCIH)
- MedlinePlus
- NIH Dietary Supplement Label Database (DSLD)

Where sources disagree, the entry states the conflict explicitly and does not pick a
side without evidence. Fields that do not apply to an entry are left out rather than
filled with placeholder text, so a herb monograph shows safety notes while a vitamin
shows reference intakes. Genuine open questions — such as whether high-dose antioxidant
supplements interfere with chemotherapy or radiotherapy — appear under a separate
heading. The page is an educational reference only and does not replace advice from a
physician or dietitian.

## Repository layout

```
index.html                 application shell, styles and UI logic
privacy.html               privacy and cookie notice
consent.js                 consent banner and gated Analytics loader
data.js                    generated bundle consumed by index.html
data/meta.json             edition metadata and review policy
data/source-registry.json  named source keys used by entries
data/entries.order.json    editorial order used by the build
data/entries/*.json        one reviewable file per entry
scripts/build-data.js      rebuilds data.js from data/
scripts/validate-data.js   required fields, enums, URLs and dates
scripts/check-links.js     quarterly URL checker
manifest.json, sw.js       installable offline shell
icons/, og-image.png       app icons and social card
```

## Build and validate

No framework and no bundler. The data bundle is generated with Node 18 or later:

```bash
node scripts/build-data.js          # write data.js
node scripts/build-data.js --check  # fail if data.js is stale
node scripts/validate-data.js       # validate data/ before building
```

Edit the relevant file under `data/entries/`, then run the build. When adding a new
entry, add its English name to `data/entries.order.json` so the generated order stays
stable. CI validates the source files and confirms that the committed `data.js`
matches them.

## Run locally

Serve the folder (all files must be reachable):

```bash
python3 -m http.server 8080
```

Then visit http://localhost:8080/. Service workers and the manifest require
`localhost` or HTTPS, which the command above provides.

## SEO and sharing

Each entry has a stable anchor such as `#vitamin-d`. Opening an entry updates the
page title and description, and the address bar can be copied as a direct link.
The page also declares English and Arabic `hreflang` alternates, a canonical URL, an
Open Graph image, `robots.txt` and `sitemap.xml`.

## Privacy

Google Analytics loads only after the visitor accepts the consent banner. Declining
keeps the analytics script off the page. Language, theme, saved entries and the
consent choice are kept in browser storage; see `privacy.html` for the full notice.

## PDF export

The **Export PDF** button builds a dedicated print document: cover, table of contents,
an about-and-verification page, and all 88 entries with their tables, interactions and
sources. It uses A4 pages, starts every entry on a new page, and keeps tables and
blocks from splitting across pages, so the download is complete rather than a clipped
screenshot of the screen layout. The full edition runs to about 116 pages in English and 115 in Arabic.

## Rights

Published as a portfolio reference. All rights reserved. The content and code are not
licensed for reuse, redistribution or modification without permission. See `LICENSE`.
