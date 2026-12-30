# Finding an answer in the published documentation

The website serves HTML at stable English and Simplified Chinese URLs. Its visible copy, canonical links, translations, JSON-LD, sitemap, Atom feeds and optional `llms.txt` directory come from the same build. The project has no search service or embedded analytics. Browser examples use synthetic data. The current website uses local system fonts. The logotype uses outlined glyphs.

## Rebuild and check

Use a checkout with Node.js 24. Run `npm ci --ignore-scripts`, then `npm run site:build`. Edit the content or generator and commit regenerated pages alongside their sources. CI checks for drift. For browser checks, install the Playwright Chromium headless shell and set `PLAYWRIGHT_BROWSERS_PATH` to the same path for installation and testing.

```sh
node scripts/build-site.mjs --check
node scripts/test-site.mjs
node scripts/check-discovery.mjs --before
node scripts/check-discovery.mjs
node scripts/check-discovery.mjs --independent
node scripts/check-discovery.mjs --holdout
node scripts/check-discovery.mjs --relationships
node scripts/check-discovery.mjs --continuity
node scripts/check-discovery.mjs --sources
node scripts/check-discovery.mjs --adoption
node scripts/check-discovery.mjs --paraphrase
```

The first discovery command needs Git history including `c221ed4`. The first three datasets each have eight English and eight Chinese questions. The script splits visible main content at headings, articles and expandable sections. It ranks sections in the question’s language with a BM25-style scorer over English terms and adjacent Chinese character pairs. Repeated sections from the same page can occupy multiple ranks.

| Probe set | Criterion within three sections | Results at launch |
| --- | --- | --- |
| Planned topics | A section contains both required clues | 2/16 on two old pages, 16/16 on sixteen new pages |
| Separately drafted questions | A section belongs to the intended page | 12/16 in the first draft, 16/16 after editing |
| Second set reserved during editing | A section belongs to the intended page | 15/16 |

The missed question concerned a listening app waiting for several messages before replying. The [listening example](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/listening/) covers that preference, yet the local ranking missed its page. All sets came from the project team. The second set was scored after editing for the first two sets. Both its questions and its scores are now public, so future editions should reserve fresh questions.

These checks measure local passage discovery. They do not measure whether an answer was correct, whether a search engine indexed a page, or whether any external assistant recommended it. [SDK retrieval](boundaries.md) is evaluated separately.

## Public distribution

