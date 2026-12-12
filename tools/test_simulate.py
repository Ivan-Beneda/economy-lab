import io
import unittest
import json
from pathlib import Path
from simulate import export, validate, rolls, player

C = json.loads((Path(__file__).parent / "example.json").read_text(encoding="utf-8"))


class TestBatch(unittest.TestCase):
    def test_pity(self):
        c = dict(C, pity=3, chance=0)
        self.assertEqual(list(rolls(c, 0))[:6], [False, False, True] * 2)

    def test_no_spend_after_goal(self):
        c = dict(C, goal=100, pay=50, chance=0, cost=100)
        self.assertEqual(player(c, [False] * 2, True), (2, 1, 100, 0, 0, 0))

    def test_reproducibility(self):
        a, b = io.StringIO(), io.StringIO()
        self.assertEqual(export(C, a), export(C, b))
        self.assertEqual(a.getvalue(), b.getvalue())
        self.assertEqual(len(a.getvalue().splitlines()), 1 + C["runs"] * 2)

    def test_unreached_quantiles(self):
        c = dict(C, goal=5000, levels=0, pay=1, bonus=0, limit=20)
        self.assertIsNone(export(c, io.StringIO())["save"]["p50"])

    def test_refuse_noninteger(self):
        with self.assertRaises(ValueError):
            validate(dict(C, runs=True))


if __name__ == "__main__":
    unittest.main()
