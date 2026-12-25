# Temporal Memory Protocol

**Version 0.2.0-dev, unreleased experimental draft**

The Temporal Memory Protocol (TMP) defines how tools interpret project memories as they change. Given the same accepted history, the same point in that history and the same conditions, two readers should agree on which statements are current, which evidence applies, which decisions are in force and which prerequisites have been met.

A memory's timeline follows the accepted changes to that memory. A project view shows the state of all relevant memories at one position in the project's accepted history. The current view uses the latest position. Tools can support current views alone or also answer queries at earlier positions.

This draft specifies the memory model. A tool can store it in files, tables or an event log. Transport, storage layout, authentication, search ranking and the syntax of a public exchange format are outside this draft. The [conformance cases](examples/cases.json) illustrate selected requirements. Their JSON notation is for testing only.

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

A project is a namespace for memory and action identifiers. An identifier is opaque, unique within its namespace and never reused. A reference across projects includes the originating project. A memory has one stable identifier, one immutable type, successive revisions and one timeline.

A writer must preserve the distinctions below. One identifier can serve several roles when the corresponding items always begin together.

| Reference | What it identifies | When it changes |
| --- | --- | --- |
| Memory | The continuing item | A distinct item gets a new identity. |
| Statement | The exact content that someone asserted or approved | A substantive revision creates a new statement. |
| Action | A particular occurrence, such as a comparison or hold | Each new occurrence gets its own identity. |
| Memory revision | The exact published state of one memory, including its statement, outgoing links, metadata and action data at that point | A change to that state creates a revision even when the statement stays the same. |
| Generation | The accepted state of one memory against which a writer checks a request | Each accepted change to that memory advances its generation. |
| Project position | A boundary in the project's accepted history | Each accepted transaction advances the project by one position, however many memories it affects. |

Content includes the text, subject, structured values, units, observed conditions and other information that determines meaning. An issuer can also provide labels, citations and provenance. Tags, display names and unrelated activity leave the statement unchanged. Changing a number, condition, criterion or substantive wording requires a new statement. If a reader cannot establish that an edit preserved meaning, it must withhold current use of the old comparison until review. Identical text published again after withdrawal receives a fresh identity.

### Accepted changes

The project authority accepts changes in a stable order. A transaction is the set of changes it accepts together. All its effects become visible together. Each transaction establishes one position in that history. Separate transactions have distinct, ordered positions, even when their timestamps match. A position can be implicit. For example, a consistent snapshot of the authority's current state establishes the latest position for a query.

A memory's timeline consists of the accepted changes to that memory in project order. Each change must identify the actor, recording time, affected memory and versions involved. For each affected memory, the transaction must determine one resulting revision or record its removal. Changes accepted together share a position across timelines. The [views a tool supports](#supported-views) determine which positions it must be able to recover.

An answer about one memory can change when a dependency changes. This requires no new revision of the first memory. For example, completing a prerequisite can make a task ready without changing the dependent task's timeline.

The order across timelines matters. Suppose a team adds a prerequisite to a task and completes that prerequisite in separate transactions. If the link comes first, the task is blocked between the transactions. If completion comes first, the task never waits for that prerequisite. Both histories end with the same task revisions.

Before accepting a transaction, the authority must check permission, target identities, the expected generation of each affected memory and any statement or approval references on which the operation depends. A stale or invalid request has no effect. Retrying an accepted request must never apply it again. Neither rejection nor replay advances the position.

An observation can describe an earlier occurrence. Its occurrence time never moves a later correction into an earlier position.

For example, a log recorded on Friday can correct a reading taken on Monday. A query through Wednesday still returns the earlier reading. A query through Friday can show the correction and identify the original as historical.

### One rule for every view

For a given question and conditions, the following procedure defines the answer.

1. Select the requested project position, inclusive. If the request omits the position, select the latest accepted position once for the whole query.
2. For each relevant memory, find its last change through that position. Use the resulting revision. If the memory has yet to be published or that change removed it, the memory is absent. A removed identifier remains retired.
3. Evaluate the question under the supplied conditions using the links, actions and other state visible at that position. Resolve every dependency in the same view. An explicit reference to an earlier statement, action or revision keeps its original target. No reference can introduce a later change into the answer.

