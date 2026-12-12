import { $, $$, t, clamp, read, store, toast, ready, download, number } from './ui.js';
import { check, simulate, presets, defaults, bounds, table } from './economy.ts';
import './style.css';

let model = { ...defaults };
try {
  model = check(read('economy.v1', defaults));
} catch {}
let result,
  mode = 'density',
  scrub = 0,
  frame = 0;
const pct = (v) => number(v * 100, 1) + '%';
const labels = [t('Šetriť', 'Save'), t('Vylepšovať', 'Upgrade')];
const sliders = [
  ['goal', t('Cieľ v minciach', 'Target coins')],
  ['pay', t('Mince za kolo', 'Coins per round')],
  ['chance', t('Šanca na bonus', 'Bonus chance'), '%'],
  ['bonus', t('Výška bonusu', 'Bonus coins')],
  ['pity', t('Istý bonus po', 'Guarantee after')],
  ['cost', t('Cena 1. úrovne', 'Initial cost')],
  ['gain', t('Výnos za úroveň', 'Gain per level')],
  ['levels', t('Počet úrovní', 'Level cap')],
  ['limit', t('Limit kôl', 'Round limit')],
];
const smallFields = [
  ['seed', t('Seed', 'Seed')],
  ['runs', t('Počet dvojíc', 'Pairs')],
];
const numInput = (k, name) =>
  `<input type="number" id="n-${k}" min="${bounds[k][0]}" max="${bounds[k][1]}" step="1" value="${model[k]}" aria-label="${name}">`;
const badge = (i) => `<span class="policy p${i}"><i></i>${labels[i]}</span>`;
const labelsModel = [
  t('Baňa', 'Quarry'),
  t('Vzácne nálezy', 'Rare finds'),
  t('Tesná voľba', 'Close call'),
];
$('#app').innerHTML = `
<header class="row"><svg viewBox="0 0 42 38" width="38" aria-hidden="true"><g fill="currentColor"><path d="M1 22h10v15H1zM15 13h10v24H15zM29 2h10v35H29z"/></g><path fill="#f35a36" d="M1 13 11 3h7L1 20z"/></svg><h1>Economy Lab</h1>
<div class="push row"><button id="load">${t('Otvoriť', 'Load')}</button><input id="file" type="file" accept=".json,application/json" hidden><button id="settings">${t('Uložiť JSON', 'Save JSON')}</button><button id="csv" class="primary"><span aria-hidden="true">↓</span> ${t('Výsledky CSV', 'Export CSV')}</button></div></header>
<div class="layout"><aside>
<h2>${t('Scenár', 'Scenario')}</h2>
<select id="preset" aria-label="${t('Príklad', 'Preset')}">${labelsModel.map((l, i) => `<option value="${i}">${l}</option>`).join('')}<option value="" disabled>${t('Vlastné', 'Custom')}</option></select>
${sliders
  .map(
    (
      [k, name, unit],
      i
    ) => `${i === 5 ? '<h3>' + t('Vylepšenia', 'Upgrades') + '</h3>' : i === 8 ? '<h3>' + t('Simulácia', 'Simulation') + '</h3>' : ''}
