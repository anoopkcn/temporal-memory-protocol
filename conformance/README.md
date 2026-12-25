# Testing an implementation

The [cases](../examples/cases.json) give small histories, queries and expected answers for TMP 0.2.0. The [specification](../SPECIFICATION.md#9-implementation-and-conformance) defines the requirements. The JSON notation below belongs to this test suite. You can implement an adapter in any language using only this guide and the specification.

## Run the suite

Run these commands from the repository root. The [runner](check.cjs) uses Node.js built-in modules. The default command checks the JavaScript reader. Pass a command after `--` to check another reader, or use `--group` to select one group. The optional Python reader uses Python 3.9 or later.

```sh
node conformance/check.cjs
node conformance/check.cjs --group views
node conformance/check.cjs -- python3 implementations/reader.py
node conformance/check.cjs --group tasks -- python3 implementations/reader.py
```

The runner starts the command once. It sends a JSON object on standard input and closes the stream. Return one JSON object on standard output and exit successfully. Send diagnostics to standard error. The runner exits with a nonzero status if the command fails, the output cannot be parsed or an answer differs.

To run your own adapter in another repository, copy `conformance/check.cjs` and `examples/cases.json` from the same TMP version. Keep those relative paths. With a command after `--`, the runner needs only those two files and Node.js. The [implementation guide](../IMPLEMENTING.md#test-one-behavior) includes a complete example.

For a [current-only reader](../SPECIFICATION.md#supported-views), run the relevant groups with `--group`. For example, `--group histories` checks the current answer after each change. Only `views` asks the adapter to answer earlier queries after later changes have arrived.

| What to test | Groups |
| --- | --- |
| Current answers | [histories](#histories), [applicability](#applicability), [tasks](#tasks), [replacements](#replacements) |
| Current and historical answers | [views](#views) |
| Acceptance of changes | [transactions](#transactions), [cycles](#cycles) |
| Rule changes and value selection | [rules](#rules) |
| Directed links and property validation | [relationships](#relationships) |

## Build an adapter

Accept an object whose keys are the requested groups. Each value is an array of independent cases. Start each case from its own initial state. Return the same keys with one answer per case in input order. The runner removes case names and expected answers before invoking the adapter. It compares JSON values exactly, ignoring object key order. Preserve array order. Treat identifiers as opaque strings.

For example, an adapter might receive this input.

```json
{
  "tasks": [
    {"history": ["cancelled"]},
    {"history": ["cancelled", "reopen", "completed"]}
  ]
}
```

It should return the following answers.

```json
{
  "tasks": [
    {"closed": true, "satisfied": false},
    {"closed": true, "satisfied": true}
  ]
}
```

The two readers in [JavaScript](../implementations/reader.cjs) and [Python](../implementations/reader.py) demonstrate the full interface.

### `histories`

Each `initial` entry maps an ID to the type of a published memory. The initial statement uses the memory ID. Apply the authorized `steps` in order. Each step's `read` array names the items or assessments to inspect immediately afterwards. Return one object per step mapping each requested ID to its state. In the case file, the keys of the step's `expect` object supply `read`.

| Operation | Meaning of the step |
| --- | --- |
| `assess` | Compare the current statement of the target fact with the current statement of `note`. The assessment receives `id` and records `judgment`. |
| `tag` | Change a label and keep the statement. |
| `revise` | Publish a new statement named `id` within the target memory. |
| `supersede` | Publish a distinct successor named `id` in the same scope as the target. |
| `withdraw` | Withdraw the target statement, assessment or rule approval. |
| `hold` | Pause the target rule under hold `id`. |
| `close` | Close the target task with the given `result`. |

For a note or fact, return `current`, `replaced` or `withdrawn`. For an assessment, return `current`, `historical` or `withdrawn`. For a rule, return `active`, `paused`, `withdrawn` or `replaced`. For a task, return `open` or its closure result. The history cases omit administrative details such as timestamps. The step order determines which changes a reader can see.

### `views`

Answer the `queries` in input order from a single history using the [view rule](../SPECIFICATION.md#one-rule-for-every-view). Each query selects its own inclusive position `at`. Omit `at` to select `latest`. Queries can go backwards and forwards.

The `types` map identifies the memories that can appear in the case. The entry in `changes` at `baseline` gives the full starting state. Ignore any earlier entries and gaps. Each later entry describes one transaction. Order entries by `at`. The cases use consecutive integers from `baseline` through `latest` so that gaps are detectable.

Each `set` maps affected IDs to complete replacements for the fields under test. An omitted field in a replacement loses its previous value. A memory omitted from a transaction after the baseline keeps its revision. A `null` value for a memory ID removes that memory. The field `rev` identifies the memory revision. The field `statement` identifies the content, which can stay the same across several revisions.

Return `unavailable` for a position outside the supplied range, a missing position or a transaction whose declared `size` differs from the number of entries in `set`. When `size` is omitted, the case supplies all members. Two entries at the same position in these cases represent incompatible alternatives and require `conflict`. Inspect only the history through the requested position.

Return an array with one answer per query. All reads except `revisions` name a `target` memory. Return `absent` when a complete view establishes that the target is missing, for example after removal. Return `unavailable` if a gap prevents the reader from establishing the view or if the answer requires a missing dependency. For example, after a note is removed, reading its tags returns `absent`. Checking an unchanged fact's assessment of that note returns `unavailable`.

| `read` | Answer at the selected position |
| --- | --- |
| `revisions` or omitted | Map each present memory ID to its `rev`. |
| `tags` | Return the target's tags, or an empty array if omitted. |
| `check` | Return the check ID, phase, result and cited note ID in an array. A non-null result means `ended`. Otherwise `started: true` means `in_progress` and the default is `planned`. Treat an omitted or null `result` or `note` as absent and return JSON `null` for that field. |
| `standing` | Compare the fact's statement with `assessment.fact` and the statement of `assessment.note` with `assessment.observation`. The cases use one assessment with no withdrawal. Return `historical` for a known mismatch even when the other endpoint is missing, `current` when both match and `unavailable` if a missing note prevents a decision. |
| `choice` | Resolve the one applicable exception against the active rule named by `base`. Compare its `extends` and any fallback with the base's `approval`. Return `exception`, `base`, `review` or `blocked` as in the [rule cases](#rules). |
| `approved` | Return `true` if the task's `approved` field identifies the current `submission`. Return `false` if the approval is absent or names an earlier submission. The cases require one review. |
| `unmet` | Return the IDs in `requires` whose tasks lack a `completed` result, preserving link order. An omitted `requires` means no prerequisites. |

The test adapter supports only the reads in this table. Return `unsupported` for any other read, such as `duration`. In task revisions, `actions` lists additional actions with unknown effects on the outcome. A nonempty list on a prerequisite makes the `unmet` query `unsupported`. The action does not affect a lookup of revision IDs or the prerequisites of an unrelated task.

### `transactions`

Start at position zero with the generation of each existing memory in `initial`. Each step asks one authorized actor to add `tag` to all memories in the `expected` map. Its values are the generations the actor read. Use the [acceptance rules](../SPECIFICATION.md#accepted-changes). In these cases each accepted change increments the position and each affected generation by one.

Return one array per step, in order. Each array contains the outcome, the current position and the full map of current generations after processing the request.

- Return `replayed` for an exact retry of an accepted request. Compare the entire request, including `tag` and `expected`, with the original request for that `id`. Map key order does not matter.
- Return `rejected` if an accepted ID is reused with changed instructions or any expected generation is stale.
- Otherwise return `applied`. Only this outcome changes the state.

### `cycles`

Each case checks a single relation. The `relation` field names `requires`, `extends` or the `supersedes` property. The existing `links` and the proposed `add` arrays contain pairs in `[source, target]` order. Assume that the initial links are acyclic and that all other acceptance checks pass. Return `rejected` if adding the entire batch creates a self-link or cycle. Otherwise return `applied`.

### `replacements`

Start from `target`. Each pair in `supersedes` lists the successor first and its predecessor second. These are all the known replacement links, including links to inaccessible items. The `available` array lists the memories that can be read. All replacements share one type and scope. The cases include imported histories that a writer would reject.

Follow the [replacement chain](../SPECIFICATION.md#following-replacements) from the target. Return an object such as `{"id":"C"}` naming the final reachable memory, `unavailable` for an inaccessible successor or `conflict` for competing successors or a cycle on this path. Ignore disconnected chains.

### `applicability`

The `fact` and `query` maps supply requirements. The `note` map supplies observed values. Return `here`, `elsewhere` or `unknown` for a current assessment using [section 6](../SPECIFICATION.md#6-evidence-on-a-fact). A known mismatch takes precedence over a missing value.

### `rules`

Each case starts with an active base approval `base` and an active local exception `local` at generation zero. The exception names the approval it extends in `local.extends`. That approval can differ from the current `base`. Only `local.owner` can change the exception. Each step identifies the requested action by `id`, names `local.id` as its `target` and supplies the `actor` and `expected` generation. A rejected request leaves the state and generation unchanged.

Apply the requests in `steps`. For each request, return an array with four values in order.

1. Return `applied` or `rejected` for the request.
2. Report `active`, `paused` or `withdrawn` for the exception.
3. Give the resulting generation as an integer.
4. Report `exception`, `base`, `review` or `blocked` for the selection in the local scope.

Use the [rule transitions and selection table](../SPECIFICATION.md#7-authority-on-a-rule) for `hold`, `release` and `withdraw`. A release identifies the open hold with `hold`. The instruction `fallback: "block"` blocks automatic selection. A fallback identifying a base approval authorizes that exact approval only. An omitted fallback gives no permission.

### `tasks`

Start open and apply `history` in order. Outcomes are `completed`, `cancelled` and the imported result `unknown`. A `reopen` ends the effect of the previous closure. Return `closed` for a trigger waiting for closure and `satisfied` for a prerequisite requiring completion. Both fields are booleans.

### `relationships`

The `from` and `to` fields give the types of two distinct memories. Return the verb from the [relationship matrix](../SPECIFICATION.md#4-relationships). If any of the optional `properties` is invalid for that pair, return JSON `null`. These cases test which properties are permitted. Assume valid property values, matching scopes for replacements and no cycles.

## Interpret the results

Report the TMP version, the tested groups and the tool's supported operations and views. Passing examples alone cannot establish full conformance. For example, the transaction cases simulate ordered requests. They cannot establish that an implementation prevents duplicate writes under concurrent retries. The review example in `views` checks a single approval and leaves independent reviewer selection to the workflow.

To check the suite itself, run `node --test conformance/readers.test.cjs` with Node.js and Python 3.9 or later available. For each in-range view query, the tests truncate the history at the requested position and reverse the input order. Both readers must give the original answer when asked for the current view and when given that position explicitly.

Separate tests change the accepted order of two transactions and restore a missing transaction. The readers must distinguish when a task was waiting for a prerequisite even though both histories end with the same revisions. The tests also compare answers at each history step and across 729 condition combinations, and check that the runner rejects missing or incorrect answers.
