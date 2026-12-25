# Testing an implementation

The [cases](../examples/cases.json) give small histories, queries and expected answers for TMP 0.1.0. Use them to check the behaviors your tool implements. The [specification](../SPECIFICATION.md#9-implementation-and-conformance) defines the requirements. The JSON notation below belongs to this test suite.

## Run the suite

Run these commands from the repository root. The [runner](check.cjs) uses Node.js built-in modules. The default command checks the JavaScript reader. Pass a command after `--` to check another reader, or use `--group` to select one group.

```sh
node conformance/check.cjs
node conformance/check.cjs -- python3 implementations/reader.py
node conformance/check.cjs --group tasks -- python3 implementations/reader.py
```

The runner starts the command once. It sends a JSON object on standard input and closes the stream. Return one JSON object on standard output and exit successfully. Send diagnostics to standard error. The runner exits with a nonzero status if the command fails, the output cannot be parsed or an answer differs.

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

To check the suite itself, run `node --test conformance/readers.test.cjs` with Node.js and Python 3 available. These tests compare the readers at each history step and across 729 condition combinations. They also check that the runner rejects missing or incorrect answers.
