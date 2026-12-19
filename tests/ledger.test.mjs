import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaults,
  presets,
  bounds,
  simulate,
  run,
  compare,
  ledger,
  ledgerTable,
  priceStudy,
  priceAxes,
  priceTable,
} from '../src/economy.ts';

test('Quarry first pair and the paired mean remain exact', () => {
  const rows = ledger(defaults, 1);
  assert.deepEqual(
    rows.filter((e) => e.purchase).map((e) => [e.round, e.purchase]),
    [
      [5, 82],
      [12, 164],
    ]
  );
  assert.deepEqual(rows.at(-1).players, run(defaults, 0));
  const s = compare(simulate(defaults));
  assert.equal(s.rounds, 27875);
  assert.equal(s.mean, 27875 / 1200);
  assert.equal(s.invest, 1200);
  assert.equal(s.save, 0);
  assert.equal(s.neither, 0);
  assert.equal(s.saveP50, 71);
  assert.equal(s.investP50, 49);
});
test('a ledger replays each income, expense and frozen wallet', () => {
  for (const c of [
    ...presets,
    { ...defaults, runs: 4096, seed: 999999, chance: 0, pity: 5, levels: 5 },
    { ...defaults, pay: 1, chance: 0, levels: 0, goal: 5000, limit: 20 },
  ]) {
    for (const pair of [1, Math.floor(c.runs / 2), c.runs]) {
      const rows = ledger(c, pair);
      for (const [i, row] of rows.entries()) {
        assert.equal(row.round, i + 1);
        const old = rows[i - 1];
        assert.ok(row.draw >= 0 && row.draw < 2 ** 32);
        for (const [j, w] of row.players.entries()) {
          const previous = old?.players[j];
          const expected = previous?.finish
            ? 0
            : c.pay + (previous?.level || 0) * c.gain + (row.source === 'none' ? 0 : c.bonus);
          assert.equal(row.earned[j], expected);
          assert.equal((previous?.balance || 0) + expected - (j ? row.purchase : 0), w.balance);
          if (previous?.finish) assert.deepEqual(w, previous);
        }
      }
      assert.deepEqual(rows.at(-1).players, run(c, pair - 1));
      const csv = ledgerTable(c, pair);
      assert.equal(csv.trim().split('\r\n').length, 1 + rows.length);
      assert.ok(csv.endsWith('\r\n'));
    }
  }
});
test('natural bonuses win the label even on a guaranteed round', () => {
  for (const chance of [0, 100]) {
    const rows = ledger({ ...defaults, chance, pity: 3, bonus: 0 }, 1);
    assert.deepEqual(
      rows.slice(0, 3).map((e) => e.source),
      chance ? ['random', 'random', 'random'] : ['none', 'none', 'guaranteed']
    );
    assert.equal(rows[2].dry, 0);
  }
});
test('invalid trial numbers never wrap the seed', () => {
  for (const pair of [0, -1, '1', NaN, 1.5, defaults.runs + 1])
    assert.throws(() => ledger(defaults, pair));
});
test('unfinished observations and tied finishes are distinct', () => {
  const neither = compare(
    simulate({ ...defaults, goal: 5000, pay: 1, levels: 0, chance: 0, limit: 20 })
  );
  assert.equal(neither.neither, 1200);
  assert.equal(neither.same, 0);
  assert.equal(neither.mean, 0);
  assert.equal(neither.investP50, null);
  const equal = compare(simulate({ ...defaults, levels: 0 }));
  assert.equal(equal.same, 1200);
  assert.equal(equal.neither, 0);
  assert.equal(equal.standardError, 0);
});
test('paired SE and clipped time agree with direct differences including the final round', () => {
  for (const c of [
    presets[2],
    { ...defaults, limit: 50 },
    { ...defaults, goal: 240, pay: 12, limit: 20, chance: 0, gain: 0 },
  ]) {
    const data = simulate(c),
      s = compare(data);
    const times = data.pairs.map(([a, b]) => (a.finish || c.limit) - (b.finish || c.limit));
    const mean = times.reduce((x, v) => x + v, 0) / c.runs;
    const se = Math.sqrt(times.reduce((x, v) => x + (v - mean) ** 2, 0) / (c.runs - 1) / c.runs);
    assert.ok(Math.abs(s.standardError - se) < 1e-10);
    assert.equal(s.mean, mean);
    assert.equal(s.same + s.neither + s.invest + s.save, c.runs);
    if (c.goal === 240) {
      assert.equal(s.save, 1200);
      assert.equal(s.mean, 0);
    }
  }
});
test('all cost and gain inputs produce distinct bounded axes including the baseline', () => {
  for (const [key, axis] of [
    ['cost', 'prices'],
    ['gain', 'gains'],
  ]) {
    const [lo, hi] = bounds[key];
    for (let v = lo; v <= hi; v++) {
      const x = priceAxes({ ...defaults, [key]: v })[axis];
      assert.equal(x.length, 5);
      assert.deepEqual(
        x,
        [...new Set(x)].sort((a, b) => a - b)
      );
      assert.ok(x.includes(v) && x[0] >= lo && x.at(-1) <= hi);
    }
  }
});
test('all 25 combinations reproduce the chosen policy and never mutate the original', () => {
  for (const c of [...presets, { ...defaults, runs: 11, cost: 500, gain: 40, levels: 0 }]) {
    const before = structuredClone(c);
    const cells = [...priceStudy(c)];
    assert.equal(cells.length, 25);
    assert.equal(priceTable(cells).trim().split('\r\n').length, 26);
    assert.deepEqual(
      cells.find((r) => r.cost === c.cost && r.gain === c.gain),
      compare(simulate(c))
    );
    assert.deepEqual(c, before);
    for (const cell of cells) assert.equal(cell.saveP50, cells[0].saveP50);
  }
});
