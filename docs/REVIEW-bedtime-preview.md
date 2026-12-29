# Review of the in-browser input preview

Base `413915a`. The stable release and the preview SDK are unchanged. No live account, private logs, tools or model requests are used in the walkthrough.

- Verified each choice with a fresh, indexed in-memory reader. A known pair opens two sources. The preview uses the candidate SDK's historical packet and requires both sources and both references. Unsure, sign-out, revocation or a current decision removes the preview. The current message is not a source for the previous question.
- Saved only the four fictional strings and their measured o200k_base costs. Both languages and both choices are regenerated during the build. A changed payload cannot borrow another message's cost. The 60-token limit distinguishes a complete message group from a refusal in each language. The browser checks the exact payload and removes it when the budget is insufficient.
- Tested the three limits, both choices and direct revocation in Chromium and WebKit. Checked dark and light modes at four widths, both languages, 32 static pages, internal links, input visibility, offline search and a clean regenerated archive. The stable and candidate checksums matched the prior build.
- Reviewed retrieval, known-topic lookup, speaker check, timing, storage and mobile caveats beside the example. Each dataset has an anchor, a download, a version and a pinned method. The stable product entry stays at 0.6.4. The candidate example points to its own source revision.
- Published the [discovery procedure](discovery.md) and the less favorable result on the newest question set. Semantic search alone missed more than lexical search. A clue match does not demonstrate a correct response or a search placement.
