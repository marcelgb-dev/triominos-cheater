/* jsdom QA harness for index.html (no browser needed).
 * Run:  npm install && npm test
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + String(e && e.stack || e).split('\n').slice(0, 4).join('\n     ')); }
}
function eq(a, b, msg) {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error((msg || 'mismatch') + ' — expected ' + B + ', got ' + A);
}
function ok(v, msg) { if (!v) throw new Error(msg || 'expected truthy, got ' + v); }
function eqObj(a, b, msg) {   // key-order-insensitive object comparison
  eq(a && Object.entries(a).sort(), b && Object.entries(b).sort(), msg);
}

function fresh(seed) {
  const errors = [];
  const dom = new JSDOM(HTML, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://local.test/x',
    beforeParse(window) {
      window.addEventListener('error', (e) => errors.push(String(e.error || e.message)));
      window.addEventListener('unhandledrejection', (e) => errors.push('rejection: ' + e.reason));
      if (seed) window.localStorage.setItem('dominero.v1', seed);
    }
  });
  const w = dom.window, d = w.document;
  const click = (el) => { if (!el) throw new Error('click on null'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); };
  return { dom, w, d, errors, click, T: w.TM };
}

/* ---------------------------------------------------------------- *
 * 1. Pure rules engine
 * ---------------------------------------------------------------- */

t('56 tiles, unique sorted ids', () => {
  const { T } = fresh();
  eq(T.TILES.length, 56);
  eq(new Set(T.TILES.map(x => x.id)).size, 56);
  ok(T.TILES.every(x => x.nums.length === 3 && x.nums[0] <= x.nums[1] && x.nums[1] <= x.nums[2]));
  ok(T.TILES.some(x => x.id === '000') && T.TILES.some(x => x.id === '555'));
});

t('empty board: 4-cell start patch, any tile fits anywhere', () => {
  const { T } = fresh();
  eq(T.frontier().length, 4);
  ok(T.frontier().includes('0:0:0'));
  const p = T.placement('0:0:0', '014');
  ok(p, 'placement returned null');
  eq(Object.values(p.at).sort(), [0, 1, 4]);
  eq(T.candidates('0:0:0').length, 56);
  eq(T.placementsFor('014').length, 4);
});

t('single neighbour: pair is forced, 6 candidates minus used tiles', () => {
  const { T } = fresh();
  // put tile 0-1-4 on T0(0,0): corners (0,0)=1, (1,0)=4, (0,1)=0
  T.state.board['0:0:0'] = { id: '014', at: { '0,0': 1, '1,0': 4, '0,1': 0 } };
  eq(T.frontier().length, 3);
  eq(T.candidates('1:0:-1').map(x => x.id), ['114', '124', '134', '144', '145']); // 014 already on board
  eq(T.placement('1:0:-1', '000'), null);
  eqObj(T.placement('1:0:-1', '014').at, { '0,0': 1, '1,0': 4, '1,-1': 0 });
  // the tile 1-2-4 only matches the 1-4 side
  eq(T.placementsFor('124').map(p => p.key), ['1:0:-1']);
});

t('two neighbours (hexagon corner): only one tile fits, fully forced', () => {
  const { T } = fresh();
  // 5 ring cells around vertex (0,0), leaving T0(0,0) as the hole
  T.state.board['1:0:-1']  = { id: '025', at: { '1,-1': 0, '0,0': 5, '1,0': 2 } };
  T.state.board['0:0:-1']  = { id: '015', at: { '0,-1': 1, '1,-1': 0, '0,0': 5 } };
  T.state.board['1:-1:-1'] = { id: '135', at: { '0,-1': 1, '-1,0': 3, '0,0': 5 } };
  T.state.board['0:-1:0']  = { id: '035', at: { '-1,0': 3, '0,0': 5, '-1,1': 0 } };
  T.state.board['1:-1:0']  = { id: '045', at: { '0,0': 5, '-1,1': 0, '0,1': 4 } };
  eq(T.candidates('0:0:0').map(x => x.id), ['245']);
  const at = T.placement('0:0:0', '245').at;
  eqObj(at, { '0,0': 5, '1,0': 2, '0,1': 4 });
  eq(T.placement('0:0:0', '225'), null);
  // no conflicts anywhere on the ring
  for (const k of T.frontier()) ok(!T.constraints(k).conflict, 'conflict at ' + k);
});