The answer must equal the result of applying the accepted transactions in order through that position. If the reader accepts explicit positions, a current query must agree with the same query naming the latest position it selected. Appending transactions must leave the answer at any fixed earlier position unchanged for the same question and conditions. In sections 3 through 8, `current` means current at the selected position.

A reader can start from a known state at a baseline position and apply later transactions through the selected position. Earlier events recorded in individual timelines do not by themselves establish earlier project views.

A reader must distinguish known absence from missing information. When it cannot establish a required position, transaction member or revision, it must report `unavailable`. Incompatible accepted alternatives require `conflict`. Neither condition permits guessing a winner from a timestamp. A gap after the requested position does not invalidate an otherwise complete earlier view.

## 3. Four memory types

| Type | Meaning | Example |
| --- | --- | --- |
| `task` | Work someone intends to carry out | Obtain approval to change cleanup. |
| `note` | A particular observation or event | Export 24 took nine days. |
| `fact` | A reusable claim that evidence can test | Studio exports finish within seven days. |
| `rule` | A choice approved for a specific purpose or scope | Keep studio sources for seven days. |

An item can be proposed before publication. Proposals and drafts have no effect on current decisions, evidence or replacements. Authorized publication makes the initial statement current and records its creation. For a rule, that publication is also its approval. A substantive rule revision requires fresh approval. A fact's type makes no guarantee of truth.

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

Citations can identify sources, including exact versions, without asserting a typed relationship. No link automatically creates a judgment, closes work or authorizes a rule. Reject self-links and cycles of prerequisites, rule extensions or replacements.

Adding, changing or removing a link changes the source memory's revision. Use the outgoing links and properties of the selected source revision for both forward and reverse lookups. The `revision` property on `supports` identifies the fact's statement. A metadata change to that fact leaves the pin intact.

### Revision, replacement, withdrawal and removal

- A revision expresses a change within one memory. Keep the prior statement addressable.
- A replacement names a distinct successor of the same type. The subjects and condition maps must match. A new measurement can revisit an old one without replacing it.
- A withdrawal ends the issuer's endorsement of one identified statement, assessment or rule approval. It needs no successor. Record it on the target's timeline, or on its fact's timeline for an assessment. Preserve the target and the reason when given. Withdrawal is terminal for that identity.
- If a tool supports removal, the removal ends the memory's presence in later views. Preserve its effect at the removal position and the earlier revisions needed for supported views. Withdrawal leaves the memory present with its withdrawal recorded. Removal cannot reverse an accepted replacement or authorize a fallback.

A corrected measurement in a different environment cannot supersede the old note across scopes. Withdraw the mislabeled statement and identify the corrected note in the withdrawal. A `revisits` link can preserve the connection between runs.

Resolve accepted replacements before testing whether an item is usable. Follow the chain through its last approved successor. A paused, withdrawn or missing successor cannot revive a predecessor. A withdrawn item can later acquire a successor while retaining its withdrawal history. Competing successors require a decision. A cycle in imported history is a conflict. An inaccessible successor leaves the result unavailable.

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

For a current comparison, evaluate applicability against a question. Conditions are maps of names to known, nonempty string values. Compare names and values exactly. The fact and the question together supply the required conditions. The note supplies the observed conditions.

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

Reject all other transitions on that approval. Starting a hold and releasing it delimit one interval. A release must cite the open hold, even if the same person placed an earlier one. This draft supports one open hold per approval. A proposed hold, a generic cancellation, a deadline or contrary evidence cannot release it.

### Selecting an approved value

Resolve one subject at a time. Compare each required condition with the question. A known mismatch excludes that scope. A missing condition that could change the choice gives `unknown`. An empty rule scope applies generally. First follow approved replacements, retaining any unresolved cases.

A narrower rule overrides a broader one only through an explicit `extends` link to the relevant base approval. A narrower scope contains all the base conditions and adds at least one. The exception must preserve the base value's field names and types. When the base approval changes, review the exception before relying on it again. A switch back to identical values cannot restore the old binding.

For a single applicable exception over a known active base, use these answers.

| Exception | Instruction on its hold or withdrawal | Result in its scope |
| --- | --- | --- |
| Active, with a matching base approval | None | Use the exception. |
| Paused or withdrawn | Use the exact active base approval | Use that base and identify the decision authorizing fallback. |
| Paused or withdrawn | Block automatic selection | Return `blocked`. |
| Paused or withdrawn | Omitted, or names an obsolete approval | Return `review`. |

