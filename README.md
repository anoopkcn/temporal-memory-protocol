# Temporal Memory Protocol

**TMP 0.2.0 is an experimental release.** See the [release notes](releases/v0.2.0.md) for changes since the [0.1.0 draft](https://github.com/anoopkcn/temporal-memory-protocol/tree/db25a227a9e7b9f4b3aab51ae83c436012cbeabe).

The Temporal Memory Protocol defines how tools interpret project memories as they change. A memory's timeline follows one item through the project's history. A [project view](SPECIFICATION.md#one-rule-for-every-view) reads the relevant timelines at one shared position. A current query uses the latest accepted position. A historical query supplies an earlier one.

[Read the specification](SPECIFICATION.md), [build a reader](IMPLEMENTING.md) or [test an implementation](conformance/README.md).

## Why time matters

A team keeps source files for seven days because it expects every export to finish within a week. Four memories describe that situation.

| Type | What it records | Example |
| --- | --- | --- |
| Note | An observation | Export 24 took four days. |
| Fact | A claim that can be tested | Every export finishes within seven days. |
| Rule | An approved decision | Keep source files for seven days. |
| Task | Work to do | Obtain approval to change the retention period. |

A reviewer compares the note with the fact and records a consistent result. The next day, a corrected log shows that the export took nine days. The earlier assessment becomes historical. A new assessment can record the contrary evidence. The retention rule remains in force until an authorized decision changes it. If the approval task is cancelled, work that requires its completion stays blocked.

The fact itself stayed the same when the note changed. To recover the reviewer's original conclusion, read both memories at the position of the review. The [five-step example](SPECIFICATION.md#1-a-history-in-five-steps) shows what a reader can conclude after each change. The [relationship matrix](SPECIFICATION.md#4-relationships) gives each ordered pair of types a meaning.

## Try it

Run the [JavaScript reader](implementations/reader.cjs) from this directory with Node.js. Both commands use only built-in modules.

```sh
node conformance/check.cjs
node conformance/check.cjs --group views
```

The second command runs just the [view cases](conformance/README.md#views). The JavaScript reader replays transactions through the selected position. The [Python reader](implementations/reader.py) selects revisions from individual timelines. With Python 3.9 or later installed, run both approaches against the same questions.

```sh
node conformance/check.cjs -- python3 implementations/reader.py
node --test conformance/readers.test.cjs
```

Both readers implement the [example cases](examples/cases.json). They illustrate a subset of the specification. [Lorebin](implementations/lorebin.md) is a separate implementation with its own optional integration checks.

## Implement TMP

The [implementation guide](IMPLEMENTING.md) follows a task through cancellation, reopening and completion. It includes a runnable adapter for one behavior. You can support [current views alone](SPECIFICATION.md#supported-views) by reading dependencies from one consistent snapshot. Historical queries also require a way to recover which revisions were visible together at the requested position.

To test your own command, copy [the runner](conformance/check.cjs) and [the cases](examples/cases.json) from this version, keeping their relative paths. Follow the [adapter instructions](conformance/README.md) to select the groups you support. You can use any language and storage format.

## Research

The [timeline study](research/timelines/README.md) shows one way to reconstruct earlier views from exact revisions and the order of changes across memories. Other [studies](research/README.md) explore exchange between tools and the decisions agents make with project memory. The prototypes and their storage formats are outside the protocol.

## Versions and license

The specification and its examples share one version. See the [compatibility policy](CHANGELOG.md#compatibility), [change history](CHANGELOG.md) and [MIT license](LICENSE).

## Publishing a release

Push a tag such as `v0.3.0` on the commit that declares `0.3.0` in the specification and changelog and includes `releases/v0.3.0.md`. The [release workflow](.github/workflows/release.yml) runs the conformance, documentation and Lorebin checks. When they pass, it publishes a [GitHub Release](https://github.com/anoopkcn/temporal-memory-protocol/releases) with the tagged notes. Rerunning the workflow preserves an existing release.

Tags such as `v0.3.0-rc.1` publish prereleases. GitHub generates the notes if the tag has no matching notes file.
