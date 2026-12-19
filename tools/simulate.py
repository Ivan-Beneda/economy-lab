"""Independent deterministic batch version of Economy Lab. Python 3.10+."""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
from typing import TextIO

BOUNDS = {
    "seed": (0, 999999), "runs": (10, 4096), "goal": (100, 5000),
    "pay": (1, 60), "chance": (0, 100), "bonus": (0, 200), "pity": (0, 50),
    "cost": (5, 500), "gain": (0, 40), "levels": (0, 5), "limit": (20, 240),
}
MASK = 2 ** 32 - 1


def validate(config: dict) -> dict:
    if not isinstance(config, dict) or set(config) != set(BOUNDS):
        raise ValueError("Invalid settings")
    for key, (low, high) in BOUNDS.items():
        value = config[key]
        if type(value) is not int or not low <= value <= high:
            raise ValueError("Invalid " + key)
    return config


def mix(x: int) -> int:
    x = ((x ^ (x >> 16)) * 0x7FEB352D) & MASK
    x = ((x ^ (x >> 15)) * 0x846CA68B) & MASK
    return (x ^ (x >> 16)) & MASK


def draws(c: dict, index: int):
    rng = mix(c["seed"] + index * 7919)
    streak = 0
    for _ in range(c["limit"]):
        rng = (1664525 * rng + 1013904223) & MASK
        streak += 1
        if rng * 100 < c["chance"] * (MASK + 1):
            source = "random"
        elif c["pity"] > 0 and streak >= c["pity"]:
            source = "guaranteed"
        else:
            source = "none"
        if source != "none":
            streak = 0
        yield rng, source, streak


def rolls(c: dict, index: int):
    for _, source, _ in draws(c, index):
        yield source != "none"


def player(c: dict, outcomes: list[bool], invest: bool) -> tuple:
    balance = level = spent = drops = 0
    for turn, drop in enumerate(outcomes, 1):
        balance += c["pay"] + level * c["gain"] + int(drop) * c["bonus"]
        drops += int(drop)
        if balance >= c["goal"]:
            return turn, 1, balance, spent, level, drops
        price = c["cost"] * (2 ** level)
        if invest and level < c["levels"] and balance >= price:
            balance -= price
            spent += price
            level += 1
    return "", 0, balance, spent, level, drops


def export(c: dict, file: TextIO) -> dict:
    validate(c)
    writer = csv.writer(file, lineterminator="\r\n")
    writer.writerow(["pair", "policy", "round", "completed", "balance", "spent", "upgrades", "bonuses"])
    samples: dict[str, list[int]] = {"save": [], "invest": []}
    for i in range(c["runs"]):
        outcomes = list(rolls(c, i))
        for policy in samples:
            values = player(c, outcomes, policy == "invest")
            writer.writerow([i + 1, policy, *values])
            if values[1]:
                samples[policy].append(values[0])
    summary = {}
    for key, times in samples.items():
        times.sort()
        summary[key] = {"completed": len(times)}
        for p in (10, 50, 90):
            rank = (p * c["runs"] + 99) // 100
            summary[key]["p" + str(p)] = times[rank - 1] if rank <= len(times) else None
    return summary


def trace(c: dict, pair: int, file: TextIO) -> dict:
    """Reconstruct a single shared stream and both wallets round by round."""
    validate(c)
    if type(pair) is not int or not 1 <= pair <= c["runs"]:
        raise ValueError("Invalid pair")
    writer = csv.writer(file, lineterminator="\r\n")
    writer.writerow(["pair", "round", "draw", "bonus_source", "dry_streak",
                     "save_earned", "save_balance", "save_finish", "invest_earned",
                     "purchase", "invest_balance", "invest_level", "invest_finish"])
    saver = investor = level = 0
    save_round = invest_round = None
    for turn, (roll, source, dry) in enumerate(draws(c, pair - 1), 1):
        pay = c["pay"] + (c["bonus"] if source != "none" else 0)
        save_income = pay if save_round is None else 0
        invest_income = pay + level * c["gain"] if invest_round is None else 0
        saver += save_income
        investor += invest_income
        purchase = 0
        if saver >= c["goal"] and save_round is None:
            save_round = turn
        if invest_round is None:
            price = c["cost"] * (2 ** level)
            if investor >= c["goal"]:
                invest_round = turn
            elif level < c["levels"] and investor >= price:
                purchase = price
                investor -= price
                level += 1
        writer.writerow([pair, turn, roll, source, dry, save_income, saver,
                         save_round, invest_income, purchase, investor, level, invest_round])
        if save_round and invest_round:
            break
    return {"pair": pair, "save": save_round, "invest": invest_round}


def axis(value: int, name: str) -> list[int]:
    low, high = BOUNDS[name]
    step = min((high - low) // 4, max(1, (value + 2) // 4))
    first = max(low, min(high - 4 * step, value - 2 * step))
    values = [first + step * k for k in range(5)]
    nearest = min(range(5), key=lambda k: abs(values[k] - value))
    values[nearest] = value
    return values


def prices(c: dict, file: TextIO) -> dict:
    """Cross five prices with five gains while reusing the original rolls."""
    validate(c)
    writer = csv.writer(file, lineterminator="\r\n")
    writer.writerow(["cost", "gain", "pairs", "save_wins", "invest_wins",
                     "same_finish", "neither_finished", "save_p50", "invest_p50",
                     "rounds_saved_total"])
    draws_by_pair = [list(rolls(c, i)) for i in range(c["runs"])]
    saving = [player(c, events, False)[0] for events in draws_by_pair]
    rank = (c["runs"] - 1) // 2

    def median(values):
        finished = sorted(v for v in values if v)
        return finished[rank] if len(finished) > rank else None

    save_median = median(saving)
    for cost in axis(c["cost"], "cost"):
        for gain in axis(c["gain"], "gain"):
            policy = dict(c, cost=cost, gain=gain)
            investing = [player(policy, events, True)[0] for events in draws_by_pair]
            faster = slower = equal = neither = rounds = 0
            for a, b in zip(saving, investing):
                rounds += (a or c["limit"]) - (b or c["limit"])
                if not a and not b:
                    neither += 1
                elif a == b:
                    equal += 1
                elif not b or (a and a < b):
                    faster += 1
                else:
                    slower += 1
            writer.writerow([cost, gain, c["runs"], faster, slower, equal,
                             neither, save_median, median(investing), rounds])
    return {"cells": 25, "pairs_per_cell": c["runs"]}


def main():
    parser = argparse.ArgumentParser(description="Simulate paired in-game progression strategies")
    parser.add_argument("settings", type=Path)
    parser.add_argument("output", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--trace", type=int, metavar="PAIR", help="Export one pair, numbered from 1")
    mode.add_argument("--prices", action="store_true", help="Compare 25 cost and gain combinations")
    args = parser.parse_args()
    if args.settings.stat().st_size > 4096:
        parser.error("Use a settings file up to 4 KiB")
    config = validate(json.loads(args.settings.read_text(encoding="utf-8")))
    if args.trace is not None and not 1 <= args.trace <= config["runs"]:
        parser.error("Choose a pair between 1 and runs")
    with args.output.open("x", encoding="utf-8", newline="") as output:
        if args.trace is not None:
            summary = trace(config, args.trace, output)
        elif args.prices:
            summary = prices(config, output)
        else:
            summary = export(config, output)
        print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
