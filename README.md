# Temporal Memory Protocol

**TMP 0.1.0 is an experimental draft.**

The Temporal Memory Protocol defines how tools interpret project memories as they change. Two tools reading the same history through the same point, under the same conditions, should agree on which evidence applies, which decisions are in force and which work is complete.

[Read the specification](SPECIFICATION.md) or [run the conformance cases](conformance/README.md).

## Why time matters

A team keeps source files for seven days because it expects every export to finish within a week. Four memories describe that situation.

| Type | What it records | Example |
| --- | --- | --- |
| Note | An observation | Export 24 took four days. |
| Fact | A claim that can be tested | Every export finishes within seven days. |
| Rule | An approved decision | Keep source files for seven days. |
| Task | Work to do | Obtain approval to change the retention period. |

A reviewer compares the note with the fact and records a consistent result. The next day, a corrected log shows that the export took nine days. The earlier assessment becomes historical. A new assessment can record the contrary evidence. The retention rule remains in force until an authorized decision changes it. If the approval task is cancelled, work that requires its completion stays blocked.

Each memory has a timeline. The [relationship matrix](SPECIFICATION.md#4-relationships) gives each ordered pair of types a meaning. The [five-step example](SPECIFICATION.md#1-a-history-in-five-steps) shows what a reader can conclude after each change.

## Try it

Run the [JavaScript reader](implementations/reader.cjs) from this directory with Node.js. The command uses only built-in modules.

```sh
node conformance/check.cjs
```

To compare two approaches, run the [Python reader](implementations/reader.py) and the cross-checks. The JavaScript reader updates its state after each change. The Python reader examines earlier events to answer history questions.

```sh
node conformance/check.cjs -- python3 implementations/reader.py
node --test conformance/readers.test.cjs
```

Both readers implement the [example cases](examples/cases.json). They illustrate a subset of the specification. [Lorebin](implementations/lorebin.md) is a separate implementation with its own optional integration checks.

## Implement TMP

Start with the [shared requirements](SPECIFICATION.md#9-implementation-and-conformance). Choose the behaviors and views your tool can support. Then use the [adapter instructions](conformance/README.md) to compare your answers with the examples. Your tool can use its own storage, transport and APIs.

The draft and its examples are versioned together. See the [change history](CHANGELOG.md) and [MIT license](LICENSE).
