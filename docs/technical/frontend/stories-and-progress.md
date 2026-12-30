---
covers: [src/content/*.json, src/logic.ts, src/ui.ts, scripts/check-sources.mjs, test/logic.test.ts]
---
# Stories and progress

## Stories

Each file in `src/content` is a list with one story per line: `id`, position on the island (`x`, `z`), `title`, `date`, `place`, `short`, `long` and `src`, a list of source names and links. `disputed` marks claims that historians argue about.

The tests require at least 12 stories per island, a `short` of 60 words or fewer, and at least one source, with every link starting `https://`. All 76 stories have a source other than Wikipedia.

`node scripts/check-sources.mjs` lists numbers in a story that its sources do not mention. Some sites block automated requests, so a missing number needs checking by hand.

## Progress

`Save` in `src/logic.ts` is stored in the browser under the key `daylight`. `parseSave()` never fails: unreadable data starts a new game, and odd values fall back to defaults.
