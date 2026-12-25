/* Real-browser smoke test (Chromium headless + puppeteer-core).
 *
 *   npm install
 *   CHROME=/path/to/chrome npm run qa:browser
 *   APP_URL=http://localhost:8080/ CHROME=... npm run qa:browser   # against a served copy
 *
 * Without CHROME it looks for Chrome/Chromium in the PATH and the usual install paths.
 * It checks what jsdom cannot see: real layout, pointer taps and zoom.
 */
const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer-core');

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const candidates = [
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('No encuentro Chrome/Chromium: define CHROME=/ruta/al/binario');
}

const URL = process.env.APP_URL || 'file://' + path.join(__dirname, '..', 'index.html');
const VIEW = { width: 390, height: 844, deviceScaleFactor: 2 };

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('ok   ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); }
}

async function freshPage(browser, opts = {}) {
  const page = await browser.newPage();
  await page.setViewport(opts.viewport || VIEW);
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(URL, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  return { page, errs };
}

(async () => {
  const browser = await puppeteer.launch({
    executablePath: findChrome(), headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });

  /* ---- 1. layout on a phone + keypad order + play from hand ------------------ */
  {
    const { page, errs } = await freshPage(browser);
    const ev = (fn, ...a) => page.evaluate(fn, ...a);

    const lay = await ev(() => ({
      titleLines: document.querySelector('h1').getClientRects().length,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
      emptyCells: document.querySelectorAll('.cell-empty').length,
    }));
    check('title fits on one line, no horizontal overflow', lay.titleLines === 1 && !lay.overflowX, lay);
    check('empty board shows the 4-cell start patch', lay.emptyCells === 4);

    await page.click('#btn-add');
    for (const d of ['4', '2', '3']) await page.click(`#sheet [data-digit="${d}"]`);
    const typed = await ev(() => ({
      arr: window.TM.state.arr['234'],
      glyph: Array.from(document.querySelectorAll('.hand-tile .g-num')).map(n => n.textContent),
    }));
    check('typed order is kept as the hand glyph (top, bl, br)',
      JSON.stringify(typed.arr) === '[4,2,3]' && JSON.stringify(typed.glyph) === '["4","2","3"]', typed);

    await page.click('.hand-tile[data-tile="234"]');
    const targets = await ev(() => document.querySelectorAll('.cell-target').length);
    check('selecting a hand tile marks the 4 possible cells', targets === 4, targets);
    await page.click('.cell-target');
    const after = await ev(() => ({
      placed: document.querySelectorAll('.cell-placed').length,
      hand: window.TM.state.hand.length,
      sheetHidden: document.getElementById('sheet').hidden,
      toast: document.getElementById('toast').textContent,
    }));
    check('playing it leaves 1 tile, empty hand, no sheet popping up', after.placed === 1 && after.hand === 0 && after.sheetHidden, after);
    check('a hint mentions turning the first tile', after.toast.includes('to turn it'), after.toast);

    // tap the placed tile -> sheet with rotate; hand-known face => 3 turns
    await page.click('.cell-placed');
    const rot = () => ev(() => {
      const T = window.TM, k = Object.keys(T.state.board)[0];
      return T.info(k).cwVs.map(vk => T.state.board[k].at[vk]).join('');
    });
    const v0 = await rot();
    const seen = [v0];
    for (let i = 0; i < 3; i++) { await page.click('#sheet [data-act="rotate"]'); seen.push(await rot()); }
    check('first tile turns in 3 distinct positions and returns', new Set(seen.slice(0, 3)).size === 3 && seen[3] === v0, seen);
    await page.click('#sheet [data-act="close"]');

    // add 2 more hand tiles, open the picker for a neighbour cell
    for (const t of [['2', '2', '2'], ['3', '4', '5']]) {
      await page.click('#btn-add');
      for (const d of t) await page.click(`#sheet [data-digit="${d}"]`);
    }
    await page.click('.cell-empty');
    const pick = await ev(() => ({
      n: document.querySelectorAll('#sheet [data-pick]').length,
      marked: document.querySelectorAll('.cell-empty.picked').length,
    }));
    check('cell picker opens with candidates and marks the cell', pick.n > 0 && pick.marked === 1, pick);
    await page.click('#sheet [data-act="close"]');   // the scrim would eat the wheel

    // wheel zoom changes the viewBox
    const vb0 = await ev(() => document.getElementById('board').getAttribute('viewBox'));
    await page.mouse.move(195, 380);
    await page.mouse.wheel({ deltaY: -400 });
    const vb1 = await ev(() => document.getElementById('board').getAttribute('viewBox'));
    check('wheel zooms the board', vb0 !== vb1);

    check('no console/page errors (flow 1)', errs.length === 0, errs);
    await page.close();
  }

  /* ---- 2. first picker: triples first; demo button -------------------------- */
  {
    const { page, errs } = await freshPage(browser);
    await page.click('.cell-empty');
    const ids = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#sheet [data-pick]')).map(b => b.dataset.pick));
    check('first picker: 56 candidates with the six triples first (555 -> 000)',
      ids.length === 56 && ids.slice(0, 6).join() === '555,444,333,222,111,000', ids.slice(0, 8));
    await page.click('#sheet [data-act="close"]');

    await page.click('#btn-demo');
    const demo = await page.evaluate(() => ({
      hand: window.TM.state.hand.length,
      unique: new Set(window.TM.state.hand).size,
      tiles: document.querySelectorAll('.hand-tile').length,
      headOverflow: document.querySelector('.hand-head').scrollWidth > document.querySelector('.hand-head').clientWidth + 1,
    }));
    check('"7 al azar" deals 7 distinct tiles and the hand bar still fits',
      demo.hand === 7 && demo.unique === 7 && demo.tiles === 7 && !demo.headOverflow, demo);
    check('no console/page errors (flow 2)', errs.length === 0, errs);
    await page.close();
  }

  /* ---- 3. house bridge rule through the UI ---------------------------------- */
  {
    const { page, errs } = await freshPage(browser);
    // seed two arms that only touch the candidate cell at a corner
    await page.evaluate(() => {
      const T = window.TM;
      T.state.board = {
        '0:-1:0': { id: '035', at: { '-1,0': 0, '0,0': 3, '-1,1': 5 } },
        '0:1:0':  { id: '024', at: { '1,0': 2, '2,0': 0, '1,1': 4 } },
      };
      T.state.hand = ['233'];
      T.render();
    });
    const cells = await page.evaluate(() => document.querySelectorAll('.cell-empty.bridge').length);
    check('bridge cells are marked with the dotted style', cells >= 1, cells);
    await page.click('.cell-empty.bridge');
    const sheet = await page.evaluate(() => ({
      sub: document.querySelector('#sheet .sub').textContent,
      cands: Array.from(document.querySelectorAll('#sheet [data-pick]')).map(b => b.dataset.pick),
    }));
    check('bridge picker explains the rule and offers the matching candidates',
      sheet.sub.includes('Bridge cell') && sheet.cands.includes('234'), sheet);
    await page.click('#sheet [data-pick="234"]');
    const placed = await page.evaluate(() => ({
      n: document.querySelectorAll('.cell-placed').length,
      bridge: window.TM.state.board['0:0:0'] || null,
    }));
    check('the bridge tile is placed corner-to-corner',
      placed.n === 3 && !!placed.bridge &&
      placed.bridge.at['0,0'] === 3 && placed.bridge.at['1,0'] === 2, placed);
    check('no console/page errors (flow 3)', errs.length === 0, errs);
    await page.close();
  }

  await browser.close();
  console.log('\n' + pass + ' ok, ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
