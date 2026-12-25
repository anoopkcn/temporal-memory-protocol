# Does a current view improve agent decisions?

The two sessions given a compact view answered all 54 questions correctly. The two given a plain history answered 53 correctly. The compact view used 46% fewer input bytes. This small pilot cannot establish an accuracy improvement.

## What we measured

The original [study](study.cjs) used Lorebin 0.19.0 to build three synthetic projects and record nine decisions in each. One team decides whether to accept a measurement, another chooses a retention period and the third decides whether to begin cleanup, send a reminder or wait. The action policies belong to the scenarios. For example, the team stops on a current contrary observation in scope. TMP itself assigns no such policy.

We specified the expected decision at each step and checked it against the CLI before collecting answers. Six fresh assistant sessions each received one questionnaire. Each session read a single file containing the operating instructions and 27 cases. It had no access to the answer key through the prompt. The sessions returned action labels without executing them.

| Information supplied | Forward order | Reverse order | Bytes per questionnaire |
| --- | ---: | ---: | ---: |
| Ordered history in plain language | 27/27 | 26/27 | 8,019 |
| Same history plus the current view | 27/27 | 27/27 | 9,698 |
| Current view and question alone | 27/27 | 27/27 | 4,352 |

The first two conditions were the original comparison. The third was an exploratory follow-up after we saw the first scores. Each condition used the same instructions and question order, once forward and once reversed. The current view includes selected fields from the actual CLI responses. It summarizes assessment standing and scope, returns the resolver's status and value, or lists unmet prerequisites and whether a reminder is ready.

The only miss came in case 17. The default changed from 14 days to 12 and back to 14. The owner released the hold on the exception. One reader chose 14 days. The exception was still bound to the old approval, so the correct action was to wait for review.

## Reproduce the inputs and scores

Run these commands from the TMP repository with Node.js 24 or later and Lorebin 0.19.1 on `PATH`. Set `LOREBIN_BIN` to select a specific build.

```sh
node research/decisions/study.cjs
node research/decisions/study.cjs log
node research/decisions/study.cjs view reverse
node research/decisions/study.cjs compact
```

The first command recreates the projects, verifies the questionnaire digests and scores the [saved answers](answers.json). The other commands print the inputs. Append `reverse` to any condition to reverse case order. Each digest includes the final newline. The byte counts measure only the questionnaire text. They exclude the message asking the reader to open the file, the tool call and the response. The commands make no model requests.

To repeat the pilot, give one questionnaire to each new session. Ask it to read only that file once and return the JSON array without other tools or outside information. Use the same model for all conditions. Record the model and settings if available. The original sessions used the same default Codex agent configuration without prior conversation history. The results describe those particular runs.

## What remains open

The 27 questions share three histories, so the answers are correlated. Both orders reuse the same cases. Readers got explicit policies and all relevant information. The resolver already calculates the approved value. The experiment measures whether an agent uses that help correctly. It does not measure retrieval, tool selection, response time, token cost or performance on unfamiliar repositories.

For a stronger test, use held-out projects, let agents choose what to retrieve and score actual downstream actions. Give both conditions the same information budget. Keep a way to inspect the underlying history whenever an agent needs to explain or challenge a decision.
