# Economy Lab

A progression simulator for game designers. Compare a player who saves every coin with one who buys each upgrade as soon as possible. Both players get the same sequence of random bonuses. Export every trial or rerun the model in Python.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=economy-lab&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=economy-lab) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![A reproducible progression simulator for game designers](docs/preview.webp)

## A short balancing session

1. Open **Quarry**. The target is 1,200 coins. For 1,200 pairs and seed 427, the median finishing rounds are 71 for saving and 49 for upgrading. Switch between the per-round histogram and cumulative distribution. The histogram initially fits the observed finishes. **All rounds** restores the whole interval.
2. Open **One pair**. In [Quarry pair 1](docs/quarry-pair-1.csv) the first upgrade costs 82 coins in round 5. The second costs 164 in round 12. Its extra 8 coins per round cover that purchase in round 33. Use the event buttons to jump between purchases, bonuses and the first finish.
3. Switch to [Close call](docs/close-call.json). Among these 1,200 pairs, saving wins 399, upgrading wins 629 and 172 end in the same round. Select an outcome to inspect an actual pair from the batch.
4. Open **Price test**. For a gain of 11, increasing the initial cost from 191 to 239 changes the average time saved by upgrading from +1.80 to −7.64 rounds. Preview a cell, apply it or restore the previous cost and gain. Download the [25 combinations](docs/close-call-prices.csv).

![One pair, with the second purchase selected](docs/ledger.webp)

## Reading the results

The [simulation](src/economy.ts) mixes a 32-bit seed for each pair and uses one shared draw per round. Both policies receive income and the possible bonus before the goal check. The upgrade policy can then buy one level. Its price doubles after each purchase and income increases from the next round. A guarantee of zero disables the streak rule. The ledger records a natural drop as random even if a guarantee falls on that same round. When a player finishes, their wallet freezes.

- **Percentiles** use nearest ranks across all runs. If fewer than half finish, the median is undefined. Unfinished runs leave the CSV round empty with `completed` set to `0`.
- **Paired outcomes** separate a shared finish from neither player finishing. One finisher wins against an unfinished player. The original three-element `wins` result still groups both types of tie in its final entry for compatibility.
- **Rounds saved** subtracts observed playing time with upgrades from observed playing time with saving. Each unfinished player contributes the configured limit. This measures the difference through that cutoff. Finishing on the last round can win the pair while saving zero observed rounds. The difference between the two medians is a separate quantity.
- **SE** is the sample standard deviation of these paired differences divided by the square root of the number of pairs. It describes simulation noise under an independent-pairs assumption. The grid reuses draws across cells. Cell errors cannot be combined as if the cells were independent.

![Cost and income sweep for Close call](docs/prices.webp)

The price test crosses five bounded costs with five bounded gains. Axis values are integer steps near the current setting and always include that setting. Each cell runs the whole scenario with the same seed. The exported `rounds_saved_total` is an integer. Divide by `pairs` for the displayed mean. The [mobile grid](docs/mobile.webp) uses the same calculation. Select cells by touch, or use the arrow keys, Home and End. The charts also accept Page Up and Page Down and provide tabular alternatives.

## Run locally

Use Node.js 24 or newer. From the repository root run

```sh
npm ci
npm run check
npm test
npm start
```

Open [English](http://127.0.0.1:4173/) or [Slovak](http://127.0.0.1:4173/?lang=sk). Set `PORT` to choose another local port. Run `npm run build` for the static client in `dist/`. Include the Manrope and IBM Plex Mono OFL notices. The fonts are bundled locally.

## Reproduce the CSV in Python

The second implementation uses only the Python 3.10+ standard library. The output path must be new.

```sh
python tools/test_simulate.py
python tools/simulate.py tools/example.json quarry.csv
python tools/simulate.py tools/example.json pair-1.csv --trace 1
python tools/simulate.py docs/close-call.json grid.csv --prices
```

Replace `tools/example.json` with the JSON saved in the web tool to rerun any valid scenario. Both implementations generate the same ordered rows in UTF-8 with CRLF line endings. The reference browser download was compared byte for byte with the Python output. Settings are capped at 4,096 pairs and 240 rounds.

## Verification and references

For the [browser suite](tests/browser.mjs), make Python available as `python` or set the `PYTHON` environment variable to its executable. Run `npx playwright install chromium` and `npm run test:browser`, or set `CHANNEL=msedge` to use an installed Edge browser.

Checked on 18 December 2026 with Node 24, Python 3.14 and Edge. The 17 Node tests, 8 Python tests and 7 browser tests cover reproducible rolls, resource conservation, delayed upgrade income, incomplete trials, extreme settings, keyboard and touch, cancellation of stale price grids and downloaded CSV bytes. Python reproduced the batch, ledger and grid downloads byte for byte. A separate 320 px browser run with 4,096 pairs, 240 rounds and 25 cells also matched Python.

- [Daniel Cook on game economies](https://lostgarden.com/2021/12/12/value-chains/) informed the separate income, spending and balance columns.
- [Glasserman and Yao on common random numbers](https://business.columbia.edu/sites/default/files-efs/pubfiles/4261/glasserman_yao_guidelines.pdf) informed matched rolls across policies. Variance reduction depends on how responses co-vary.
- The NIST handbook covers [paired observations](https://www.itl.nist.gov/div898/handbook/prc/section3/prc311.htm), [fixed-time censoring](https://www.itl.nist.gov/div898/handbook/apr/section1/apr131.htm) and [factorial designs](https://www.itl.nist.gov/div898/handbook/pri/section3/pri333.htm). The observed-time contrast is specific to this model.
- [ONS line chart guidance](https://service-manual.ons.gov.uk/data-visualisation/chart-types/line-chart), [W3C complex images](https://www.w3.org/WAI/tutorials/images/complex/) and the [WAI slider](https://www.w3.org/WAI/ARIA/apg/patterns/slider/) and [tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) guidance informed the plots, keyboard navigation and tables.

## Scope

This is a configurable model of in-game coins. The policies represent two simple behaviours and do not estimate retention, spending or outcomes for real players.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
