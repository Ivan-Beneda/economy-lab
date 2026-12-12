/** All prices, drops and rewards are integer in-game tokens. Each pair gets the
 * same drop sequence. Each new player pair starts from a separate seed. */
export const bounds = {
  seed: [0, 999999],
  runs: [10, 4096],
  goal: [100, 5000],
  pay: [1, 60],
  chance: [0, 100],
  bonus: [0, 200],
  pity: [0, 50],
  cost: [5, 500],
  gain: [0, 40],
  levels: [0, 5],
  limit: [20, 240],
} as const;
export type Config = Record<keyof typeof bounds, number>;
export const defaults: Config = {
  seed: 427,
  runs: 1200,
  goal: 1200,
  pay: 12,
  chance: 18,
  bonus: 27,
  pity: 0,
  cost: 82,
  gain: 8,
  levels: 2,
  limit: 110,
};
export const presets: Config[] = [
  { ...defaults },
  {
    ...defaults,
    pay: 7,
    goal: 900,
    chance: 7,
    bonus: 106,
    pity: 13,
    cost: 150,
    gain: 4,
    levels: 3,
  },
  {
    ...defaults,
    pay: 10,
    goal: 1450,
    chance: 13,
    bonus: 92,
    cost: 191,
    gain: 11,
    levels: 3,
    limit: 90,
  },
];
export function check(value: unknown) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== Object.keys(bounds).length
  )
    throw Error('format');
  const v = value as Config,
    result = { ...defaults };
  for (const k of Object.keys(bounds) as (keyof Config)[]) {
    const [lo, hi] = bounds[k];
    if (!Number.isInteger(v[k]) || v[k] < lo || v[k] > hi) throw Error(k);
    result[k] = v[k];
  }
  return result;
}
function mix(x: number) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
export type Player = {
  balance: number;
  spent: number;
  level: number;
  finish: number;
  drops: number;
};
export type Pair = [Player, Player];
export function run(c: Config, index: number): Pair {
  let rng = mix(c.seed + index * 7919),
    dry = 0;
  const make = (): Player => ({ balance: 0, spent: 0, level: 0, finish: 0, drops: 0 });
  const players: Pair = [make(), make()];
  for (let turn = 1; turn <= c.limit; turn++) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    const drop = rng * 100 < c.chance * 4294967296 || (c.pity > 0 && dry + 1 >= c.pity);
    dry = drop ? 0 : dry + 1;
    for (let k = 0; k < 2; k++) {
      const p = players[k];
      if (p.finish) continue;
      p.balance += c.pay + p.level * c.gain + (drop ? c.bonus : 0);
      if (drop) p.drops++;
      if (p.balance >= c.goal) {
        p.finish = turn;
        continue;
      }
      const cost = c.cost * 2 ** p.level;
      if (k === 1 && p.level < c.levels && p.balance >= cost) {
        p.spent += cost;
        p.balance -= cost;
        p.level++;
      }
    }
    if (players[0].finish && players[1].finish) break;
  }
  return players;
}
export function percentile(hist: number[], runs: number, p: number) {
  const threshold = Math.ceil((p * runs) / 100);
  let n = 0;
  for (let i = 1; i < hist.length; i++) {
    n += hist[i];
    if (n >= threshold) return i;
  }
  return null;
}
export function simulate(options: Config) {
  const c = check(options);
  const pairs = Array.from({ length: c.runs }, (_, i) => run(c, i));
  const groups = [0, 1].map((k) => {
    const hist = Array<number>(c.limit + 1).fill(0);
    let spent = 0,
      levels = 0;
    for (const pair of pairs) {
      const p = pair[k];
      hist[p.finish]++;
      spent += p.spent;
      levels += p.level;
    }
    let total = 0;
    const cumulative = hist.map((v, i) => {
      if (i > 0) total += v;
      return total / c.runs;
    });
    const [p10, p50, p90] = [10, 50, 90].map((p) => percentile(hist, c.runs, p));
    return {
      hist,
      cumulative,
      rate: 1 - hist[0] / c.runs,
      spent: spent / c.runs,
      levels: levels / c.runs,
      p10,
      p50,
      p90,
    };
  });
  const wins = [0, 0, 0];
  for (const pair of pairs) {
    const a = pair[0].finish || c.limit + 1,
      b = pair[1].finish || c.limit + 1;
    wins[a < b ? 0 : b < a ? 1 : 2]++;
  }
  return { settings: c, groups, wins, pairs };
}
export function table(data: ReturnType<typeof simulate>) {
  const columns = [
    'pair',
    'policy',
    'round',
    'completed',
    'balance',
    'spent',
    'upgrades',
    'bonuses',
  ];
  const lines = [columns.join(',')];
  data.pairs.forEach((v, i) =>
    v.forEach((p, k) =>
      lines.push(
        [
          i + 1,
          k ? 'invest' : 'save',
          p.finish || '',
          +!!p.finish,
          p.balance,
          p.spent,
          p.level,
          p.drops,
        ].join(',')
      )
    )
  );
  return lines.join('\r\n') + '\r\n';
}
