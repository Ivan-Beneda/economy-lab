import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { listen } from '../scripts/serve.mjs';
let browser, server, url;
before(async () => {
  server = await listen(0);
  url = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch({
    channel: process.env.CHANNEL || undefined,
    args: ['--enable-unsafe-swiftshader'],
  });
});
after(async () => {
  await browser?.close();
  server?.close();
});
async function open(t, width = 1280, height = 800, lang = 'en', mobile = width < 960, prepare) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    locale: lang === 'sk' ? 'sk-SK' : 'en-US',
  });
  const faults = [];
  page.on('pageerror', (err) => faults.push(err.message));
  page.on('request', (req) => {
    if (
      !req.url().startsWith(url) &&
      !req.url().startsWith('data:') &&
      !req.url().startsWith('blob:')
    )
      faults.push(req.url());
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(faults, []);
  });
  page.setDefaultTimeout(7500);
  if (prepare) await prepare(page);
  await page.goto(url + '?lang=' + lang);
  await page.waitForSelector('body[data-ready=true]');
  await page.evaluate(() => document.fonts.ready);
  await fits(page);
  return page;
}
async function fits(page) {
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll('button,select,input,h1')]
      .filter((e) => e.offsetWidth && e.getBoundingClientRect().right > innerWidth + 1)
      .map((e) => e.id || e.textContent)
  );
  assert.deepEqual(overflow, []);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    page.viewportSize().width
  );
}
async function save(page, selector, extension) {
  const [event] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  assert.ok(event.suggestedFilename().endsWith(extension));
  const buffer = await readFile(await event.path());
  assert.ok(buffer.length > 0);
  return buffer;
}
async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((el, n) => {
    el.value = n;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

import { spawnSync } from 'node:child_process';
import {
  defaults,
  presets,
  simulate,
  table,
  ledgerTable,
  priceStudy,
  priceTable,
} from '../src/economy.ts';

// Keep cross-checks independent of files and newline conversion by shells.
function batch(c, action = 'export', pair = 1) {
  const script = `
import sys, io, json
from tools.simulate import export, trace, prices
c = json.load(sys.stdin)
target = io.StringIO(newline="")
if sys.argv[1] == "trace":
    trace(c, int(sys.argv[2]), target)
elif sys.argv[1] == "prices":
    prices(c, target)
else:
    export(c, target)
sys.stdout.buffer.write(target.getvalue().encode("utf-8"))
`;
  const r = spawnSync(process.env.PYTHON || 'python', ['-B', '-c', script, action, String(pair)], {
    input: JSON.stringify(c),
    timeout: 90000,
    maxBuffer: 2 ** 21,
  });
  assert.equal(r.status, 0, r.error?.message || r.stderr?.toString());
  return r.stdout;
}
test('real CSV downloads match Python for all three outputs', async (t) => {
  const p = await open(t);
  assert.deepEqual(await p.locator('#metrics .med').allTextContents(), ['71', '49']);
  const config = JSON.parse((await save(p, '#settings', '.json')).toString());
  assert.deepEqual(config, defaults);
  const csv = await save(p, '#csv', '.csv');
  assert.deepEqual(csv, batch(config));
  assert.equal(csv.toString(), table(simulate(config)));
  await p.click('#tab-trial');
  assert.equal(await p.locator('#trace-plot').getAttribute('aria-valuenow'), '5');
  await p.click('#jump-cost');
  assert.equal(await p.locator('#trace-plot').getAttribute('aria-valuenow'), '12');
  assert.match(await p.textContent('#payback'), /33/);
  const trace = await save(p, '#trace-csv', '.csv');
  assert.deepEqual(trace, batch(config, 'trace'));
  assert.equal(trace.toString(), ledgerTable(config, 1));
  await p.selectOption('#preset', '2');
  await p.click('#tab-prices');
  await p.waitForSelector('#matrix-area:visible');
  const cells = await save(p, '#prices-csv', '.csv');
  assert.deepEqual(cells, batch(presets[2], 'prices'));
  assert.equal(cells.toString(), priceTable([...priceStudy(presets[2])]));
});
test('distribution zoom, keyboard cursor, cumulative values and accessible table', async (t) => {
  const p = await open(t, 1100, 720);
  await p.click('#fit');
  await p.focus('#plot');
  await p.keyboard.press('Home');
  assert.equal(await p.locator('#plot').getAttribute('aria-valuenow'), '1');
  await p.keyboard.press('PageUp');
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.locator('#plot').getAttribute('aria-valuenow'), '12');
  await p.click('[data-mode=curve]');
  await p.focus('#plot');
  await p.keyboard.press('End');
  assert.match(await p.locator('#plot').getAttribute('aria-valuetext'), /100%/);
  await p.click('#round-details summary');
  await p.waitForSelector('#round-table tbody tr');
  assert.equal(await p.locator('#round-table tbody tr').count(), defaults.limit);
  await p.focus('#tab-distribution');
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.locator('#tab-trial').getAttribute('aria-selected'), 'true');
  await p.keyboard.press('End');
  await p.waitForSelector('#matrix-area:visible');
  assert.equal(await p.locator('[data-cell]').count(), 25);
});
test('choose a losing pair, replay a purchase and step through a frozen wallet', async (t) => {
  const p = await open(t);
  await p.selectOption('#preset', '2');
  assert.match(await p.textContent('[data-case=save]'), /399/);
  assert.match(await p.textContent('[data-case=invest]'), /629/);
  assert.match(await p.textContent('[data-case=same]'), /172/);
  await p.click('[data-case=save]');
  assert.equal(await p.locator('#trial').isVisible(), true);
  const id = +(await p.inputValue('#pair'));
  const [a, b] = simulate(presets[2]).pairs[id - 1];
  assert.ok(a.finish && (!b.finish || a.finish < b.finish));
  await p.click('#jump-end');
  assert.equal(+(await p.locator('#trace-plot').getAttribute('aria-valuenow')), a.finish);
  await p.click('#trial [data-step="1"]');
  assert.match(await p.textContent('#payback'), /freeze/);
  await p.click('#ledger-details summary');
  await p.waitForSelector('#ledger-table tbody tr');
  assert.deepEqual(await save(p, '#trace-csv', '.csv'), batch(presets[2], 'trace', id));
});
test('the price grid updates only on apply, supports keyboard navigation and reverts', async (t) => {
  const p = await open(t);
  await p.click('#tab-prices');
  await p.waitForSelector('#matrix-area:visible');
  await p.focus('button.baseline');
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.inputValue('#n-gain'), '8');
  assert.equal(await p.locator('[data-cell="13"]').getAttribute('aria-pressed'), 'true');
  await p.click('#use-price');
  await p.waitForSelector('#matrix-area:visible');
  assert.equal(await p.inputValue('#n-gain'), '10');
  await p.click('#revert');
  await p.waitForSelector('#matrix-area:visible');
  assert.equal(await p.inputValue('#n-gain'), '8');
  await p.click('#tab-distribution');
  assert.deepEqual(await p.locator('#metrics .med').allTextContents(), ['71', '49']);
});
test('touch trial, matrix and controls at 320px with no finish', async (t) => {
  const p = await open(t, 320, 640, 'sk');
  await p.tap('#toggle');
  await setRange(p, '#limit', 20);
  await setRange(p, '#pay', 1);
  await setRange(p, '#chance', 0);
  await setRange(p, '#goal', 5000);
  await p.tap('#return');
  await p.waitForFunction(() => document.querySelector('#finding').textContent.includes('nikto'));
  assert.equal(await p.locator('[data-case=same]').isDisabled(), true);
  await p.tap('[data-case=neither]');
  await p.tap('#next');
  await p.tap('#trial [data-step="1"]');
  const config = { ...defaults, limit: 20, pay: 1, chance: 0, goal: 5000 };
  assert.deepEqual(await save(p, '#trace-csv', '.csv'), batch(config, 'trace', 2));
  await fits(p);
  await p.tap('#tab-prices');
  await p.waitForSelector('#matrix-area:visible');
  await p.tap('[data-cell="0"]');
  await fits(p);
  assert.deepEqual(await save(p, '#prices-csv', '.csv'), batch(config, 'prices'));
});
test('rapid settings changes cancel stale grids and leave a valid downloadable case', async (t) => {
  const p = await open(t, 390, 825, 'sk');
  await p.tap('#tab-prices');
  await p.tap('#toggle');
  for (let n = 100; n < 110; n++) await setRange(p, '#cost', n);
  await p.tap('#return');
  await p.waitForSelector('#matrix-area:visible');
  assert.match(await p.textContent('.picked'), /109/);
  const latest = { ...defaults, cost: 109 };
  assert.equal(
    (await save(p, '#prices-csv', '.csv')).toString(),
    priceTable([...priceStudy(latest)])
  );
  await p.reload();
  assert.equal(await p.inputValue('#n-cost'), '109');
  await fits(p);
});
test('changing seeds, importing a custom case and rejecting invalid JSON safely', async (t) => {
  const p = await open(t, 825, 390, 'en', true);
  const custom = { ...defaults, seed: 999999, runs: 13, pity: 4, chance: 0, gain: 0, cost: 500 };
  const upload = (obj) =>
    p.setInputFiles('#file', {
      name: 'model.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(obj)),
    });
  await upload(custom);
  await p.waitForFunction(() => document.querySelector('#n-runs').value === '13');
  const valid = await save(p, '#csv', '.csv');
  assert.deepEqual(valid, batch(custom));
  await upload({ ...custom, pity: -1 });
  await p.waitForFunction(() =>
    document.querySelector('.notice-toast').textContent.includes('Invalid')
  );
  assert.deepEqual(await save(p, '#csv', '.csv'), valid);
  await p.tap('#tab-prices');
  await p.waitForSelector('#matrix-area:visible');
  assert.deepEqual(await save(p, '#prices-csv', '.csv'), batch(custom, 'prices'));
  await fits(p);
});
