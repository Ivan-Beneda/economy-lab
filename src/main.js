import { $, $$, t, clamp, read, store, toast, ready, download, number } from './ui.js';
import {
  check,
  simulate,
  presets,
  defaults,
  bounds,
  table,
  compare,
  outcome,
  ledger,
  ledgerTable,
  priceStudy,
  priceTable,
  priceAxes,
} from './economy.ts';
import { chart } from './chart.js';
import './style.css';

let model = { ...defaults };
try {
  model = check(read('economy.v1', defaults));
} catch {}
const pct = (v) => number(v * 100, 1) + '%';
const signed = (v, d = 1) => {
  if (!v) return '0';
  const threshold = 0.5 * 10 ** -d;
  if (Math.abs(v) < threshold) return (v > 0 ? '+' : '−') + number(Math.abs(v), 4);
  return (v > 0 ? '+' : '−') + number(Math.abs(v), d);
};
const labels = [t('Šetrenie', 'Save'), t('Vylepšovanie', 'Upgrade')];
const names = [
  t('Baňa', 'Quarry'),
  t('Vzácne nálezy', 'Rare finds'),
  t('Tesná voľba', 'Close call'),
];
const modes = [
  ['distribution', t('Výsledky', 'Distribution')],
  ['trial', t('Jedna dvojica', 'One pair')],
  ['prices', t('Cenový test', 'Price test')],
];
const fields = [
  ['goal', t('Cieľ v minciach', 'Target coins')],
  ['pay', t('Mince za kolo', 'Base income')],
  ['chance', t('Šanca na bonus', 'Bonus chance'), ' %'],
  ['bonus', t('Výška bonusu', 'Bonus coins')],
  ['pity', t('Istý bonus po', 'Guarantee after')],
  ['cost', t('Cena 1. úrovne', 'First upgrade')],
  ['gain', t('Výnos za úroveň', 'Gain per level')],
  ['levels', t('Počet úrovní', 'Level cap')],
  ['limit', t('Limit kôl', 'Round limit')],
];
const badge = (k) => `<span class="policy p${k}"><i></i>${labels[k]}</span>`;
const numInput = (k, name) =>
  `<input type="number" inputmode="numeric" id="n-${k}" min="${bounds[k][0]}" max="${bounds[k][1]}" step="1" value="${model[k]}" aria-label="${name}">`;
const plot = (
  id
) => `<div id="${id}" class="plot" role="slider" tabindex="0" aria-label="${t('Porovnať kolo', 'Compare a round')}" aria-valuemin="1"><svg id="${id === 'plot' ? 'chart' : 'trace-chart'}" aria-hidden="true"></svg></div>
<div class="readout"><div class="steppers">
<button data-step="-1" aria-label="${t('Predchádzajúce kolo', 'Previous round')}">−</button><b id="${id === 'plot' ? 'round' : 'trace-round'}" class="round"></b>
<button data-step="1" aria-label="${t('Nasledujúce kolo', 'Next round')}">+</button></div><span id="${id === 'plot' ? 'val0' : 'trace-val0'}" class="val0 p0"></span><span id="${id === 'plot' ? 'val1' : 'trace-val1'}" class="val1 p1"></span></div>`;
const keys = `<div class="key">${badge(0)}${badge(1)}</div>`;
const tabs = modes
  .map(
    ([id, name], i) =>
      `<button role="tab" id="tab-${id}" aria-controls="${id}" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${name}</button>`
  )
  .join('');
$('#app').innerHTML = `
<header class="row"><svg viewBox="0 0 42 40" width="38" aria-hidden="true">
<path fill="#c45225" d="M1 28l9-5 9 5-9 5Zm0 3 9 5 9-5v4l-9 5-9-5Z"/>
<path fill="#176a68" d="M21 7l10-6 10 6-10 6Zm0 4 10 6 10-6v5l-10 6-10-6Zm0 9 10 6 10-6v5l-10 6-10-6Zm0 9 10 6 10-6v5l-10 6-10-6Z"/>
<path stroke="#203338" stroke-width="2.6" fill="none" d="M2 19 15 6M5 6h10v10"/>
</svg><h1>Economy Lab</h1>
<div class="push row files"><button id="load">${t('Otvoriť', 'Load')}</button><input id="file" type="file" accept=".json,application/json" hidden>
<button id="settings">${t('Uložiť JSON', 'Save JSON')}</button><button id="csv" class="primary">${t('Výsledky CSV', 'All pairs CSV')} ↓</button></div></header>
<div class="layout"><aside>
<div class="scenario-head"><label for="preset">${t('Scenár', 'Scenario')}</label>
<select id="preset">${names.map((name, i) => `<option value="${i}">${name}</option>`).join('')}<option value="" disabled>${t('Vlastné', 'Custom')}</option></select>
<button id="toggle" aria-expanded="false" aria-controls="controls">${t('Nastavenia', 'Settings')}</button></div>
<div id="controls">
${fields
  .map(
    ([k, name, unit], i) => `
