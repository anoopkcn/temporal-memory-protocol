# Implementing TMP 0.2.0

Start with one question your tool needs to answer. This guide builds a reader that lists a task's unmet prerequisites. The [specification](SPECIFICATION.md) defines the behavior. You can choose your own data model, language and interface.

## Read a task from one snapshot

Suppose a task D requires approval task P. Store the link on D and the outcome on P. Read both tasks from the same snapshot. When P changes, the answer for D can change even if D keeps its original revision.

| Position | Accepted change | D's revision | P's revision | Unmet prerequisites of D |
| --- | --- | --- | --- | --- |
| 1 | Publish D and P together. D requires P. | D1 | P1, open | P |
| 2 | Cancel P. | D1 | P2, cancelled | P |
| 3 | Reopen P. | D1 | P3, open | P |
| 4 | Complete P. | D1 | P4, completed | None |
| 5 | Reopen P. | D1 | P5, open | P |

Use the [task outcome table](SPECIFICATION.md#8-work-on-a-task) to evaluate each direct prerequisite. The following procedure assumes a complete snapshot of one project.

1. Look up D. Return `absent` if D is missing.
2. Read the outgoing `requires` links on that revision of D. Look up every target in the same snapshot.
3. If a target is missing, return `unavailable`. If an action with unknown effects could change a required outcome, return `unsupported`.
4. Return the targets whose current result is anything other than `completed`. Include open tasks and tasks closed with a cancelled or unknown outcome.

Cancellation at position 2 can trigger a notification waiting for P to close. It cannot satisfy D's prerequisite. If you cache D's unmet prerequisites, the cache must account for changes to P as well as D.

## Decide which views to support

A current-only reader can use one consistent database snapshot for the whole query. In the example it returns P at position 5. It reports `unsupported` if asked for an earlier position.

A historical reader needs to recover the revisions visible together at each position it supports. At position 4 it must select D1 and P4 even after P5 arrives. Replaying a complete sequence of transactions from a known baseline and selecting revisions from ordered timelines are two ways to do this.

If position 4 is within the reader's supported range but the transaction at that position is missing, the answer is `unavailable`. The reader can still answer at position 3. See the [view procedure](SPECIFICATION.md#one-rule-for-every-view) for incomplete and conflicting histories.

## Test one behavior

The [test runner](conformance/README.md) sends JSON to a command on standard input and compares its output with the expected answers. This small adapter checks just the distinction between closure and completion. Run it at the repository root with Node.js in a POSIX shell.

```sh
node conformance/check.cjs --group tasks -- node -e '
const input = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
const tasks = input.tasks.map(({ history }) => {
  let result = null
  for (const event of history) result = event === "reopen" ? null : event
  return { closed: result !== null, satisfied: result === "completed" }
})
console.log(JSON.stringify({ tasks }))
'
```

Replace the command after `--` with your own adapter. Have it exercise your tool's task operations and read the results back. Run the [views group](conformance/README.md#views) if you implement its historical queries. The JSON fields describe test inputs and answers. Your production interface can look different.

## Add a writer

If your tool accepts changes, read the [acceptance rules](SPECIFICATION.md#accepted-changes). For a request to change both D and P, check both generations and all proposed links before publishing either change. A stale generation on P leaves D unchanged. Give the accepted changes one shared position. A retry of that request leaves both generations and the position unchanged.

Test stale requests and retries with the [transactions group](conformance/README.md#transactions). Also exercise your actual storage with competing writers. For example, submit two different edits against the same generation. Only one can succeed.

## Describe what you support

Name the TMP version, operations, role, views and limits in your [conformance claim](SPECIFICATION.md#9-implementation-and-conformance). List the test groups you ran separately. The adapter above checks task outcomes alone. It cannot establish that a database reads D and P from one snapshot.

## Moving from the 0.1.0 draft

The four memory types and relationship matrix are unchanged. Check that a label edit can create a new revision without invalidating the statement, that each query selects one project position and that no later action result appears in an earlier view. A current-only reader can keep that scope.

The default test run now includes `views`, `transactions`, `cycles` and `replacements`. Existing adapters can select a group with `--group` while adding support for other questions.
