# External capture reproduced the timeline study on Lorebin 0.19.1

- TYPE: note
- CREATED: 2026-12-25T13:05:00.623Z
- UPDATED: 2026-12-25T13:05:00.623Z
- FILES: research/timelines/study.test.cjs, research/journal/lorebin.cjs, research/timelines/trial.cjs, research/journal/trial.cjs
- SOURCE: s1ymmgp2ajjc@9ba8d43f7de33a89ddea54d7e6fe35206798dbde96de4020b69c6bbed9188b5f
- CONTEXT: lorebin=0.19.1
- DATA: {"controlledRecords":92,"controlledViews":28,"importedUnknown":123,"projectRecordComparisons":1517,"projectTaskComparisons":880,"projectViews":14}
- COMMAND: node --test research/timelines/study.test.cjs && node research/journal/trial.cjs ../lorebin ../lorebin.nvim && node research/timelines/trial.cjs ../lorebin ../lorebin.nvim
- ACTION: {"id":"0aek13s6cf9j","action":"create","statement":"7f8477fdb429432a257f39b128b890e98a8b01af7521d84aa1e0f0cafb5997fa","created":{"at":"2026-12-25T13:05:00.623Z","actor":"akc"},"data":{"command":"node --test research/timelines/study.test.cjs && node research/journal/trial.cjs ../lorebin ../lorebin.nvim && node research/timelines/trial.cjs ../lorebin ../lorebin.nvim"}}

The study captured each change from a full inventory and independently selected the exact revisions from individual timelines. Both reconstructions matched the live records at all 28 controlled positions. The two project trials each reproduced 1,517 record comparisons and 880 task answers across 14 positions. The copies started with 210 and five published memories. The extra Lorebin memory accounts for seven more comparisons than the original trial. The test driver supplied the order after import. This run cannot establish the order before import or test the retired writer's recovery behavior.
