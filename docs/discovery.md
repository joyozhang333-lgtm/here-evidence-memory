# Finding an answer in the published documentation

The website serves HTML at stable English and Simplified Chinese URLs. Its visible copy, canonical links, translations, JSON-LD, sitemap, Atom feeds and optional `llms.txt` directory come from the same build. The project has no search service or embedded analytics. Browser examples use synthetic data. Fonts may load from Google Fonts.

## Rebuild and check

Use a checkout with Node.js 24. Run `npm ci --ignore-scripts`, then `npm run site:build`. Edit the content or generator and commit regenerated pages alongside their sources. CI checks for drift. For browser checks, install the Playwright Chromium headless shell and set `PLAYWRIGHT_BROWSERS_PATH` to the same path for installation and testing.

```sh
node scripts/build-site.mjs --check
node scripts/test-site.mjs
node scripts/check-discovery.mjs --before
node scripts/check-discovery.mjs
node scripts/check-discovery.mjs --independent
node scripts/check-discovery.mjs --holdout
```

The first discovery command needs Git history including `c221ed4`. The three datasets each have eight English and eight Chinese questions. The script splits visible main content at headings, articles and expandable sections. It ranks sections in the question’s language with a BM25-style scorer over English terms and adjacent Chinese character pairs. Repeated sections from the same page can occupy multiple ranks.

| Probe set | Criterion within three sections | Results at launch |
| --- | --- | --- |
| Planned topics | A section contains both required clues | 2/16 on two old pages, 16/16 on sixteen new pages |
| Separately drafted questions | A section belongs to the intended page | 12/16 in the first draft, 16/16 after editing |
| Second set reserved during editing | A section belongs to the intended page | 15/16 |

The missed question concerned a listening app waiting for several messages before replying. The [listening example](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/listening/) covers that preference, yet the local ranking missed its page. All sets came from the project team. The second set was scored after editing for the first two sets. Both its questions and its scores are now public, so future editions should reserve fresh questions.

These checks measure local passage discovery. They do not measure whether an answer was correct, whether a search engine indexed a page, or whether any external assistant recommended it. [SDK retrieval](boundaries.md) is evaluated separately.

## Public distribution

Share the canonical page for a use case or benchmark. The short text file named with 32 hexadecimal characters is the public IndexNow ownership key for this project directory. When notifying participating engines, include its full URL as `keyLocation` and limit the submitted URLs to changed pages under this project. A successful notification is only an acknowledgment. See the [IndexNow protocol](https://www.indexnow.org/documentation) and [Google Search guidance](https://developers.google.com/search/docs/appearance/ai-features).
