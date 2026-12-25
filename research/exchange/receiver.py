import json
import sqlite3
import sys


COMMON = {"pos", "id", "op", "target", "statement", "actor", "at"}
FIELDS = {
    "link": {"to", "verb", "revision"},
    "assess": {"note", "noteStatement", "judgment"},
    "revise": {"text"},
    "hold": set(),
    "release": {"hold"},
    "close": {"result"},
    "reopen": set(),
}
TARGETS = {
    "link": "note", "assess": "fact", "hold": "rule", "release": "rule",
    "close": "task", "reopen": "task",
}


def accept(db, packet):
    db.executescript("""
        CREATE TABLE project (name TEXT, through INTEGER);
        CREATE TABLE memory (id TEXT PRIMARY KEY, kind TEXT, title TEXT);
        CREATE TABLE event (
            pos INTEGER PRIMARY KEY, id TEXT UNIQUE, op TEXT, target TEXT,
            statement TEXT, actor TEXT, at TEXT, "to" TEXT, verb TEXT, revision TEXT,
            note TEXT, noteStatement TEXT, judgment TEXT, text TEXT, hold TEXT, result TEXT
        );
    """)
    if not isinstance(packet, dict) or set(packet) != {"project", "through", "initial", "steps"}:
        raise ValueError("unsupported")
    if not isinstance(packet["project"], str) or not packet["project"]:
        raise ValueError("unavailable")
    if not isinstance(packet["initial"], list) or not isinstance(packet["steps"], list):
        raise ValueError("unavailable")
    if type(packet["through"]) is not int or len(packet["steps"]) != packet["through"]:
        raise ValueError("unavailable")
    db.execute("INSERT INTO project VALUES (?,?)", (packet["project"], packet["through"]))
    for item in packet["initial"]:
        if not isinstance(item, dict) or set(item) != {"id", "kind", "title"}:
            raise ValueError("unsupported")
        if not all(isinstance(value, str) and value for value in item.values()):
            raise ValueError("unavailable")
        db.execute("INSERT INTO memory VALUES (:id,:kind,:title)", item)
    kinds = dict(db.execute("SELECT id, kind FROM memory"))
    if sorted(kinds.values()) != ["fact", "note", "rule", "task"]:
        raise ValueError("unsupported")
    current = {key: key for key in kinds}
    ids = set(current)
    held = {}
    closed = False
    for position, event in enumerate(packet["steps"], 1):
        if not isinstance(event, dict) or type(event.get("pos")) is not int or event["pos"] != position:
            raise ValueError("unavailable")
        op = event.get("op")
        if not isinstance(op, str) or op not in FIELDS or set(event) != COMMON | FIELDS[op]:
            raise ValueError("unsupported")
        if not all(isinstance(v, str) and v for k, v in event.items() if k != "pos"):
            raise ValueError("unavailable")
        if event["id"] in ids:
            raise ValueError("conflict")
        ids.add(event["id"])
        target = event["target"]
        if op in TARGETS and kinds.get(target) != TARGETS[op]:
            raise ValueError("conflict")
        if op == "revise":
            if kinds.get(target) not in {"fact", "note"}:
                raise ValueError("unsupported")
            current[target] = event["id"]
        if event["statement"] != current.get(target):
            raise ValueError("unavailable")
        if op == "assess" and kinds.get(event["note"]) != "note":
            raise ValueError("conflict")
        if op == "assess" and event["noteStatement"] != current.get(event["note"]):
            raise ValueError("unavailable")
        if op == "link" and event["revision"] != current.get(event["to"]):
            raise ValueError("unavailable")
        if op == "link" and (event["verb"] != "supports" or kinds.get(event["to"]) != "fact"):
            raise ValueError("conflict")
        if op == "hold":
            if target in held:
                raise ValueError("conflict")
            held[target] = event["id"]
        if op == "release":
            if target not in held or held[target] != event["hold"]:
                raise ValueError("conflict")
            del held[target]
        if op == "close" and event["result"] not in ("unknown", "completed", "cancelled"):
            raise ValueError("unsupported")
        if op in {"close", "reopen"}:
            if closed == (op == "close"):
                raise ValueError("conflict")
            closed = op == "close"
        if op == "assess" and event["judgment"] not in ("consistent", "contrary", "inconclusive"):
            raise ValueError("unsupported")
        columns = ",".join(f'"{key}"' for key in event)
        marks = ",".join("?" for _ in event)
        db.execute(f"INSERT INTO event ({columns}) VALUES ({marks})", tuple(event.values()))


def read(db, end):
    judgments = db.execute("""
        SELECT a.id, a.judgment, CASE WHEN EXISTS (
            SELECT 1 FROM event e WHERE e.op = 'revise'
            AND e.target IN (a.target, a.note) AND e.pos > a.pos AND e.pos <= ?
        ) THEN 'historical' ELSE 'current' END
        FROM event a WHERE a.op = 'assess' AND a.pos <= ? ORDER BY a.pos
    """, (end, end))
    state = db.execute("""
        SELECT (SELECT op FROM event WHERE op IN ('hold','release') AND pos <= ? ORDER BY pos DESC LIMIT 1),
               (SELECT result FROM event WHERE op IN ('close','reopen') AND pos <= ? ORDER BY pos DESC LIMIT 1)
    """, (end, end)).fetchone()
    return {
        "reviews": [list(row) for row in judgments],
        "rule": "paused" if state[0] == "hold" else "active",
        "task": state[1] or "open",
        "satisfied": state[1] == "completed",
    }


def exchange(packet):
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    try:
        accept(db, packet)
        name, through = db.execute("SELECT name, through FROM project").fetchone()
        items = [dict(row) for row in db.execute("SELECT * FROM memory ORDER BY rowid")]
        steps = [{k: row[k] for k in row.keys() if row[k] is not None}
                 for row in db.execute("SELECT * FROM event ORDER BY pos")]
        return {
            "packet": {"project": name, "through": through, "initial": items, "steps": steps},
            "views": [read(db, pos) for pos in range(1, through + 1)],
        }
    except sqlite3.IntegrityError:
        return {"error": "conflict"}
    except UnicodeError:
        return {"error": "unavailable"}
    except ValueError as exc:
        return {"error": str(exc)}
    finally:
        db.close()


if __name__ == "__main__":
    json.dump([exchange(packet) for packet in json.load(sys.stdin)], sys.stdout)
