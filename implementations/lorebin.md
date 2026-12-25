# Lorebin and TMP 0.1.0

[Lorebin](https://github.com/anoopkcn/lorebin) stores project memories and exposes them through a command-line interface. The checks here target the local 0.19.0 build at commit `4cd65cc`. Lorebin and TMP use separate version numbers.

## Scope

Lorebin reads and writes the current project view. The integration checks inspect each state as the example runs. Reconstructing an arbitrary earlier project view from the finished history remains outside this implementation's scope.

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
