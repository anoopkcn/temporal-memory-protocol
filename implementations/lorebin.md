# Lorebin integration checks

All 10 integration tests passed with [Lorebin 0.20.2](https://github.com/anoopkcn/lorebin/tree/6049d4220e8ca89ac0630edda14c1299751247ab) built from commit `6049d42` with Zig 0.17.1. The [TMP workflow](../.github/workflows/checks.yml) builds that commit in a separate job. Lorebin's [own workflow at that commit](https://github.com/anoopkcn/lorebin/blob/6049d4220e8ca89ac0630edda14c1299751247ab/.github/workflows/tmp.yml) targets the TMP 0.1.0 draft.

## Scope

The integration checks inspect the current state after each change. Lorebin also exposes an individual memory's timeline with `lorebin timeline ID` and an exact revision with `lorebin show ID --revision HASH`. Those reads cannot establish which revisions of other memories were visible at the same time.

The [view cases](../conformance/README.md#views) in TMP 0.2.0 exercise historical project queries in the two example readers. The Lorebin checks below cover selected current answers. They cannot establish full conformance to TMP 0.2.0.

| Behavior | How the checks exercise it |
| --- | --- |
| Statements and evidence | Compare observations with facts, edit labels and statements, replace memories and withdraw individual assessments. |
| Applicability | Compare the CLI with the JavaScript reader for 729 combinations of two condition keys on the fact, note and query. |
| Rules | Try authorized, unauthorized and stale changes. Check whether a hold or withdrawal permits a particular base approval. |
| Tasks | Distinguish closure triggers from prerequisites after completion, cancellation, reopening and import of an unknown result. |
| Relationships | Preview each direction in the matrix and check which link properties the CLI accepts. |

## Run the checks

Use a Unix-like system with Node.js and the Lorebin executable on `PATH`. Run the command from the TMP repository root.

```sh
node --test implementations/check-lorebin.cjs
```

To test a specific build, set `LOREBIN_BIN` to the executable's path. For example, if the two projects share a parent directory, build Lorebin in its own checkout and run the checks here.

```sh
(cd ../lorebin && zig build)
LOREBIN_BIN=../lorebin/zig-out/bin/lorebin node --test implementations/check-lorebin.cjs
```

The [test adapter](check-lorebin.cjs) creates temporary projects with isolated home and data directories. One test opens a local Unix socket to exercise rule permissions. The import test writes an example record directly in the temporary project to represent a closed task whose outcome is unknown. That part depends on Lorebin's storage format.

The portable suite and the [specification](../SPECIFICATION.md) can be used without installing Lorebin.
