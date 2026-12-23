// Several prizes with two panels open: a stage is spun once, a series goes on only while it is fresh, and the reel of
// another giveaway stays as it was.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel: a, host } = S;
  const b = await T.newPage('mod2');
  await b.goto(await a.evaluate(() => inviteLink(curRoom())));
  await b.waitForFunction(() => typeof curRoom === 'function' && curRoom());
  await T.attach(b, host);
  await until(async () => (await b.getAttribute('#status', 'class')).includes('ok'), 12000);
  const panels = [a, b];
  for (const p of panels) await p.evaluate(() => { window.__spins = []; const spin = giveSpin; giveSpin = (...x) => { const ok = spin(...x); if (ok) __spins.push(prizePending(x[0]) ? 'viewer' : 'prize'); return ok; }; });
  const spins = async () => (await Promise.all(panels.map(p => p.evaluate(() => __spins)))).flat();
  const forget = () => Promise.all(panels.map(p => p.evaluate(() => { __spins.length = 0; })));
  const wheel = flow => a.evaluate(flow => {
    beginChange(); state.raffle = null; state.els = []; selectedId = null; givePick = null; commit(); createGive('wheel');
    beginChange(); const g = giveCurrent(); Object.assign(g, { hidden: false, mode: 'prize', source: 'list', once: true, pOnce: true, flow,
      people: ['amy', 'bob', 'carl', 'dan'].map(n => ({ n, w: 1 })), prizes: ['Gold', 'Silver', 'Bronze'].map(n => ({ n, w: 10, c: '#ffd166', note: '' })) }); commit();
    window.__wheel = g.id; return g.id;
  }, flow);
  // the last spin happened ms earlier
  const age = ms => a.evaluate(ms => {
    beginChange(); const g = byId(__wheel), c = raf();
    if (c?.spinAt) { const st = c.st === c.spinAt; c.spinAt -= ms; c.ro = c.spinAt; if (st) c.st = c.spinAt; }
    if (g.spinAt) g.spinAt -= ms; commit();
  }, ms);
  const pending = id => b.evaluate(id => prizePending(byId(id)), id);

  await step('the button and the timers of two panels give one prize', async () => {
    const id = await wheel('prize');
    check(await until(() => b.evaluate(id => !!byId(id), id)), 'the second panel sees the giveaway');
    await a.click('[data-tab=raffle]'); await b.click('[data-tab=raffle]');
    await b.evaluate(id => setPick(byId(id)), id);
    await T.spin(a);
    check(await until(() => pending(id)), 'the viewer is picked');
    await forget(); await age(30000);
    await Promise.all(panels.map(p => p.evaluate(() => uiSpin(false))));
    await sleep(3000);
    eq(await spins(), ['prize'], 'one spin');
    eq(await b.evaluate(id => byId(id).prizes.filter(p => p.out).length, id), 1, 'one prize is out');
  });

  await step('a series goes on by itself, one spin at a time', async () => {
    const id = await wheel('all');
    await T.spin(a); check(await until(() => pending(id)), 'the viewer is picked');
    await forget(); await age(30000);
    check(await until(async () => (await spins()).length === 1), 'the prize follows');
    await sleep(1000); await age(30000);
    check(await until(async () => (await spins()).length === 2), 'then the next viewer');
    await sleep(1500);
    eq(await spins(), ['prize', 'viewer'], 'nothing is spun twice');
  });

  await step('a series that was left does not start again by itself', async () => {
    const id = await wheel('all');
    await T.spin(a); check(await until(() => pending(id)), 'the viewer is picked');
    await forget(); await age(10 * 60e3);
    check(await until(() => b.evaluate(id => !byId(id).run, id)), 'the series is over');
    await sleep(1500);
    eq(await spins(), [], 'nothing was spun');
    eq(await a.evaluate(() => { const g = byId(__wheel); g.run = true; return [giveLoose(cloneJ(g)).run, copyCommon(g, { ...g }).run]; }), [false, false], 'a copy and another view do not take the series along');
  });

  await step('a list on a wheel leaves the separate reel alone', async () => {
    await wheel('hand');
    await a.evaluate(() => { beginChange(); const c = makeRaffle(); Object.assign(c, { title: 'My reel', prize: 'Knife', phase: 'collect', hidden: false }); state.raffle = c; commit(); setPick(byId(__wheel)); });
    await forget(); await T.spin(a);
    eq(await a.evaluate(() => { const c = raf(), g = byId(__wheel); return [c.title, c.prize, c.phase, c.gw, c.hidden, g.spinAt > 0, g.people.some(p => p.n === g.viewer)]; }), ['My reel', 'Knife', 'collect', '', false, true, false], 'the wheel spins at once, the reel keeps collecting');
  });

  await step('the panel of an older version does not lose the picked viewer', async () => {
    const id = await wheel('hand');
    await T.spin(a); check(await until(() => pending(id)), 'the viewer is picked');
    eq(await a.evaluate(() => { const s = cloneJ(state); s.raffle.to = ''; s.raffle.st = 0; giveKeep(s, 20); return [s.raffle.to === __wheel, s.raffle.st === s.raffle.spinAt]; }), [true, true], 'it comes back');
  });

  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