t('house bridge: two matching corners, no shared side', () => {
  const { T } = fresh();
  // Two placed tiles that only touch the candidate cell T0(0,0) at corners.
  // T0(0,0) has no edge neighbour here: it can only be entered as a bridge.
  T.state.board['0:-1:0'] = { id: '035', at: { '-1,0': 0, '0,0': 3, '-1,1': 5 } };
  T.state.board['0:1:0']  = { id: '024', at: { '1,0': 2, '2,0': 0, '1,1': 4 } };
  ok(T.cornerHits('0:0:0') === 2, 'cornerHits: ' + T.cornerHits('0:0:0'));
  ok(T.isBridgeCell('0:0:0'), 'should be a bridge cell');
  ok(T.frontier().includes('0:0:0'), 'bridge cell must be in the frontier');
  // 3 at (0,0), 2 at (1,0), free 4 at (0,1)
  eqObj(T.placement('0:0:0', '234').at, { '0,0': 3, '1,0': 2, '0,1': 4 });
  // tile with only ONE matching corner cannot bridge
  eq(T.placement('0:0:0', '333'), null);
  eq(T.placement('0:0:0', '255'), null);
  // a bridge tile is offered as a candidate, the impossible ones are not
  const ids = T.candidates('0:0:0').map(x => x.id);
  ok(ids.includes('234'), 'tile 234 should be a candidate');
  ok(!ids.includes('333'), 'tile 333 must not be a candidate');
  // and it can actually be played
  ok(T.playTile('0:0:0', T.BY_ID.get('234'), false), 'bridge play rejected');
  eq(Object.keys(T.state.board).length, 3);
  // with a single corner contact the cell is NOT playable
  const { T: T2 } = fresh();
  T2.state.board['0:0:0'] = { id: '035', at: { '0,0': 0, '1,0': 3, '0,1': 5 } };
  eq(T2.frontier().sort(), ['1:0:-1', '1:-1:0', '1:0:0'].sort());
  ok(!T2.frontier().includes('0:-1:0'), 'one corner must not be enough');
  eq(T2.placement('0:-1:0', '044'), null);
});

t('one face: the typed order is the tile face, only rotations are legal', () => {
  const { T } = fresh();
  // hand glyph is [top, bottom-left, bottom-right]; clockwise on screen is
  // top -> bottom-right -> bottom-left
  eq(T.cwFromArr([4, 2, 3]), [2, 4, 3]);
  eq(T.cwFromArr([4, 3, 2]), [2, 3, 4]);
  // board: 014 on T0(0,0) at (0,0)=1, (1,0)=4, (0,1)=0. Cell '1:0:-1' (apex
  // up) then needs (0,0)=1, (1,0)=4, and its top corner is free.
  T.state.board['0:0:0'] = { id: '014', at: { '0,0': 1, '1,0': 4, '0,1': 0 } };
  // tile 1-2-4 typed as top 1, bottom-left 4, bottom-right 2 fits there
  T.state.arr['124'] = [1, 4, 2];
  eqObj(T.placement('1:0:-1', '124').at, { '1,-1': 2, '1,0': 4, '0,0': 1 });
  // the mirror reading (top 1, bottom-left 2, bottom-right 4) does not fit
  T.state.arr['124'] = [1, 2, 4];
  eq(T.placement('1:0:-1', '124'), null);
  eq(T.placementsFor('124').length, 0);
  // unknown handedness (never typed in the hand): either face is accepted
  delete T.state.arr['124'];
  ok(T.placement('1:0:-1', '124'));
  eq(T.placementsFor('124').length, 1);
});

