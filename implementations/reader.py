import json
import sys
from graphlib import CycleError, TopologicalSorter


def histories(initial, steps):
    types = dict(initial)
    comparisons = {}
    events = []

    def read(key):
        if key in comparisons:
            index, endpoints = comparisons[key]
            later = events[index + 1:]
            if any(e["target"] == key and e["op"] == "withdraw" for e in later):
                return "withdrawn"
            changes = {"revise", "withdraw", "supersede"}
            if any(e["target"] in endpoints and e["op"] in changes for e in later):
                return "historical"
            return "current"

        changes = [e for e in events if e["target"] == key]
        if any(e["op"] == "withdraw" for e in changes):
            return "withdrawn"
        if any(e["op"] == "supersede" for e in changes):
            return "replaced"
        if types[key] == "task":
            return next((e.get("result", "open") for e in reversed(changes)
                         if e["op"] in {"close", "reopen"}), "open")
        if types[key] == "rule":
            return next(("paused" if e["op"] == "hold" else "active"
                         for e in reversed(changes) if e["op"] in {"hold", "release"}), "active")
        return "current"

    answers = []
    for event in steps:
        if event["op"] == "assess":
            comparisons[event["id"]] = len(events), {event["target"], event["note"]}
        elif event["op"] == "supersede":
            types[event["id"]] = types[event["target"]]
        events.append(event)
        answers.append({key: read(key) for key in event["read"]})
    return answers


def views(types, baseline, latest, changes, queries):
    timelines = {key: {} for key in types}
    positions = {}
    for change in changes:
        at = change["at"]
        if at < baseline or at > latest:
            continue
        rows = change["set"]
        if at in positions:
            positions[at] = "conflict"
        elif len(rows) != change.get("size", len(rows)):
            positions[at] = "unavailable"
        else:
            positions[at] = None
        for key, revision in rows.items():
            timelines[key][at] = revision

    def answer(query):
        end = query.get("at", latest)
        if not baseline <= end <= latest:
            return "unavailable"
        for at in range(baseline, end + 1):
            problem = positions.get(at, "unavailable")
            if problem:
                return problem

        def select(key):
            timeline = timelines.get(key, {})
            last = max((at for at in timeline if at <= end), default=None)
            return timeline.get(last)

        kind = query.get("read", "revisions")
        if kind == "revisions":
            return {key: record["rev"] for key in types if (record := select(key)) is not None}
        item = select(query["target"])
        if item is None:
            return "absent"
        if kind == "tags":
            return item.get("tags", [])
        if kind == "approved":
            return "submission" in item and item.get("approved") == item["submission"]
        if kind == "check":
            check = item["check"]
            phase = "in_progress" if check.get("started") else "planned"
            if check.get("result") is not None:
                phase = "ended"
            return [check["id"], phase, check.get("result"), check.get("note")]
        if kind == "standing":
            review = item["assessment"]
            if item["statement"] != review["fact"]:
                return "historical"
            note = select(review["note"])
            if note is None:
                return "unavailable"
            return "current" if note["statement"] == review["observation"] else "historical"
        if kind == "unmet":
            required = [(key, select(key)) for key in item.get("requires", [])]
            if any(task is None for _, task in required):
                return "unavailable"
            if any(task.get("actions") for _, task in required):
                return "unsupported"
            return [key for key, task in required if task.get("result") != "completed"]
        if kind == "choice":
            base = select(item["base"])
            if base is None:
                return "unavailable"
            return rule_choice(base["approval"], item["extends"], item["state"], item.get("fallback"))
        return "unsupported"

    return [answer(query) for query in queries]


def transactions(initial, steps):
    generations = dict(initial)
    accepted = {}
    answers = []
    for request in steps:
        key = request["id"]
        expected = request["expected"]
        if key in accepted:
            outcome = "replayed" if request == accepted[key] else "rejected"
        elif expected.items() <= generations.items():
            generations.update({target: value + 1 for target, value in expected.items()})
            accepted[key] = request
            outcome = "applied"
        else:
            outcome = "rejected"
        answers.append([outcome, len(accepted), dict(generations)])
    return answers


def cycles(relation, links, add):
    graph = TopologicalSorter()
    for source, target in links + add:
        graph.add(source, target)
    try:
        graph.prepare()
    except CycleError:
        return "rejected"
    return "applied"


def replacements(target, available, supersedes):
    successors = {}
    for new, old in supersedes:
        successors.setdefault(old, set()).add(new)
    remaining = set(available)
    while target in remaining:
        remaining.remove(target)
        if target not in successors:
            return {"id": target}
        if len(successors[target]) != 1:
            return "conflict"
        target, = successors[target]
    return "conflict" if target in available else "unavailable"


def applicability(fact, note, query):
    requirements = {**fact, **query}
    if any(requirements[k] != v for k, v in fact.items()):
        return "elsewhere"
    if any(requirements[k] != note[k] for k in requirements.keys() & note.keys()):
        return "elsewhere"
    if requirements and requirements.keys() <= note.keys():
        return "here"
    return "unknown"


def rule_choice(base, bound, state, fallback):
    if fallback == "block":
        return "blocked"
    if base != bound:
        return "review"
    if state == "active":
        return "exception"
    return "base" if fallback == base else "review"


def rules(base, local, steps):
    accepted = set()

    def valid(request, previous):
        if request["target"] != local["id"] or request["actor"] != local["owner"]:
            return False
        if request["expected"] != len(accepted) or not request["id"] or request["id"] in accepted:
            return False
        if previous.get("op") == "withdraw":
            return False
        paused = previous.get("op") == "hold"
        if request["op"] == "release":
            return paused and request.get("hold") == previous["id"] and "fallback" not in request
        if "fallback" in request and request["fallback"] not in {"block", local["extends"]}:
            return False
        return request["op"] == "withdraw" or (request["op"] == "hold" and not paused)

    answers = []
    decision = {}
    for step in steps:
        applied = valid(step, decision)
        if applied:
            accepted.add(step["id"])
            decision = step
        state = {"hold": "paused", "withdraw": "withdrawn"}.get(decision.get("op"), "active")
        selected = rule_choice(base, local["extends"], state, decision.get("fallback"))
        answers.append(["applied" if applied else "rejected", state, len(accepted), selected])
    return answers


def tasks(history):
    result = history[-1] if history else "open"
    return {"closed": result in {"completed", "cancelled", "unknown"}, "satisfied": result == "completed"}


TYPES = ("task", "note", "fact", "rule")
MATRIX = (
    ("requires", "produces", "tests", "implements"),
    ("prompts", "revisits", "supports", "assesses"),
    ("guides", "explains", "qualifies", "informs"),
    ("mandates", "governs", "assumes", "extends"),
)
PROPERTIES = {
    "revisits": {"supersedes"},
    "qualifies": {"contradicts", "supersedes"},
    "extends": {"supersedes"},
    "assumes": {"constraint"},
    "supports": {"revision"},
}


def relationships(**row):
    verb = MATRIX[TYPES.index(row["from"])][TYPES.index(row["to"])]
    if set(row.get("properties", ())) <= PROPERTIES.get(verb, set()):
        return verb
    return None


def answer(groups):
    readers = {
        "views": views,
        "transactions": transactions,
        "cycles": cycles,
        "replacements": replacements,
        "histories": histories,
        "applicability": applicability,
        "rules": rules,
        "tasks": tasks,
        "relationships": relationships,
    }
    return {name: [readers[name](**row) for row in rows] for name, rows in groups.items()}


if __name__ == "__main__":
    json.dump(answer(json.load(sys.stdin)), sys.stdout)
    print()
