# Journal retries preserved one publication across four interruptions

- TYPE: note
- CREATED: 2026-12-25T11:00:55.568Z
- UPDATED: 2026-12-25T11:00:55.568Z
- FILES: research/journal/recovery.py, research/journal/trial.cjs
- DATA: {"interruptions":4,"duplicatePublications":0,"recordComparisons":1510,"taskComparisons":880}
- CONTEXT: lorebin=0.19.0
- CONTEXT: os=macos
- COMMAND: python3 -B research/journal/recovery.py -v
- ACTION: {"id":"zfh5hmpegs1d","action":"create","statement":"d640323a33a403236f33561cf7097900ce8915cc4c22ea6834e77d45d2bba6b5","created":{"at":"2026-12-25T11:00:55.568Z","actor":"akc"},"data":{"command":"python3 -B research/journal/recovery.py -v"}}

The packaged arm64 Lorebin build with the experimental journal passed four recovery tests in disposable projects. Killing the writer before commit left the baseline unchanged. Killing it after commit left an intent and a receipt. A cleanup failure after materialization recovered without rewriting the task. An interruption before the inbox acknowledgment recovered the reserved ID. Retrying twice left one new position in each case. The native writer also reproduced the project trial results on copies of the same two projects. This tested process interruption and SQLite cleanup failures, not power loss.
