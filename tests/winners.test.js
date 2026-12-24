// winners.txt: the Host writes one line per finished spin, taken from the screen it has verified, whichever panel spun.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const p = S.panel; let host = S.host;
  const FILE = path.join(host.dir, 'winners.txt');
  const read = () => { try{ return fs.readFileSync(FILE, 'utf8'); }catch{ return ''; } };
  const rows = () => read().split('\n').slice(1).filter(Boolean).map(l => l.split('\t'));
  const SETTLE = 5000;   // longer than the Host waits before it writes
  const fresh = (view, set) => p.evaluate(([view, set]) => {
    beginChange(); if(state.raffle){ rafReset(state.raffle); state.raffle = null; } state.els = []; selectedId = null; givePick = null; commit();
    createGive(view); beginChange(); const g = giveCurrent(); Object.assign(g, set); commit();
  }, [view, set]);
  const spin = test => p.evaluate(t => uiSpin(t), !!test);
  const spun = () => until(() => p.evaluate(() => hasResult(giveCurrent())));
  const added = async (n, what) => { await until(() => rows().length >= n, 9000); await sleep(1000); eq(rows().length, n, what); return rows()[n - 1] || []; };
  const list = { source: 'list', people: [{ n: 'amy', w: 1 }] };
  const one = [{ n: 'AK-47', w: 1, r: 3, img: '' }];

  await step('«Test» writes nothing, in any view', async () => {
    for(const view of ['reel', 'wheel', 'capsule', 'case']){
      await fresh(view, view === 'case' ? { source: 'list', people: list.people } : list);
      await spin(true); check(await spun(), view + ': the test spin ran'); await sleep(SETTLE);
    }
    eq(rows(), [], 'no lines');
  });

  await step('one line per spin: date and time, type, nickname, prize', async () => {
    let n = 0;
    for(const [view, type] of [['wheel', 'Wheel'], ['capsule', 'Capsules'], ['case', 'Case'], ['reel', 'Reel']]){
      await fresh(view, list);
      // two prizes: the reel picks the viewer first, then the view gives the prize
      await p.evaluate(one => { beginChange(); const g = giveCurrent(), two = [...one, ...one]; g.mode = 'prize'; g.flow = 'hand'; if(g.type === 'case') g.items = two.map(x => ({ n: x.n, r: 3, p: 50, img: '', sp: 0 })); else g.prizes = two; commit(); }, one);
      await spin(); check(await until(() => p.evaluate(() => prizePending(giveCurrent()))), type + ': the viewer is picked');
      await sleep(SETTLE); eq(rows().length, n, type + ': no line before the prize');
      await p.evaluate(() => { beginChange(); const c = state.raffle; c.spinAt -= 15000; c.ro = c.st = c.spinAt; commit(); });
      await spin(); const r = await added(++n, type + ': one line');
      eq(r.slice(1), [type, 'amy', 'AK-47'], type + ': what is in it');
      check(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(r[0]) && Math.abs(new Date(r[0].replace(' ', 'T')) - Date.now()) < 60000, type + ': local date and time', r[0]);
    }
    check(read().startsWith('\ufeffDate and time\tGiveaway\tNickname\tPrize\n'), 'a header line');
    await p.evaluate(() => { beginChange(); giveCurrent().x = 20; commit(); });
    await sleep(SETTLE); eq(rows().length, n, 'a later state update adds nothing');
  });

  await step('«Who wins»: the line names the winner and the prize, in every view', async () => {
    for(const [view, type] of [['wheel', 'Wheel'], ['capsule', 'Capsules'], ['case', 'Case'], ['reel', 'Reel']]){
      const n = rows().length;
      await fresh(view, { ...list, mode: 'names', prize: 'Skin' });
      await spin(); eq((await added(n + 1, type + ': one line')).slice(1), [type, 'amy', 'Skin'], type + ': what is in it');
    }
  });

  await step('the last prize, named by the reel, is written with the view of the giveaway', async () => {
    for(const [view, type] of [['wheel', 'Wheel'], ['capsule', 'Capsules'], ['case', 'Case'], ['reel', 'Reel']]){
      const n = rows().length;
      await fresh(view, { ...list, mode: 'prize', ...(view === 'case' ? { items: [{ n: 'Skin', r: 3, p: 100, img: '', sp: 0 }] } : { prizes: [{ n: 'Skin', w: 1 }] }) });
      await spin(); eq((await added(n + 1, type + ': one line')).slice(1), [type, 'amy', 'Skin'], type + ': what is in it');
    }
    const n = rows().length;
    await fresh('wheel', { ...list, mode: 'names', prize: 'Skin' }); await spin(); await added(n + 1, 'one line');
    await p.evaluate(() => { beginChange(); giveCurrent().view = 'capsule'; commit(); });
    await sleep(SETTLE); eq(rows().length, n + 1, 'another view of the same result adds nothing');
  });

  await step('a result replaced or removed at once is not written', async () => {
    await fresh('wheel', { ...list, prizes: one }); const n = rows().length;
    // two presses at the same time: the screen shows one result, then the other
    await p.evaluate(() => { beginChange(); const g = giveCurrent(); Object.assign(g, { spinAt: Date.now() + 400, win: 0, segs: g.prizes, viewer: 'lost', hidden: false }); commit(); publishNow(1); });
    await sleep(900);
    await p.evaluate(() => { beginChange(); Object.assign(giveCurrent(), { spinAt: Date.now() + 400, viewer: 'kept' }); commit(); publishNow(1); });
    eq((await added(n + 1, 'one line'))[2], 'kept', 'the one that stayed');
    await p.evaluate(() => { beginChange(); Object.assign(giveCurrent(), { spinAt: Date.now() + 400, viewer: 'gone' }); commit(); publishNow(1); });
    await sleep(900); await p.evaluate(() => { actG(removeResult); publishNow(1); });
    await sleep(SETTLE); eq(rows().length, n + 1, 'a removed result adds nothing');
  });

  await step('a winner who has to answer is written after the answer', async () => {
    await fresh('reel', { source: 'chat', confirm: 60 }); const n = rows().length;
    await p.evaluate(() => { beginChange(); const g = giveCurrent(); Object.assign(g, { phase: 'spin', spinAt: Date.now() + 400, winner: 'bob', wlogin: 'bob', prize: 'Skin', cUntil: Date.now() + 60000, ok: false, hidden: false }); commit(); publishNow(1); });
    await sleep(SETTLE); eq(rows().length, n, 'not yet');
    await p.evaluate(() => { beginChange(); giveCurrent().ok = true; commit(); publishNow(1); });
    eq((await added(n + 1, 'one line')).slice(1), ['Reel', 'bob', 'Skin'], 'the confirmed winner');
  });

  await step('naming the next prize after a spin does not write the last winner again', async () => {
    await fresh('reel', { source: 'chat', prize: 'AK-47' }); let n = rows().length;
    await p.evaluate(() => { beginChange(); Object.assign(giveCurrent(), { phase: 'spin', spinAt: Date.now() + 400, winner: 'bob', wlogin: 'bob', hidden: false }); commit(); publishNow(1); });
    eq((await added(++n, 'reel: one line'))[3], 'AK-47', 'reel: the prize of that spin');
    await p.evaluate(() => { beginChange(); giveCurrent().prize = 'AWP'; commit(); });
    await sleep(SETTLE); eq(rows().length, n, 'reel: nothing added');
    await fresh('case', { ...list, items: [{ n: 'Red', r: 3, p: 100, img: '', sp: 0 }] });
    await spin(); await added(++n, 'case: one line');
    await p.evaluate(() => { beginChange(); giveCurrent().items[0].n = 'Blue'; commit(); });
    await sleep(SETTLE); eq(rows().length, n, 'case: nothing added');
  });

  await step('a nickname or a prize cannot break the line or run as a formula', async () => {
    await fresh('wheel', list); const n = rows().length;
    await p.evaluate(() => { beginChange(); const g = giveCurrent(); Object.assign(g, { spinAt: Date.now() + 400, win: 0, segs: [{ n: '+1;=2,\t@x', w: 1 }], viewer: '=cmd\r\n\u2028"a', hidden: false }); commit(); publishNow(1); });
    const r = await added(n + 1, 'one line');
    eq(r.slice(2), ["'=cmd \"a", "'+1;'=2, '@x"], 'control characters gone, formulas quoted');
    eq(read().split('\n').length, n + 3, 'header, lines and the last newline only');
  });

  await step('a result left on the screen from hours ago keeps its own time', async () => {
    await fresh('wheel', list); const n = rows().length, at = Date.now() - 5 * 3600e3;
    await p.evaluate(at => { beginChange(); Object.assign(giveCurrent(), { spinAt: at, win: 0, segs: [{ n: 'Old', w: 1 }], viewer: 'ann', hidden: false }); commit(); publishNow(1); }, at);
    const r = await added(n + 1, 'one line');
    check(Math.abs(new Date(r[0].replace(' ', 'T')) - at) < 2000, 'dated by the spin', r[0]);
  });

  await step('a restart of the Host does not write the same spin again', async () => {
    const n = rows().length;
    await host.stop(); host = T.startHost({ OVERLAY_SITE: 'off', OVERLAY_HOST_DIR: host.dir }); await host.ready();
    check(await until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 30000), 'the panel is back');
    await p.evaluate(() => publishNow(1));
    await sleep(SETTLE); eq(rows().length, n, 'nothing added');
  });

  await step('a full file goes to winners.old.txt', async () => {
    fs.writeFileSync(FILE, 'x'.repeat(1024 * 1024));
    await p.evaluate(() => { beginChange(); Object.assign(giveCurrent(), { spinAt: Date.now() + 400, viewer: 'new' }); commit(); publishNow(1); });
    await added(1, 'a new file with one line');
    eq(fs.statSync(path.join(host.dir, 'winners.old.txt')).size, 1024 * 1024, 'the old one is kept');
  });

  await step('a write error only logs, and the Host goes on', async () => {
    fs.rmSync(FILE); fs.mkdirSync(FILE);
    await p.evaluate(() => { beginChange(); Object.assign(giveCurrent(), { spinAt: Date.now() + 400, viewer: 'lost' }); commit(); publishNow(1); });
    check(await until(() => host.log().includes('Could not write winners.txt'), 9000), 'logged', host.log().slice(-300));
    check((await host.api('/api/status')) && host.proc.exitCode === null, 'still running');
  });

  await host.stop(); await S.close();
  await T.closeBrowser();
  process.exit(T.finish());
})();
