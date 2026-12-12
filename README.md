# Economy Lab

A progression simulator for game designers. Compare a player who saves every coin with one who buys each upgrade as soon as possible. Both players get the same sequence of random bonuses. Export every trial or rerun the model in Python.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=economy-lab&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=economy-lab) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![A reproducible progression simulator for game designers](docs/preview.webp)

## Try it

1. Start with **Quarry**. The target is 1,200 coins. For the default 1,200 pairs, the median finishing rounds are 71 for saving and 49 for upgrading.
2. Switch to **Close call** and look at the win and tie shares. Lower the round limit to see what happens when some players never finish.
3. Scrub the histogram with the mouse or arrow keys. The cumulative view shows the fraction finished by a given round.
4. Save the settings as JSON and export the paired outcomes as CSV.

## How it works

Each pair starts with a mixed 32-bit seed. A linear congruential generator produces one shared roll per round. Each player receives their income and the possible bonus before the goal check. The upgrade policy can then buy one level. Its price doubles after each purchase and income increases from the next round. A guarantee of zero disables the streak rule.

Percentiles are nearest ranks across **all** runs. When fewer than half finish, the median is undefined. Unfinished runs leave the CSV round empty, with `completed` set to `0`. Two unfinished players count as a tie. The simulation has no network dependency.

## Run locally

Use Node.js 24 or newer. From the repository root run

```sh
npm ci
npm run check
npm test
npm start
```

Open [English](http://127.0.0.1:4173/) or [Slovak](http://127.0.0.1:4173/?lang=sk). Set `PORT` to choose another local port. Run `npm run build` for the static client in `dist/`.

## Reproduce the CSV in Python

The second implementation uses only the Python 3.10+ standard library. The output path must be new.

```sh
python tools/test_simulate.py
python tools/simulate.py tools/example.json quarry.csv
```

Replace `tools/example.json` with the JSON saved in the web tool to rerun any valid scenario. Both implementations generate the same ordered rows in UTF-8 with CRLF line endings. The reference browser download was compared byte for byte with the Python output. Settings are capped at 4,096 pairs and 240 rounds.

## Scope

This is a configurable model of in-game coins. The policies represent two simple behaviours and do not estimate retention, spending or outcomes for real players.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