<div class="field"><label for="${k}">${name}${unit ? ' · ' + unit : ''}</label>${numInput(k, name)}
<input id="${k}" type="range" min="${bounds[k][0]}" max="${bounds[k][1]}" value="${model[k]}"></div>`
  )
  .join('')}
<div class="compact">${smallFields.map(([k, name]) => `<label>${name}${numInput(k, name)}</label>`).join('')}</div>
</aside>
<section>
<div class="chartHead"><div><div class="over" id="summ"></div><h2>${t('Kedy hráči dosiahnu cieľ?', 'When do players finish?')}</h2></div>
<div class="switch"><button data-mode="density" aria-pressed="true">${t('Po kolách', 'Per round')}</button><button data-mode="curve" aria-pressed="false">${t('Spolu', 'Cumulative')}</button></div></div>
<div class="key">${badge(0)}${badge(1)}<span id="unit" class="push"></span></div>
<div id="plot" role="slider" tabindex="0" aria-label="${t('Porovnať kolo', 'Compare a round')}" aria-valuemin="1"><svg id="chart" aria-hidden="true"></svg></div>
<div class="readout"><b id="round"></b><span id="val0"></span><span id="val1"></span></div>
<div class="divider"></div>
<table><thead><tr><th>${t('Postup', 'Strategy')}</th><th>P10</th><th>P50</th><th>P90</th><th>${t('V cieli', 'Finished')}</th><th>${t('Minuté Ø', 'Avg. spend')}</th></tr></thead><tbody id="metrics"></tbody></table>
<p class="fine">${t('P50 označuje kolo, v ktorom dosiahla cieľ aspoň polovica hráčov. Ak sa daný podiel do limitu nedosiahne, zobrazí sa pomlčka.', 'P50 is the first round when half of all players have finished. A dash means the threshold was never reached.')}</p>
<div class="comparison"><h3>${t('Kto bol rýchlejší?', 'Which strategy was faster?')}</h3><div id="bar"></div><div class="key" id="counts"></div></div>
<details><summary>${t('Pravidlá a výpočet', 'Rules and calculations')}</summary><p>${t('Obaja hráči v každej dvojici dostanú rovnaké náhodné bonusy, kým hrajú. Prvý si všetko necháva. Druhý po príjme kúpi najviac jednu dostupnú úroveň, ak ešte nedosiahol cieľ. Každá ďalšia stojí dvojnásobok a zvyšuje príjem od nasledujúceho kola.', 'Both players in a pair get the same bonus sequence while playing. One collects every coin. The other purchases one level when affordable after earning income, unless already finished. Each new level costs twice as much and adds income from the next round.')}</p>
<p>${t('Istý bonus 0 vypína záruku. Hodnota 5 zaručí bonus najneskôr v piatom kole od posledného bonusu. Rovnaký seed zopakuje rovnakú sériu hodov. Remízy zahŕňajú aj dvojice, v ktorých nikto nedosiahol cieľ.', 'A guarantee of 0 disables protection. Set it to 5 to trigger a bonus by the fifth round since the previous drop. Reusing the seed repeats the draws. A tie includes pairs where neither player finishes.')}</p>
<p>${t('Ide o model virtuálnych mincí. Výsledky vychádzajú zo zadaných pravidiel bez údajov od skutočných hráčov.', 'These are simulated game coins. Outcomes use the configured rules without collecting any player data.')}</p></details>
</section></div>`;

