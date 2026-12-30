"""normalize() brauzerdagi norm() bilan bir xilligi. Docker kerak emas."""
import json
import random
import shutil
import subprocess
import time
import unittest

import stack  # noqa: F401  (worker paketiga yo'l)
from worker.grading import ACTUAL_CHARS, matches, normalize, shorten

JS = r"""
const norm = s => s.replace(/[ \t]+$/gm, '').replace(/\n+$/, '');
const items = JSON.parse(require('fs').readFileSync(0, 'utf8'));
console.log(JSON.stringify(items.map(norm)));
"""


class GradingTest(unittest.TestCase):

    def test_examples(self):
        self.assertTrue(matches(b"a  \nb\t\n\n\n", "a\nb"))
        self.assertTrue(matches("salom 😀 o‘zbek\n".encode(), "salom 😀 o‘zbek"))
        self.assertFalse(matches(b" a", "a"))
        self.assertFalse(matches(b"a\n\nb", "a\nb"))
        self.assertFalse(matches(b"A", "a"))
        self.assertFalse(matches(b"\xff\xfe", "\ufffd\ufffd"))

    @unittest.skipUnless(shutil.which("node"), "node yo'q")
    def test_same_as_the_browser(self):
        rng = random.Random(1)
        texts = ["".join(rng.choice("a \t\n\r\u2028\u2029\x0b\x0c\x85\xa0") for _ in range(rng.randrange(14)))
                 for _ in range(20_000)]
        out = subprocess.run(["node", "-e", JS], input=json.dumps(texts), capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(out.stdout), [normalize(t) for t in texts])

    def test_long_whitespace_is_linear(self):
        started = time.monotonic()
        normalize((" " * 65_000 + "x") + "\n" * 65_000 + "x")
        self.assertLess(time.monotonic() - started, 0.5)

    def test_shortened_output(self):
        self.assertEqual(shorten("salom 😀  \n\n".encode()), "salom 😀")
        self.assertEqual(shorten(b"\xff ok"), "\ufffd ok")
        self.assertEqual(shorten(b"a" * ACTUAL_CHARS), "a" * ACTUAL_CHARS)
        self.assertEqual(shorten(b"a" * 65_000), "a" * (ACTUAL_CHARS - 1) + "…")


if __name__ == "__main__":
    unittest.main()
