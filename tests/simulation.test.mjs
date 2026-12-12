import test from 'node:test';
import assert from 'node:assert/strict';
import {
  check,
  run,
  simulate,
  table,
  defaults,
  presets,
  bounds,
  percentile,
} from '../src/economy.ts';

test('the reference scenario remains reproducible', () => {
  const s = simulate(defaults);
  assert.deepEqual(
    s.groups.map((g) => [g.p10, g.p50, g.p90]),
    [
      [66, 71, 78],
      [46, 49, 52],
    ]
  );
  assert.deepEqual(s.wins, [0, 1200, 0]);
  assert.deepEqual(s, simulate({ ...defaults }));
  assert.notDeepEqual(s.pairs, simulate({ ...defaults, seed: 0 }).pairs);
});
test('paired players encounter exactly the same random events without purchases', () => {
  for (const config of presets) {
    const c = { ...config, levels: 0 };
    const a = simulate(c);
    assert.deepEqual(a.groups[0], a.groups[1]);
    assert.deepEqual(a.wins, [0, 0, c.runs]);
    for (const [x, y] of a.pairs) assert.deepEqual(x, y);
  }
});
test('finish check takes priority over an affordable upgrade', () => {
  const p = run({ ...defaults, goal: 100, pay: 50, cost: 100, chance: 0 }, 0);
  assert.deepEqual(p[1], { balance: 100, finish: 2, drops: 0, spent: 0, level: 0 });
});
test('only one upgrade per turn, gains take effect next turn and prices double', () => {
  const c = {
    ...defaults,
    goal: 5000,
    pay: 50,
    gain: 10,
    chance: 0,
    cost: 5,
    levels: 3,
    limit: 20,
  };
  const [x, y] = run(c, 0);
  assert.equal(x.balance, 1000);
  assert.equal(y.spent, 35);
  assert.equal(y.level, 3);
  assert.equal(y.balance, 50 + 60 + 70 + 17 * 80 - 35);
});
test('protection guarantees every Nth drop if no natural bonus arrives', () => {
  for (const chance of [0, 100])
    for (const pity of [0, 1, 7, 30]) {
      const c = { ...defaults, pay: 1, goal: 5000, bonus: 0, limit: 30, chance, pity };
      const [a, b] = run(c, 0);
      assert.equal(a.drops, chance === 100 ? 30 : pity ? Math.floor(30 / pity) : 0);
      assert.equal(a.drops, b.drops);
    }
});
test('quantiles use all runs including incomplete ones', () => {
  assert.equal(percentile([6, 0, 2, 2], 10, 10), 2);
  assert.equal(percentile([6, 0, 2, 2], 10, 50), null);
  const s = simulate({ ...defaults, pay: 1, goal: 5000, chance: 0, limit: 20 });
  assert.deepEqual(s.wins, [0, 0, 1200]);
  assert.equal(s.groups[1].p10, null);
  assert.equal(s.groups[1].rate, 0);
  assert.equal(s.groups[1].cumulative.at(-1), 0);
});
test('rates, paired outcomes and resource conservation across presets', () => {
  for (const c of [...presets, { ...defaults, runs: 4096, limit: 240, seed: 999999 }]) {
    const s = simulate(c);
    assert.equal(
      s.wins.reduce((a, b) => a + b),
      c.runs
    );
    for (const g of s.groups) {
      assert.equal(
        g.hist.reduce((a, b) => a + b),
        c.runs
      );
      assert.ok(Math.abs(g.cumulative.at(-1) - g.rate) < 1e-12);
      g.cumulative.forEach((v, i, a) => assert.ok(!i || v >= a[i - 1]));
    }
    for (const [p, q] of s.pairs) {
      assert.equal(p.balance, (p.finish || c.limit) * c.pay + p.drops * c.bonus);
      assert.equal(q.spent, c.cost * (2 ** q.level - 1));
      assert.equal(!!q.finish, q.balance >= c.goal);
      assert.ok(q.balance >= 0);
    }
  }
  const s = simulate(presets[2]);
  assert.ok(s.wins.every((n) => n > 0));
});
test('rejects invalid numbers, missing and additional properties', () => {
  for (const k of Object.keys(bounds)) {
    const [lo, hi] = bounds[k];
    for (const v of [lo - 1, hi + 1, lo + 0.1, NaN, null, true, '1', undefined])
      assert.throws(() => check({ ...defaults, [k]: v }));
  }
  for (const v of [{ ...defaults, id: 5 }, null, [], {}, 'null']) assert.throws(() => check(v));
});
test('CSV preserves incomplete rounds and paired row order', () => {
  const s = simulate({ ...defaults, goal: 5000, pay: 1, chance: 0, limit: 20 });
  const lines = table(s).trim().split('\r\n');
  assert.equal(lines.length, 2401);
  assert.equal(lines[1], '1,save,,0,20,0,0,0');
  assert.equal(lines.at(-1), '1200,invest,,0,20,0,0,0');
});
