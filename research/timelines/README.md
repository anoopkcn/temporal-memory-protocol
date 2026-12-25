# Can individual timelines reconstruct a project?

Use one history for current and historical queries. Select the latest revision of each memory through a common project position, then evaluate the relationships and conditions in that view. Omitting the position selects the latest accepted position.

This worked in all 42 tested views when each memory retained its changes and their exact revisions. Lorebin's current list of actions alone lost information. An action can span several changes, and removing a memory can hide its entire timeline.

## What the action list loses

The [tests](study.test.cjs) exercised three cases with the CLI.

| Case | What survived | What was lost |
| --- | --- | --- |
| Add a tag and remove it | Two metadata actions and the original statement | Whether the tag was `urgent` or `routine` |
| Supply a value when planning or when completing the same action | The same final data, with creation, start and completion at positions 1, 2 and 3 | Whether the value was known while the action was running |
| Create a note and remove it | The same empty set of surviving records as before creation | The existence of the note at the intermediate position |

For the first two comparisons, we replaced fresh action IDs with their ordinals and compared the phases without their wall-clock values. The IDs and timestamps vary across runs. They do not encode the tag or when a particular data field was supplied. The note's body remained accessible by its exact revision after removal, provided the reader retained the reference.

## What was sufficient for a view

The [reader](reader.cjs) keeps a sequence of changes for each memory. Each change includes its project position and either a reference to an exact record revision or a removal marker. A revision preserves the statement, outgoing links, metadata and the action data visible at that position. A later change can update an existing action without creating a new action identity.

An example shows why the unit of ordering matters.

| Project position | Memory | Action | Revision | Visible data |
| --- | --- | --- | --- | --- |
| 1 | Fact F | Plan A | F1 | No result |
| 2 | Fact F | Start A | F2 | No result |
| 3 | Note N | Create N | N1 | A measurement |
| 4 | Fact F | Complete A | F3 | A result citing N |

At position 3 the reader selects F2 and N1. At the latest position it selects F3 and N1. Both queries follow the same procedure.

The experiment assumes one authority, a known baseline and a known latest position. It uses contiguous positions and records how many memories each change affects. A missing position, an incomplete group or a missing selected revision withholds the view. A removal marker keeps an earlier version addressable and prevents the reader from carrying it forward.

The order across memories still matters. In a separate test, one note changed from four to nine and another from five to ten. Reversing the corrections left the two local sequences and the final project state identical. The intermediate project showed either nine and five or four and ten.

## Original comparisons

| Experiment | Positions | Record comparisons | Task comparisons |
| --- | ---: | ---: | ---: |
| Controlled history across all four types | 28 | 92 | Included in the decision checks |
| Copy of Lorebin | 7 | 1,469 | 860 |
| Copy of lorebin.nvim | 7 | 41 | 20 |

The controlled history included assessments, a correction, withdrawal, links, metadata, action phases, a rule hold with fallback, release, cancellation, completion, reopening and removal. At every position we compared the selected records with a live observation and the journal of a [retired experimental writer](../journal/archive/README.md). We restored the selected revisions into a fresh checkout and asked Lorebin the same questions again. Every comparison agreed.

The [project trial](trial.cjs) assigned positions externally as it made each change. It retrieved the bodies with `show --revision` after the last operation. Replay used only those bodies and the per-memory change references. Both copies reproduced all the observed records and task answers. The counts include repeated observations. The trial does not recover the order of edits that predate the baseline.

## What a project still needs

For exchange we also need to establish which changes belong together. We combined one memory from each of two alternative two-memory transactions. The position and group size matched. The resulting pair had never existed in either history. A checkpoint retained independently from either original detected the substitution. A checkpoint supplied only by the mixed history did not.

For the original controlled history, adding each transaction's request ID, actor and recording time to the per-memory changes reproduced the experimental writer's journal, including every checkpoint. The reader derived the previous revisions and parent checkpoints. This checks the tested export order and format. It does not establish a universal minimum for all storage systems.

For a tool that offers historical project views, one option is to index the same changes by memory and by project position. Both indexes can refer to the same revisions and share the transaction metadata. The [specification](../../SPECIFICATION.md#supported-views) also allows current-only tools to answer from a consistent snapshot.

## Reproduce

The current [controlled test](study.test.cjs) uses Lorebin 0.19.1. After each change, the [capture adapter](../journal/lorebin.cjs) compares the full project inventory with the previous one. Separately, the timeline reader uses the changed memory's revision ID or a removal marker. The test compares both reconstructions with the live observations at all 28 positions. It checks the external capture format and cannot verify how a writer commits changes internally.

Run from the TMP repository with Node.js 24 or later and Lorebin 0.19.1 on `PATH`. To select a local build instead, set `LOREBIN_BIN` to its path. The project trial needs local projects containing an imported closed task with an unknown outcome and no unmet prerequisites. All writes happen in temporary checkouts.

```sh
node --test research/timelines/study.test.cjs
node research/timelines/trial.cjs ../lorebin ../lorebin.nvim
```
