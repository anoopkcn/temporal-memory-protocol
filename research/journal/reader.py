import argparse
import hashlib
import json
import sys


def require(condition, status="conflict"):
    if not condition:
        raise ValueError(status)


def fields(item, names):
    keys = names.split()
    require(isinstance(item, dict) and set(keys) <= item.keys(), "unavailable")
    require(len(item) == len(keys), "unsupported")
    return [item[k] for k in keys]


def text(item):
    return isinstance(item, str) and bool(item)


def replay(history, through, expected):
    version, project, entries = fields(history, "format project entries")
    require(version == "tmp-journal-experiment-1", "unsupported")
    require(text(project) and isinstance(entries, list), "unavailable")
    require(type(through) is int and 0 <= through < len(entries), "unavailable")
    versions = {}
    latest = {}
    requests = set()
    head = None
    for index in range(through + 1):
        pos, parent, request, actor, recorded, changes, claimed = fields(
            entries[index], "position parent request actor recorded changes head"
        )
        require(type(pos) is int)
        require(pos == index, "unavailable" if pos > index else "conflict")
        require(all(map(text, (request, actor, recorded, claimed))), "unavailable")
        require(parent == head and request not in requests)
        requests.add(request)
        require(isinstance(changes, list) and (index == 0 or changes), "unavailable")
        rows = [fields(c, "id kind base revision body") for c in changes]
        batch = {}
        for key, kind, base, rev, body in rows:
            require(text(key), "unavailable")
            require(kind in ("task", "note", "fact", "rule"), "unsupported")
            require(key not in batch and rev != base)
            if key in latest:
                require(base is not None and latest[key] == (kind, base))
            else:
                require(base is None)
            if rev is None:
                require(body is None)
            else:
                require(text(rev) and isinstance(body, str), "unavailable")
                require(versions.setdefault((key, rev), body) == body)
            batch[key] = kind, rev
        payload = [version, project, pos, parent, request, actor, recorded, rows]
        encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
        head = hashlib.sha256(encoded).hexdigest()
        require(head == claimed)
        latest.update(batch)
    for entry in entries[through + 1:]:
        if isinstance(entry, dict) and type(entry.get("position")) is int:
            require(entry["position"] > through)
    require(expected is None or head == expected)
    records = [
        dict(id=key, kind=kind, revision=rev, body=versions[key, rev])
        for key, (kind, rev) in latest.items() if rev is not None
    ]
    return dict(status="ok", project=project, position=through, head=head, records=records)


def tasks(records):
    outcomes = {}
    dependencies = {}
    for record in records:
        key = record["id"]
        header = record["body"].splitlines()[2:]
        require(header and header[0] == "- TYPE: " + record["kind"], "unsupported")
        if record["kind"] != "task":
            continue
        outcome = None
        requires = []
        status = None
        created = False
        for line in header:
            if not line.startswith("- "):
                break
            name, _, value = line[2:].partition(": ")
            if name == "REQUIRES":
                requires.extend(value.split(", "))
            elif name == "STATUS":
                status = value
            elif name == "ACTION":
                action = json.loads(value)
                operation = action["action"]
                if operation == "create":
                    require(not created and action["id"] == key)
                    created = True
                elif operation == "close":
                    require(created and outcome is None)
                    outcome = action["data"]["result"]
                    require(outcome in ("completed", "cancelled", "unknown"), "unsupported")
                elif operation == "reopen":
                    require(outcome is not None)
                    outcome = None
                else:
                    require(operation == "edit" and created, "unsupported")
        require(created and status == ("OPEN" if outcome is None else "CLOSED"))
        outcomes[key] = outcome
        dependencies[key] = requires
    require(all(target in outcomes for links in dependencies.values() for target in links), "unavailable")
    return {key: dict(result=result, unresolved=sorted(
        target for target in dependencies[key] if outcomes[target] != "completed"
    )) for key, result in outcomes.items()}


def read(history, position, head=None, query_tasks=False):
    try:
        answer = replay(history, position, head)
        if query_tasks:
            answer["tasks"] = tasks(answer.pop("records"))
        return answer
    except (ValueError, KeyError, TypeError) as error:
        status = str(error)
        return dict(status=status if status in ("unsupported", "conflict") else "unavailable")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("journal", type=argparse.FileType("r", encoding="utf-8"))
    parser.add_argument("position", type=int)
    parser.add_argument("head", nargs="?")
    parser.add_argument("--tasks", action="store_true")
    args = parser.parse_args()
    try:
        answer = read(json.load(args.journal), args.position, args.head, args.tasks)
    except ValueError:
        answer = dict(status="unavailable")
    print(json.dumps(answer, ensure_ascii=False))
    sys.exit(0 if answer["status"] == "ok" else 1)
