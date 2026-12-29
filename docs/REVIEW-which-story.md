# Review of the history picker and comparison

The published v0.6.4 archive stays at its original tag. This change adds a customer kit, synthetic evaluation and the Chinese and English story replays. It does not change SDK defaults or the npm registry.

## Findings and changes

- A top-ranked source can be a quote about another person. The picker waits for an explicit choice and never guesses the relationship. A trusted host links the two turns before the trial. An unlinked choice exposes just its own text. The simulation of correct selection is labeled as an upper bound.
- Selection is limited to a receipt owned by the reader. An invalid index, changed source, new message, private request, logout or expired login check must retire the earlier choice. The same product filter applies at both stages. Host code must repeat permission checks after asynchronous work and remove old rendered content.
- The local semantic experiment improved the template-heavy Chinese test, but other backgrounds reduced the benefit and English session coverage fell. The experiments and metrics are separate from product defaults. The fixture is authored and already seen.
- In the transfer example the later quote is fourth, not missing from the first five. The three other examples omit the update from their first five. The replay checks those exact ranks. The English display is a translation. Only the lookup of the selected original and the withdrawal run in the browser.
- The first site pass found a language-specific JSON path, a narrow headline break and a discovery regression about missing imports. Corrected the path, grouped the Chinese title by phrase, clarified the import question, and fixed a script syntax error found during browser qualification.
- The kit uses a file allowlist and a hash-pinned published tarball. Rebuilding drops machine-local timings from the exact comparison and validates the same ranks before upload. No model files, public dataset text, real account stories, credentials or installed dependencies are shipped. The optional public tests need their own pinned data.

## Validation

Ran the SDK archive offline from an extracted ZIP, the ten picker tests including a second SQLite connection, both history sizes, the bilingual site generator, all 120 editorial checks, local links and all 30 routes at mobile and desktop widths in Chromium, WebKit and Firefox. Checked narrow light and dark layouts. PR CI repeats the package and page checks. The Pages build verifies and replays the archive before publishing. Withdraw the site change by reverting its merge and rebuilding Pages. Existing v0.6.4 downloads are independent of this example.
