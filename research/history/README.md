# Can we reconstruct an earlier project view?

The [experiment](study.cjs) reproduced all seven observed project views from an ordered list of changes and the exact record revisions they selected. A single record's history was insufficient. The original experiment supplied the order externally and used Lorebin 0.19.0 to evaluate each reconstructed checkout. It adds no command or requirement to [TMP 0.1.0](https://github.com/anoopkcn/temporal-memory-protocol/blob/db25a227a9e7b9f4b3aab51ae83c436012cbeabe/SPECIFICATION.md#2-identity-and-time).

## Reproduce the study

Run from the TMP repository root with Node.js 24 or later and Lorebin on `PATH`. Set `LOREBIN_BIN` to test another executable. The tests run offline in disposable directories.

```sh
node --test research/history/study.cjs
```

## What changed at each position?

The script records 13 successive publications of six records in one local project. At position 7, all six records exist and a reviewer has compared the first note with the fact. The script saves the CLI's answers from then on. It waits until the end to retrieve the exact Markdown revisions with `show --revision`, rebuild each checkout and compare the answers and record revisions.

| Position | Latest change | Assessment standing | Approved retention | Prerequisite satisfied |
| --- | --- | --- | --- | --- |
| 7 | A task requires approval. | The consistent assessment is current. | 7 days | No |
| 8 | A correction changes four days to nine. | The original assessment is historical. | 7 days | No |
| 9 | A reviewer assesses the correction. | The contrary assessment is current. | 7 days | No |
| 10 | The owner pauses the exception and permits fallback. | Unchanged | 14 days | No |
| 11 | The team completes the prerequisite. | Unchanged | 14 days | Yes |
| 12 | The team reopens the prerequisite. | Unchanged | 14 days | No |
| 13 | The owner releases the hold. | Unchanged | 7 days | No |

The fact's revision stayed identical at positions 7 and 8. The dependent task's revision stayed identical while its prerequisite was completed and reopened. In both cases an answer changed because another memory changed. A fresh checkout containing the final record files reproduced the final answers, but its `show --history` omitted the earlier fact revision that the original checkout could still retrieve.

## What information is essential?

A separate synthetic test records an observation about Monday on Tuesday and a correction on Friday. The correction and a rule hold have the same recording date. Reversing their acceptance order preserves each record's history and the final view, yet changes the intermediate answer. The occurrence date cannot tell us when someone learned of the correction. A recording date alone cannot order tied changes.

The prototype reports `unavailable` for a gap through the requested position or a missing selected revision. It reports `conflict` for competing writes at the same position. An incomplete later suffix leaves earlier answers intact.

For a historical query, retain a project-wide position for each accepted transaction, the record revisions and removals it commits together, and retrievable content for each revision. Specify the query conditions and evaluate every dependency at the same position. A calendar-time query also needs a reliable mapping from the requested time to a complete position.

This trial covers published memories, assessments, approved values and task prerequisites under fixed conditions. It excludes transient claims, permissions, concurrent branches and search rankings. The script controls all writes and assumes a trusted journal. It cannot detect an omitted change if someone silently renumbers the rest, or recover an unrecorded real-world event.
