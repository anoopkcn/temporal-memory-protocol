import fcntl
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import time
import unittest

from ..reader import read


class Recovery(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.state = self.root / ".lorebin/state"
        self.env = dict(PATH=os.environ["PATH"], HOME=work.name,
                        XDG_DATA_HOME=str(self.root / "data"), LOREBIN_AGENT="owner")
        self.bin = os.environ.get("LOREBIN_BIN", "lorebin")
        if "/" in self.bin:
            self.bin = str(Path(self.bin).resolve())
        self.cli("project", "--init")
        self.task = self.cli("add", "Approve cleanup")
        self.folder = self.root / ".lorebin/records" / self.task
        self.cli("project", "--journal", "start")
        self.baseline = self.history()
        claim = self.cli("claim", self.task)
        self.command = ("finish", claim, "--request-id", "accept-once")
        self.db = sqlite3.connect(self.state / "lorebin.sqlite", isolation_level=None)
        self.addCleanup(self.db.close)
        self.assertEqual(self.db.execute("PRAGMA journal_mode").fetchone()[0], "delete")

    def cli(self, *args):
        return subprocess.check_output([self.bin, *args], cwd=self.root, env=self.env,
                                       text=True, timeout=15).strip()

    def history(self):
        return json.loads(self.cli("project", "--journal"))

    def interrupt(self, ready):
        child = subprocess.Popen([self.bin, *self.command], cwd=self.root, env=self.env)
        try:
            end = time.monotonic() + 4
            while not ready():
                self.assertIsNone(child.poll(), "Writer exited before the interruption")
                self.assertLess(time.monotonic(), end, "Writer did not reach the interruption")
                time.sleep(0.005)
            self.assertIsNone(child.poll())
        finally:
            if child.poll() is None:
                child.kill()
            child.wait(timeout=5)

    def counts(self):
        return self.db.execute("""
            SELECT (SELECT count(*) FROM journal), (SELECT count(*) FROM intent),
                   (SELECT count(*) FROM receipts WHERE key='accept-once')
        """).fetchone()

    def retry(self):
        self.assertEqual(self.cli(*self.command), self.task)
        self.assertEqual(self.counts(), (2, 0, 1))
        history = self.history()
        self.assertEqual(history["entries"][:1], self.baseline["entries"])
        self.assertIsNone(read(history, 0, query_tasks=True)["tasks"][self.task]["result"])
        self.assertEqual(read(history, 1, query_tasks=True)["tasks"][self.task]["result"], "completed")
        self.assertEqual(self.cli(*self.command), self.task)
        self.assertEqual(self.history(), history)
        self.assertEqual(self.counts(), (2, 0, 1))
        self.assertFalse((self.state / "pending").exists())

    def test_before_commit(self):
        self.db.execute("BEGIN")
        self.assertEqual(self.counts(), (1, 0, 0))
        self.interrupt((self.state / "pending").exists)
        self.db.rollback()
        self.assertEqual(self.history(), self.baseline)
        self.assertEqual(self.counts(), (1, 0, 0))
        self.retry()

    def test_after_commit_before_file(self):
        file = self.folder / "RECORD.md"
        before = file.read_bytes()
        lock = os.open(self.folder, os.O_RDONLY)
        try:
            fcntl.flock(lock, fcntl.LOCK_EX)
            self.interrupt(lambda: self.counts() == (2, 1, 1))
        finally:
            os.close(lock)
        self.assertEqual(file.read_bytes(), before)
        self.retry()
        self.assertNotEqual(file.read_bytes(), before)

    def interrupt_cleanup(self, *args):
        self.db.execute("""
            CREATE TRIGGER interrupt BEFORE DELETE ON intent
            BEGIN SELECT RAISE(ABORT,'interrupted'); END
        """)
        result = subprocess.run([self.bin, *args], cwd=self.root, env=self.env,
                                capture_output=True, timeout=15)
        self.assertNotEqual(result.returncode, 0)
        self.db.execute("DROP TRIGGER interrupt")

    def test_after_file_before_cleanup(self):
        self.interrupt_cleanup(*self.command)
        self.assertEqual(self.counts(), (2, 1, 1))
        file = self.folder / "RECORD.md"
        before = file.read_bytes()
        self.assertIn(b"STATUS: CLOSED", before)
        self.retry()
        self.assertEqual(file.read_bytes(), before)

    def test_inbox_acceptance_before_registry_acknowledgment(self):
        proposal = self.cli("add", "Record the observation", "--type", "note", "--inbox")
        self.assertEqual(self.history(), self.baseline)
        self.interrupt_cleanup("accept", proposal)
        self.assertEqual(self.counts(), (2, 1, 0))
        accepted = self.cli("accept", proposal)
        self.assertEqual(self.cli("accept", proposal), accepted)
        self.assertEqual(self.counts(), (2, 0, 0))
        history = self.history()
        self.assertEqual(history["entries"][1]["changes"][0]["id"], accepted)
        self.assertEqual(len(read(history, 1)["records"]), 2)


if __name__ == "__main__":
    unittest.main()
