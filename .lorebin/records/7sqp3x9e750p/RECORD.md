# The TMP 0.2.0 task adapter ran with two files and Node.js

- TYPE: note
- CREATED: 2026-12-25T23:06:46.278Z
- UPDATED: 2026-12-25T23:06:46.278Z
- FILES: conformance/check.cjs, conformance/readers.test.cjs, IMPLEMENTING.md
- DATA: {"taskCases":7}
- CONTEXT: tmp=0.2.0
- CONTEXT: node=26.15.1
- COMMAND: node --test conformance/readers.test.cjs
- ACTION: {"id":"7sqp3x9e750p","action":"create","statement":"4b175af220c1f93faef13ff505ae31a1b415912f7bd85ca641af2edbd20e3c34","created":{"at":"2026-12-25T23:06:46.278Z","actor":"akc"},"data":{"command":"node --test conformance/readers.test.cjs"}}

The standalone example in IMPLEMENTING.md passed all seven task cases with only conformance/check.cjs and examples/cases.json copied from the repository. Only Node.js was on the shell path. Before the fix, the runner tried to locate the bundled JavaScript reader even when given an external command. The regression test copies the same two files and runs a separate Python adapter.
