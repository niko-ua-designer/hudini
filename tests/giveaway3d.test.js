// Giveaway in 3D («3D (бета)»): nothing passes through anything in any frame, the switch is off by default and loads nothing,
// the panel and the stream show one picture, and without the files (an older Host) the flat machine stays.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

// ---------- motion, without a browser ----------
function motionOf(){
  const window = {}, box = vm.createContext({ window }); for(const f of ['giveaway-3d', 'giveaway-3d-reel', 'giveaway-3d-case', 'giveaway-3d-wheel']){ vm.runInContext(fs.readFileSync(path.join(T.ROOT, `web/shared/${f}.js`), 'utf8'), box); box.Giveaway3D = window.Giveaway3D; }
  return { ...window.Giveaway3D.motion, turn: window.Giveaway3D.parts.turn, COUNT: window.Giveaway3D.COUNT };
}
const M = motionOf(), { AT, R, HATCH, TRAY, STAND, STEP, COUNT } = M;
const worst = () => { const seen = {}; return { seen, add(what, depth, ...where){ if(!(depth <= (seen[what]?.[0] ?? 0))) seen[what] = [depth, ...where]; }, over: limit => Object.entries(seen).filter(([, [d]]) => !(d <= limit)) }; };

// Half width and half depth of the machine's foot at a height
const FOOT = [[TRAY, 2.95, 2.35], [0.39, 2.86, 2.25], [0.5, 2.775, 2.16], [0.64, 2.73, 2.12], [3.05, 2.36, 1.77], [3.27, 2.2, 1.6]];
function foot(y){ const i = FOOT.findIndex(f => f[0] >= y); if(i < 1) return i ? [0, 0] : FOOT[0].slice(1); const [a, b] = [FOOT[i - 1], FOOT[i]], k = (y - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
// How deep a ball is inside the foot
function inFoot([x, y, z], r){ let deep = 0; for(let k = -0.9; k <= 0.9; k += 0.1){ const h = y + k * r; if(h < TRAY || h > 3.27) continue; const [a, b] = foot(h); deep = Math.max(deep, r * Math.sqrt(1 - k * k) - Math.hypot(Math.max(0, Math.abs(x) - a), Math.max(0, Math.abs(z) - b))); } return deep; }
// How deep a ball is inside the steel door, which hangs on its upper edge and leans with the front wall
function inDoor([x, y, z], r, t){
  const open = M.flapAngle(t), lean = -0.144; let deep = 0;
  for(let k = 0; k <= 1.02; k += 0.06){ const down = -0.02 - k, up = -0.26 + down * Math.cos(open) + 0.03 * Math.sin(open), out = 0.1 - down * Math.sin(open) + 0.03 * Math.cos(open);
    deep = Math.max(deep, r - Math.hypot(Math.max(0, Math.abs(x) - 0.76), 1.79 + up * Math.cos(lean) - out * Math.sin(lean) - y, 1.955 + up * Math.sin(lean) + out * Math.cos(lean) - z)); }
  return deep;
}

function checkPile(layout, spin, bad, wins = i => i % 5 === 1){
  const pile = new M.Pile(M.hash(layout)); let left = 0; pile.spin(M.hash(spin));
  for(let t = 0; t < AT.still; t += STEP){
    M.advance(pile, t, wins);
    for(let i = 0; i < COUNT; i++){
      if(i === pile.gone) continue;
      const x = pile.x[i], y = pile.y[i], z = pile.z[i], where = [layout, spin, Math.round(t), i];
      bad.add('lid', y + R - 7, ...where);
      if(i === pile.held && y < M.BOTTOM - 1e-6) bad.add('hatch', Math.hypot(x - HATCH.x, z - HATCH.z) + Math.sqrt(Math.max(0, R * R - Math.max(0, y - HATCH.y) ** 2)) - HATCH.r, ...where);
      else bad.add('floor', M.BOTTOM - y - 1e-6, ...where);
      for(let j = i + 1; j < COUNT; j++) if(j !== pile.gone) bad.add('capsules', 2 * R - Math.hypot(x - pile.x[j], y - pile.y[j], z - pile.z[j]), ...where, j);
    }
    if(pile.gone < 0) left = t;
  }
  return { left, at: [...pile.x, ...pile.y, ...pile.z] };
}
function checkWon(way, seed, bad){
  for(let t = AT.drop; t <= AT.end + 200; t += 1000 / 60){
    const where = [seed, Math.round(t)];
    if(t <= AT.open){
      const c = M.wonAt(t, way), at = [c.x, c.y, c.z], r = (R + M.RIM) * c.size;
      bad.add('door', inDoor(at, R * c.size, t), ...where);
      if(c.z < 2.12 + r) bad.add('sides of the doorway', Math.abs(c.x) + Math.sqrt(Math.max(0, r * r - Math.max(0, c.z - 2.12) ** 2)) - 0.8, ...where); else bad.add('foot', inFoot(at, R * c.size), ...where);
      continue;
    }
    const h = M.halvesAt(t, way), halves = [h.cup, h.dome];
    for(const c of halves){ bad.add('foot', inFoot(c, R), ...where); bad.add('door', inDoor(c, R, t), ...where); bad.add('tray', TRAY + R - c[1], ...where); if(t > AT.paper + 120) bad.add('stand', R + 0.085 - Math.hypot(c[0] - STAND.x, c[2] - STAND.z), ...where); }
    if(t > AT.open + 130) bad.add('halves', 2 * R - Math.hypot(...h.cup.map((v, i) => v - h.dome[i])), ...where);
    if(t < AT.paper) continue;
    const point = M.slipShape(M.slipAt(t, way));
    for(let i = 0; i <= M.NX; i += 2) for(let y = 0; y <= M.SH; y += 0.1){
      const p = point(i, y); for(const c of halves) bad.add('ticket and halves', R - Math.hypot(...p.map((v, k) => v - c[k])), ...where);
      if(p[1] > TRAY && p[1] < 3.27){ const [a, b] = foot(p[1]); bad.add('ticket and foot', Math.min(a - Math.abs(p[0]), b - Math.abs(p[2])), ...where); }
      bad.add('ticket and stand', 0.085 - Math.hypot(p[0] - STAND.x, p[2] - STAND.z), ...where);
    }
  }
}

// The tickets of the reel in the air: none goes through the cheeks, the drum, the pointers, the foot or the stand
function checkTicket(place, bad, ...where){
  const { W, H, A, CY, CZ } = M.reel;
  for(let u = -1; u <= 1; u += 0.1) for(let v = -1; v <= 1; v += 0.25){
    const [x, y, z] = M.turn([u * W / 2 * place.size, v * H / 2 * place.size, 0], ...place.turn).map((c, i) => c + place.at[i]); pointInReel([x, y, z], bad, ...where);
    if(Math.abs(x) < 2.65) bad.add('drum', A * Math.cos(Math.PI / 12) - Math.hypot(y - CY, z - CZ), ...where);
  }
}
function pointInReel([x, y, z], bad, ...where){
  const { CY, CZ } = M.reel, ax = Math.abs(x), r = Math.hypot(y - CY, z - CZ);
  bad.add('cheeks', Math.min(ax - 2.68, 3.28 - ax, 2.43 - r), ...where);
  bad.add('pointers', Math.min(ax - 2.55, 2.96 - ax, 0.22 - Math.abs(y - CY), 0.08 - Math.abs(z - CZ - 2.5)), ...where);
  if(y > TRAY && y < 3.27){ const [a, b] = foot(y); bad.add('foot', Math.min(a - ax, b - Math.abs(z)), ...where); }
  if(y < STAND.y) bad.add('stand', 0.085 - Math.hypot(x - STAND.x, z - STAND.z), ...where);
}

// The case: how deep a point with a radius is inside its lower half (a hollow box), its open lid or the stand
function inCase([x, y, z], r, bad, ...where){
  const { BW, BD, BZ, RIM } = M.case; if(y > 0.52 - r) bad.add('the case', r - Math.hypot(Math.max(0, Math.abs(x) - BW / 2 - 0.05), Math.max(0, y - RIM), Math.max(0, z - BZ - BD / 2 - 0.05)), ...where);
  bad.add('open lid', r - Math.hypot(Math.max(0, Math.abs(x) - BW / 2), Math.max(0, z - M.case.onLid(0, 0, BD, M.case.OPEN)[2], 0), 0) - (y < RIM ? 9 : 0) - (z > -2 ? 9 : 0), ...where);
}

(async () => {
  await step('nothing passes through anything: every step of the capsules in the bowl', async () => {
    const bad = worst(); let left = 0;
    for(const layout of ['a1', 'b2', 'c3']) for(let n = 0; n < 5; n++) left = Math.max(left, checkPile(layout, 1765000000000 + n * 7919, bad).left);
    eq(bad.over(0.05), [], 'capsules, lid, floor and hatch: never deeper than 1/20 of a capsule radius'); check(left < AT.drop, 'the called capsule has left the bowl before it shows in the door', left);
  });
  await step('a rare colour: its only capsule comes from any corner in time', async () => {
    let left = 0; for(let only = 0; only < COUNT; only += 4) left = Math.max(left, checkPile('b2', 1765000000000 + only * 7919, worst(), i => i === only).left);
    check(left < AT.drop, 'it is not in the bowl and in the door at once', left);
  });
  await step('nothing passes through anything: every frame from the door to the ticket', async () => {
    const bad = worst(); for(let n = 0; n < 200; n++) checkWon(M.wayOf(M.hash(1765000000000 + n * 7919)), n, bad);
    eq(bad.over(0.02), [], 'capsule, halves, door, foot, tray, ticket and stand');
  });
  await step('nothing passes through anything: the tickets of the reel, flying to the drum and pulled off it', async () => {
    const bad = worst(), { FLY, PULL, PAPER_AT } = M.reel;
    for(let ms = 0; ms <= FLY; ms += 1000 / 60) for(const side of [-1, 1]) checkTicket(M.reel.flying(ms / FLY, side).place, bad, 'to the drum', side, Math.round(ms));
    for(let ms = PULL; ms < PAPER_AT; ms += 1000 / 60) checkTicket(M.reel.pulled(ms).place, bad, 'pulled', Math.round(ms));
    for(let ms = 0; ms <= 800; ms += 1000 / 60){ const point = M.slipShape(M.reel.paperAt(Math.min(1, ms / 780))); for(let i = 0; i <= M.NX; i += 2) for(let y = 0; y <= M.SH; y += 0.1) pointInReel(point(i, y), bad, 'paper', Math.round(ms)); }
    eq(bad.over(0.03), [], 'cheeks, drum, pointers, foot, stand');
    check(M.reel.LEAD - M.reel.STEP_MS >= 100 && M.reel.GAP >= M.reel.STEP_MS, 'the drum has stopped before a ticket lies down on it');
  });
  await step('nothing passes through anything: the capsules of the case on the rail and the one that leaves', async () => {
    const bad = worst(), C = M.case, r = R * C.SIZE, away = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
    for(let at = 0; at < 1; at += 0.02) for(let i = 0; i < C.N; i++){
      const p = C.rail(i - at); for(let j = 0; j < i; j++) bad.add('capsules', 2 * r - away(p, C.rail(j - at)), at, i, j);
      bad.add('walls', Math.max(Math.abs(p[0]) + r - (C.BW - 0.3) / 2, Math.abs(p[2] - C.BZ) + r - (C.BD - 0.3) / 2), at, i);
    }
    const others = Array.from({ length: C.N - 1 }, (_, i) => C.rail(i + 1));
    for(let ms = C.LIFT; ms < C.OPENS; ms += 1000 / 60){ const p = C.lifted(ms), size = R * (C.SIZE + (1.3 - C.SIZE) * Math.min(1, (ms - C.LIFT) / 400)); for(const o of others) bad.add('neighbours', size + r - away(p, o), Math.round(ms)); inCase(p, Math.min(size, p[1] - C.RIM), bad, 'lifted', Math.round(ms)); }
    for(let ms = C.OPENS; ms <= C.OPENS + C.HALVES; ms += 1000 / 60){ const h = C.halves(ms); for(const p of [h.cup, h.dome]){ inCase(p, R, bad, 'half', Math.round(ms)); for(const o of others) bad.add('half and capsules', R + r - away(p, o), Math.round(ms)); if(ms > C.PAPER_AT + 120) bad.add('stand', R + 0.085 - Math.hypot(p[0] - STAND.x, p[2] - STAND.z), Math.round(ms)); } }
    for(let ms = 0; ms <= 800; ms += 1000 / 60){ const point = M.slipShape(C.paperAt(Math.min(1, ms / 780))); for(let i = 0; i <= M.NX; i += 2) for(let y = 0; y <= M.SH; y += 0.1){ const p = point(i, y); inCase(p, 0, bad, 'paper', Math.round(ms)); bad.add('ticket and stand', 0.085 - Math.hypot(p[0] - STAND.x, p[2] - STAND.z), Math.round(ms)); for(const o of others) bad.add('ticket and capsules', r - away(p, o), Math.round(ms)); } }
    eq(bad.over(0.03), [], 'rail, walls, neighbours, halves, ticket and stand');
  });
  await step('nothing passes through anything: the pegs, the flipper and the hub of the wheel', async () => {
    const bad = worst(), W = M.wheel, r = R * W.MINI;
    for(let i = 0; i < 4000; i++){ const turned = i * 0.0007, speed = [0, 0.05, 0.4, 2, 6][i % 5], a = W.flipper(turned, speed), phase = ((turned / W.NOTCH + 0.5) % 1) - 0.5; for(const p of [phase - 1, phase]) bad.add('flipper and peg', W.SKIN - W.gapTo(W.pegAt(p), a), turned, speed); }
    for(const speed of [0, 0.5, 3, 10, 22]) for(let turned = 0; turned < 6.3; turned += 0.1){ const at = W.HEAP.map((_, i) => W.heapAt(i, speed, turned)); at.forEach((p, i) => { bad.add('hub wall', Math.hypot(...p) + r - W.HUB, speed, i); for(let j = 0; j < i; j++) bad.add('capsules in the hub', 2 * r - Math.hypot(p[0] - at[j][0], p[1] - at[j][1]), speed, i, j); }); }
    for(let ms = 0; ms <= 800; ms += 1000 / 60){ const point = M.slipShape(W.paperAt(Math.min(1, ms / 780))); for(let i = 0; i <= M.NX; i += 2) for(let y = 0; y <= M.SH; y += 0.1){ const p = point(i, y); bad.add('ticket and wheel', p[1] > 2.4 ? W.CZ + 0.42 - p[2] : 0, Math.round(ms)); if(p[1] > TRAY && p[1] < 2.5){ const [a, b] = foot(p[1]); bad.add('ticket and foot', Math.min(a - Math.abs(p[0]), b - Math.abs(p[2])), Math.round(ms)); } bad.add('ticket and stand', 0.085 - Math.hypot(p[0] - STAND.x, p[2] - STAND.z), Math.round(ms)); } }
    eq(bad.over(0.015), [], 'pegs, hub, ticket, foot and stand');
  });
  await step('one start number gives one motion', async () => {
    const run = spin => checkPile('a1', spin, worst()).at; const a = run(1765000000001);
    check(JSON.stringify(a) === JSON.stringify(run(1765000000001)), 'the same draw twice'); check(JSON.stringify(a) !== JSON.stringify(run(1765000000002)), 'another draw is another motion');
  });

  // ---------- panel, Host and widget ----------
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } }), { panel: mod, widget: wid, host } = S;
  const asked = page => page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).filter(n => n.includes('giveaway-3d')).length);
  const edit = code => mod.evaluate(`(() => { const e = state.els.find(x => x.type === 'roulette'); beginChange(); ${code}; commit(); })()`);
  const kind = page => page.evaluate(() => [...document.querySelectorAll('.gm-host .gm')].find(n => n.offsetWidth)?.className.match(/v-(\w+)/)?.[1] || '');
  const freeze = async ms => { for(const p of [mod, wid]) await p.evaluate(v => { window.__rouFreeze = v; }, ms); await sleep(600); };
  const openSteps = () => mod.evaluate(() => { for(const d of document.querySelectorAll('#gRoot details[data-step]')) d.open = true; });

  await step('off by default: the flat machine, and the files are not even asked for', async () => {
    await mod.click('[data-tab=raffle]'); await mod.click('#gNew [data-v=capsule]'); await openSteps();
    check(await until(async () => await kind(wid) === 'caps'), 'flat capsules on stream');
    eq([await mod.isVisible('#g3d'), await mod.isChecked('#g3d')], [true, false], 'the switch is there, off');
    eq([await asked(mod), await asked(wid), await mod.locator('.g-toy:visible').count()], [0, 0, 0], 'nothing loaded, no model buttons');
  });

  await step('switched on: the panel and the stream show the machine from the Host\'s own files', async () => {
    await mod.click('#g3d');
    check(await until(async () => await kind(wid) === 'caps3d' && await kind(mod) === 'caps3d', 20000), '3D on both');
    eq([await asked(mod), await asked(wid)], [2, 2], 'two files each, once');
    const { files } = await wid.evaluate(async () => ({ files: await Promise.all(['giveaway-3d.js', 'giveaway-3d-art.js'].map(async f => { const r = await fetch('/shared/' + f); return [r.status, r.headers.get('content-type')]; })) }));
    eq(files.map(f => f[0]), [200, 200], 'the Host serves them');
    const { width, height } = await wid.evaluate(() => { const c = document.querySelector('.v-caps3d canvas'); return { width: c.width, height: c.height }; });
    check(width > 300 && height > 300, 'the canvas has its size', { width, height });
  });

  await step('a model for every prize: guessed by the name, changed by a picture', async () => {
    await edit("e.prizes = sanitizeEl({ id: 'x', type: 'roulette', prizes: [{ n: 'AK-47 | Redline', w: 50 }, { n: 'Заказ песни', w: 30 }, { n: 'Что-то', w: 20 }] }).prizes");
    const pictures = () => mod.$$eval('#gPrizes .g-toy img', l => l.map(i => Object.keys(Giveaway3D.TOYS).find(k => Giveaway3D.toyPicture(k) === i.src)));
    check(await until(async () => (await pictures()).length === 3), 'a button with a picture at every prize'); eq(await pictures(), ['rifle', 'note', 'box'], 'the default follows the name');
    await mod.click('#gPrizes [data-i="2"] .g-toy');
    eq(await mod.evaluate(() => [document.querySelectorAll('#gToys .k-tile').length === Object.keys(Giveaway3D.TOYS).length + 2, [...document.querySelectorAll('#gToys .k-tile[data-m]:not([data-m=""]) img')].every(i => i.complete && i.naturalWidth > 0)]), [true, true], 'a tile with a picture for every model');
    await mod.click('#gPrizes [data-i="0"] .g-toy'); eq([await pictures(), await mod.$eval('#gToys', n => n.closest('.g-prize').dataset.i)], [['rifle', 'note', 'box'], '0'], 'the tiles open at another prize, the rows stay in order');
    await edit('e.prizes.pop()'); await edit("e.prizes.push({ n: 'Что-то', w: 20, c: '#4b69ff' })"); eq(await pictures(), ['rifle', 'note', 'box'], 'a changed list with the tiles open');
    await mod.click('#gPrizes [data-i="0"] .g-toy'); check(!await mod.isVisible('#gToys'), 'the second click closes them'); await mod.click('#gPrizes [data-i="2"] .g-toy');
    await mod.click('#gToys [data-m=mug]'); eq([await mod.evaluate(() => giveCurrent().prizes.map(p => p.m || '')), await pictures(), await mod.isVisible('#gToys')], [['', '', 'mug'], ['rifle', 'note', 'mug'], false], 'the choice is kept at the prize, the tiles close');
    check(await until(() => wid.evaluate(() => lastState.els.find(e => e.type === 'roulette').prizes[2].m === 'mug')), 'and it reaches the stream');
    await mod.click('#gPrizes [data-i="2"] .g-toy'); await mod.click('#gToys [data-m=""]'); eq(await mod.evaluate(() => 'm' in giveCurrent().prizes[2]), false, '"By name" clears it');
  });

  await step('an own picture for a prize: the tile uploads it, a model and "By name" replace it', async () => {
    const last = () => mod.evaluate(() => { const p = giveCurrent().prizes[2]; return [!!p.img, p.m || '', document.querySelector('#gToys [aria-pressed=true]')?.dataset.m]; });
    const pick = async key => { await mod.click('#gPrizes [data-i="2"] .g-toy'); await mod.click(`#gToys [data-m="${key}"]`); }, look = async () => { await mod.click('#gPrizes [data-i="2"] .g-toy'); const r = await last(); await mod.click('#gPrizes [data-i="2"] .g-toy'); return r; };
    await pick('mug'); const chosen = mod.waitForEvent('filechooser'); await pick('own');
    await (await chosen).setFiles({ name: 'prize.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
    check(await until(async () => (await last())[0]), 'the picture is at the prize'); eq(await look(), [true, '', 'own'], 'it takes the place of the model');
    await pick('cup'); eq(await look(), [true, 'cup', 'cup'], 'a model instead of it'); await pick('own'); eq(await look(), [true, '', 'own'], 'and the same picture again, without a file');
    await pick(''); eq(await look(), [false, '', ''], '"By name" takes the picture away');
  });

  await step('one draw: the result, the moment and the picture are the same on the panel and on stream', async () => {
    await mod.click('#gSrc [data-v=one]'); await mod.fill('#gNick', 'etsuitoku'); await T.spin(mod);
    const at = await mod.evaluate(() => { const e = giveCurrent(); return { spinAt: e.spinAt, win: e.win, dur: rouDur(e), end: Giveaway3D.motion.AT.end }; });
    check(at.win >= 0 && at.dur === at.end, 'the draw is as long as the flat one', at); check(await until(() => wid.evaluate(s => lastState.els.find(e => e.type === 'roulette').spinAt === s, at.spinAt)), 'the stream has the draw');
    // the same moment drawn at one size on both pages
    const print = page => page.evaluate(() => { const c = document.querySelector('.v-caps3d canvas'), s = document.createElement('canvas'); s.width = 48; s.height = 45; const x = s.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, 48, 45); return [...x.getImageData(0, 0, 48, 45).data]; });
    const seen = [];
    for(const ms of [2500, 5900, 7600]){ await freeze(ms); const [a, b] = [await print(mod), await print(wid)]; seen.push(b); const off = a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length; check(off < 6, `the picture at ${ms} ms is the same`, off); }
    const moved = seen[0].reduce((s, v, i) => s + Math.abs(v - seen[2][i]), 0) / seen[0].length; check(moved > 6, 'and the picture does change', moved);
    await freeze(null);
  });

  await step('more colours than the bowl holds: the capsule that drops is still the winner', async () => {
    const colours = "Array.from({ length: 12 }, (_, i) => ({ n: 'P' + i, w: 20 - i, c: '#' + (0x101010 * (i + 1)).toString(16).padStart(6, '0') }))";
    await edit(`e.segs = ${colours}; e.win = 11`);
    check(await until(() => wid.evaluate(() => { const s = document.querySelector('.gm-host')._gm.play.scene.s; return s.win === '#c0c0c0' && s.balls.includes(s.win); })), 'its colour is in the bowl');
  });

  await step('a picture the moderator gave to the prize stands in a frame instead of a model', async () => {
    await wid.evaluate(() => { const show = Giveaway3D.parts.Scene.prototype.show; Giveaway3D.parts.Scene.prototype.show = function(s){ window.__shown = [s.toy, s.picture?.src || '', s.picture?.naturalWidth || 0]; return show.call(this, s); }; });
    const url = 'https://static-cdn.jtvnw.net/prize.png'; await edit(`e.segs[e.win].img = '${url}'; delete e.segs[e.win].m`);
    check(await until(() => wid.evaluate(u => window.__shown?.[1] === u && window.__shown[2] > 0, url)), 'the picture, once it has loaded', await wid.evaluate(() => window.__shown));
    await edit("e.segs[e.win].m = 'cup'"); check(await until(() => wid.evaluate(() => window.__shown[0] === 'cup' && !window.__shown[1])), 'a model picked by hand wins');
  });

  await step('it rests: a finished draw does not keep drawing', async () => {
    check(await until(() => wid.evaluate(() => !document.querySelector('.gm-host')._loop), 12000), 'the loop on stream stops');
  });

  await step('unknown and damaged values', async () => {
    const o = await mod.evaluate(() => { const e = sanitizeEl({ id: 'q', type: 'roulette', d3: 'yes', pm: '<b>', prizes: [{ n: 'a', w: 1, m: 'karambit' }, { n: 'b', w: 1, m: '../x' }, { n: 'c', w: 1, m: 'laterone' }] }); return [e.d3, e.pm, e.prizes.map(p => p.m || '')]; });
    eq(o, [false, '', ['karambit', '', 'laterone']], 'only a plain word is a model; an unknown one is kept for a newer version');
    eq(await mod.evaluate(() => Giveaway3D.toyOf('laterone', 'Ключ')), 'key', 'and is shown by the name of the prize');
    eq(await mod.evaluate(() => ['Сабка', 'Подписка на месяц', 'Сабля'].map(n => Giveaway3D.toyOf('', n))), ['sub', 'sub', await mod.evaluate(() => Giveaway3D.toyOf('', 'zzz'))], 'a subscription is found by its short name too');
  });

  await step('a panel of an older version sends the giveaway back without the new fields: they stay', async () => {
    await edit("e.d3 = true; e.pm = 'cup'; e.prizes[0].m = 'key'; e.segs[0].m = 'key'");
    const got = await mod.evaluate(() => { const s = cloneJ(state), e = s.els.find(x => x.type === 'roulette'); e.d3 = false; e.pm = ''; for(const p of [...e.prizes, ...e.segs]) delete p.m; giveKeep(s, 31); return [e.d3, e.pm, e.prizes[0].m, e.segs[0].m]; });
    eq(got, [true, 'cup', 'key', 'key'], 'the switch and the models');
  });

  await step('the reel in 3D: every viewer who joins is a ticket that flies to the drum', async () => {
    const reelKind = page => page.evaluate(() => document.querySelector('.gm-host.raf .gm')?.className.match(/v-(\w+)/)?.[1] || '');
    await mod.click('#gViews [data-v=reel]'); await openSteps(); await mod.click('#gSrc [data-v=chat]'); if(!await mod.isChecked('#g3d')) await mod.click('#g3d');
    await mod.evaluate(() => { const G = giveCurrent(); G.mode = 'names'; G.prize = 'AK-47 | Redline'; G.entry = 'any'; startCollect(G, 60000); });
    check(await until(async () => await reelKind(wid) === 'reel3d' && await reelKind(mod) === 'reel3d', 20000), 'the reel on both');
    const scene = page => page.evaluate(() => { const c = document.querySelector('.gm-host.raf')._gm.play.scene; return { n: c.n, last: c.s.last.map(x => x.n), flying: c.flights.length, slip: c.s.slip.big }; });
    await wid.evaluate(() => { const P = Giveaway3D.scenes.reel.prototype, was = P.arrive; window.__flew = []; P.arrive = function(n){ was.call(this, n); window.__flew.push([n, this.flights.length]); }; });
    const flew = () => wid.evaluate(() => window.__flew);
    const join = names => mod.evaluate(l => { for(const n of l) rafOnChat(n, 'hi', { user: n }); commit(); }, names);
    await join(['ann', 'bob', 'cat']); check(await until(async () => (await scene(wid)).n === 3), 'three viewers on stream'); 
    eq((await scene(wid)).last, ['ann', 'bob', 'cat'], 'with their names'); eq(await flew(), [[3, 3]], 'their tickets took off');
    check(await until(async () => (await scene(wid)).flying === 0), 'and land'); check(await until(() => wid.evaluate(() => !document.querySelector('.gm-host.raf')._loop)), 'then the page rests');
    await join(Array.from({ length: 40 }, (_, i) => 'v' + i)); check(await until(async () => (await scene(wid)).n === 43), 'a crowd at once'); const crowd = await scene(wid);
    eq([crowd.last.length, (await flew()).at(-1)], [12, [40, 8]], 'only the last ones fly');
    await T.spin(mod); const el = await mod.evaluate(() => { const e = giveCurrent(); return { win: e.winner, at: e.spinAt, stop: rafOpen(e) + RAFFLE_SPIN }; });
    check(await until(() => wid.evaluate(s => lastState.raffle.spinAt === s, el.at)), 'the draw is on stream');
    for(const p of [mod, wid]) await p.evaluate(v => { window.__rafFreeze = v; }, el.stop + 2500); await sleep(600);
    eq([await reelKind(wid), (await scene(wid)).slip], ['reel3d', el.win], 'the paper names the winner'); eq(await wid.evaluate(() => { const { s } = document.querySelector('.gm-host.raf')._gm.play.scene; return [s.item(s.at).n, s.pos(s.stop)]; }), [el.win, 62], 'whose ticket has stopped under the pointers');
    for(const p of [mod, wid]) await p.evaluate(() => { window.__rafFreeze = null; });
    const old = await mod.evaluate(() => { const s = cloneJ(state); s.raffle.d3 = false; delete s.raffle.last; giveKeep(s, 31); return [s.raffle.d3, s.raffle.last?.length]; }); eq(old, [true, 12], 'an older panel does not take the tickets away');
    await mod.click('#gViews [data-v=capsule]'); await mod.click('#gSrc [data-v=one]'); await mod.fill('#gNick', 'etsuitoku'); await T.spin(mod); await mod.waitForFunction(() => nowMs() > giveCurrent().spinAt + 9000);
  });

  await step('the wheel in 3D: it turns like the flat one and stops on the winner', async () => {
    await mod.click('#gViews [data-v=wheel]'); await openSteps(); if(!await mod.isChecked('#g3d')) await mod.click('#g3d');
    await mod.click('#gSrc [data-v=one]'); await mod.fill('#gNick', 'etsuitoku'); await T.spin(mod);
    check(await until(async () => await kind(wid) === 'wheel3d' && await kind(mod) === 'wheel3d', 20000), 'the wheel on both', [await kind(wid), await kind(mod)]);
    await freeze(9000); const end = page => page.evaluate(() => { const { el, play } = [...document.querySelectorAll('.gm-host.rou')].find(n => n.offsetWidth)._gm, { s } = play.scene, seg = s.list[s.at], full = Math.PI * 2, top = ((seg.mid + s.angle(s.stop)) % full + full) % full; return [seg.n === el.segs[el.win].n, s.slip.big === seg.n, Math.min(top, full - top) < 1e-6]; });
    eq([await end(mod), await end(wid)], [[true, true, true], [true, true, true]], 'the prize at the pointer is the one on the paper'); await freeze(null); await mod.waitForFunction(() => nowMs() > giveCurrent().spinAt + 9000);
    const empty = await wid.evaluate(() => { const m = [...document.querySelectorAll('.gm-host.rou')].find(n => n.offsetWidth)._gm, was = m.el; m.el = { ...was, prizes: [], segs: [], spinAt: 0, win: -1 }; m.refresh(true); m.draw(); const v = m.view; m.el = was; m.refresh(true); return v; }); eq(empty, 'wheel3d', 'an empty wheel is drawn too');
  });

  await step('the case in 3D: the moments of the flat one, the winner under the pointer, also with a second chance', async () => {
    await mod.click('#gViews [data-v=case]'); await openSteps(); if(!await mod.isChecked('#g3d')) await mod.click('#g3d');
    check(await until(() => mod.evaluate(() => document.querySelectorAll('#gPrizes .g-toy img').length === giveCurrent().items.length)), 'a model button at every item of the case');
    const caseKindOf = page => page.evaluate(() => document.querySelector('.gm-host.case .gm')?.className.match(/v-(\w+)/)?.[1] || ''), at = async ms => { for(const p of [mod, wid]) await p.evaluate(v => { window.__caseFreeze = v; }, ms); await sleep(500); };
    await mod.click('#gSrc [data-v=one]'); await mod.fill('#gNick', 'etsuitoku'); await T.spin(mod);
    check(await until(async () => await caseKindOf(wid) === 'case3d' && await caseKindOf(mod) === 'case3d', 20000), 'the case on both', [await caseKindOf(wid), await caseKindOf(mod)]);
    await at(16000); const end = page => page.evaluate(() => { const { el, play } = document.querySelector('.gm-host.case')._gm, { s } = play.scene, win = caseItems(el)[caseWinIdx(el)]; return [s.item(s.at).n === win.n, s.slip.big === win.n, Math.abs(s.pos(s.stop) - s.at) < 1e-6]; });
    eq([await end(mod), await end(wid)], [[true, true, true], [true, true, true]], 'the prize at the pointer is the one on the paper');
    await wid.evaluate(() => { const m = document.querySelector('.gm-host.case')._gm; const n = m.el.items.length; m.el = { ...m.el, kind: 'second', reel2: Array.from({ length: 60 }, (_, i) => i % n), win2: 52 % n }; window.__caseFreeze = 24000; m.refresh(true); m.draw(); });
    eq(await end(wid), [true, true, true], 'the second reel ends on its own prize'); await at(null); await mod.waitForFunction(() => nowMs() > giveCurrent().openAt + 16000);
    await mod.click('#gViews [data-v=capsule]'); await mod.fill('#gNick', 'etsuitoku'); await T.spin(mod); await mod.waitForFunction(() => nowMs() > giveCurrent().spinAt + 9000);
  });

  await step('collecting for the case and the wheel: a capsule drops into that machine for every viewer', async () => {
    for(const [view, max] of [['case', 29], ['wheel', 17]]){
      await mod.click('#gViews [data-v=' + view + ']'); await openSteps(); if(!await mod.isChecked('#g3d')) await mod.click('#g3d');
      await mod.evaluate(() => { const G = giveCurrent(); G.entry = 'any'; G.source = 'chat'; if(raf()){ rafEntries(raf().id).clear(); Object.assign(raf(), { n: 0, last: [] }); } startCollect(G, 60000); rafEntries(raf().id).clear(); Object.assign(raf(), { n: 0, last: [] }); commit(); });
      const card = page => page.evaluate(() => document.querySelector('.gm-host.raf .gm')?.className.match(/v-(\w+)/)?.[1]);
      check(await until(async () => await card(wid) === view + '3d' && await card(mod) === view + '3d', 20000), view + ': the machine on both', [await card(wid), await card(mod)]);
      const fell = () => wid.evaluate(() => document.querySelector('.gm-host.raf')._gm.play.scene.fell.length);
      check(await until(async () => await fell() === 0), view + ': empty before anyone joins');
      await mod.evaluate(n => { for(const x of n) rafOnChat(x, 'hi', { user: x }); commit(); }, ['ann', 'bob', 'cat']); check(await until(async () => await fell() === 3), view + ': three viewers, three capsules');
      await mod.evaluate(() => { for(let i = 0; i < 40; i++) rafOnChat('w' + i, 'hi', { user: 'w' + i }); commit(); }); if(view === 'case') check(await until(async () => await fell() === max, 20000), view + ': a crowd fills it and no more', await fell());
      else{ const hub = () => wid.evaluate(() => { const s = document.querySelector('.gm-host.raf')._gm.play.scene; return [s.base, s.fell.length, s.flip]; }); check(await until(async () => String(await hub()) === '34,9,0', 20000), view + ': the window flips over when full and fills again', await hub()); }
      check(await until(() => wid.evaluate(() => !document.querySelector('.gm-host.raf')._loop), 15000), view + ': then the page rests');
      await mod.evaluate(() => { stopCollect(raf()); commit(); });
    }
    await mod.click('#gViews [data-v=capsule]'); await openSteps();
  });

  await step('collecting for the capsules: a capsule drops into the machine for every viewer', async () => {
    await mod.evaluate(() => { const G = giveCurrent(); G.mode = 'names'; G.prize = 'AK-47 | Redline'; G.entry = 'any'; G.source = 'chat'; rafEntries(raf().id).clear(); Object.assign(raf(), { n: 0, last: [] }); startCollect(G, 60000); commit(); });
    check(await until(async () => await kind(wid) === 'caps3d' && await kind(mod) === 'caps3d', 20000), 'the capsule machine on both', [await kind(wid), await kind(mod)]);
    const pile = () => wid.evaluate(() => { const { pile: p, s } = document.querySelector('.gm-host.raf')._gm.play.scene; return { on: p.on, ticket: s.slip.big, out: Array.from({ length: p.on }, (_, i) => Math.abs(p.x[i]) > 3.1 || p.y[i] < 3.3 || p.y[i] > 7.01).filter(Boolean).length }; });
    eq((await pile()).on, 0, 'empty before anyone joins');
    const join = names => mod.evaluate(l => { for(const n of l) rafOnChat(n, 'hi', { user: n }); commit(); }, names);
    await join(['ann', 'bob', 'cat']); check(await until(async () => (await pile()).on === 3), 'three viewers, three capsules');
    const lid = () => wid.evaluate(() => document.querySelector('.gm-host.raf')._gm.play.scene.lid);
    check(await until(async () => await lid() === 0), 'the lid shuts after them');
    await join(Array.from({ length: 60 }, (_, i) => 'c' + i)); check(await until(async () => (await pile()).on === COUNT, 20000), 'a crowd fills the bowl and no more');
    check(await until(() => wid.evaluate(() => !document.querySelector('.gm-host.raf')._loop), 15000), 'then the page rests');
    eq((await pile()).out, 0, 'all inside the bowl');
    await wid.screenshot({ path: T.shot ? T.shot('fill.png') : path.join(T.ROOT, 'temp', 'fill.png') });
    await mod.evaluate(() => { stopCollect(raf()); commit(); }); await mod.click('#gViews [data-v=capsule]'); await mod.click('#gSrc [data-v=one]'); await mod.fill('#gNick', 'etsuitoku'); await T.spin(mod); await mod.waitForFunction(() => nowMs() > giveCurrent().spinAt + 9000);
  });

  await step('an older Host has no such files: the flat machine stays and works', async () => {
    const page = await T.newPage('widget-old', { w: 1920, h: 1080 }); await page.route(/giveaway-3d/, r => r.fulfill({ status: 404, body: '' })); await page.goto(S.obsLink);
    check(await until(async () => await kind(page) === 'caps'), 'flat capsules'); await sleep(800); eq([await kind(page), await asked(page) > 0], ['caps', true], 'asked for the files, not found, still flat');
    await page.context().close();
  });

  await step('a computer that cannot keep up: this draw is finished, the next one is flat', async () => {
    const run = ms => wid.evaluate(gap => { const m = document.querySelector('.gm-host')._gm; m.watch(Array.from({ length: 40 }, () => gap)); const el = { ...m.el, spinAt: 0 }; m.el = el; m.refresh(true); return document.querySelector('.gm').className; }, ms);
    check(/v-caps3d/.test(await run(17)), '60 frames a second: 3D stays'); check(/v-caps( |$)/.test(await run(90)), '11 frames a second: flat');
    await wid.reload(); check(await until(async () => await kind(wid) === 'caps3d', 20000), 'a reloaded page tries again');
  });

  await step('an error while drawing: the flat machine takes over at once', async () => {
    await wid.evaluate(() => { Giveaway3D.parts.Scene.prototype.frame = () => { throw new Error('broken'); }; const e = document.querySelector('.gm-host'); e._gm.refresh(true); e._gm.draw(); });
    check(await until(async () => await kind(wid) === 'caps'), 'flat capsules'); check(await wid.evaluate(() => !!document.querySelector('.gm-paper')?.textContent), 'with the result on the ticket');
  });

  await S.close(); await T.closeBrowser(); process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
