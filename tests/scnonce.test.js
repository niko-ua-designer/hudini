// Two panels with the same scenarios: a CS2 event, a timer end and a counter goal run each scenario once.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel: a, host } = S;
  const b = await T.newPage('panel2');
  await b.goto(await a.evaluate(() => inviteLink(curRoom())));
  await b.waitForFunction(() => typeof curRoom === 'function' && curRoom());
  await T.attach(b, host);
  await until(async () => (await b.getAttribute('#status', 'class')).includes('ok'), 12000);
  const panels = [a, b];
  for(const p of panels) await p.evaluate(() => {
    scnList().push(...['cs2', 'timer', 'counter'].map(type => ({ id: 'once-' + type, name: type, on: true, trig: { type, ev: 'multikill', n: 3, el: '', cd: 0 }, acts: [{ t: 'confetti' }] })));
    saveScn(); renderScn();
    window.__runs = [];
    const run = runScenario; runScenario = (sc, ctx) => { window.__runs.push(sc.id); return run(sc, ctx); };
  });
  // runs of one scenario on all panels together, after a late second run had time to happen
  const runs = async (type, list = panels) => { await sleep(2000); return (await Promise.all(list.map(p => p.evaluate(id => window.__runs.filter(x => x === id).length, 'once-' + type)))).reduce((x, y) => x + y, 0); };
  const both = (fn, arg) => until(async () => (await b.evaluate(fn, arg)));

  await step('CS2 event: one run', async () => {
    const { gsiToken } = JSON.parse(fs.readFileSync(path.join(host.dir, 'overlay-host.json'), 'utf8'));
    const me = (rk, k) => ({ auth: { token: gsiToken }, provider: { steamid: '1' }, map: { name: 'de_dust2', round: 3, team_ct: { score: 1 }, team_t: { score: 2 } }, round: { phase: 'live' },
      player: { steamid: '1', name: 'streamer', team: 'T', state: { health: 100, round_kills: rk }, match_stats: { kills: k } } });
    for(const [rk, k] of [[0, 5], [1, 6], [2, 7], [3, 8]]){
      await fetch(`http://127.0.0.1:${host.port}/gsi`, { method: 'POST', headers: { host: `127.0.0.1:${host.port}` }, body: JSON.stringify(me(rk, k)) });
      await sleep(400);
    }
    check(await until(async () => (await Promise.all(panels.map(p => p.evaluate(() => window.__runs.length)))).some(n => n)), 'the triple kill starts the scenario');
    eq(await runs('cs2'), 1, 'two panels, one run');
  });

  await step('timer end: one run, and one more after a restart', async () => {
    await a.click('[data-tab=add]'); await a.click('[data-add=countdown]');
    const id = await a.evaluate(() => state.els.find(e => e.type === 'timer').id);
    check(await both(i => !!state.els.find(e => e.id === i), id), 'the second panel has the timer');
    const start = () => a.evaluate(i => { const e = byId(i); beginChange(); e.dur = 1500; timerReset(e); timerToggle(e); commit(); }, id);
    await start(); await sleep(1500);
    eq(await runs('timer'), 1, 'two panels, one run');
    await sleep(1500); await start(); await sleep(1500);
    eq(await runs('timer'), 2, 'the next end runs once too');
  });

  let counter;
  const count = async v => a.evaluate(([i, v]) => { beginChange(); byId(i).value = v; commit(); }, [counter, v]);
  const reach = async () => {
    await count(0); check(await both(i => state.els.find(e => e.id === i)?.value === 0, counter), 'both panels see 0');
    await sleep(300); await count(3); await sleep(500);
  };
  await step('counter goal: one run every time it is reached', async () => {
    await a.click('[data-tab=add]'); await a.click('[data-add=counter]');
    counter = await a.evaluate(() => { const e = state.els.filter(x => x.type === 'counter').pop(); beginChange(); Object.assign(e, { cmode: 'manual', goal: 3, value: 0 }); commit(); return e.id; });
    await sleep(500); await reach();
    eq(await runs('counter'), 1, 'two panels, one run');
    await sleep(5000); await reach();
    eq(await runs('counter'), 2, 'reached again: one more run');
  });

  await step('counter goal: the panel left alone still runs after the other one closed', async () => {
    // the panel that ran it last time is the one that goes away
    const owner = await a.evaluate(() => [...(state.claims||[])].reverse().find(c => c.m.startsWith('goal-'))?.o);
    const gone = owner && await b.evaluate(() => clientId) === owner ? b : a, left = gone === a ? b : a;
    await gone.close(); await sleep(5000);
    const before = await left.evaluate(() => window.__runs.filter(x => x === 'once-counter').length);
    for(const v of [0, 3]){ await left.evaluate(([i, v]) => { beginChange(); byId(i).value = v; commit(); }, [counter, v]); await sleep(500); }
    eq(await runs('counter', [left]) - before, 1, 'one run');
  });

  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})();