${i === 0 ? '<h3>' + t('Príjem', 'Income') + '</h3>' : i === 5 ? '<h3>' + t('Vylepšenia', 'Upgrades') + '</h3>' : i === 8 ? '<h3>' + t('Simulácia', 'Simulation') + '</h3>' : ''}
<div class="field"><label for="${k}">${name}${unit || ''}</label>${numInput(k, name)}
<input id="${k}" type="range" min="${bounds[k][0]}" max="${bounds[k][1]}" value="${model[k]}"></div>`
  )
  .join('')}
<div class="compact"><label>Seed${numInput('seed', 'Seed')}</label><label>${t('Počet dvojíc', 'Pairs')}${numInput('runs', t('Počet dvojíc', 'Pairs'))}</label></div>
<div class="row config-actions"><button id="reset">${t('Obnoviť baňu', 'Reset to Quarry')}</button>
<button id="return">${t('Zobraziť výsledky', 'View results')} ↑</button></div>
</div></aside>
<div class="report">
<div role="tablist" aria-label="${t('Analýza', 'Analysis')}">${tabs}</div>
<p class="summary" id="summ"></p>
<section id="distribution" role="tabpanel" aria-labelledby="tab-distribution">
<h2 id="finding"></h2>
<div class="chartHead">
<div class="switch"><button data-mode="density" aria-pressed="true">${t('Po kolách', 'Per round')}</button><button data-mode="curve" aria-pressed="false">${t('Spolu', 'Cumulative')}</button></div>
<button id="fit">${t('Celý rozsah', 'All rounds')}</button>
</div>
<div class="row chart-key">${keys}<span id="unit" class="push"></span></div>
${plot('plot')}
<table class="percentiles"><thead><tr><th>${t('Stratégia', 'Policy')}</th><th>P10</th><th>P50</th><th>P90</th><th>${t('V cieli', 'Finished')}</th><th>${t('Minuté Ø', 'Avg. spend')}</th></tr></thead><tbody id="metrics"></tbody></table>
<p class="fine" id="mobile-spend"></p>
<p class="fine">${t('P50 je prvé kolo, keď cieľ dosiahla aspoň polovica hráčov. Pomlčka znamená, že daný podiel do limitu nedosiahli.', 'P50 is the first round in which at least half the players finished. A dash means the threshold was not reached by the limit.')}</p>
<div class="comparison">
<div class="row"><h3>${t('Výsledky dvojíc', 'Paired outcomes')}</h3><span class="push muted">${t('Otvor príklad výberom výsledku.', 'Select an outcome to inspect a pair.')}</span></div>
<div id="bar"></div><div id="counts"></div>
<p id="time-difference"></p>
</div>
<details id="round-details"><summary>${t('Tabuľka po kolách', 'Round-by-round table')}</summary><div class="scroll-table" id="round-table"></div></details>
</section>
<section id="trial" hidden role="tabpanel" aria-labelledby="tab-trial">
<h2>${t('Pohyb mincí', 'Coin ledger')}</h2>
<div class="row trial-controls">
<label for="pair">${t('Dvojica', 'Pair')}</label><div class="steppers"><button id="prev" aria-label="${t('Predchádzajúca dvojica', 'Previous pair')}">−</button>
<input id="pair" type="number" min="1" inputmode="numeric" value="1">
<button id="next" aria-label="${t('Nasledujúca dvojica', 'Next pair')}">+</button></div>
<button class="push" id="trace-csv">${t('Priebeh CSV', 'Ledger CSV')} ↓</button>
</div>
<div class="row chart-key">${keys}<span class="push">◆ ${t('Nákup', 'Purchase')}</span></div>
${plot('trace-plot')}
<div class="row events"><button id="jump-cost">${t('Ďalší nákup', 'Next purchase')}</button>
<button id="jump-drop">${t('Ďalší bonus', 'Next bonus')}</button>
<button id="jump-end">${t('Prvý v cieli', 'First finish')}</button></div>
<h3 id="ledger-heading"></h3><p id="event"></p>
<table class="ledger"><thead><tr><th>${t('Stratégia', 'Policy')}</th><th>${t('Príjem', 'Earned')}</th><th>${t('Nákup', 'Paid')}</th><th>${t('Zostatok', 'Balance')}</th><th>${t('Úroveň', 'Level')}</th></tr></thead><tbody id="wallets"></tbody></table>
<p class="fine" id="payback"></p>
<details id="ledger-details"><summary>${t('Všetky kolá dvojice', 'All rounds for this pair')}</summary><div class="scroll-table" id="ledger-table"></div></details>
</section>
<section id="prices" hidden role="tabpanel" aria-labelledby="tab-prices">
<div class="row price-header"><h2>${t('Cena a výnos', 'Cost and gain')}</h2><button class="push" id="prices-csv" disabled>${t('Ceny CSV', 'Price grid CSV')} ↓</button></div>
<p class="explain">${t('O koľko kôl menej hrá hráč s vylepšeniami? Každé pole používa tie isté náhodné hody. Záporné čísla znamenajú dlhšiu hru.', 'How many rounds of play does upgrading save? Every cell uses the same random draws. Negative values mean a longer game.')}</p>
<p id="progress" role="status"></p>
<div id="matrix-area" hidden>
<div class="axis-title">${t('Výnos za úroveň', 'Gain per level')} →</div>
<table id="matrix"></table>
<div class="scale"><span>− ${t('viac kôl', 'more rounds')}</span><i></i><span>+ ${t('menej kôl', 'fewer rounds')}</span></div>
<div id="candidate" aria-live="polite"></div>
<div class="row apply-row"><button id="use-price" class="primary">${t('Použiť vo výpočte', 'Use this setting')}</button>
<button id="revert" hidden>${t('Vrátiť cenu a výnos', 'Restore cost and gain')}</button></div>
<p class="fine">${t('Každú dvojicu sledujeme po cieľ alebo limit kôl. Pole s bodkou označuje aktuálne nastavenie. Výber zmení náhľad, potvrdenie prepočíta celý scenár.', 'Each player is observed until the goal or the round limit. The dot marks the current setting. Select a cell to preview it, then apply to rerun the scenario.')}</p>
</div>
</section>
<details class="rules"><summary>${t('Pravidlá a výpočet', 'Rules and calculations')}</summary>
<p>${t('V dvojici dostanú obaja hráči rovnaký bonus, kým hrajú. Prvý si mince necháva. Druhý po príjme kúpi najviac jednu dostupnú úroveň, ak ešte nedosiahol cieľ. Ďalšia stojí dvojnásobok a nový výnos sa pripočíta od nasledujúceho kola.', 'Both players share a bonus draw while still playing. One saves. The other buys at most one level after income if still below the goal. The next level costs twice as much. Extra income begins next round.')}</p>
<p>${t('Záruka 0 je vypnutá. Hodnota 5 zaručí bonus najneskôr v piatom kole od posledného bonusu. Rovnaký seed zachová postupnosť hodov.', 'A guarantee of 0 disables protection. Set it to 5 to obtain a bonus by the fifth round since the previous drop. Reuse the seed for the same sequence of draws.')}</p>
<p>${t('Priemerná úspora kôl je rozdiel času hrania v dvojici do limitu. V oboch stratégiách sa pri nedokončení započíta celý limit. Zhodné kolo v cieli a dvojice bez víťaza sú uvedené osobitne. SE je odhad štandardnej chyby priemeru z párových rozdielov.', 'Average rounds saved is the paired difference in observed playing time. Unfinished runs contribute the full round limit. Same-round finishes are separate from pairs where neither finished. SE estimates the standard error of the paired mean.')}</p>
<p>${t('Simulácia pracuje s virtuálnymi mincami bez údajov od skutočných hráčov.', 'The model uses virtual coins and no real player data.')}</p></details>
</div></div>`;

