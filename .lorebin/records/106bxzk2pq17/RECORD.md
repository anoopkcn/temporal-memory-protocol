# The relationship check passes with and without the link command

- TYPE: note
- CREATED: 2026-12-26T10:22:50.227Z
- UPDATED: 2026-12-26T10:22:50.227Z
- FILES: implementations/check-lorebin.cjs
- COMMAND: node --test implementations/check-lorebin.cjs
- CLAIM: c-ptgct9bcn74t
- PRODUCER: akc
- RUN: c-ptgct9bcn74t
- EVENT: 106bxzk2pq17
- CHECK: passed
- SOURCE: cwrr7f9xys40@31ef572e4a33062d80fc400903c16cd2d032b07f786afa4fcad69fc4530aabc5
- ACTION: {"id":"106bxzk2pq17","action":"create","statement":"a6e5c675d8ed3f5799690946a7dc519717f6c6e7c6cd260693933c22e01ea9e1","created":{"at":"2026-12-26T10:22:50.227Z","actor":"akc"},"data":{"command":"node --test implementations/check-lorebin.cjs","producer":"akc","run":"c-ptgct9bcn74t","event":"106bxzk2pq17"}}

On 2026-12-26 the updated check passed 10 of 10 tests with Lorebin 0.20.2 (`6049d42`), which still has `link`, and with the unreleased Lorebin commit `0e2cbcd`, which only has `edit --link`. Both ran on macOS.

Both conformance adapters passed all 26 relationship cases, and `conformance/readers.test.cjs` passed 8 of 8. The documentation link check was not run because `lychee` is not installed here.
