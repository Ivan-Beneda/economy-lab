import csv
import io
import unittest
import json
from pathlib import Path
from simulate import export, validate, rolls, player, prices, trace, axis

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

    def test_trace_conservation_and_guarantee(self):
        c = dict(C, pity=3, chance=0)
        text = io.StringIO()
        summary = trace(c, 1, text)
        events = list(rolls(c, 0))
        self.assertEqual(summary["save"], player(c, events, False)[0])
        self.assertEqual(summary["invest"], player(c, events, True)[0])
        rows = list(csv.DictReader(io.StringIO(text.getvalue())))
        prior = 0
        for i, row in enumerate(rows, 1):
            self.assertEqual(row["bonus_source"], "guaranteed" if i % 3 == 0 else "none")
            self.assertEqual(prior + int(row["invest_earned"]) - int(row["purchase"]),
                             int(row["invest_balance"]))
            prior = int(row["invest_balance"])
        self.assertEqual(rows[-1]["invest_earned"], "0")

    def test_invalid_pair_does_not_write(self):
        for pair in [True, 0, C["runs"] + 1, 1.5]:
            with self.assertRaises(ValueError):
                trace(C, pair, io.StringIO())

    def test_axes_and_prices(self):
        for name, low, high in [("gain", 0, 40), ("cost", 5, 500)]:
            for n in range(low, high + 1):
                values = axis(n, name)
                self.assertIn(n, values)
                self.assertEqual(values, sorted(set(values)))
                self.assertEqual(len(values), 5)
                self.assertTrue(low <= values[0] <= values[-1] <= high)
        text = io.StringIO()
        c = dict(C, goal=5000, levels=0, pay=1, bonus=0, limit=20, runs=11)
        prices(c, text)
        rows = list(csv.DictReader(io.StringIO(text.getvalue())))
        self.assertEqual(len(rows), 25)
        for row in rows:
            self.assertEqual(row["neither_finished"], "11")
            self.assertEqual(row["same_finish"], "0")
            self.assertEqual(row["invest_p50"], "")
            self.assertEqual(row["rounds_saved_total"], "0")

    def test_refuse_noninteger(self):
        with self.assertRaises(ValueError):
            validate(dict(C, runs=True))


if __name__ == "__main__":
    unittest.main()
