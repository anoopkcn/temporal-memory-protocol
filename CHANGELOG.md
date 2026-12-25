# Change history

## 0.2.0-dev (unreleased experimental draft)

Current and historical queries use one rule. Choose a project position once and evaluate every dependency there. Omitting the position selects the latest accepted change. The four memory types and their relationship matrix stay the same.

- The specification distinguishes a memory revision from its statement. It explains how to preserve action phases, changes to links and removals so later edits cannot change earlier answers.
- A transaction becomes visible at one position across all affected timelines. A current-only tool can use a consistent snapshot without storing project positions or a replayable history.
- The default suite now includes the `views` group. Adapters can implement it or run an existing group with `--group NAME`. The two example readers check the same answers by replaying transactions and by selecting individual revisions.

## 0.1.0 (experimental draft)

This first standalone draft carries forward the memory model and examples developed in Lorebin. TMP has its own version so implementations can cite the rules they follow independently of their release schedules.

- The specification defines four memory types, their directed relationships and the order in which changes take effect.
- The conformance section distinguishes current and historical views and describes what a reader or writer can claim to support.
- The examples cover evidence, rule decisions, task outcomes and all 16 ordered pairs of memory types. They include both permitted and invalid link properties.
- The test runner accepts adapters in any language. The JavaScript and Python readers demonstrate the test interface. A separate set of checks exercises the Lorebin CLI.