t('fuzz: random legal playout keeps the board consistent', () => {
  const { T } = fresh();
  function boardValid() {
    const b = T.state.board;
    for (const k in b) {
      const ci = T.info(k);
      const edgeNbs = ci.edges.filter(([, , nk]) => b[nk]);
      if (edgeNbs.length) {
        for (const [va, vb, nk] of edgeNbs) {
          eq(b[k].at[T.vkey(va)], b[nk].at[T.vkey(va)], 'shared vertex ' + T.vkey(va));
          eq(b[k].at[T.vkey(vb)], b[nk].at[T.vkey(vb)], 'shared vertex ' + T.vkey(vb));
        }
      } else if (Object.keys(b).length > 1) {
        let hits = 0;
        for (let vi = 0; vi < 3; vi++) {
          const vk = T.vkey(ci.verts[vi]);
          if (ci.corner[vi].some(ck => b[ck] && b[ck].at[vk] === b[k].at[vk])) hits++;
        }
        ok(hits >= 2, 'bridge without 2 matching corners at ' + k + ' (' + hits + ')');
      }
    }
    const used = Object.values(b).map(c => c.id);
    eq(new Set(used).size, used.length, 'duplicate tile on board');
    ok(used.length <= 56);
    // Two neighbours that only share a corner may print different numbers
    // on it; such a frontier cell simply becomes unplayable (conflict).
    for (const k of T.frontier()) {
      if (T.constraints(k).conflict) eq(T.candidates(k), [], 'conflict cell must have no candidates');
    }
  }
  let placed = 0, bridges = 0;
  for (let step = 0; step < 400; step++) {
    const spots = [];
    for (const k of T.frontier()) {
      const c = T.candidates(k);
      if (c.length) spots.push([k, c]);
    }
    if (!spots.length) break;
    const [k, c] = spots[Math.floor(Math.random() * spots.length)];
    const tile = c[Math.floor(Math.random() * c.length)];
    const isBridge = T.isBridgeCell(k);
    ok(T.playTile(k, tile, false), 'playTile rejected a candidate');
    placed++; if (isBridge) bridges++;
    boardValid();
  }
  ok(placed > 20, 'expected a decent playout, got ' + placed);
  console.log('     (fuzz placed ' + placed + ' tiles, ' + bridges + ' as bridges, before dead end)');
});

/* ---------------------------------------------------------------- *
 * 2. UI flows
 * ---------------------------------------------------------------- */

t('UI: add tile with the keypad, reject duplicates, backspace, cancel', () => {
  const { d, click, T, errors } = fresh();
  eq(T.state.hand.length, 0);

  click(d.getElementById('btn-add'));
  ok(!d.getElementById('sheet').hidden, 'sheet should open');
  eq(d.querySelectorAll('#sheet [data-digit]').length, 6);

  click(d.querySelector('#sheet [data-digit="1"]'));
  click(d.querySelector('#sheet [data-digit="0"]'));
  eq(d.querySelectorAll('#sheet .slot.on').length, 2);
  click(d.querySelector('#sheet [data-digit="0"]'));
  eq(T.state.hand, ['001']);
  ok(d.getElementById('sheet').hidden, 'sheet closes after 3rd digit');

  click(d.getElementById('btn-add'));
  click(d.querySelector('#sheet [data-digit="0"]'));
  click(d.querySelector('#sheet [data-digit="0"]'));
  click(d.querySelector('#sheet [data-digit="1"]'));
  eq(T.state.hand, ['001'], 'duplicate must be rejected');
  ok(!d.getElementById('sheet').hidden, 'sheet stays open on duplicate');
  ok(d.getElementById('toast').textContent.includes('already in your hand'), 'toast should warn');
  eq(d.querySelectorAll('#sheet .slot.on').length, 0, 'entry resets after a duplicate');

  click(d.querySelector('#sheet [data-digit="2"]'));
  eq(d.querySelectorAll('#sheet .slot.on').length, 1);
  click(d.querySelector('#sheet [data-act="back"]'));
  eq(d.querySelectorAll('#sheet .slot.on').length, 0);
  click(d.querySelector('#sheet [data-digit="2"]'));
  click(d.querySelector('#sheet [data-digit="3"]'));
  click(d.querySelector('#sheet [data-digit="3"]'));
  eq(T.state.hand, ['001', '233']);

  click(d.getElementById('btn-add'));
  click(d.querySelector('#sheet [data-digit="4"]'));
  click(d.querySelector('#sheet [data-act="close"]'));
  ok(d.getElementById('sheet').hidden);
  eq(T.state.hand, ['001', '233']);
  eq(d.querySelectorAll('#hand .hand-tile').length, 2);
  eq(errors, []);
});

t('UI: board empty → pick a cell → pick from candidates → placed; undo', () => {
  const { d, click, T, errors } = fresh();
  const cells = d.querySelectorAll('.cell-empty');
  eq(cells.length, 4);
  click(cells[0]);
  ok(!d.getElementById('sheet').hidden);
  eq(d.querySelectorAll('#sheet [data-pick]').length, 56);
  eq(d.querySelectorAll('.cell-empty.picked').length, 1);

  click(d.querySelector('#sheet [data-pick]'));
  eq(Object.keys(T.state.board).length, 1);
  eq(d.querySelectorAll('.cell-placed').length, 1);
  ok(d.getElementById('sheet').hidden, 'no sheet should pop up after placing');
  eq(d.querySelectorAll('.cell-empty').length, 3, 'frontier shrinks to 3');

  // numbers rendered on the placed tile
  eq(d.querySelectorAll('.cell-placed ~ text, text.num').length >= 3, true);

  click(d.getElementById('btn-undo'));
  eq(Object.keys(T.state.board).length, 0);
  eq(d.querySelectorAll('.cell-empty').length, 4);
  ok(d.getElementById('btn-undo').disabled, 'undo disabled after using history');
  eq(errors, []);
});

