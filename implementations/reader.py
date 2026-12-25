import json
import sys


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


def applicability(fact, note, query):
    requirements = {**fact, **query}
    if any(requirements[k] != v for k, v in fact.items()):
        return "elsewhere"
    if any(requirements[k] != note[k] for k in requirements.keys() & note.keys()):
        return "elsewhere"
    if requirements and requirements.keys() <= note.keys():
        return "here"
    return "unknown"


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
        if decision.get("fallback") == "block":
            choice = "blocked"
        elif base != local["extends"]:
            choice = "review"
        elif state == "active":
            choice = "exception"
        else:
            choice = "base" if decision.get("fallback") == base else "review"
        answers.append(["applied" if applied else "rejected", state, len(accepted), choice])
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
