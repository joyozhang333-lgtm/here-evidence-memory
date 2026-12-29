# A new chat, months later

Written before the first run on these 24 new Chinese stories. Authored internally, so this can catch regressions and challenge a design. An independent evaluation would still be needed. Only use invented and explicitly public background data.

## What changes?

Each row in `cases.json` has a prior statement P, a later reply C, a remark O about another person, two questions about P and C and a final question without an answer in the story. The two questions are correlated. The 24 replies range from repeating a noun to a paraphrase to a reply with little context. No source text contains a question ID, topic key or a role label for the person in the story. None of P, C or O is in the same product or session as another member of its triple.

Use two 5,000-turn backgrounds. One uses the repetitive fictional history in `../next-original` with the later turns in other sessions, including its confusing events. The other uses 4,928 unique publicly available Chinese translations from the LongMemEval-S cache, sorted by SHA-256 of the prefixed text, offset 31415. Skip inadmissible rows. Repeat the search with identical inputs except for the background. No public original messages or vectors in the outputs. Neither history is a real person's life.

Primary metric counts questions with P and C among at most eight owner-visible leads. Also count P, C, O in view and O first out of 48, and questions with any leads among the last 24. Do not drop questions rejected by the SDK. The cost unit is opening one original. Code must cap the sum of direct reads and expansions at eight even on a failed lookup. Keep confirmation, model input and answer accuracy separate. No model answers in this experiment.

## Compare

1. Use streaming 2-bit BGE, one passage at a time for our invented messages. No topic, author-of-event or answer labels. One result per conversation. Preserve raw ordering as the baseline. Look at 8 hits from 8 reads.
2. **Text only, exploratory.** Keep the top two as is. Within the first 96 compact hits, take each one's mean cosine with its 12 nearest other candidates after centering. Subtract 0.35 × the difference from the median in this pool, scaled to the two residual lengths, from the original score. Alternate a new and a raw hit, starting with a new hit, skipping repeats. Same original-read budget. Tried several variants on earlier stories. This is a local research comparison, not a guarantee of relevance. Include costs, reversals and inconclusive results. Avoid changing the default on the basis of this test.
3. **Extra information from a source app.** In a simulation, an author replies directly to an older message in a new session. Search the same index for four leads and allow at most one additional lookup per lead. Only follow explicit source replies from P to C or back, never assume two similar messages are related. Include unrelated replies among ordinary messages. Test zero, half (even-numbered stories starting at zero) and complete coverage. This advantage is supplied at writing time, not learned from the words. Report it separately.
4. **Counterexample.** Retain the same text, but make O, the comment about somebody else, a reply to P instead. Measure how often this adds O to view. A real reply relationship still cannot tell us who changed or whether a plan happened. Never promote a reply to a fact or a permanent association.

All conditions use the same seed for position assignment. No procedure can pick a response based on its test label. Open only the requested pair on behalf of a logged-in owner. No recursive expansion, no automatic message to an AI, no production claims.
