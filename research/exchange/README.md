# Can two tools exchange a TMP history?

Yes, for the four memories in this experiment. A JavaScript reader and an independent Python reader backed by SQLite agreed after all ten accepted changes. The returning history preserved every field. Comparing only the final state missed two changes in meaning.

## Reproduce the experiment

From the repository root, run the following command with Node.js and Python 3 with SQLite available. It uses no network or third-party packages.

```sh
node --test research/exchange/roundtrip.test.cjs
```

The [JavaScript test](roundtrip.test.cjs) sends a project with an observation, a claim, a retention rule and a task to the [Python receiver](receiver.py). It sends the events without expected answers. All ten events share a timestamp, so only their accepted positions determine order.

The receiver stores fields in relational columns, queries each position and rebuilds the history from those rows. The test compares the decoded data and checks the answers with the [JavaScript reader](../../implementations/reader.cjs) before and after the round trip. It checks which assessment still applies to the current statements, its judgment, whether the rule is paused, the task result and whether the prerequisite is satisfied.

The receiver reads a JSON array from standard input and writes one result per packet in order. A successful result contains the reconstructed `packet` and its `views`. A rejected packet returns an `error` of `unavailable`, `conflict` or `unsupported`. The receiver processes the next packet independently.

## What the tests caught

- The receiver withheld answers for a truncated history, swapped positions, a reused action ID, the wrong hold, a reversed link, two invalid statement references, a missing reviewer, a repeated closure and a second task outside the prototype's scope. It also rejected an unfamiliar operation, an unsupported fallback instruction and an unfamiliar task result.
- A missing initial list or a malformed event left the next valid packet intact.
- Changing a contrary judgment to consistent left the final assessment standing unchanged. Changing an imported task result from unknown to completed briefly satisfied a prerequisite. Reopening and completing the task hid that difference in the final state.
- Changing the reviewer's identity left every sampled answer unchanged. Comparing the complete returned history caught the substitution. A recipient without the original cannot detect that change from this packet alone.

## Recommendation

Test both the returned history and decisions at intermediate positions. Preserve project, action and statement identities, link direction, authorship, accepted order and explicit outcomes. A tool that cannot interpret a decision should report the limitation before supplying a value that depends on it.

This experiment assumes a complete ordered export from one authority and one task and rule per project. It checks a pinned support link and a simple hold and release. It does not check branch reconciliation, scoped fallback resolution, provenance authentication or a live transfer between production stores. The JSON and SQL layouts are experimental. [TMP 0.1.0](https://github.com/anoopkcn/temporal-memory-protocol/blob/db25a227a9e7b9f4b3aab51ae83c436012cbeabe/SPECIFICATION.md) leaves the exchange format open.