t('UI: placing the first tile opens nothing; hint only if it can turn', () => {
  // 555: no sheet and no hint (it has a single arrangement)
  const a = fresh();
  a.click(a.d.querySelector('.cell-empty'));
  a.click(a.d.querySelector('#sheet [data-pick="555"]'));
  ok(a.d.getElementById('sheet').hidden, 'no sheet after placing');
  ok(a.d.getElementById('toast').hidden, 'no hint for a tile that cannot turn');
  // 014 typed in the hand: still no sheet, but a toast points at tapping the tile
  const b = fresh();
  b.click(b.d.getElementById('btn-add'));
  ['0', '1', '4'].forEach(x => b.click(b.d.querySelector('#sheet [data-digit="' + x + '"]')));
  b.click(b.d.querySelector('.hand-tile[data-tile="014"]'));
  b.click(b.d.querySelector('.cell-target'));
  ok(b.d.getElementById('sheet').hidden, 'no sheet after placing from the hand');
  ok(!b.d.getElementById('toast').hidden && b.d.getElementById('toast').textContent.includes('to turn it'));
  eq(b.errors, []);
});

t('UI: initial tile typed in the hand only turns (one face: 3 positions)', () => {
  const { d, click, T, errors } = fresh();
  click(d.getElementById('btn-add'));
  ['0', '1', '4'].forEach(x => click(d.querySelector('#sheet [data-digit="' + x + '"]')));
  click(d.querySelector('.hand-tile[data-tile="014"]'));
  click(d.querySelector('.cell-target'));
  ok(d.getElementById('sheet').hidden, 'placing must not open a sheet');
  click(d.querySelector('.cell-placed'));       // opening it by hand still offers rotate
  const key = Object.keys(T.state.board)[0], ci = T.info(key);
  const vals = () => ci.cwVs.map(vk => T.state.board[key].at[vk]).join('');
  const rot = () => d.querySelector('#sheet [data-act="rotate"]');
  ok(rot(), 'rotate control missing after playing the first tile');
  const v0 = vals(), seen = [v0];
  for (let i = 0; i < 3; i++) { click(rot()); seen.push(vals()); }
  eq(new Set(seen.slice(0, 3)).size, 3, 'three distinct turns: ' + seen.join(' | '));
  eq(seen[3], v0, '3rd turn returns to the start');
  eq(errors, []);
});

t('UI: the initial tile can be rotated; its control goes away after the 2nd tile', () => {
  const { d, click, T, errors } = fresh();
  const rotBtn = () => d.querySelector('#sheet [data-act="rotate"]');
  click(d.querySelector('.cell-empty'));
  click(d.querySelector('#sheet [data-pick="035"]'));
  ok(d.getElementById('sheet').hidden, 'placing must not open a sheet');
  click(d.querySelector('.cell-placed'));
  const key = Object.keys(T.state.board)[0];
  const ci = T.info(key);
  const vals = () => ci.vs.map(vk => T.state.board[key].at[vk]);
  const v0 = vals();
  eq(new Set(v0).size, 3, 'test tile should have 3 distinct numbers');

  ok(rotBtn(), 'rotate button missing on the initial tile');
  click(rotBtn());
  ok(vals().join() !== v0.join(), 'rotation should change the corner numbers');
  eq(vals().slice().sort(), v0.slice().sort(), 'same tile, only permuted');
  const vA = vals();
  click(rotBtn());
  ok(vals().join() !== vA.join());
  click(d.getElementById('btn-undo'));     // undo the 2nd turn
  eq(vals().join(), vA.join(), 'undo restores the previous orientation');

  // 6 turns of a tile with 3 distinct numbers come back to the start
  const vB = vals();
  click(d.querySelector('.cell-placed'));
  for (let i = 0; i < 6; i++) { ok(rotBtn(), 'rotate gone too early'); click(rotBtn()); }
  eq(vals().join(), vB.join(), 'six turns should return to the start');
  click(d.querySelector('#sheet [data-act="close"]'));

  // place a second tile: rotating the first is no longer offered
  click(d.querySelector('.cell-empty'));
  click(d.querySelector('#sheet [data-pick]'));
  eq(Object.keys(T.state.board).length, 2);
  click(d.querySelector('.cell-placed'));
  ok(!rotBtn(), 'initial tile must not rotate once the board has more tiles');
  eq(errors, []);
});