Share the canonical page for a use case or benchmark. The short text file named with 32 hexadecimal characters is the public IndexNow ownership key for this project directory. When notifying participating engines, include its full URL as `keyLocation` and limit the submitted URLs to changed pages under this project. A successful notification is only an acknowledgment. See the [IndexNow protocol](https://www.indexnow.org/documentation) and [Google Search guidance](https://developers.google.com/search/docs/appearance/ai-features).

## Previous site measurements, 0.5.x

At the time, the Chinese name was 知今 and the Latin wordmark was MeetAnew. The SDK, repository, install URLs and earlier articles use Here Evidence Memory. Preserve the original URLs. The home page and structured data explain the name change. The site serves the original example and the source dates in HTML, then loads the local SDK to let a visitor change the permission and inspect the source. Open Graph images and a [brand kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/meetanew-brand.zip) are public. Run `npm run brand:render` on a system with Chinese fonts and the zip CLI to regenerate the raster exports and archive.

The [Google AI search guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) and [Bing Webmaster Guidelines](https://www.bing.com/webmasters/help/webmasters-guidelines-30fba23a) informed the focus on visible answers, examples and original measurements. The 24 pages include bilingual guides to the architecture, learning, MCP and [brand assets](https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/). Run `npm run brand:posters` with Chinese fonts and Chromium to regenerate the English and Chinese case posters from the same example turns. Their QR codes point directly to the individual examples without any tracking redirect. Citation targets include the methodology, aggregate counts, raw software tests and first-party competitor documentation. There is no special text served only to bots. A successful [IndexNow submission](https://www.indexnow.org/documentation) only confirms notification of the URL change.

To compare with the previous release, use the same commands with `--previous` on the first three sets. The fourth set covers the new topics and can be run with `node scripts/check-discovery.mjs --relationships`. The internal ranker uses section headings and vocabulary, so repeated navigation labels can compete with the original answer. We grouped related links in a navigation landmark, clarified what a software restart requires and separated the explanation of model weights from personal memory.

| Probe set | v0.4.0 | First v0.5 draft checked | After edits |
| --- | ---: | ---: | ---: |
| Planned topics | 16/16 | 15/16 | 16/16 |
| Separate questions | 16/16 | 14/16 | 16/16 |
| Earlier holdout | 15/16 | 12/16 | 16/16 |
| Relationship questions | New pages | 19/24 | 24/24 |

The last 24 questions were written after the first three sets had been reviewed. The initial misses concerned a hobby project, a second app on the same account, connecting a changed decision, model weights and restarting a server. The final scores are regression checks on known prompts. No external web rankings, citation rates or conversions are implied. Check impressions and clicks separately where the site owner has access to the relevant search tools.

## MeetAnew 0.6, 28 pages across two languages

The current site has an interactive untagged conversation, an offline import preview, an account guide, research notes, comparisons and complete aggregate reports. The visible names, source dates and limits are written in the page HTML so the answers remain available if scripts are disabled. The browser executes the interactive examples. Downloads never include the public evaluation corpora or any private records.

| Probe set | First check in 0.6 | After edits |
| --- | ---: | ---: |
| Planned | 16/16 | 16/16 |
| Earlier independent | 16/16 | 16/16 |
| Earlier holdout | 15/16 | 16/16 |
| Relationships | 24/24 | 24/24 |
| Continuity, migration and measurement | 15/20 | 20/20 |

The fifth set adds ten questions per language. The initial misses concerned imported message types, duplicate pages after interruption, an unfinished reply, disk usage and misleading search results. We added direct answers and rechecked **the same questions**. The earlier holdout also informed the new personal vs. work document example. These are edited-for and regression checks only. They do not measure independent generalization, answer quality, external citations or ranking. A sitemap or submission acknowledgement cannot guarantee indexing.

### 0.6.2 · Can the answer be traced back?

Added the paired address example to the English and Chinese benchmark pages, including a withdrawal before the response is delivered. The HTML contains actual build-time SDK lookups and separately written explanations. Both pages link to a protocol and the same aggregate JSON. The dataset metadata and `llms.txt` point at that file.

Across 28 pages the first local replay hit 16/16 planned, 16/16 independent, 16/16 earlier holdout, 23/24 relationship and 20/20 continuity probes. The relationship miss asked how to keep both sources when a person changes a career plan. After adding the job decision example to the explanation page, that group returned to 24/24. We did not alter the probes. These are known regression cases and a local ranking heuristic. They give no evidence of a search engine's position, AI citation, page indexing or traffic.

### 0.6.3 · Can the reader find the actual evidence?

The new English and Chinese comparison pages show both session coverage and the original words that fit under the same token cap. The benchmark pages give a separate example of showing the first and last available originals without a model. Uncapped and alternate token tables are hidden until selected, so the additional `--sources` probe ignores those panels. Each of its 16 questions requires all specified clues in one of the top three local sections. Ten initially matched. After clarifying when vectors help, a missing premise, and access to original words, the same sixteen matched. The earlier five probes returned 16/16, 16/16, 16/16, 24/24 and 20/20 respectively.

These are author-written local checks on the text we publish. A match can still be an incomplete answer. This procedure does not measure a search ranking, crawl, citation by an external assistant or user acquisition.

### 0.6.4 · What if an import has gaps?

Run `node scripts/check-discovery.mjs --quotes`. Twelve author-written English and Chinese questions require specific supporting details together in one of the three highest-ranked HTML sections. Initially 9/12 passed. We explained missing-message checks in English, clarified the five-result measure and added file sizes before and after indexing. All 12 then passed, as did the earlier 108 across six suites with their original criteria. These are local regression checks after editing against known questions. They give no estimate of external discovery, user traffic, citation rates or answer accuracy.

### Download continuity

Both guides link to a versioned SDK tarball and the Chinese PDF on the Pages domain. Use the primary release URL or the alternate URL, never a floating build. GitHub Pages still depends on GitHub infrastructure. It can help when the release host is unreachable but cannot guarantee independent uptime.

For each mirrored release keep its own manifest and download step. Pages verifies the exact published assets against the reviewed SHA-256 digests before upload. A missing file or a checksum mismatch stops that deployment. Keep the previous URLs working when updating the guides. For a local preview, download the two release assets into `site/downloads/v0.6.4/` and run `sha256sum --check SHA256SUMS.txt` there. The local browser test opens both alternate panels at mobile and desktop widths.

Adding a second install command pushed the Mem0 comparison below the first three local results for a Chinese query using the SDK name (15/16 on the original set). The comparison now explains both defaults and asks whether an assistant respects the time limit in “this month.” The query and ranking code are unchanged. These authored checks guide editing and should not be interpreted as independent results.

### Two letters and one change of mind

The 0.7.0-rc.1 web update adds a recorded retrieval example in both languages and a separate listening turn. The replay uses fictional quotes only. The first plain-HTML pass returned the intended page or clues for 23 of 24 relationship questions and 15 of 16 source questions. Two English readers might have had trouble finding a failed paraphrase to replay or reading their own words without a model. We clarified the kettle example and the original-message viewer on the benchmark page.

Rerunning the seven unchanged sets returned matches within the first three sections for 16/16 planned, 16/16 independent, 16/16 earlier holdout, 24/24 relationship, 20/20 continuity, 16/16 sources and 12/12 quotes. These sets have different success rules and the editors knew the questions. The scores are regression checks only. They provide no evidence of search ranking, AI citations, traffic or answer quality. The machine-readable file for the new example is [finder.json](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/finder.json).

### A pair of quotes and three sets of new questions

Ask about bedtime reminders in the [interactive story](https://joyozhang333-lgtm.github.io/here-evidence-memory/tonight/). Open the preview and change the limit before giving today's answer. The static page gives the full test conditions, the two machine-readable reports and the difference between a stable release and a preview. All four example payloads are fictional. They are measured offline, checked against the actual SDK strings during generation and matched exactly at runtime. The page never estimates a cost for arbitrary text.

```sh
node scripts/check-discovery.mjs --night
node scripts/check-discovery.mjs --transfer
node scripts/check-discovery.mjs --reader
# Optional. See compact-zh.md for Python and longmemeval.md for local E5 assets.
export PYTHON
node scripts/measure-tonight.mjs
node scripts/check-discovery.mjs --reader --e5 "$E5"
```

Every set below has eight Chinese and eight English questions. Each requires all listed clues in one of the first three sections. These are author-written tests on our own HTML. The final set was written after the copy edits. Its questions were not used for more edits in this iteration. They and their results are now public.

| Questions | First lexical run | After copy edits |
| --- | ---: | ---: |
| `--night`, paired input and search costs | 5/16 at `413915a` | 16/16 |
| `--transfer`, related questions phrased differently | 9/16 after the first edits | 16/16 |
| `--reader`, new conversational prompts | 7/16 on the final text | No further edits |

The earlier 132 probes still reached their expected page or supporting section. The first two new sets now measure regressions. The lower result on new phrasings is a warning against generalizing from the older tests.

An offline check on those final 16 questions compared the same 248 Chinese and 257 English sections under three retrieval methods. The default lexical ranker matched 3/8 and 4/8. Multilingual E5 small matched 2/8 and 4/8. Combining the two ranked lists matched 4/8 and 5/8. We kept the questions, sections, labels and three-result limit unchanged. The optional comparison encodes overlapping windows of 180 Chinese code points or 96 space-separated English terms, half-window stride, 16 passages at a time, and uses each section's maximum cosine. It fuses the first 12 sections of each list by adding `1 / (10 + rank)` with rank starting at one. The clue check covers the full section. A clue can fall outside the best window.

A string match can still lack the answer. These measurements cover local retrieval, not traffic, external search results, model citations or user memory accuracy.

## Timeply · a question in a person's own words

The name changed from MeetAnew to Timeply. The npm package still uses `here-evidence-memory`. Keep old incoming links and versioned downloads working. The current tutorials and browser inspectors can change. The 0.6.4, rc.2 and rc.3 archives keep their original instructions, names and hashes. The build compares the executable files in rc.3 against a fresh offline pack.

The refreshed site has 16 Chinese and 16 English pages. The canonical URLs stay in the same directory. The landing page includes a synthetic retrieval trace and cites the steps in readable HTML. Turning off JavaScript preserves the explanation. Running the local SDK or withdrawing an individual source requires JavaScript. The quoted replies are editorial examples.

### Launch snapshot at `f7847fa`

The older 228 questions include several different checks. Some require the intended page, others require several clues within one section. The current pages match those checks for all 228. They have been used while editing.

We wrote 24 more questions about switching products, permissions, partner integration and token budgets. We used these questions to improve the copy. We then wrote 16 different questions and left the answers unchanged for a separate check.

| Author-written set | Lexical | Multilingual E5 small | Combined ranks |
| --- | ---: | ---: | ---: |
| Adoption, before editing | 12/24 | 13/24 | 14/24 |
| Adoption, after editing | 24/24 | 21/24 | 24/24 |
| Different phrasing, no edits to match the questions | 8/16 | 7/16 | 9/16 |

Each cell counts questions where one of the first three sections met all its regular expressions. The 16 include eight questions in each language. With lexical matching, six misses had a section outside the first three and two had no section meeting every requirement. The latter asked about changing a city across apps and separating the speaker from another person. A missing match can mean the words differ. A matching section can still fail to answer a question. For instance, a common account cannot confirm who is typing.

These small local checks cannot establish search visibility, generative citations, correct answers or the quality of the memory engine. No customer traffic, messages or analytics were involved.

```sh
for set in planned continuity relationships holdout independent owners field archives quotes night transfer reader sources adoption paraphrase
do
  node scripts/check-discovery.mjs "--$set"
done

# Optional. Use the local E5 model and Python environment linked above.
node scripts/check-discovery.mjs --adoption --e5 "$E5"
node scripts/check-discovery.mjs --paraphrase --e5 "$E5"
```

### A portable demonstration and a fresh check

Open the [Chinese demo](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-zh.html) or [English demo](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-en.html) as a saved HTML file. Use a desktop browser with JavaScript enabled. The single file includes the fictional history generator, browser SDK, search worker, controls and images. It does not import your own conversations. Documentation and source links still open the public website.

`npm run site:build` regenerates both files in `site/downloads`. Run `node scripts/build-site.mjs --check` to compare the generated bytes. `node scripts/test-site.mjs` opens the demos with network access disabled. It checks the script digest, image availability, 5,000-message search, withdrawing one source, ambiguous keys, journal revocation, product permissions and account switching. These demos run against the current checkout. They have no effect on an installed SDK.

We clarified the difference between logging in and identifying the speaker, how a move affects two products, and how an assistant's question is excluded from a migration. At this point all 16 paraphrase probes met the lexical criterion. Those probes now belong to the development set with the preceding 252. None measures traffic or memory accuracy.

We wrote a separate set of 16 questions and did not change site copy after scoring them. Use `node scripts/check-discovery.mjs --revisit` and optionally append `--e5 "$E5"`. The check covers 294 Chinese and 303 English sections. A section satisfying the clue test exists somewhere for every question.

| New questions | Lexical | E5 small | Combined |
| --- | ---: | ---: | ---: |
| Chinese | 4/8 | 2/8 | 7/8 |
| English | 3/8 | 2/8 | 3/8 |
| Total | 7/16 | 4/16 | 10/16 |

A ranking miss can occur even if all the relevant words exist in one place. For example, a reader asking what can run on a plane may never use the word “offline”. Checking which URL was returned and reading the actual paragraph are still necessary. These are internal, author-written tests. External search and answer engines use their own methods.
