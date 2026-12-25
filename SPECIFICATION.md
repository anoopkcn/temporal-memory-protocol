# Temporal Memory Protocol

**Version 0.2.0, experimental**

The Temporal Memory Protocol (TMP) defines how tools interpret project memories as they change. Given the same accepted history, position and conditions, readers that support the same question must agree on which statements are current, which evidence applies, which decisions are in force and which prerequisites have been met.

A memory's timeline follows the accepted changes to that memory. A project view shows the state of all relevant memories at one position in the project's accepted history. The current view uses the latest position. Tools can support current views alone or also answer queries at earlier positions.

## How to read this specification

Sections 2 through 9 define the requirements for the operations a tool claims to support. A reader interprets accepted changes. A writer also decides which changes to accept. Section 9 explains how to [declare support](#9-implementation-and-conformance) for part of TMP.

The definitions, procedures and tables specify the required behavior. "Must" marks an obligation, "must not" a prohibition and "may" a choice. Examples illustrate the rules. Terms such as `unavailable` name distinct results. Tools may use their own names and representations if callers can distinguish those results.

TMP leaves storage, transport, authentication, search ranking and exchange syntax to the implementation. A tool can use files, tables or an event log. The JSON in the [conformance cases](examples/cases.json) belongs to the test suite.

## 1. A history in five steps

A studio keeps source files for seven days. The policy assumes that every export finishes within a week.

| Step | What someone records | What a reader can conclude |
| --- | --- | --- |
| 1 | A note reports that one export took four days. A reviewer assesses it against the seven-day fact. | The observation is consistent with the claim. One run cannot establish the universal claim. |
| 2 | A corrected note replaces the first. The same export took nine days. | The original comparison is historical. The new note has no assessment yet. |
| 3 | The reviewer assesses the corrected note against the fact. | The new assessment is contrary. The seven-day policy remains in force. |
| 4 | The policy owner places the studio rule on hold. | Automatic selection for the studio needs an explicit fallback decision. The observation and both comparisons remain accessible. |
| 5 | The team cancels the task to authorize a cleanup change. | The task ended. Work requiring that authorization still lacks its prerequisite. |

The fact's timeline stays unchanged between steps 1 and 2. The assessment changes standing because the note changed. Even after step 5, a query through step 1 reports the original comparison as `current`. A query through step 2 reports it as `historical`. Both answers use the same assessment on the fact.

## 2. Identity and time

A project is a namespace for memory and action identifiers. An identifier is opaque, unique within its namespace and never reused. A reference across projects includes the originating project. Project positions are comparable only within one accepted history. This version defines views within one project. It defines no order across projects.

A memory has one stable identifier, one immutable type, successive revisions and one timeline.

A writer must preserve the distinctions below. One identifier can serve several roles when the corresponding items always begin together.

| Reference | What it identifies | When it changes |
| --- | --- | --- |
| Memory | The continuing item | A distinct item gets a new identity. |
| Statement | The exact content that someone asserted or approved | A substantive revision creates a new statement. |
| Action | A particular occurrence, such as a comparison or hold | Each new occurrence gets its own identity. |
| Memory revision | The exact published state of one memory, including its statement, outgoing links, metadata and action data at that point | A change to that state creates a revision even when the statement stays the same. |
| Generation | The accepted state of one memory against which a writer checks a request | Each accepted transaction affecting that memory advances its generation once. |
| Project position | A boundary in the project's accepted history | Each accepted transaction advances the project by one position, however many memories it affects. |

Content includes the text, subject, structured values, units, observed conditions and other information that determines meaning. A subject identifies what the memory concerns. A condition map limits its scope. Conditions map names to known, nonempty string values. Compare subjects, condition names and values exactly. Map order has no significance.

An issuer can also provide labels, citations and provenance. Tags, display names and unrelated activity leave the statement unchanged. Changing a number, condition, criterion or substantive wording requires a new statement. Restoring earlier content after a substantive change or withdrawal creates a fresh statement, even when the text matches exactly. A reader must use statement identity to compare versions. If it cannot establish that an edit preserved meaning, it must withhold current use of the old comparison until review.

### Accepted changes

The project authority accepts changes in a stable order. A transaction is the set of changes it accepts together. All its effects become visible together. Each transaction establishes one position in that history. Separate transactions have distinct, ordered positions, even when their timestamps match. A position can be implicit. For example, a consistent snapshot of the authority's current state establishes the latest position for a query.

A memory's timeline consists of the accepted changes to that memory in project order. Each change must identify the actor, recording time, affected memory and versions involved. For each affected memory, the transaction must determine one resulting revision or record its removal. Changes accepted together share a position across timelines. The [views a tool supports](#supported-views) determine which positions it must be able to recover.

An answer about one memory can change when a dependency changes. This requires no new revision of the first memory. For example, completing a prerequisite can make a task ready without changing the dependent task's timeline.

The order across timelines matters. Suppose a team adds a prerequisite to a task and completes that prerequisite in separate transactions. If the link comes first, the task is blocked between the transactions. If completion comes first, the task never waits for that prerequisite. Both histories end with the same task revisions.

For each request, the authority must make the following decision against one accepted state. The project determines which actors may perform each operation. A retry belongs to the same project and actor as the original request.

1. Recognize a retry of an accepted request before testing its original preconditions. A retry has no further effect. If the authority uses request identifiers, it must reject the same actor reusing an accepted identifier for different instructions in that project.
2. Check permission, target identities, the expected generation of every existing memory to be changed and any statement or approval references on which the operation depends. For creation, check that the new identity has never been used.
3. Check the rules for the requested operations, including the combined effect of all proposed links. Reject the entire request if any check fails.
4. Accept all changes together at one new position. Advance the generation of each affected memory once. Concurrent requests must have the same effect as checking and applying them one at a time in the accepted order.

Rejection and replay leave every generation and the project position unchanged. For example, a request to change A and B fails in full if only B has changed since the writer read them. Retrying a successful request after a later edit to B cannot overwrite that edit. TMP leaves the choice of request identifiers, generation tokens and retry responses to the implementation.

An observation can describe an earlier occurrence. Its occurrence time never moves a later correction into an earlier position.

For example, a log recorded on Friday can correct a reading taken on Monday. A query through Wednesday still returns the earlier reading. A query through Friday can show the correction and identify the original as historical.

### One rule for every view

For a given question and conditions, the following procedure defines the answer.

1. Select the requested project position, inclusive. If the request omits the position, select the latest accepted position once for the whole query.
2. For each relevant memory, find its last change through that position. Use the resulting revision. If the memory has yet to be published or that change removed it, the memory is absent. A removed identifier remains retired.
3. Evaluate the question under the supplied conditions using the links, actions and other state visible at that position. Resolve every dependency in the same view. An explicit reference to an earlier statement, action or revision keeps its original target. No reference can introduce a later change into the answer.

The answer must equal the result of applying the accepted transactions in order through that position. If the reader accepts explicit positions, a current query must agree with the same query naming the latest position it selected. Appending transactions must leave the answer at any fixed earlier position unchanged for the same question and conditions. In sections 3 through 8, `current` means current at the selected position.

A reader can start from a known state at a baseline position and apply later transactions through the selected position. Earlier events recorded in individual timelines do not by themselves establish earlier project views.

### When a reader cannot give a value

| Result | When it applies | Example |
| --- | --- | --- |
| `unsupported` | The operation or kind of view is outside the reader's capabilities, or a relevant action has unknown effects. | A current-only reader receives a request for an earlier position. |
| `unavailable` | The reader supports the question but cannot establish a required position, transaction member, revision or dependency. | One member of a two-memory transaction is missing. |
| `conflict` | Incompatible accepted alternatives prevent a unique answer. | Two different transactions claim the same position in one history. |
| `absent` | A complete view establishes that the requested memory is missing. | The last change to the requested note removed it. |

These results apply to the question asked. After removal, a direct lookup of a note returns `absent`. A comparison that needs the missing note to establish its standing returns `unavailable`. A known change to the fact alone can establish that the comparison is historical under [section 6](#6-evidence-on-a-fact).

Do not fill gaps with newer revisions or choose a winner by timestamp. A gap after the requested position leaves an otherwise complete earlier view valid. When missing transactions become available, the reader can evaluate the view again. A new complete baseline can establish later views without recovering positions before it.

## 3. Four memory types

| Type | Meaning | Example |
| --- | --- | --- |
| `task` | Work someone intends to carry out | Obtain approval to change cleanup. |
| `note` | A particular observation or event | Export 24 took nine days. |
| `fact` | A reusable claim that evidence can test | Studio exports finish within seven days. |
| `rule` | A choice approved for a specific purpose or scope | Keep studio sources for seven days. |

An item can be proposed before publication. Proposals and drafts have no effect on current decisions, evidence or replacements. Authorized publication makes the initial statement current and records its creation. For a rule, that publication is also its approval. A substantive rule revision requires fresh approval. A fact's type makes no guarantee of truth.

The following table identifies the information a reader needs beyond the common identities and timeline in section 2. A reader needs only the information relevant to its supported operations. It may derive that information from accepted changes.

| Question | Information needed at the selected position |
| --- | --- |
| Does evidence apply? | The assessment, the exact fact and note statements it names, the disposition of both statements, the fact's required conditions, the note's observed conditions and the question's conditions. |
| Which rule applies? | Each candidate's subject, conditions, value and approval, any base approval it extends, replacements, holds, withdrawals and their fallback instructions. |
| Has a task met its prerequisites? | Its outgoing `requires` links and each target's current closure and result. |
| Can a writer complete a task that requires review? | The submission identity, required reviews, the identity and decision of each reviewer and the submission each review concerns. |

## 4. Relationships

The ordered pair of endpoint types determines the verb. Read from the source row to the target column. A link asserts its own direction only. A reverse lookup does not assert an inverse link.

| From / To | Task | Note | Fact | Rule |
| --- | --- | --- | --- | --- |
| Task | requires | produces | tests | implements |
| Note | prompts | revisits | supports | assesses |
| Fact | guides | explains | qualifies | informs |
| Rule | mandates | governs | assumes | extends |

For example, a task can test a fact and produce a note. The note can support the fact. The task's closure alone establishes neither the measurement nor its significance. A note that `assesses` a rule reports on compliance. The `assess` action in section 6 compares a measurement with a fact.

These properties refine an existing link. A writer must reject a property outside its permitted pair. Compatible properties can coexist. For example, a fact can both contradict and supersede another fact.

| Property | Permitted link | Meaning |
| --- | --- | --- |
| `supersedes` | `revisits`, `qualifies` or `extends` | The source takes the target's place in the same subject and conditions. |
| `contradicts` | `qualifies` | The author asserts that the two facts conflict. |
| `constraint` | `assumes` | The rule must respect the named fact as a limit. |
| `revision` | `supports` | The support concerns a specific statement of the target fact. |

Citations can identify sources, including exact versions, without asserting a typed relationship. No link automatically creates a judgment, closes work or authorizes a rule. A writer must reject self-links. It must also reject a cycle in any of three sets of directed links, considered separately. These sets are `requires` links, `extends` links and links with the `supersedes` property. For example, adding A `requires` B creates a cycle if B already requires A directly or through other tasks.

Adding, changing or removing a link changes the source memory's revision. If the edit changes what the source asserts or approves, it also creates a new statement. Use the outgoing links and properties of the selected source revision for both forward and reverse lookups. The `revision` property on `supports` identifies the fact's statement. A metadata change to that fact leaves the pin intact.

### Revision, replacement, withdrawal and removal

- A revision expresses a change within one memory. Keep the prior statement addressable.
- A replacement names a distinct successor of the same type. The subjects and condition maps must match. A new measurement can revisit an old one without replacing it.
- A withdrawal ends the issuer's endorsement of one identified statement, assessment or rule approval. It needs no successor. Record it on the target's timeline, or on its fact's timeline for an assessment. Preserve the target and the reason when given. Withdrawal is terminal for that identity.
- If a tool supports removal, the removal ends the memory's presence in later views. Preserve its effect at the removal position and the earlier revisions needed for supported views. Withdrawal leaves the memory present with its withdrawal recorded. Removal cannot reverse an accepted replacement or authorize a fallback.

A corrected measurement in a different environment cannot supersede the old note across scopes. Withdraw the mislabeled statement and identify the corrected note in the withdrawal. A `revisits` link can preserve the connection between runs.

### Following replacements

Resolve replacements before testing whether an item is usable. The successor points to its predecessor. To look up the successor of A, find the memories that supersede A at the selected position.

1. If the chain visits an identity twice or competing successors remain unresolved, return `conflict`. Do not choose the most recent successor.
2. If there is no accepted successor, evaluate the current item.
3. If the sole successor is inaccessible, return `unavailable`. Otherwise repeat the lookup from that successor.

For example, if B supersedes A and C supersedes B, start at A and evaluate C. A paused, withdrawn or missing C cannot revive A or B. A reader must retain enough information about accepted replacements to prevent this even after removal. A withdrawn item can later acquire a successor while retaining its withdrawal history.

## 5. The shared timeline

An action belongs to one memory and identifies the statement it concerns. Individual actions can be cited. An action can span several accepted changes while retaining one identity. For every supported view, preserve when each phase took effect and which data was visible then. A reader must exclude values supplied only in a later phase.

| Phase at the requested position | Condition |
| --- | --- |
| Planned | Created, with no start or ending |
| In progress | Started, with no ending |
| Ended | Succeeded, failed or was cancelled |

For example, consider one check on a fact. The check starts before a note is published. Only completion supplies a result and cites the note.

| Position | Accepted change | Fact revision | Check visible at this position |
| --- | --- | --- | --- |
| 1 | Plan the check. | F1 | Planned, with no result. |
| 2 | Start the check. | F2 | In progress, with no result. |
| 3 | Publish note N. | F2 | In progress. The note exists but the check has no citation yet. |
| 4 | Complete the check and cite N. | F3 | Ended, with the result and citation. |

The fact's statement stays the same throughout. A compact representation can store one action if it preserves these distinctions.

A plan may carry a due time, a condition to watch or a prerequisite. A changed-value trigger requires a known value different from its baseline. A missing value leaves it waiting. A due date never bypasses an unmet trigger. A planned action can be cancelled before it starts. An instantaneous action starts and ends in one accepted change.

The outcome describes execution. A successful comparison can report an adverse result. A failed operation supplies no judgment. Recording a verification preserves the circumstances of a check. It cannot alone determine how the result bears on a claim. A plan or custom action named after a protected operation has no authority to perform that operation.

## 6. Evidence on a fact

A successful `assess` action must identify one exact fact statement, one exact note statement, the reviewer and one judgment. The comparison belongs to the fact. Keep one authoritative record of it. A reader can index it in either direction.

| Judgment | Meaning |
| --- | --- |
| `consistent` | The measured behavior meets the stated criterion. |
| `contrary` | The measured behavior misses it. |
| `inconclusive` | The attempt supplied no usable comparison. |

The absence of an assessment means no comparison was recorded. Preserve independent judgments, including disagreements. A reviewer can withdraw a specific judgment without withdrawing either endpoint or another reviewer's judgment. Correcting a judgment requires a fresh comparison with its own identifier.

### Currency and applicability

Report the original judgment and its standing separately. If the assessment itself was withdrawn, report `withdrawn`. Otherwise, a known replacement, withdrawal or substantive revision of either endpoint makes the comparison `historical`. If neither condition is established and a required reference is missing, report `unavailable`. If both original statements remain current, the comparison is `current`. No assessment transfers to a successor. Retain the reasons when more than one condition applies.

For a current comparison, evaluate applicability against a question. The fact and the question together supply the required conditions. The note supplies the observed conditions. Apply the following tests in order.

1. If the fact and the question disagree on a key, or any known observation differs from a requirement, return `elsewhere`.
2. If there are no requirements or the note lacks any required value, return `unknown`.
3. Otherwise return `here`. Extra observations describe that run only.

For example, nine days exceeds seven even if the run's site is missing. The judgment is `contrary` and applicability is `unknown` for the studio. A missing reading instead warrants `inconclusive`. Replacing adverse evidence opens a question for review. It supplies no new favorable evidence. TMP assigns no confidence score and defines no automatic vote, truth change or policy revocation.

## 7. Authority on a rule

A rule approval identifies its exact statement and the act that authorized it. A rule resolver must distinguish these transitions.

| Current state | Authorized change | Result |
| --- | --- | --- |
| Active | Start a hold | Paused under that hold's ID |
| Paused | Release the exact open hold | Active under the original approval |
| Active or paused | Withdraw this approval | Withdrawn permanently |

Reject all other transitions on that approval. Starting a hold and releasing it delimit one interval. A release must cite the open hold, even if the same person placed an earlier one. This version supports one open hold per approval. A proposed hold, a generic cancellation, a deadline or contrary evidence cannot release it.

### Selecting an approved value

Resolve one subject at a time. First follow approved replacements, retaining any unresolved cases. Compare each required condition with the question. A known mismatch excludes that scope, even if another condition is missing. A missing condition that could change the choice gives `unknown`. An empty rule scope applies generally. If no scope applies, report that there is no applicable rule.

An applicable active rule with no competing choice supplies its value and the approval that authorized it. A narrower rule overrides a broader one only through an explicit `extends` link to the relevant base approval. A narrower scope contains all the base conditions and adds at least one. The exception must preserve the base value's field names and types. When the base approval changes, review the exception before relying on it again. A switch back to identical values cannot restore the old binding.

For a single applicable exception over a known active base, use these answers.

| Exception | Instruction on its hold or withdrawal | Result in its scope |
| --- | --- | --- |
| Active, with a matching base approval | None | Use the exception. |
| Active, with an obsolete base approval | None | Return `review`. |
| Paused or withdrawn | Use the exact active base approval | Use that base and identify the decision authorizing fallback. |
| Paused or withdrawn | Block automatic selection | Return `blocked`. |
| Paused or withdrawn | Omitted, or names an obsolete approval | Return `review`. |

An instruction to use the base must name the approval the exception extends. It takes effect only while that same approval is active. Explicit blocking remains in force if the base changes. A release clears the hold's instructions. A withdrawal taking effect during a hold supplies its own instructions. A fresh scoped approval can subsequently replace the withdrawn decision. Outside the exception, evaluate the base normally.

A paused or withdrawn base supplies no value on its own. An exception that depends on an inactive base requires `review`. If required history is missing, return `unavailable`. If several applicable choices remain without defined precedence, report `conflict` for incompatible values or instructions. If all authorize the same value, identify all authorizing approvals. Return no value while a relevant choice is unresolved. A resolver that cannot handle a more complex hierarchy must report `unsupported`.

## 8. Work on a task

Tasks start open. A workflow may require submission, approval, independent review or changes before closure. Reviews must identify the submission they concern. A later substantive change creates a new submission identity and requires fresh review. A label change alone preserves the submission. A writer must reject completion while a required approval is missing or applies only to a previous submission. Cancelling an individual plan does not close its task.

A closure records both a successful operation and the result of the work. Reopening ends that closure's effect on future queries and preserves its history.

| Current task state | A trigger waiting for closure can run | A `requires` prerequisite is satisfied |
| --- | --- | --- |
| Open or reopened | No | No |
| Closed with work completed | Yes | Yes |
| Closed with work cancelled | Yes | No |
| Imported as closed with an unknown outcome | Yes | No |

Evaluate each direct `requires` link using the target task's state at the selected position. All prerequisites are met when every target has a current result of `completed`. A task with no such links has no unmet prerequisites. To list unmet prerequisites, the reader must be able to establish the state of every target. A missing target makes that list `unavailable`. An imported `unknown` result is a known closure, so the reader can include that target in the list.

When importing a closed task whose outcome is missing, record `unknown` and preserve any known closure time. If the time is missing too, identify the import time separately and leave the original closure time unknown. A coordinator can explicitly revise a dependency. Cancellation alone cannot waive one. Completing a task that tests a fact does not create an observation or assessment.

## 9. Implementation and conformance

A tool may implement only part of the protocol. A conformance claim must identify the TMP version and, for each supported behavior, the operations, role (reader or writer), supported views and limits. A tool must meet the shared requirements and all requirements that affect the answers or changes it claims to support.

For example, a reader can make the following limited claim.

> This reader supports TMP 0.2.0 task prerequisite checks in current views. It reads published tasks, their `requires` links and current closure outcomes from one snapshot. It cannot write changes, answer historical queries or evaluate review workflows.

### Shared requirements

All implementations must preserve the distinctions in sections 2 through 5 for the memories they handle. These include the identity of a statement, the direction of a link, the order of changes and the difference between executing an action and its consequences. A writer must enforce the acceptance rules in section 2. The project supplies permissions and a single authority orders accepted changes.

All readers follow the [same view rule](#one-rule-for-every-view). For each supported view, a reader must establish that the relevant changes belong to the same accepted history and that each relevant transaction is complete. Matching timestamps, positions or counts alone cannot establish that changes from different sources belong together. A reader can rely on a single authoritative store or verify that information during exchange.

### Supported views

**Current views.** A reader can answer from one consistent snapshot, including all dependencies. A current-only tool need not store a project position on each timeline entry, expose position identifiers or retain a replayable project history. It must preserve the information its operations require, including prior statements, cited actions and the effects of replacements and removals. A writer must still enforce generation checks, prevent identifier reuse and recognize retries.

**Historical views.** State which earlier positions and operations the reader supports. For each such position it must recover the revisions, removals and action phases visible together there. It can use consistent snapshots or a known baseline and the complete ordered transactions through that position. TMP requires no separate project journal. An individual timeline or an exact revision of one memory alone cannot establish which revisions of its dependencies were visible.

Use the [distinct results in section 2](#when-a-reader-cannot-give-a-value) when a query cannot be answered. If an unknown action could affect the answer, report `unsupported`. An unrelated action does not prevent an answer. Never substitute the latest state for a requested earlier view.

### Supported behaviors

Each claimed behavior must satisfy the corresponding section, including its dependencies on the shared requirements.

| Behavior | What a reader must distinguish | Section |
| --- | --- | --- |
| Evidence review | Judgment, standing and applicability for the two statements compared | 6 |
| Rule resolution | Approved values, their authority and cases where selection must stop | 7 |
| Task coordination | Closure, the result of the work and satisfaction of prerequisites | 8 |

An implementation of one behavior can rely on another tool for the rest. This version leaves concurrent branch reconciliation, simultaneous independent holds on one approval and retroactive changes outside its scope.

The [conformance suite](conformance/README.md) checks selected examples. Its input format, output format and choice of programming languages are outside the protocol. Passing the suite demonstrates agreement on the tested cases. A conformance claim also requires checking the relevant requirements above.