t('UI: hand tiles keep the typed order (top, bottom-left, bottom-right)', () => {
  const { d, click, T, errors } = fresh();
  click(d.getElementById('btn-add'));
  ['4', '2', '3'].forEach(x => click(d.querySelector('#sheet [data-digit="' + x + '"]')));
  eq(T.state.arr['234'], [4, 2, 3], 'typed order stored');
  eq(T.state.hand, ['234']);
  const texts = Array.from(d.querySelectorAll('.hand-tile .g-num')).map(n => n.textContent);
  eq(texts, ['4', '2', '3'], 'glyph must show top, bottom-left, bottom-right as typed');
  // same tile, mirrored reading → rejected as already in hand, face unchanged
  click(d.getElementById('btn-add'));
  ['4', '3', '2'].forEach(x => click(d.querySelector('#sheet [data-digit="' + x + '"]')));
  eq(d.querySelectorAll('.hand-tile').length, 1);
  ok(d.getElementById('toast').textContent.includes('already in your hand'));
  eq(T.state.arr['234'], [4, 2, 3], 'chirality must not change on a duplicate');
  // delete and re-enter in the other order → face flips
  click(d.querySelector('#sheet [data-act="close"]'));
  click(d.getElementById('btn-edit'));
  click(d.querySelector('.hand-tile'));
  eq(T.state.hand, []);
  click(d.getElementById('btn-edit'));
  click(d.getElementById('btn-add'));
  ['4', '3', '2'].forEach(x => click(d.querySelector('#sheet [data-digit="' + x + '"]')));
  eq(T.state.arr['234'], [4, 3, 2]);
  eq(errors, []);
});

t('UI: "7 al azar" adds 7 random tiles; avoids board tiles; undoable', () => {
  const { d, click, T, errors } = fresh();
  click(d.getElementById('btn-demo'));
  eq(T.state.hand.length, 7);
  eq(new Set(T.state.hand).size, 7);
  eq(d.querySelectorAll('.hand-tile').length, 7);
  ok(T.state.hand.every(id => T.BY_ID.has(id)));
  ok(T.state.hand.every(id => Array.isArray(T.state.arr[id]) && T.state.arr[id].slice().sort().join('') === id),
     'every demo tile gets a valid printed face');
  ok(d.getElementById('toast').textContent.includes('7 random tiles'));
  click(d.getElementById('btn-undo'));            // one step, not seven
  eq(T.state.hand.length, 0);

  click(d.querySelector('.cell-empty'));
  click(d.querySelector('#sheet [data-pick="555"]'));
  click(d.getElementById('btn-demo'));
  eq(T.state.hand.length, 7);
  ok(!T.state.hand.includes('555'), 'tile on the board must not be dealt');
  for (let i = 0; i < 10; i++) click(d.getElementById('btn-demo'));
  eq(T.state.hand.length, 55);                    // 56 tiles minus the one on the board
  eq(new Set(T.state.hand).size, 55);
  click(d.getElementById('btn-demo'));
  eq(T.state.hand.length, 55);
  ok(d.getElementById('toast').textContent.includes('No tiles left'));
  eq(errors, []);
});

t('UI: first picker lists the triples first, highest first', () => {
  const { d, click, T, errors } = fresh();
  click(d.querySelector('.cell-empty'));
  const ids = Array.from(d.querySelectorAll('#sheet [data-pick]')).map(b => b.dataset.pick);
  eq(ids.length, 56);
  eq(ids.slice(0, 6), ['555', '444', '333', '222', '111', '000']);
  eq(ids.slice(6), T.TILES.map(t => t.id).filter(id => !(id[0] === id[1] && id[1] === id[2])));
  eq(Array.from(d.querySelectorAll('#sheet .cap')).map(c => c.textContent).length, 2);
  ok(d.querySelector('#sheet .sub').textContent.includes('highest triple'));
  // after the first tile, pickers go back to plain tile order with no captions
  click(d.querySelector('#sheet [data-pick="555"]'));
  click(d.querySelector('.cell-empty'));
  const ids2 = Array.from(d.querySelectorAll('#sheet [data-pick]')).map(b => b.dataset.pick);
  eq(ids2, ['055', '155', '255', '355', '455']);   // plain tile order, no captions
  eq(d.querySelectorAll('#sheet .cap').length, 0);
  eq(errors, []);
});

