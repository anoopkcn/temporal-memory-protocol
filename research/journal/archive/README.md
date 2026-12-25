# Archived Lorebin writer experiment

A retired experimental build of Lorebin recorded project history in the same SQLite transaction as the record revision, the intent to update the file and any retry receipt. Lorebin 0.19.1 has no such writer. The [recovery test](recovery.py) depends on that build's commands and database schema. We keep it here to document the experiment.

If you have the experimental build, set `LOREBIN_BIN` to its executable and run `python3 -B -m research.journal.archive.recovery -v` from the repository root.

The experimental writer reproduced all 1,510 record comparisons and 880 task comparisons from the [original project trial](../README.md#what-we-learned). Both runs used the same records and changes. The repeat checked the capture method.

## Recovery observations

The test created a disposable project for each case. It used directory locks and SQLite's default rollback journal mode on a Unix system.

| Interruption | State before retry |
| --- | --- |
| A SQLite reader delayed the commit while the test killed the writer. | The baseline remained intact. The journal had no new entry, intent or receipt. |
| A directory lock delayed the file update while the test killed the writer. | SQLite held the new entry, intent and receipt. The file still contained the old revision. |
| A SQLite trigger rejected cleanup after the file update. | The new file and committed entry existed. The intent still needed cleanup. |
| Cleanup failed before the inbox registry acknowledged acceptance. | The publication existed. Retrying the reserved suggestion recovered the same memory ID. |

In the first three cases, retrying the same request twice left one new position, one receipt, a completed task and no pending intent. In the fourth case, the inbox reservation supplied the retry identity. Both retries returned the same memory and the journal contained one publication. The test covers process interruption and a failed cleanup on a local filesystem. It does not simulate power loss, storage failure or concurrent authorities.
