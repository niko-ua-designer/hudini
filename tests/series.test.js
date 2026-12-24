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
    eq((await spins()).sort(), ['prize', 'viewer'], 'nothing is spun twice');   // listed by panel, so either may come first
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

  await step('a prize that an older panel moved stays out, and a spin it had not seen is kept', async () => {
    const id = await wheel('hand');
    const prizes = await a.evaluate(() => {
      const w = byId(__wheel); w.prizes[1].out = 1;
      const s = cloneJ(state), old = s.els.find(e => e.id === __wheel); old.prizes.forEach(p => delete p.out); old.prizes.shift();
      giveKeep(s, 31); return old.prizes.map(p => [p.n, p.out || 0]);
    });
    eq(prizes, [['Silver', 1], ['Bronze', 0]], 'found by its name');
    await wheel('hand');
    await T.spin(a); check(await until(() => a.evaluate(() => prizePending(byId(__wheel)))), 'the viewer is picked');
    await age(30000); await sleep(1500);
    const r = await a.evaluate(async () => {
      const before = cloneJ(state), vv = cleanSeen({ ...seenBy, [clientId]: stateSeenT.get(room) }), g = byId(__wheel), who = pickOf(g).winner;
      beginChange(); giveSpin(g); commit(); publishNow(1);
      // the screen of a panel of 1.2.0-rc.2 made before that spin: it does not know the new fields
      for(const e of [...before.els, before.raffle]){ for(const k of ['flow', 'pOnce', 'run', 'st']) delete e[k]; if(e.type !== 'raffle') for(const k of ['mode', 'prize', 'pimg']) delete e[k]; }
      const s = sanitizeState(before), mine = unseenOwn(vv);
      giveKeep(s, 31, mine); takeRemote(s, vv, mine); acceptState(s);
      const w = byId(__wheel); return [w.spinAt > 0, w.viewer === who, w.prizes.filter(p => p.out).length, w.flow];
    });
    eq(r, [true, true, 1, 'hand'], 'the prize stays with its viewer');
  });

  await step('equal names: the prize that was won is the one that drops out', async () => {
    await wheel('hand');
    eq(await a.evaluate(() => {
      const g = byId(__wheel); g.source = 'one'; g.prizes = [0, 50].map(w => ({ n: 'Skin', w, c: '#ffd166', note: '' }));
      giveSpin(g, { who: 'amy' }); return g.prizes.map(p => p.out || 0);
    }), [0, 1], 'not its namesake');
  });

  await step('the last prize on the reel has the sound and the effects of the giveaway', async () => {
    await wheel('hand');
    eq(await a.evaluate(() => {
      const g = byId(__wheel); Object.assign(g, { vol: 0, fxc: false, hideAfter: 7 }); g.prizes.length = 1; giveSpin(g);
      const c = raf(); return [c.prize, c.to === g.id, c.vol, c.fxc, c.hideAfter];
    }), ['Gold', true, 0, false, 7], 'muted, no confetti');
  });

  await step('a hidden viewer gets no prize by itself; a lost connection stops the timers', async () => {
    const id = await wheel('prize');
    await T.spin(a); check(await until(() => pending(id)), 'the viewer is picked');
    await a.evaluate(() => { beginChange(); raf().hidden = true; commit(); });
    check(await until(() => b.evaluate(() => raf().hidden)), 'hidden in both panels');
    await forget(); await age(15000); await sleep(2500);
    eq(await spins(), [], 'nothing was spun');
    await a.evaluate(() => { window.__online = client; client = { connected: false }; beginChange(); raf().hidden = false; changeOpen = false; openChange = null; });
    await a.evaluate(() => { flowTick(); rafTick(); }); await sleep(1000);
    eq(await a.evaluate(() => __spins), [], 'no spin without a connection');
    await a.evaluate(() => { client = __online; publishNow(1); });
    check(await until(async () => (await spins()).length === 1), 'it goes on when the connection is back');
  });

  await step('chat commands reach the giveaway while the reel stands in for it', async () => {
    await wheel('hand');
    eq(await a.evaluate(() => {
      const g = byId(__wheel); Object.assign(g, { cOn: true, cWord: '!go', cWho: 'all', cMode: 'add', cCd: 0 }); giveSpin(g);
      const hit = giveListener('!go', { login: 'eve', user: 'Eve' }), ok = rouFromChat(...hit, '!go', { login: 'eve', user: 'Eve' });
      return [isParked(g), hit[0].id === g.id, ok, g.people.some(p => p.n === 'Eve')];
    }), [true, true, true, true], 'the viewer is on the list');
  });

  await step('a panel that saw only a part of the chat does not stop the series', async () => {
    const id = await wheel('all');
    const chat = (p, names) => p.evaluate(names => { rafPool.set(raf().id, new Map(names.map(n => [n, { user: n }]))); }, names);
    await a.evaluate(() => { beginChange(); const g = byId(__wheel); g.source = 'chat'; ensureCollector(g); commit(); });
    check(await until(() => b.evaluate(id => !!raf() && byId(id)?.source === 'chat', id)), 'participants come from chat');
    await chat(a, ['amy', 'bob', 'carl', 'dan']); await T.spin(a);
    check(await until(() => pending(id)), 'the viewer is picked');
    await chat(b, [await a.evaluate(() => raf().winner)]);
    await forget(); await age(30000);
    check(await until(async () => (await spins()).length === 1), 'the prize');
    await sleep(1500);
    eq(await a.evaluate(() => byId(__wheel).run), true, 'the series goes on');
    await age(14000);
    check(await until(async () => (await spins()).length === 2), 'the next viewer');
  });

  await step('deadlines of a screen that comes back much later draw nobody', async () => {
    await wheel('hand');
    const late = set => a.evaluate(set => {
      beginChange(); const c = raf() || (state.raffle = makeRaffle()); rafReset(c); c.gw = ''; Object.assign(c, { source: 'chat', mode: 'names', hidden: false, parked: false, auto: true, ...set }); commit();
      rafPool.set(c.id, new Map(['amy', 'bob'].map(n => [n, { user: n }]))); rafTick(); return [c.phase, c.closeAt, c.cUntil];
    }, set);
    const hour = Date.now() - 3600e3;
    eq(await late({ phase: 'collect', closeAt: hour }), ['closed', 0, 0], 'the entries are closed');
    await sleep(1000); eq(await a.evaluate(() => raf().phase), 'closed', 'without a spin');
    eq(await late({ phase: 'spin', winner: 'amy', wlogin: 'amy', confirm: 10, cUntil: hour, spinAt: hour - 20000 }), ['closed', 0, 0], 'a winner who did not answer then');
    await sleep(1000); eq(await a.evaluate(() => raf().phase), 'closed', 'is not replaced by itself');
  });

  await step('the reel moved in another panel does not lose a winner', async () => {
    eq(await a.evaluate(() => {
      const b = { ...cloneJ(raf()), winners: ['amy'] }, own = { ...b, winners: ['amy', 'bob'], title: 'x' };
      const run = winners => { const s = { els: [], raffle: { ...b, x: 11, winners } }; replayOwn(s, { els: new Map(), top: new Map([['raffle', { b, a: own }]]) }); return [s.raffle.x, s.raffle.winners]; };
      return [run(['amy']), run([])];
    }), [[11, ['amy', 'bob']], [11, []]], 'and a reset there stays a reset');
  });

  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
