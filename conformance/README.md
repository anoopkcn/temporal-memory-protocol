# Testing an implementation

The [cases](../examples/cases.json) give small histories, queries and expected answers for TMP 0.2.0-dev. Use them to check the behaviors your tool implements. The [specification](../SPECIFICATION.md#9-implementation-and-conformance) defines the requirements. The JSON notation below belongs to this test suite.

## Run the suite

Run these commands from the repository root. The [runner](check.cjs) uses Node.js built-in modules. The default command checks the JavaScript reader. Pass a command after `--` to check another reader, or use `--group` to select one group.

```sh
node conformance/check.cjs
node conformance/check.cjs --group views
node conformance/check.cjs -- python3 implementations/reader.py
node conformance/check.cjs --group tasks -- python3 implementations/reader.py
```

The runner starts the command once. It sends a JSON object on standard input and closes the stream. Return one JSON object on standard output and exit successfully. Send diagnostics to standard error. The runner exits with a nonzero status if the command fails, the output cannot be parsed or an answer differs.

For a [current-only reader](../SPECIFICATION.md#supported-views), run the relevant groups with `--group`. For example, `--group histories` checks the current answer after each change. Only `views` asks the adapter to answer earlier queries after later changes have arrived.

## Build an adapter

Accept an object whose keys are the requested groups. Each value is an array of independent cases. Start each case from its own initial state. Return the same keys with one answer per case in input order. The runner removes case names and expected answers before invoking the adapter.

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

For a note or fact, report its disposition. For an assessment, report its standing. For a rule, report the approval's state or replacement. For a task, report `open` or its closure result. The history cases omit administrative details such as timestamps. The step order determines which changes a reader can see.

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
| `standing` | Compare the fact's statement with `assessment.fact` and the statement of `assessment.note` with `assessment.observation`. The cases use one assessment with no withdrawal. Return `current` while both match, `historical` for a known mismatch and `unavailable` if a missing note prevents a decision. |
| `choice` | Resolve the one applicable exception against the active rule named by `base`. Compare its `extends` and any fallback with the base's `approval`. Return `exception`, `base`, `review` or `blocked` as in the [rule cases](#rules). |
| `unmet` | Return the IDs in `requires` whose tasks lack a `completed` result, preserving link order. An omitted `requires` means no prerequisites. |

### `applicability`

The `fact` and `query` maps supply requirements. The `note` map supplies observed values. Return `here`, `elsewhere` or `unknown` for a current assessment using [section 6](../SPECIFICATION.md#6-evidence-on-a-fact). A known mismatch takes precedence over a missing value.

### `rules`

Each case starts with an active base approval `base` and an active local exception `local` at generation zero. The exception names the approval it extends. Only `local.owner` can change it. The field `expected` is the generation supplied by the requester and remains part of the input. A rejected request leaves the state and generation unchanged.

Apply the requests in `steps`. For each request, return an array with four values in order.

1. Return `applied` or `rejected` for the request.
2. Report `active`, `paused` or `withdrawn` for the exception.
3. Give the resulting generation as an integer.
4. Report `exception`, `base`, `review` or `blocked` for the selection in the local scope.

A release identifies the open hold with `hold`. The instruction `fallback: "block"` blocks automatic selection. A fallback identifying a base approval authorizes that exact approval only. An omitted fallback gives no permission.

### `tasks`

Start open and apply `history` in order. Outcomes are `completed`, `cancelled` and the imported result `unknown`. A `reopen` ends the effect of the previous closure. Return `closed` for a trigger waiting for closure and `satisfied` for a prerequisite requiring completion. Both fields are booleans.

### `relationships`

The `from` and `to` fields give the types of two distinct memories. Return the verb from the [relationship matrix](../SPECIFICATION.md#4-relationships). If any of the optional `properties` is invalid for that pair, return JSON `null`. These cases test which properties are permitted. Assume valid property values, matching scopes for replacements and no cycles.

## Interpret the results

Report the TMP version, the tested groups and the tool's supported operations and views. Passing examples alone cannot establish full conformance. The cases omit some requirements, including recovery from incomplete histories, conflicting replacements, concurrent retries and review workflows.

To check the suite itself, run `node --test conformance/readers.test.cjs` with Node.js and Python 3 available. For each in-range view query, the tests truncate the history at the requested position and reverse the input order. Both readers must give the original answer when asked for the current view and when given that position explicitly.

A separate test changes the accepted order of two transactions. The readers must distinguish when a task was waiting for a prerequisite even though both histories end with the same revisions. The tests also compare answers at each history step and across 729 condition combinations, and check that the runner rejects missing or incorrect answers.
