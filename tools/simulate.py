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


def rolls(c: dict, index: int):
    rng = mix(c["seed"] + index * 7919)
    streak = 0
    for _ in range(c["limit"]):
        rng = (1664525 * rng + 1013904223) & MASK
        streak += 1
        bonus = (rng * 100 < c["chance"] * (MASK + 1) or
                 (c["pity"] > 0 and streak >= c["pity"]))
        if bonus:
            streak = 0
        yield bonus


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


def main():
    parser = argparse.ArgumentParser(description="Simulate paired in-game progression strategies")
    parser.add_argument("settings", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.settings.stat().st_size > 4096:
        parser.error("Use a settings file up to 4 KiB")
    config = validate(json.loads(args.settings.read_text(encoding="utf-8")))
    with args.output.open("x", encoding="utf-8", newline="") as output:
        print(json.dumps(export(config, output), indent=2))


if __name__ == "__main__":
    main()
