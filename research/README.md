# Temporal Memory Protocol research

These studies started with [TMP 0.1.0](https://github.com/anoopkcn/temporal-memory-protocol/blob/db25a227a9e7b9f4b3aab51ae83c436012cbeabe/SPECIFICATION.md). The [working draft](../SPECIFICATION.md#one-rule-for-every-view) now defines a single rule for current and historical queries. The studies are optional. Their storage and exchange formats are outside the specification.

## Original findings

| Question | What the experiment found |
| --- | --- |
| [Can we reconstruct an earlier project view?](history/README.md) | An ordered journal and saved revisions reproduced seven views. A record's own revision could stay fixed while its assessment or readiness changed. |
| [Can two tools exchange a history?](exchange/README.md) | Two readers agreed at ten positions. Comparing only the final state missed changes to earlier decisions. Comparing decisions alone missed a changed reviewer. |
| [Does a current view improve agent decisions?](decisions/README.md) | The accuracy result was inconclusive. A compact view used 46% fewer input bytes than the plain history on the same questions. |
| [Can another tool reconstruct a project at a chosen position?](journal/README.md) | Two readers agreed on 1,510 record comparisons and 880 task answers across 14 views of two project copies. |
| [Can individual timelines reconstruct a project?](timelines/README.md) | One selector reproduced all 42 tested views from ordered revision references. The final action lists lost earlier values and removals. |

The [ordered history prototype](journal/README.md#try-it) combines the history and exchange experiments. A separate [archived recovery study](journal/archive/README.md) used a retired experimental Lorebin writer.

## Run the studies

Use Node.js 24 or later, Python 3 with SQLite and Lorebin 0.19.1 on `PATH`. Set `LOREBIN_BIN` to select a local build. The tests use disposable projects and the saved questionnaires require no model calls.

If Lorebin is absent from `PATH` and `LOREBIN_BIN` is unset, the Node test runner skips only the research tests that invoke Lorebin. An invalid `LOREBIN_BIN` fails those tests. The questionnaire and project trials require the executable.

```sh
node --test research/history/study.cjs research/exchange/roundtrip.test.cjs research/journal/journal.test.cjs research/timelines/study.test.cjs
node research/decisions/study.cjs
```

The [journal trial](journal/README.md#reproduce-the-checks) and [timeline trial](timelines/README.md#reproduce) also accept local Lorebin projects. Both record the order of controlled changes externally. The results depend on the input records.