function refresh() {
  result = simulate(model);
  store('economy.v1', model);
  $('#preset').value = String(
    presets.findIndex((p) => Object.keys(bounds).every((k) => p[k] === model[k]))
  ).replace('-1', '');
  $('#summ').textContent =
    number(model.runs) +
    t(' dvojíc', ' pairs') +
    '   /   ' +
    number(model.goal) +
    t(' mincí', ' coins');
  $('#metrics').innerHTML = result.groups
    .map(
      (g, i) =>
        `<tr><th scope="row">${badge(i)}</th>${[g.p10, g.p50, g.p90, pct(g.rate), number(g.spent, 1)].map((n, j) => `<td class="${j === 1 ? 'med' : ''}">${n ?? '–'}</td>`).join('')}</tr>`
    )
    .join('');
  const outcomes = [0, 2, 1];
  $('#bar').innerHTML = outcomes
    .map((i) => `<div class="bg${i}" style="width:${(result.wins[i] / model.runs) * 100}%"></div>`)
    .join('');
  $('#counts').innerHTML = outcomes
    .map(
      (i) =>
        `<span class="p${i}">${labels[i] ?? t('Remíza', 'Tie')} <b>${pct(result.wins[i] / model.runs)}</b></span>`
    )
    .join('');
  scrub = clamp(scrub || result.groups[1].p50 || model.limit, 1, model.limit);
  draw();
}
let geom;
function draw() {
  const div = $('#plot'),
    svg = $('#chart');
  const W = Math.round(div.clientWidth),
    H = div.clientHeight,
    L = 44,
    R = W - 11,
    T = 12,
    B = H - 24;
  const count = model.limit,
    dx = (R - L) / count;
  geom = { L, dx };
  const fraction = (i) => result.groups[i].hist.slice(1).map((n) => n / model.runs);
  const peak = Math.max(...fraction(0), ...fraction(1));
  const max =
    mode === 'curve' || peak === 0
      ? 1
      : Math.min(1, Math.max(0.01, (Math.ceil((peak * 100) / 4) * 4) / 100));
  const y = (v) => B - (v / max) * (B - T);
  const x = (i) => L + dx * i;
  const label = (x, y, n, a = 'middle') => `<text x="${x}" y="${y}" text-anchor="${a}">${n}</text>`;
  const parts = [];
  for (let j = 0; j <= 4; j++) {
    const h = y((max * j) / 4);
    parts.push(
      `<path class="rule" d="M${L} ${h}H${R}"/>`,
      label(L - 8, h + 4, pct((max * j) / 4), 'end')
    );
  }
  let every = [1, 2, 5, 10, 20, 25, 40, 50, 80, 100].find((n) => n * dx > 33) || 100;
  for (let j = 0; j <= count; j += every) parts.push(label(x(j), B + 19, j));
  for (const [k, g] of result.groups.entries()) {
    if (mode === 'density') {
      for (let i = 1; i <= count; i++)
        if (g.hist[i]) {
          const h = y(g.hist[i] / model.runs);
          parts.push(
            `<rect class="bg${k}" opacity=".79" x="${x(i - 1) + 0.04 * dx}" y="${h}" width="${dx * 0.92}" height="${B - h}"/>`
          );
        }
    } else {
      let path = 'M' + L + ' ' + B;
      for (let i = 1; i <= count; i++) path += 'H' + x(i) + 'V' + y(g.cumulative[i]);
      parts.push(
        `<path class="bg${k}" opacity=".09" d="${path}V${B}Z"/><path class="curve p${k}" d="${path}"/>`
      );
    }
  }
  if (!peak)
    parts.push(label((L + R) / 2, (T + B) / 2, t('Nikto nedosiahol cieľ', 'No players finished')));
  parts.push(`<path id="cursor" d="M0 ${T - 4}V${B}"/>`);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = parts.join('');
  $('#unit').textContent =
    mode === 'density'
      ? t('Podiel v kole', 'Share per round')
      : t('Podiel v cieli', 'Share finished');
  div.setAttribute('aria-valuemax', String(count));
  inspect(scrub);
}
function inspect(v) {
  scrub = clamp(v, 1, model.limit);
  $('#cursor').setAttribute(
    'transform',
    'translate(' + (geom.L + (scrub - (mode === 'density' ? 0.5 : 0)) * geom.dx) + ' 0)'
  );
  $('#round').textContent = t('Kolo ', 'Round ') + scrub;
  result.groups.forEach((g, k) => {
    const n = mode === 'density' ? g.hist[scrub] / model.runs : g.cumulative[scrub];
    $('#val' + k).textContent = labels[k] + ' ' + pct(n);
  });
  $('#plot').setAttribute('aria-valuenow', String(scrub));
  $('#plot').setAttribute('aria-valuetext', $('.readout').innerText);
}
function fromFile(next) {
  model = check(next);
  for (const k of Object.keys(model)) {
    $('#n-' + k).value = model[k];
    if ($('#' + k)) $('#' + k).value = model[k];
  }
  scrub = 0;
  refresh();
}
function update(k, n) {
  if (n === model[k]) return;
  model[k] = n;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(refresh);
}
for (const k of Object.keys(bounds)) {
  const num = $('#n-' + k),
    range = $('#' + k);
  num.addEventListener('change', () => {
    const v = num.value === '' ? model[k] : clamp(Math.round(num.valueAsNumber), ...bounds[k]);
    num.value = v;
    if (range) range.value = v;
    update(k, v);
  });
  range?.addEventListener('input', () => {
    num.value = range.value;
    update(k, range.valueAsNumber);
  });
}
$('#preset').onchange = (e) => fromFile(presets[+e.target.value]);
$$('[data-mode]').forEach(
  (btn) =>
    (btn.onclick = () => {
      mode = btn.dataset.mode;
      $$('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      draw();
    })
);
const point = (e) =>
  inspect(Math.ceil((e.clientX - $('#plot').getBoundingClientRect().left - geom.L) / geom.dx));
$('#plot').onpointermove = point;
$('#plot').onpointerdown = point;
$('#plot').onkeydown = (e) => {
  let next = {
    ArrowLeft: scrub - 1,
    ArrowRight: scrub + 1,
    ArrowUp: scrub + 1,
    ArrowDown: scrub - 1,
    Home: 1,
    End: model.limit,
  }[e.key];
  if (next) {
    e.preventDefault();
    inspect(next);
  } else if (next === 0) e.preventDefault();
};
$('#csv').onclick = () =>
  download('economy-' + model.seed + '.csv', table(simulate(model)), 'text/csv;charset=utf-8');
$('#settings').onclick = () =>
  download('economy-' + model.seed + '.json', JSON.stringify(model, null, 2), 'application/json');
$('#load').onclick = () => $('#file').click();
$('#file').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  e.target.value = '';
  try {
    if (f.size > 4096) throw Error('size');
    fromFile(JSON.parse(await f.text()));
    toast(t('Scenár je pripravený', 'Scenario loaded'));
  } catch {
    toast(t('Neplatný súbor nastavení', 'Invalid settings file'));
  }
};
refresh();
new ResizeObserver(draw).observe($('#plot'));
ready();