let result,
  summary,
  view = 'distribution',
  mode = 'density',
  allRounds = false,
  scrub = 0,
  pair = 1,
  trace = [],
  turn = 0;
let frame = 0,
  grid = [],
  calculation = 0,
  candidate = null,
  lastPrice = null;

function metrics(current, index, values, unit = '') {
  const e = $(current);
  const title = t('Kolo ', 'Round ') + index;
  e.querySelector('.round').textContent = title;
  const entries = values.map((v, k) => labels[k] + ' ' + v + unit);
  entries.forEach((v, k) => (e.querySelector('.val' + k).textContent = v));
  return [title, ...entries].join(', ');
}
const distribution = chart('#plot', (index) => {
  scrub = index;
  return metrics(
    '#distribution .readout',
    index,
    result.groups.map((g) =>
      pct(mode === 'density' ? g.hist[index] / model.runs : g.cumulative[index])
    )
  );
});
const timeline = chart('#trace-plot', (index) => {
  turn = index;
  inspectTurn();
  return metrics(
    '#trial .readout',
    index,
    trace[index - 1].players.map((p) => number(p.balance))
  );
});
for (const [id, plot] of [
  ['distribution', distribution],
  ['trial', timeline],
]) {
  $('#' + id)
    .querySelectorAll('[data-step]')
    .forEach((btn) => (btn.onclick = () => plot.move(+btn.dataset.step)));
}
function finding() {
  const [a, b] = result.groups,
    save = a.p50,
    invest = b.p50;
  if (save && invest) {
    if (save === invest)
      return t('Rovnaký medián v oboch stratégiách', 'Both strategies have the same median');
    return save > invest
      ? t(
          `Pri vylepšovaní klesá medián kôl zo ${save} na ${invest}`,
          `Upgrading cuts the median from ${save} to ${invest} rounds`
        )
      : t(
          `Pri šetrení klesá medián kôl zo ${invest} na ${save}`,
          `Saving cuts the median from ${invest} to ${save} rounds`
        );
  }
  if (!a.rate && !b.rate)
    return t('Do limitu nikto nedosiahol cieľ', 'Nobody finished by the limit');
  if (!save && !invest)
    return t(
      'V oboch prípadoch uspela menej ako polovica',
      'Fewer than half finished with either policy'
    );
  return save
    ? t('Polovica uspela len pri šetrení', 'Only saving reached 50% completion')
    : t('Polovica uspela len pri vylepšovaní', 'Only upgrading reached 50% completion');
}
function distributionTable() {
  const el = $('#round-table');
  el.replaceChildren();
  if (!$('#round-details').open) return;
  el.innerHTML = `<table><thead><tr><th>${t('Kolo', 'Round')}</th><th>${labels[0]}</th><th>${labels[1]}</th><th>Σ ${labels[0]}</th><th>Σ ${labels[1]}</th></tr></thead><tbody>${Array.from({ length: model.limit }, (_, i) => `<tr><th>${i + 1}</th>${result.groups.map((g) => `<td>${number(g.hist[i + 1])}</td>`).join('')}${result.groups.map((g) => `<td>${pct(g.cumulative[i + 1])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
$('#round-details').ontoggle = distributionTable;
function chartDistribution() {
  const series = result.groups.map((g) =>
    mode === 'density' ? g.hist.map((n, i) => (i ? n / model.runs : 0)) : g.cumulative
  );
  let start = 1,
    end = model.limit;
  if (!allRounds && mode === 'density') {
    const rounds = series[0].map((v, i) => (v || series[1][i] ? i : 0)).filter(Boolean);
    if (rounds.length) {
      const margin = Math.max(2, Math.ceil((rounds.at(-1) - rounds[0]) * 0.13));
      start = Math.max(1, rounds[0] - margin);
      end = Math.min(model.limit, rounds.at(-1) + margin);
    }
  }
  $('#fit').hidden = mode !== 'density';
  $('#fit').textContent = allRounds
    ? t('Priblížiť výsledky', 'Zoom to finishes')
    : t('Celý rozsah', 'All rounds');
  $('#unit').textContent =
    (mode === 'density'
      ? t('Podiel v kole', 'Share per round')
      : t('Spolu v cieli', 'Share finished')) +
    '   ·   ' +
    start +
    '–' +
    end;
  const initial = result.groups[1].p50 || result.groups[0].p50 || end;
  distribution.update(
    { kind: mode, start, end, series, median: result.groups.map((g) => g.p50) },
    scrub || initial
  );
}
function showDistribution() {
  $('#finding').textContent = finding();
  $('#metrics').innerHTML = result.groups
    .map(
      (g, i) =>
        `<tr><th scope="row">${badge(i)}</th>${[g.p10, g.p50, g.p90, pct(g.rate), number(g.spent, 1)].map((n, j) => `<td class="${j === 1 ? 'med' : ''}">${n ?? '–'}</td>`).join('')}</tr>`
    )
    .join('');
  $('#mobile-spend').textContent =
    t('Priemerne minuté na vylepšenia', 'Average coins spent upgrading') +
    '   ' +
    number(result.groups[1].spent, 1);
  const categories = ['save', 'same', 'neither', 'invest'];
  const captions = {
    save: labels[0],
    invest: labels[1],
    same: t('Rovnako', 'Same round'),
    neither: t('Ani jeden', 'Neither'),
  };
  $('#bar').innerHTML = categories
    .map((key) => `<i class="${key}" style="width:${(100 * summary[key]) / model.runs}%"></i>`)
    .join('');
  $('#counts').innerHTML = categories
    .map(
      (key) =>
        `<button data-case="${key}" ${summary[key] ? '' : 'disabled'}><span><i class="${key}"></i>${captions[key]}</span><b>${pct(summary[key] / model.runs)}</b> <small>(${number(summary[key])})</small></button>`
    )
    .join('');
  for (const b of $$('[data-case]'))
    b.onclick = () => {
      const index = result.pairs.findIndex((p) => outcome(p) === b.dataset.case);
      if (index >= 0) {
        pair = index + 1;
        turn = 0;
        selectView('trial', true);
      }
    };
  $('#time-difference').textContent =
    t('Priemerná úspora kôl pri vylepšovaní', 'Average rounds saved by upgrading') +
    '   ' +
    signed(summary.mean, 2) +
    '  ·  SE ' +
    number(summary.standardError, 2);
  chartDistribution();
  distributionTable();
}
for (const btn of $$('[data-mode]'))
  btn.onclick = () => {
    mode = btn.dataset.mode;
    for (const other of $$('[data-mode]'))
      other.setAttribute('aria-pressed', String(other === btn));
    chartDistribution();
  };
$('#fit').onclick = () => {
  allRounds = !allRounds;
  chartDistribution();
};

const sourceNames = {
  none: t('Bez bonusu', 'No bonus'),
  random: t('Náhodný bonus', 'Random bonus'),
  guaranteed: t('Zaručený bonus', 'Guaranteed bonus'),
};
function inspectTurn() {
  const row = trace[turn - 1];
  $('#ledger-heading').textContent =
    t('Kolo ', 'Round ') +
    turn +
    '   /   ' +
    sourceNames[row.source] +
    (row.source === 'none' ? '' : ' +' + number(model.bonus));
  const finished = row.players.map((p, i) => (p.finish === turn ? labels[i] : '')).filter(Boolean);
  const message = [];
  if (row.purchase)
    message.push(
      t('Nákup úrovne ', 'Level purchased ') +
        row.players[1].level +
        '   ·   −' +
        number(row.purchase)
    );
  if (finished.length) message.push(t('V cieli ', 'Finished ') + finished.join(' + '));
  if (!message.length) message.push(t('Počet kôl bez bonusu ', 'Rounds since a bonus ') + row.dry);
  $('#event').textContent = message.join('   /   ');
  $('#wallets').innerHTML = row.players
    .map(
      (p, k) =>
        `<tr><th scope="row">${badge(k)}</th><td>${signed(row.earned[k])}</td><td>${k && row.purchase ? '−' + number(row.purchase) : '–'}</td><td class="med">${number(p.balance)}</td><td>${p.level}</td></tr>`
    )
    .join('');
  const upgrade = trace.slice(0, turn).findLast((x) => x.purchase);
  const end = trace.at(-1).players[1].finish || model.limit;
  let note = '';
  if (upgrade) {
    const payback = model.gain
      ? upgrade.round + Math.ceil(upgrade.purchase / model.gain)
      : Infinity;
    note =
      t('Nákup v kole ', 'The purchase in round ') +
      upgrade.round +
      (payback <= end
        ? t(
            ' sa z dodatočného príjmu zaplatí v kole ',
            ' recovers its cost from extra income in round '
          ) +
          payback +
          '.'
        : t(' sa do konca hry nezaplatí.', ' does not recover its cost before play stops.'));
  } else if (!model.levels) note = t('Vylepšenia sú vypnuté.', 'Upgrades are disabled.');
  else
    note = t(
      'Výnos z nákupu začne platiť od ďalšieho kola.',
      'A purchase raises income from the following round.'
    );
  if (row.players.some((p) => p.finish && p.finish < turn))
    note +=
      ' ' +
      t('Po dosiahnutí cieľa sa zostatok nemení.', 'Balances freeze after reaching the goal.');
  $('#payback').textContent = note;
}
function ledgerViewTable() {
  const el = $('#ledger-table');
  el.replaceChildren();
  if (!$('#ledger-details').open) return;
  el.innerHTML = `<table><thead><tr><th>${t('Kolo', 'Round')}</th><th>${t('Bonus', 'Bonus')}</th><th>${t('Nákup', 'Purchase')}</th><th>${labels[0]}</th><th>${labels[1]}</th></tr></thead><tbody>${trace.map((row) => `<tr><th>${row.round}</th><td>${sourceNames[row.source]}</td><td>${row.purchase || '–'}</td><td>${row.players[0].balance}</td><td>${row.players[1].balance}</td></tr>`).join('')}</tbody></table>`;
}
$('#ledger-details').ontoggle = ledgerViewTable;
function showTrial() {
  pair = clamp(pair, 1, model.runs);
  $('#pair').max = model.runs;
  $('#pair').value = pair;
  $('#prev').disabled = pair === 1;
  $('#next').disabled = pair === model.runs;
  trace = ledger(model, pair);
  const payments = trace.filter((r) => r.purchase).map((r) => r.round),
    drops = trace.filter((r) => r.source !== 'none').map((r) => r.round);
  const finish = trace.at(-1).players.map((p) => p.finish);
  const end = Math.min(...finish.filter(Boolean));
  for (const [selector, events] of [
    ['#jump-cost', payments],
    ['#jump-drop', drops],
  ]) {
    $(selector).disabled = !events.length;
    $(selector).onclick = () => timeline.inspect(events.find((n) => n > turn) || events[0]);
  }
  $('#jump-end').disabled = !isFinite(end);
  $('#jump-end').onclick = () => timeline.inspect(end);
  timeline.update(
    {
      kind: 'ledger',
      series: [0, 1].map((k) => [0, ...trace.map((row) => row.players[k].balance)]),
      start: 1,
      end: trace.length,
      purchases: payments,
      target: model.goal,
      finishes: finish,
    },
    turn || payments[0] || 1
  );
  ledgerViewTable();
}
function pickPair(value) {
  pair = value;
  turn = 0;
  showTrial();
}
$('#next').onclick = () => pickPair(pair + 1);
$('#prev').onclick = () => pickPair(pair - 1);
$('#pair').onchange = (e) =>
  pickPair(Number.isFinite(e.target.valueAsNumber) ? Math.round(e.target.valueAsNumber) : pair);
$('#trace-csv').onclick = () =>
  download(`pair-${pair}-${model.seed}.csv`, ledgerTable(model, pair), 'text/csv;charset=utf-8');

function showCell(index) {
  candidate = grid[index];
  const c = candidate;
  const difference = c.mean - summary.mean;
  $('#candidate').innerHTML = `<div>
 <div class="picked">${t('Cena', 'Cost')} ${number(c.cost)}   /   ${t('Výnos', 'Gain')} +${c.gain}</div>
 <strong>${signed(c.mean, 2)} <small>${t('úspora kôl', 'rounds saved')}</small></strong>
 <p>${t('Zmena oproti scenáru', 'Change from current scenario')}   ${signed(difference, 2)}</p>
 </div>
 <div class="cell-data">
 <div>${t('Štandardná chyba úspory', 'SE of rounds saved')}<b>${number(c.standardError, 2)}</b></div>
 <div>${t('Medián pri vylepšovaní', 'Upgrade median')}<b>${c.investP50 ?? '–'}</b></div>
 <div>${t('Víťazstvá s vylepšeniami', 'Upgrade wins')}<b>${pct(c.invest / c.runs)}</b></div>
 <div>${t('Obaja bez cieľa', 'Neither finished')}<b>${pct(c.neither / c.runs)}</b></div>
 </div>`;
  $('#use-price').disabled = c.cost === model.cost && c.gain === model.gain;
  $('#revert').hidden = !lastPrice;
  for (const el of $$('[data-cell]')) {
    const current = +el.dataset.cell === index;
    el.setAttribute('aria-pressed', String(current));
    el.tabIndex = current ? 0 : -1;
  }
}
function matrix() {
  const { prices, gains } = priceAxes(model);
  const max = Math.max(1, ...grid.map((c) => Math.abs(c.mean)));
  const tag = (c) => c.cost === model.cost && c.gain === model.gain;
  const display = (v) => (v && Math.abs(v) < 0.05 ? '≈0' : signed(v));
  $('#matrix').innerHTML =
    `<thead><tr><th>${t('Cena', 'Cost')} ↓</th>${gains.map((g) => `<th scope="col">+${g}</th>`).join('')}</tr></thead>
 <tbody>${prices
   .map(
     (price, row) =>
       `<tr><th scope="row">${price}</th>${gains
         .map((gain, col) => {
           const index = row * 5 + col,
             c = grid[index],
             v = c.mean;
           const dark = Math.abs(v) / max;
           const rgb = v >= 0 ? [19, 107, 99] : [174, 61, 23];
           const color = rgb.map((channel) => Math.round(246 + (channel - 246) * dark));
           const shade = color.join(',');
           const luminance = color.reduce((sum, n, i) => {
             const level = n / 255;
             const intensity = level <= 0.04045 ? level / 12.92 : ((level + 0.055) / 1.055) ** 2.4;
             return sum + intensity * [0.2126, 0.7152, 0.0722][i];
           }, 0);
           const label =
             `${t('Cena', 'Cost')} ${price}, ${t('výnos', 'gain')} ${gain}, ${t('úspora kôl', 'rounds saved')} ${signed(v, 2)}` +
             (tag(c) ? ', ' + t('aktuálny scenár', 'current scenario') : '');
           return `<td><button data-cell="${index}" class="${tag(c) ? 'baseline' : ''}" aria-label="${label}" style="--cell:rgb(${shade});--text:${luminance < 0.18 ? '#fff' : '#050807'}">${display(v)}</button></td>`;
         })
         .join('')}</tr>`
   )
   .join('')}</tbody>`;
  for (const button of $$('[data-cell]')) {
    const index = +button.dataset.cell;
    button.onclick = () => showCell(index);
    button.onkeydown = (e) => {
      const jump = {
        ArrowRight: 1,
        ArrowLeft: -1,
        ArrowUp: -5,
        ArrowDown: 5,
        Home: -index,
        End: 24 - index,
      }[e.key];
      if (jump === undefined) return;
      e.preventDefault();
      if ((e.key === 'ArrowRight' && index % 5 === 4) || (e.key === 'ArrowLeft' && index % 5 === 0))
        return;
      const target = clamp(index + jump, 0, 24);
      showCell(target);
      $('[data-cell="' + target + '"]').focus();
    };
  }
  $('#progress').textContent = '';
  $('#prices-csv').disabled = false;
  $('#matrix-area').hidden = false;
  showCell(candidate && grid.includes(candidate) ? grid.indexOf(candidate) : grid.findIndex(tag));
}
function showPrices() {
  if (grid.length === 25) {
    matrix();
    return;
  }
  const study = priceStudy(model);
  const id = ++calculation;
  const cells = [];
  $('#matrix-area').hidden = true;
  $('#prices-csv').disabled = true;
  $('#progress').textContent = t('Počítam 25 kombinácií…', 'Simulating 25 combinations…');
  // Share the main thread with controls, discarding superseded partial grids.
  function batch() {
    if (id !== calculation || view !== 'prices') return;
    const before = performance.now();
    do {
      const next = study.next();
      if (next.done) {
        grid = cells;
        matrix();
        return;
      }
      cells.push(next.value);
    } while (performance.now() - before < 11);
    $('#progress').textContent =
      t('Hotové kombinácie ', 'Combinations ready ') + cells.length + ' / 25';
    requestAnimationFrame(batch);
  }
  requestAnimationFrame(batch);
}
$('#use-price').onclick = () => {
  if (!candidate) return;
  lastPrice = { cost: model.cost, gain: model.gain };
  loadModel({ ...model, cost: candidate.cost, gain: candidate.gain }, true);
  toast(t('Cena a výnos sú nastavené', 'Cost and gain applied'));
};
$('#revert').onclick = () => {
  if (!lastPrice) return;
  loadModel({ ...model, ...lastPrice });
};
$('#prices-csv').onclick = () => {
  if (grid.length === 25)
    download('prices-' + model.seed + '.csv', priceTable(grid), 'text/csv;charset=utf-8');
};
function showView() {
  $('#summ').textContent = [
    number(model.runs) + t(' dvojíc', ' pairs'),
    number(model.goal) + t(' mincí', ' coins'),
    t('Limit ', 'Limit ') + model.limit,
    'Seed ' + model.seed,
  ].join('   /   ');
  if (view === 'distribution') showDistribution();
  else if (view === 'trial') showTrial();
  else showPrices();
}
function selectView(next, focus = false) {
  view = next;
  for (const [id] of modes) {
    const active = id === view;
    const tab = $('#tab-' + id);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    $('#' + id).hidden = !active;
  }
  if (focus) $('#tab-' + view).focus();
  showView();
}
for (const [i, [name]] of modes.entries()) {
  const b = $('#tab-' + name);
  b.onclick = () => selectView(name);
  b.onkeydown = (e) => {
    const index = {
      ArrowLeft: (i + modes.length - 1) % modes.length,
      ArrowRight: (i + 1) % modes.length,
      Home: 0,
      End: modes.length - 1,
    }[e.key];
    if (index !== undefined) {
      e.preventDefault();
      selectView(modes[index][0], true);
    }
  };
}
function refresh() {
  frame = 0;
  calculation++;
  grid = [];
  candidate = null;
  result = simulate(model);
  summary = compare(result);
  store('economy.v1', model);
  $('#preset').value = String(
    presets.findIndex((p) => Object.keys(bounds).every((k) => p[k] === model[k]))
  ).replace('-1', '');
  showView();
}
function loadModel(candidate, retain = false) {
  const next = check(candidate);
  cancelAnimationFrame(frame);
  if (!retain) lastPrice = null;
  model = next;
  for (const k of Object.keys(model)) {
    $('#n-' + k).value = model[k];
    if ($('#' + k)) $('#' + k).value = model[k];
  }
  scrub = 0;
  turn = 0;
  if (!retain) pair = 1;
  refresh();
}
function update(k, n) {
  if (n === model[k]) return;
  lastPrice = null;
  model[k] = n;
  scrub = 0;
  turn = 0;
  calculation++;
  if (view === 'prices') {
    grid = [];
    candidate = null;
    $('#matrix-area').hidden = true;
    $('#prices-csv').disabled = true;
  }
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(refresh);
}
for (const k of Object.keys(bounds)) {
  const num = $('#n-' + k),
    range = $('#' + k);
  num.onchange = () => {
    const value = Number.isFinite(num.valueAsNumber)
      ? clamp(Math.round(num.valueAsNumber), ...bounds[k])
      : model[k];
    num.value = value;
    if (range) range.value = value;
    update(k, value);
  };
  if (range)
    range.oninput = () => {
      num.value = range.value;
      update(k, range.valueAsNumber);
    };
}
$('#preset').onchange = (e) => loadModel(presets[+e.target.value]);
$('#reset').onclick = () => loadModel(defaults);
$('#csv').onclick = () =>
  download('economy-' + model.seed + '.csv', table(simulate(model)), 'text/csv;charset=utf-8');
$('#settings').onclick = () =>
  download('economy-' + model.seed + '.json', JSON.stringify(model, null, 2), 'application/json');
$('#load').onclick = () => $('#file').click();
$('#file').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 4096) throw Error('size');
    loadModel(JSON.parse(await file.text()));
    toast(t('Scenár je pripravený', 'Scenario loaded'));
  } catch {
    toast(t('Neplatný súbor nastavení', 'Invalid settings file'));
  }
};
function toggleControls(open) {
  $('#toggle').setAttribute('aria-expanded', String(open));
  $('#controls').classList.toggle('expanded', open);
  $('#toggle').textContent = open ? t('Zavrieť', 'Close') : t('Nastavenia', 'Settings');
}
$('#toggle').onclick = () => toggleControls(!$('#controls').classList.contains('expanded'));
$('#return').onclick = () => {
  toggleControls(false);
  $('.scenario-head').scrollIntoView({ block: 'start' });
  $('#tab-' + view).focus({ preventScroll: true });
};
refresh();
ready();
