// The giveaway on stream: the result stays until it is hidden, a resting view does no work, the winner is in the middle,
// every view can draw either a prize or a viewer, and the tab keeps its width.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel: p, widget: wid } = S;
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const run = (name, fn) => !only || only.test(name) ? step(name, fn) : null;
  const tab = async () => { await p.click('[data-tab=raffle]'); await p.evaluate(() => { for (const d of document.querySelectorAll('#gRoot details[data-step]')) d.open = true; }); };
  const fresh = async (view, set = {}) => {
    await p.evaluate(() => { beginChange(); if (state.raffle) { rafReset(state.raffle); state.raffle = null; } state.els = []; selectedId = null; msel.clear(); givePick = null; commit(); publishNow(1); });
    await until(() => wid.evaluate(() => !document.querySelector('.el')), 30000);
    await p.evaluate(([view, set]) => { createGive(view); beginChange(); Object.assign(giveCurrent(), set); commit(); publishNow(1); }, [view, set]);
  };
  const edit = code => p.evaluate(`(() => { beginChange(); const g = giveCurrent(); ${code}; commit(); publishNow(1); })()`);
  const spin = async (opts = {}) => p.evaluate(o => { beginChange(); const ok = giveSpin(giveCurrent(), o); if (ok) commit(); renderAll(); publishNow(1); return ok; }, opts);
  const sel = { reel: '.raf', case: '.case', wheel: '.rou', capsule: '.rou' };
  const onWid = view => until(() => wid.evaluate(s => !!document.querySelector(s), sel[view]), 20000);
  // the result of a spin made a minute ago, as a widget sees it
  const age = () => edit('if (g.type === "case") g.openAt -= 60000; else g.spinAt -= 60000; delete g.ttl');
  const resultShown = view => wid.evaluate(v => {
    const c = document.querySelector(v === 'case' ? '.case' : v === 'reel' ? '.raf' : '.rou'); if (!c) return false;
    return c.dataset.ph === 'result' && getComputedStyle(c.querySelector('.gm-paper')).visibility === 'visible';
  }, view);
  const people = [{ n: 'amy', w: 1 }, { n: 'bob', w: 1 }, { n: 'cid', w: 1 }];

  await run('every view keeps the result until it is hidden, unless a time is set', async () => {
    eq(await p.evaluate(() => [caseDefaults(), rouDefaults('wheel'), rouDefaults('capsule')].map(d => sanitizeEl({ ...d, id: 'x' }).hideAfter)
      .concat(sanitizeEl({ id: 'r', type: 'raffle' }).hideAfter, sanitizeEl({ id: 'c', type: 'case' }).hideAfter, sanitizeEl({ id: 'w', type: 'roulette' }).hideAfter)), [0, 0, 0, 0, 0, 0], 'the default is «until I hide it»');
    eq(await p.evaluate(() => [sanitizeEl({ id: 'c', type: 'case', hideAfter: 12 }).hideAfter, sanitizeEl({ id: 'w', type: 'roulette', hideAfter: 10 }).hideAfter]), [12, 10], 'a saved giveaway keeps its time');
    for (const view of ['reel', 'case', 'wheel', 'capsule']) {
      await fresh(view, { source: 'list', people, mode: 'prize', prizes: [{ n: 'AK', w: 1, c: '#ff0000' }] });
      await onWid(view);
      check(await spin({ who: 'amy' }), view + ': spins');
      eq(await p.evaluate(() => !!giveCurrent().ttl), false, view + ': no timer that would hide it');
      await age();
      check(await until(() => resultShown(view), 20000), view + ': a minute later the result is still on stream');
      await sleep(1500);
      eq([await resultShown(view), await p.evaluate(() => giveCurrent().hidden)], [true, false], view + ': and stays');
    }
    for (const view of ['case', 'wheel']) {
      await fresh(view, { source: 'one', mode: 'prize', hideAfter: 5 });
      await onWid(view); await spin({ who: 'amy' }); await age(); await sleep(2500);
      eq(await resultShown(view), false, view + ': a set time still hides it');
    }
    await fresh('wheel'); await tab();
    await p.selectOption('#gHide', '0');
    await p.click('#gViews [data-v=case]');
    eq([await p.inputValue('#gHide'), await p.evaluate(() => giveCurrent().hideAfter)], ['0', 0], '«until I hide it» goes along to another view');
  });

  await run('a resting view does no work', async () => {
    const loop = () => wid.evaluate(() => !!(document.querySelector('.rou, .case')?._loop));
    const frames = () => wid.evaluate(async () => { let n = 0; const seen = new MutationObserver(m => n += m.length);
      seen.observe(document.querySelector('.rou, .case'), { subtree: true, attributes: true, childList: true }); await new Promise(r => setTimeout(r, 900)); seen.disconnect(); return n; });
    await fresh('capsule'); await onWid('capsule');
    check(await until(async () => !(await loop()), 15000), 'capsules waiting for a spin: the loop stops');
    eq([await loop(), await frames()], [false, 0], 'and nothing is drawn');
    await edit('g.prizes = g.prizes.slice(0, 2); g.title = "changed"');
    check(await until(() => wid.evaluate(() => document.querySelector('.gm-sign b').textContent === 'changed')), 'a change is still drawn');
    await spin({ who: 'amy' });
    check(await until(loop, 4000), 'a spin moves it again');
    for (const view of ['capsule', 'wheel', 'case']) {
      await fresh(view); await onWid(view); await spin({ who: 'amy' }); await age();
      check(await until(async () => await resultShown(view) && !(await loop()), 30000), view + ': a held result comes to rest');
      await sleep(300);
      eq([await frames(), await resultShown(view)], [0, true], view + ': still on stream, nothing is redrawn');
    }
    eq(await wid.evaluate(() => [...document.querySelector('.case').getAnimations({ subtree: true })].filter(a => a.playState === 'running').length), 0, 'no animation runs in the held case');
    eq(await wid.evaluate(() => { const c = document.querySelector('.case .gm-paper'), r = c.getBoundingClientRect(), slot = c.parentElement.getBoundingClientRect(); return [r.width > 200 && r.height > 80, r.top >= slot.top, r.bottom <= innerHeight + 1]; }), [true, true, true], 'the paper with the prize stays in full view');
  });

  await run('the winner stops in the middle', async () => {
    const off = (card, mark) => wid.evaluate(([card, mark]) => { const a = document.querySelector(card).getBoundingClientRect(), b = document.querySelector(mark).getBoundingClientRect(); return Math.abs((a.left + a.width / 2) - (b.left + b.width / 2)); }, [card, mark]);
    await fresh('reel', { source: 'list', people }); await onWid('reel'); await spin(); await edit('g.jit = 0.4'); await age();
    check(await until(() => resultShown('reel'), 15000), 'reel: the result is up');
    await sleep(900);
    let d = await off('.gm-it.win', '.gm-peg'); check(d < 2, 'reel: the winning card under the pointer', d);
    for (const kind of ['normal', 'bait']) {
      await fresh('case', { kind }); await onWid('case'); await spin({ who: 'amy' }); await edit('g.jit = 0.3'); await age();
      check(await until(() => resultShown('case'), 20000), kind + ' case: the result is up');
      await sleep(500);
      d = await off('.gm-it.win', '.gm-peg'); check(d < 2, kind + ' case: the winning card under the pointer', d);
    }
    eq(await p.evaluate(() => { const segs = [{ n: 'a', w: 1 }, { n: 'b', w: 3 }]; const at = jit => +rouTarget({ segs, win: 1, jit, from: 0 }).rest.toFixed(6); return [at(0.4) === at(0), at(-0.4) === at(0)]; }), [true, true], 'wheel: the pointer is in the middle of the sector');
  });

  await run('the result is a ticket over the greyed machine', async () => {
    const look = () => wid.evaluate(() => {
      const c = document.querySelector('.raf, .case, .rou'), g = c.querySelector('.gm'), a = c.querySelector('.gm-paper').getBoundingClientRect(), b = g.getBoundingClientRect();
      const mid = a.top + a.height / 2;
      return { over: mid > b.top && mid < b.bottom, grey: getComputedStyle(c.querySelector('.gm-box')).filter.startsWith('grayscale(1)'), onScreen: a.top >= -1 && a.bottom <= innerHeight + 1 };
    });
    for (const [view, y] of [['reel'], ['case'], ['wheel'], ['capsule'], ['capsule', 96]]) {
      await fresh(view, { source: 'one', mode: 'prize' }); await onWid(view);
      await edit(`if (g.type === "raffle") g.prizes = defaultPrizes(); ${y ? 'g.y = ' + y : ''}`);
      check(await spin({ who: 'amy' }), view + ': spins'); await age();
      check(await until(() => resultShown(view), 20000), view + ': the result is up');
      await sleep(800);
      const r = await look();
      check(r.grey && r.onScreen && (y || r.over), view + (y ? ' at the edge' : '') + ': over the grey machine, on screen', r);
    }
    await edit('removeResult(g)');
    check(await until(async () => /^(none|grayscale\(0\) brightness\(1\))$/.test(await wid.evaluate(() => getComputedStyle(document.querySelector('.rou .gm-box')).filter))), 'hidden result: the colours are back', await wid.evaluate(() => [getComputedStyle(document.querySelector('.rou .gm-box')).filter, document.querySelector('.rou').dataset.ph]));
  });

  await run('the lamps are lit', async () => {
    await fresh('capsule'); await onWid('capsule');
    const colours = () => wid.evaluate(() => new Set([...document.querySelectorAll('.gm-lamp')].map(b => getComputedStyle(b).backgroundColor)).size);
    check(await until(async () => await colours() > 1, 8000), 'some lamps look lit, some do not');
    await spin({ who: 'amy' }); await age();
    check(await until(() => resultShown('capsule'), 20000), 'the result is up');
    check(await until(() => wid.evaluate(() => !document.querySelector('.gm-lamp:not(.on)')), 5000), 'all of them for the winner');
  });

  await run('the winner slip shows its colour and the wheel label stays readable', async () => {
    const prizes = [{ n: 'AK-47 Redline', w: 1, c: '#808080' }, { n: 'Sticker', w: 1, c: '#808080' }];
    await fresh('wheel', { prizes, odds: false }); await onWid('wheel');
    // what the wheel writes, and where along the radius
    await wid.evaluate(() => {
      window.__labels = {};
      const proto = CanvasRenderingContext2D.prototype, fill = proto.fillText;
      proto.fillText = function(t, x, y){ (window.__labels[t] ||= {}).x = x / (this.canvas.width / 2); return fill.call(this, t, x, y); };
    });
    await spin({ who: 'amy' }); await age();
    check(await until(() => resultShown('wheel'), 15000), 'the result is up');
    await sleep(600);
    const name = await p.evaluate(() => giveCurrent().segs[giveCurrent().win].n);
    const label = await wid.evaluate(n => window.__labels[n] || window.__labels[n.split(' ')[0]], name);
    check(label.x < 0.8, 'the winning label ends before the pointer', label);
    // a point of the winning sector beside its label: it keeps the prize colour, not a washed-out one
    const right = await p.evaluate(() => giveCurrent().win === 0);   // two equal sectors: the first is the right half
    const grey = await wid.evaluate(right => { const c = document.querySelector('.v-wheel canvas'), k = c.width / 2; return c.getContext('2d').getImageData(Math.round(k + k * (right ? 0.6 : -0.6)), Math.round(k + k * 0.3), 1, 1).data[0]; }, right);
    eq(grey, 0x80, 'the winning sector keeps its colour');
    eq(await wid.evaluate(() => getComputedStyle(document.querySelector('.gm-paper'), '::before').backgroundColor), 'rgb(128, 128, 128)', 'the paper has a stripe of the prize colour');
  });

  await run('a long nickname of the winner is not cut off', async () => {
    const long = [{ n: 'W'.repeat(40), w: 1 }];
    for (const view of ['wheel', 'case', 'reel']) {
      await fresh(view, { source: 'list', people: long, mode: 'names' }); await onWid(view);
      await spin(); await age();
      check(await until(() => resultShown(view), 20000), view + ': the result is up');
      eq(await wid.evaluate(() => { const n = document.querySelector('.gm-paper h2'), r = n.getBoundingClientRect(), o = n.parentElement.getBoundingClientRect(); return n.scrollWidth <= n.clientWidth + 1 && n.offsetHeight < parseFloat(getComputedStyle(n).maxHeight) + 1 && r.right <= o.right + 1; }), true, view + ': the whole name fits');
    }
  });

  await run('every view can draw a prize for a viewer or a viewer who wins', async () => {
    eq(await p.evaluate(() => ['raffle', 'case', 'roulette'].map(type => sanitizeEl({ id: 'o', type }).mode)), ['names', 'prize', 'prize'], 'saved giveaways keep what they drew');
    await tab();
    for (const view of ['case', 'wheel', 'capsule', 'reel']) {
      await fresh(view, { source: 'list', people, once: true });
      await tab();
      check(await p.isVisible('#gMode'), view + ': the choice is on the tab');
      await p.click('#gMode [data-v=names]');
      eq(await p.evaluate(() => [giveCurrent().mode, $('gPrizes').offsetParent === null, $('gPrize').offsetParent !== null]), ['names', true, true], view + ': one prize field instead of the prize list');
      await p.fill('#gPrize', 'Golden AK'); await p.dispatchEvent('#gPrize', 'change');
      await onWid(view);
      check(await spin(), view + ': spins');
      const r = await p.evaluate(() => { const g = giveCurrent(); return { win: g.type === 'raffle' ? g.winner : g.type === 'case' ? g.donor : g.viewer, pool: g.type === 'raffle' ? g.reel.map(x => x[0]) : g.type === 'case' ? g.reel.map(i => g.names[i]?.n) : g.segs.map(x => x.n), left: g.people.map(x => x.n) }; });
      const names = people.map(x => x.n);
      check(names.includes(r.win) && r.pool.length > 1 && r.pool.every(n => names.includes(n)), view + ': the participants spin', r);
      check(!r.left.includes(r.win) && r.left.length === 2, view + ': the winner leaves the list', r.left);
      if (view !== 'reel') {
        // during the spin nothing tells who wins
        const spoiler = await wid.evaluate(async () => { await new Promise(x => setTimeout(x, 700)); const c = document.querySelector('.case, .rou'); return c.querySelector('.gm-sign').innerText + ' ' + c.querySelector('.gm-line').innerText + ' ' + c.querySelector('.gm-paper').innerText; });
        check(!spoiler.includes(r.win), view + ': the winner is not named before the end', spoiler);
      }
      await age();
      check(await until(() => resultShown(view), 20000), view + ': the result is up');
      const shown = await wid.evaluate(() => document.querySelector('.gm-paper').innerText);
      check(shown.includes(r.win) && shown.includes('Golden AK'), view + ': the stream names the winner and the prize', shown);
      check(!/%/.test(shown), view + ': no prize chance', shown);
      await p.click('#gViews [data-v=' + (view === 'wheel' ? 'capsule' : 'wheel') + ']').catch(() => {});
      await until(() => p.evaluate(v => viewOf(giveCurrent()) !== v, view), 8000);
      eq(await p.evaluate(() => [giveCurrent().mode, giveCurrent().prize]), ['names', 'Golden AK'], view + ': the choice and the prize go along to another view');
    }
    await fresh('wheel', { source: 'one' }); await tab();
    await p.click('#gMode [data-v=names]');
    eq(await p.evaluate(() => [giveCurrent().mode, giveCurrent().source]), ['names', 'chat'], 'one name cannot be drawn: participants from chat');
    await p.click('#gSrc [data-v=one]');
    eq(await p.evaluate(() => [giveCurrent().mode, giveCurrent().source]), ['prize', 'one'], 'and «one name» switches back to a prize');
    await p.click('#gMode [data-v=names]');
    check(await spin({ test: true }), 'a test spin works with nobody in the list');
  });

  await run('the tab keeps its width however wide the panel is', async () => {
    await fresh('wheel'); await tab();
    const w = await p.evaluate(() => { document.getElementById('left').style.cssText = 'position:fixed;left:0;top:60px;width:1400px;height:700px;z-index:99'; return [$('gRoot').getBoundingClientRect().width, $('gSpin').getBoundingClientRect().width]; });
    check(w[0] <= 562 && w[1] <= 562, 'the giveaway stays a column', w);
    await p.evaluate(() => { document.getElementById('left').style.cssText = ''; });
  });

  await run('a panel of an older version does not bring the timer back', async () => {
    eq(await p.evaluate(() => {
      beginChange(); state.els = [sanitizeEl({ ...caseDefaults(), id: 'c9' }), sanitizeEl({ ...rouDefaults('wheel'), id: 'w9' })]; state.raffle = null; commit();
      const s = sanitizeState(JSON.parse(JSON.stringify(state))); s.els[0].hideAfter = 3; s.els[1].hideAfter = 3;
      return [giveKeep(s, 31), s.els.map(e => e.hideAfter)];
    }), [true, [0, 0]], 'its shortest time is turned back into «until I hide it»');
  });

  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})();