Explicit blocking remains in force if the base changes. A release clears the hold's instructions. A withdrawal taking effect during a hold supplies its own instructions. A fresh scoped approval can subsequently replace the withdrawn decision. Outside the exception, evaluate the base normally.

A paused or withdrawn base supplies no value on its own. A dependent exception whose base cannot be confirmed requires review or an unavailable result if history is missing. If several applicable choices remain without defined precedence, report conflict for incompatible values or instructions. If all authorize the same value, identify all authorizing approvals. Return no value while a relevant choice is unresolved. A resolver that cannot handle a more complex hierarchy must report that limitation.

## 8. Work on a task

Tasks start open. A workflow can require submission, approval, independent review or changes before closure. Reviews must identify the submission they concern. A later substantive change to that submission requires fresh review. Cancelling an individual plan does not close its task.

A closure records both a successful operation and the result of the work. Reopening ends that closure's effect on future queries and preserves its history.

| Current task state | A trigger waiting for closure can run | A `requires` prerequisite is satisfied |
| --- | --- | --- |
| Open or reopened | No | No |
| Closed with work completed | Yes | Yes |
| Closed with work cancelled | Yes | No |
| Imported as closed with an unknown outcome | Yes | No |

When importing a closed task whose outcome is missing, record `unknown` and preserve any known closure time. If the time is missing too, identify the import time separately and leave the original closure time unknown. A coordinator can explicitly revise a dependency. Cancellation alone cannot waive one. Completing a task that tests a fact does not create an observation or assessment.

## 9. Implementation and conformance

A conformance claim must name the TMP version, the operations the tool supports and the views it can answer. A tool may implement only part of the protocol. A reader interprets accepted history. A writer also decides which changes to accept. State which role the tool performs for each supported behavior.

### Shared requirements

All implementations must preserve the distinctions in sections 2 through 5 for the memories they handle. These include the identity of a statement, the direction of a link, the order of changes and the difference between executing an action and its consequences. A writer must enforce the acceptance rules in section 2. The project supplies permissions and a single authority orders accepted changes.

All readers follow the [same view rule](#one-rule-for-every-view). For each supported view, a reader must establish that the relevant changes belong to the same accepted history and that each relevant transaction is complete. Matching timestamps, positions or counts alone cannot establish that changes from different sources belong together. A reader can rely on a single authoritative store or verify that information during exchange.

### Supported views

**Current views.** A reader can answer from one consistent snapshot, including all dependencies. A current-only tool need not store a project position on each timeline entry, expose position identifiers or retain a replayable project history. It must preserve the information its operations require, including prior statements, cited actions and the effects of replacements and removals. A writer must still enforce generation checks, prevent identifier reuse and recognize retries.

**Historical views.** State which earlier positions and operations the reader supports. For each such position it must recover the revisions, removals and action phases visible together there. It can use consistent snapshots or a known baseline and the complete ordered transactions through that position. TMP requires no separate project journal. An individual timeline or an exact revision of one memory alone cannot establish which revisions of its dependencies were visible.

Report an unsupported query as such. If a supported query lacks required information, report `unavailable`. If an unknown action could affect the answer, report the limitation. Never substitute the latest state for a requested earlier view or ignore an action and present the previous state as current.

### Supported behaviors

Each claimed behavior must satisfy the corresponding section, including its dependencies on the shared requirements.

| Behavior | What a reader must distinguish | Section |
| --- | --- | --- |
| Evidence review | Judgment, standing and applicability for the two statements compared | 6 |
| Rule resolution | Approved values, their authority and cases where selection must stop | 7 |
| Task coordination | Closure, the result of the work and satisfaction of prerequisites | 8 |

An implementation of one behavior can rely on another tool for the rest. A claim should list any narrower limits, such as support for only one level of rule exceptions. The draft leaves concurrent branch reconciliation, simultaneous independent holds and retroactive changes to future work.

The [conformance suite](conformance/README.md) checks selected examples. Its input format, output format and choice of programming languages are outside the protocol. Passing the suite demonstrates agreement on the tested cases. A conformance claim also requires checking the relevant requirements above.
