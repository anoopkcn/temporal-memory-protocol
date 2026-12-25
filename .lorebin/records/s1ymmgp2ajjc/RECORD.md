# Timeline revisions reproduced 42 views while final actions omitted earlier values

- TYPE: note
- CREATED: 2026-12-25T11:20:37.641Z
- UPDATED: 2026-12-25T11:20:37.641Z
- FILES: research/timelines/reader.cjs, research/timelines/study.test.cjs, research/timelines/trial.cjs
- DATA: {"controlledViews":28,"projectViews":14,"recordComparisons":1602,"projectTaskComparisons":880}
- CONTEXT: lorebin=0.19.0
- COMMAND: node --test research/timelines/study.test.cjs && node research/timelines/trial.cjs ../lorebin ../lorebin.nvim
- ACTION: {"id":"s1ymmgp2ajjc","action":"create","statement":"d716a51813e4db35a77c4a466ad1aca67b9000aa7b5c9548e6f561ad6bf233d8","created":{"at":"2026-12-25T11:20:37.641Z","actor":"akc"},"data":{"command":"node --test research/timelines/study.test.cjs && node research/timelines/trial.cjs ../lorebin ../lorebin.nvim"}}

One reader selected current and historical revisions through the same project position. On copies of two projects, the test driver assigned positions with native journaling off and retrieved bodies by exact revision after all writes. In a separate controlled history, all 28 positions matched the native journal. Actions alone lost temporary tags, when a plan received a value and the existence of a removed note. Mixing transaction members from different histories passed a size check but failed against a trusted checkpoint. The experiment assumes controlled writes and a known baseline.
