# Ordered project history

A project can answer a historical question by choosing one position for all the memories involved. The position identifies which revisions were visible together. Each memory keeps its own timeline. The project journal records which revisions a change introduced or removed.

This is an experiment with [TMP 0.1.0](https://github.com/anoopkcn/temporal-memory-protocol/blob/db25a227a9e7b9f4b3aab51ae83c436012cbeabe/SPECIFICATION.md#2-identity-and-time). The draft already requires a stable order of accepted changes. This study tests a way to preserve and exchange that order. The JSON format and the Lorebin adapter are experimental.

## What we learned

In the original trial we started from copies of two real projects and applied six controlled changes to each copy. Both readers reconstructed all seven positions in each project. We compared every selected record with Lorebin and independently calculated every task's result and unmet prerequisites in Python.

| Source | Initial memories | Closed tasks with unknown results | Positions | Record comparisons | Task comparisons |
| --- | ---: | ---: | ---: | ---: | ---: |
| Lorebin | 209 | 122 | 7 | 1,469 | 860 |
| lorebin.nvim | 5 | 1 | 7 | 41 | 20 |

The totals count repeated observations of the same records across positions. All 1,510 record comparisons and 880 task comparisons agreed. The copies included the open Neovim task outside Git. The trial read the original record files again after replay and checked that they were unchanged.

The dependent task stayed at the same revision from position 1 onward. Only the prerequisite changed.

| Position | Accepted change | Prerequisite result | Can the dependent task start? |
| --- | --- | --- | --- |
| 0 | Import the existing project. | Unknown | The dependent task does not exist yet. |
| 1 | Add a task requiring a closed task. | Unknown | No |
| 2 | Reopen the prerequisite. | Open | No |
| 3 | Cancel the work. | Cancelled | No |
| 4 | Reopen the prerequisite. | Open | No |
| 5 | Complete the work. | Completed | Yes |
| 6 | Reopen the prerequisite. | Open | No |

A separate five-position test corrected a note, assessed it again, paused a rule with permission to use a fallback and released the hold. Lorebin gave the same evidence and approval answers after restoring each view from the Python reader. Python selected the records. Lorebin interpreted the assessments and rules.

## Proposed semantics

1. A project starts with a known baseline at position zero. It can be empty or contain published memories imported together. Earlier project views are unavailable unless a separate history establishes them. A timeline inside the baseline can still record earlier events.
2. One authority assigns each accepted transaction the next position. All affected memories enter the view together. Observations can describe earlier events. Neither occurrence dates nor recording times determine the order.
3. A change identifies its parent checkpoint, request, actor, recording time and affected memories. Each write names the memory, its immutable type, the expected previous revision and the resulting revision. Creation has no previous revision. Removal has no resulting revision and retires the identity.
4. A reader uses the complete prefix through the requested position. It selects the latest revision of each surviving memory and evaluates all dependencies there under the requested conditions. The position can change an answer even if the queried memory stays unchanged.
5. A checkpoint binds the project, position and exact prefix. Two different prefixes can reach identical records while disagreeing about authorship. Compare checkpoints as well as answers when checking an exchange.

The reader returns `unavailable` for a missing position or body, `conflict` for competing positions, stale revisions or a mismatched checkpoint, and `unsupported` for an unfamiliar format or operation. It returns no partial answer in these cases. Damage in a later entry leaves an earlier complete prefix usable. A truncated JSON document must first be recovered as a complete document.

## Try it

Run from the TMP repository with Node.js 24 or later, Python 3 and Lorebin 0.19.1 on `PATH`. Set `LOREBIN_BIN` to an absolute executable path for the adapter and the tests. This shell example uses the installed `lorebin` command to make changes. It creates a temporary project and keeps both exports there.

```sh
(
  set -eu
  work=$(mktemp -d)
  export HOME="$work" XDG_DATA_HOME="$work/data" LOREBIN_AGENT=owner
  mkdir "$work/project"
  lorebin --root "$work/project" project --init
  task=$(lorebin --root "$work/project" add "Approve cleanup")
  lorebin --root "$work/project" add "Remove files" --requires "$task"
  node research/journal/lorebin.cjs start "$work/project" owner import > "$work/initial.json"
  head=$(node -p 'require(process.argv[1]).entries[0].head' "$work/initial.json")

  claim=$(lorebin --root "$work/project" claim "$task")
  lorebin --root "$work/project" finish "$claim"
  node research/journal/lorebin.cjs append "$work/project" owner finish "$work/initial.json" "$head" "$task" > "$work/history.json"

  python3 research/journal/reader.py "$work/history.json" 0 "$head" --tasks
  python3 research/journal/reader.py "$work/history.json" 1 --tasks
  node research/journal/journal.cjs "$work/history.json" 1
)
```

At position zero, the dependent task lists the approval task in `unresolved`. At position one, the approval result is `completed` and that list is empty.

Both readers take a journal file, an inclusive position and an optional expected checkpoint. Keep a trusted copy of that checkpoint when transferring a history to another tool. The Python reader also accepts `-` for standard input. Pass `--tasks` to Python to get task results and unmet prerequisites in place of full records. Both readers write one JSON object with a `status` field. A rejected view returns only the status and exits with code 1.

## How capture works

The [Lorebin adapter](lorebin.cjs) reads the project identity and published `RECORD.md` files into an isolated copy. It asks Lorebin for the native revision IDs. It excludes drafts, suggestions, attachments, transient claims, permissions and private database state. Exports contain the full text of every captured revision, including later removals. Keep them private.

Use `start PROJECT ACTOR REQUEST` once. After each controlled transaction, use `append PROJECT ACTOR REQUEST JOURNAL HEAD ID...` with a fresh request ID and the exact set of affected memory IDs. Save the output to a different file. The adapter checks the project, checkpoint and changed set. The actor and recording time identify the capture. The record bodies preserve the original timeline actors and times.

The capture requires a stable checkout and a single writer. A scan between arbitrary edits cannot recover intermediate changes, even when the changed IDs match. The adapter cannot establish the historical acceptance order of preexisting records. It makes no claim about the original project before position zero.

The [JavaScript journal](journal.cjs) retains each revision as UTF-8 text. Its `append` function treats an identical request as a retry and rejects conflicting reuse. The [Python reader](reader.py) independently verifies the prefix, selects records and optionally interprets the task actions `create`, `edit`, `close` and `reopen`. Both readers assume that the source authority already validated the accepted memory operations. They check the journal structure and content. They rely on Lorebin to verify native revision IDs during the round trip.

For this experiment, `head` is the lowercase SHA-256 digest of a compact UTF-8 JSON array containing the format, project, position, parent, request, actor, recorded time and ordered change rows. Each row is an array of the ID, kind, base revision, resulting revision and body. Missing revisions and removal bodies use `null`. The baseline parent is `null`. This lets both readers compare exact prefixes without depending on JSON object key order. A digest supplied only by the exporter cannot authenticate the exporter or prove that it included every change.

## Reproduce the checks

```sh
node --test research/journal/journal.test.cjs
node research/journal/trial.cjs ../lorebin ../lorebin.nvim
```

The [tests](journal.test.cjs) cover atomic changes, tied times, removals, stale writes, retries, forks, damaged exports, rule approvals and evidence. The [project trial](trial.cjs) needs a closed task with an unknown outcome and no unmet prerequisites in each supplied project. It changes disposable copies only. Counts depend on the input projects.

## Earlier writer experiment

The [archived recovery study](archive/README.md) records how a retired Lorebin prototype handled interrupted publications. The current trial captures changes externally and cannot test recovery inside the writer.
