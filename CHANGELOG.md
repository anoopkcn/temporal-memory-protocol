# Change history

## Compatibility

The specification, examples and test runner share a version. Cite the exact version and [describe the operations and views you support](SPECIFICATION.md#9-implementation-and-conformance). Implementations use their own release numbers.

During the experimental 0.x series, a minor release can change required behavior or the adapter interface. Patch releases clarify wording, correct examples or fix tooling while preserving the specified behavior and adapter interface. A change to a required answer calls for a new minor release. The first stable release will define the compatibility guarantees for 1.x.

## 0.2.0 (2026-12-26, experimental)

Current and historical queries use one rule. Choose a project position once and evaluate every dependency there. Omitting the position selects the latest accepted change. The four memory types and their relationship matrix stay the same.

- The specification distinguishes a memory revision from its statement. It explains how to preserve action phases, changes to links and removals so later edits cannot change earlier answers.
- A transaction becomes visible at one position across all affected timelines. A current-only tool can use a consistent snapshot without storing project positions or a replayable history.
- The specification distinguishes an unsupported query, missing information, a conflict and known absence. It explains how to follow replacements, recognize retries and check approvals after a submission changes.
- The default suite adds `views`, `transactions`, `cycles` and `replacements`. Adapters can select an existing group with `--group NAME`. The two example readers check the same answers by replaying transactions and by selecting individual revisions.
- The [implementation guide](IMPLEMENTING.md) includes a standalone adapter. External adapters need only the runner and the case file from this repository.

## 0.1.0 (experimental draft)

This first standalone draft carries forward the memory model and examples developed in Lorebin. TMP has its own version so implementations can cite the rules they follow independently of their release schedules.

- The specification defines four memory types, their directed relationships and the order in which changes take effect.
- The conformance section distinguishes current and historical views and describes what a reader or writer can claim to support.
- The examples cover evidence, rule decisions, task outcomes and all 16 ordered pairs of memory types. They include both permitted and invalid link properties.
- The test runner accepts adapters in any language. The JavaScript and Python readers demonstrate the test interface. A separate set of checks exercises the Lorebin CLI.