t('UI: select hand tile → green targets with ghost numbers → tap to play it', () => {
  const { d, click, T, errors } = fresh();
  // add 0-1-4 through the keypad
  click(d.getElementById('btn-add'));
  ['0', '1', '4'].forEach(x => click(d.querySelector('#sheet [data-digit="' + x + '"]')));
  const tileBtn = d.querySelector('.hand-tile[data-tile="014"]');
  ok(tileBtn, 'hand tile button missing');
  ok(tileBtn.classList.contains('can'), 'tile should be flagged playable');
  ok(d.querySelector('.hand-tile .dot'), 'playable dot missing');

  click(tileBtn);
  eq(T.ui.selected, '014');
  eq(d.querySelectorAll('.cell-target').length, 4);
  eq(T.placementsFor('014').length, 4);
  ok(d.querySelector('#status').textContent.includes('fits in 4 spots'));
  ok(d.querySelectorAll('.num.ghost').length === 12, 'ghost numbers: 4 cells x 3 corners');

  click(d.querySelector('.cell-target'));
  eq(Object.keys(T.state.board).length, 1);
  eq(T.state.hand.length, 0);
  eq(T.ui.selected, null);
  eq(d.querySelectorAll('.cell-target').length, 0);
  eq(d.querySelectorAll('.cell-placed').length, 1);
  eq(errors, []);
});

t('UI: tap a placed tile → remove it', () => {
  const { d, click, T, errors } = fresh();
  click(d.querySelector('.cell-empty'));
  click(d.querySelector('#sheet [data-pick]'));
  const placed = d.querySelector('.cell-placed');
  click(placed);
  ok(!d.getElementById('sheet').hidden);
  const rm = d.querySelector('#sheet [data-act="remove"]');
  ok(rm, 'remove button missing');
  click(rm);
  eq(Object.keys(T.state.board).length, 0);
  ok(d.getElementById('sheet').hidden);
  eq(errors, []);
});

t('UI: hand edit mode removes tiles', () => {
  const { d, click, T, errors } = fresh();
  click(d.getElementById('btn-add'));
  ['2', '2', '3'].forEach(x => click(d.querySelector('#sheet [data-digit="' + x + '"]')));
  eq(T.state.hand, ['223']);
  click(d.getElementById('btn-edit'));
  eq(d.getElementById('btn-edit').textContent, 'Done');
  ok(d.querySelector('.hand-tile .x'), 'remove badge should appear');
  click(d.querySelector('.hand-tile'));
  eq(T.state.hand, []);
  eq(errors, []);
});

t('UI: new game resets board and hand; persistence round-trip', () => {
  const a = fresh();
  a.click(a.d.getElementById('btn-add'));
  ['1', '3', '5'].forEach(x => a.click(a.d.querySelector('#sheet [data-digit="' + x + '"]')));
  a.click(a.d.querySelector('.cell-empty'));
  a.click(a.d.querySelector('#sheet [data-pick]'));
  eq(Object.keys(a.T.state.board).length, 1);
  const saved = a.w.localStorage.getItem('dominero.v1');
  ok(saved && saved.includes('"v":2'), 'should persist');

  const b = fresh(saved);
  eq(Object.keys(b.T.state.board).length, 1, 'board restored');
  eq(b.T.state.hand, ['135'], 'hand restored');
  eq(b.d.querySelectorAll('.cell-placed').length, 1);

  b.click(b.d.getElementById('btn-new'));
  b.click(b.d.querySelector('#sheet [data-act="reset"]'));
  eq(Object.keys(b.T.state.board).length, 0);
  eq(b.T.state.hand.length, 0);
  eq(b.errors, []);
});

t('status line reflects playability', () => {
  const { d, click, T } = fresh();
  ok(d.getElementById('status').textContent.includes('Add your tiles'));
  click(d.getElementById('btn-add'));
  ['0', '1', '4'].forEach(x => click(d.querySelector('#sheet [data-digit="' + x + '"]')));
  ok(d.getElementById('status').textContent.includes('Tap a cell'));
  click(d.querySelector('.cell-empty'));
  click(d.querySelector('#sheet [data-pick="000"]'));
  // tile 014 should still fit somewhere next to 000? 000 needs pair 0-0 -> 014 has one 0 -> no
  ok(d.getElementById('status').textContent.includes('No tile') || d.getElementById('status').textContent.includes('fit right now'),
     'status: ' + d.getElementById('status').textContent);
});

console.log('\n' + pass + ' ok, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
