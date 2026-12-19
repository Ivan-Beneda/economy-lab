import { $, clamp, t, number } from './ui.js';

const pct = (v) => number(v * 100, 1) + '%';

// Both distribution and ledger plots have exactly one discrete value per round.
// The table and screen reader value are derived from those same arrays.
export function chart(selector, report) {
  const root = $(selector),
    svg = root.querySelector('svg');
  let config,
    geometry,
    current = 1;
  function draw() {
    if (!config || !root.clientWidth || !root.clientHeight) return;
    const { kind, start, end, series, median, purchases = [], target = 0 } = config;
    const W = root.clientWidth,
      H = root.clientHeight;
    const left = kind === 'ledger' ? 53 : 43,
      right = W - 16,
      top = median ? 53 : 23,
      bottom = H - 29;
    const bars = kind === 'density';
    const base = start - 1;
    const step = (right - left) / (end - base);
    const x = (i) => left + (i - base) * step;
    const at = (i) => x(i) - (bars ? step / 2 : 0);
    geometry = { start, end, left, step, at, bars, base };
    const peak = Math.max(0, ...series[0], ...series[1]);
    const max =
      kind === 'curve'
        ? 1
        : kind === 'density'
          ? peak
            ? Math.min(1, Math.ceil(peak * 25) * 0.04)
            : 1
          : Math.ceil(Math.max(peak, target) / 100) * 100;
    const y = (v) => bottom - (v * (bottom - top)) / max;
    const fmt = (v) => (kind === 'ledger' ? number(v) : pct(v));
    const labels = [],
      marks = [];
    for (let j = 0; j <= 4; j++) {
      const value = (j * max) / 4,
        h = y(value);
      marks.push(`<path class="rule" d="M${left} ${h}H${right}"/>`);
      labels.push(`<text x="${left - 8}" y="${h + 4}" text-anchor="end">${fmt(value)}</text>`);
    }
    const increment = [1, 2, 5, 10, 20, 25, 40, 50, 80, 100].find((n) => step * n > 40) || 100;
    for (let j = Math.ceil(start / increment) * increment; j <= end; j += increment) {
      labels.push(`<text x="${at(j)}" y="${bottom + 20}" text-anchor="middle">${j}</text>`);
    }
    if (!bars && base === 0)
      labels.push(`<text x="${left}" y="${bottom + 20}" text-anchor="middle">0</text>`);
    series.forEach((values, k) => {
      if (bars) {
        for (let i = start; i <= end; i++) {
          const v = values[i];
          if (!v) continue;
          const width = Math.max(0.31, step * 0.428);
          const bx = x(i - 1) + step * (k ? 0.51 : 0.062);
          marks.push(
            `<rect class="bg${k}" x="${bx}" y="${y(v)}" width="${width}" height="${bottom - y(v)}"/>`
          );
        }
      } else {
        let path = `M${left} ${y(values[base])}`;
        for (let i = start; i <= end; i++) {
          if (kind === 'ledger' && i > (config.finishes[k] || end)) break;
          path += `H${x(i)}V${y(values[i])}`;
        }
        if (kind === 'curve')
          marks.push(`<path class="bg${k}" opacity=".085" d="${path}V${bottom}Z"/>`);
        marks.push(`<path class="curve p${k}" d="${path}"/>`);
      }
    });
    if (median) {
      const same = median.every(Boolean) && Math.abs(at(median[0]) - at(median[1])) < 78;
      median.forEach((value, k) => {
        if (!value || value < start || value > end) return;
        const pos = at(value),
          cx = clamp(pos, left + 32, right - 32),
          cy = same ? 14 + k * 22 : 24;
        marks.push(`<path d="M${pos} ${cy + 12}V${bottom}" class="guide p${k}"/>`);
        labels.push(
          `<g class="p${k}"><rect fill="currentColor" x="${cx - 34}" y="${cy - 11}" width="68" height="21" rx="3"/><text class="med-label" text-anchor="middle" x="${cx}" y="${cy + 4}">P50 ${value}</text></g>`
        );
      });
    }
    if (kind === 'ledger') {
      const ty = y(target);
      marks.push(`<path class="reference" d="M${left} ${ty}H${right}"/>`);
      labels.push(
        `<text class="goal-label" x="${left + 5}" y="${ty - 5}">${t('Cieľ', 'Target')} ${number(target)}</text>`
      );
      for (const i of purchases) {
        const bx = x(i),
          by = y(series[1][i]);
        marks.push(`<path class="purchase" d="M${bx} ${by - 6}l6 6-6 6-6-6Z"/>`);
      }
    }
    if (!peak)
      labels.push(
        `<text x="${(left + right) / 2}" y="${(top + bottom) / 2 - 12}" text-anchor="middle">${t('Cieľ nikto nedosiahol', 'Nobody reached the goal')}</text>`
      );
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML =
      marks.join('') + `<path class="cursor" d="M0 ${top - 4}V${bottom}"/>` + labels.join('');
    root.setAttribute('aria-valuemin', String(start));
    root.setAttribute('aria-valuemax', String(end));
    inspect(current);
  }
  function inspect(index) {
    if (!geometry) return;
    current = clamp(index, geometry.start, geometry.end);
    root.querySelector('.cursor').setAttribute('transform', `translate(${geometry.at(current)} 0)`);
    root.setAttribute('aria-valuenow', String(current));
    root.setAttribute('aria-valuetext', report(current));
  }
  function point(e) {
    if (!geometry) return;
    const { left, step, base, bars } = geometry;
    const offset = (e.clientX - root.getBoundingClientRect().left - left) / step;
    inspect(base + (bars ? Math.floor(offset) + 1 : Math.round(offset)));
  }
  root.onpointermove = (e) => {
    if (e.pointerType === 'mouse' || root.hasPointerCapture(e.pointerId)) point(e);
  };
  root.onpointerdown = (e) => {
    root.setPointerCapture(e.pointerId);
    point(e);
  };
  root.onkeydown = (e) => {
    if (!geometry) return;
    const next = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      ArrowDown: current - 1,
      ArrowUp: current + 1,
      PageUp: current + 10,
      PageDown: current - 10,
      Home: geometry.start,
      End: geometry.end,
    }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      inspect(next);
    }
  };
  new ResizeObserver(draw).observe(root);
  return {
    update(input, index) {
      config = input;
      current = index;
      draw();
    },
    inspect,
    move(step) {
      inspect(current + step);
    },
  };
}
