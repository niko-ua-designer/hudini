// Update without data loss: a released panel and Host fill the data, the current ones open it.
// Needs checked-out releases: HUDINI_COMPAT_OLD=<folder>[,<folder>] (each with its node_modules); without it the test is skipped.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;
const OLD = (process.env.HUDINI_COMPAT_OLD || '').split(',').filter(Boolean).map(d => path.resolve(d));

// Runs in the old panel: one element of every kind, every number and switch moved away from its default, cleaned by the old code
function fillScreen(){
  const src = id => 'asset:' + id;
  const base = {
    text:{ text:'Привет {мир}', font:'montserrat' }, image:{ src:'https://example.com/a.png' }, video:{ src:'https://example.com/a.mp4' }, web:{ url:'https://example.com/x' },
    cs2:{ view:'card', label:'Я', nicks:{ s1mple:'Саша' }, tnCT:'A', tnT:'B', series:'bo3', pick:'p' },
    msg:{ user:'Vasya', text:'hello Kappa', emotes:[['25', 6, 10]] }, chat:{ chan:'etsuitoku' },
    case:{ name:'МОЙ КЕЙС', items:[{ n:'Нож', r:6, p:2 }, { n:'Глок', r:3, p:98, img:'https://example.com/g.png' }], openAt:1700000000000, donor:'Vasya', amount:'5', win:1, reel:Array.from({ length:60 }, () => 1), kind:'second', bmode:'over', uhhText:'ух', upText:'ап', q:'low', snd:{ win:'https://example.com/w.mp3' } },
    roulette:{ view:'wheel', title:'Колесо', prizes:[{ n:'A', w:3, c:'#112233', note:'n' }, { n:'B', w:7, c:'#445566' }], people:[{ n:'Vasya', w:2 }, { n:'Petya', w:1 }], used:[{ n:'Kolya', w:1 }], cWord:'!spin', rWord:'go', rId:'11111111-2222-3333-4444-555555555555', vcnt:{ vasya:3 }, segs:[{ n:'A', w:3, c:'#112233' }, { n:'B', w:7, c:'#445566' }], win:1, spinAt:1700000000000, viewer:'Vasya' },
    raffle:{ title:'Мой', prize:'Ключ', pimg:'https://example.com/p.png', kw:'!хочу', winners:['Old1', 'Old2'], winner:'Old2', wlogin:'old2', phase:'spin', spinAt:1700000000000, reel:Array.from({ length:72 }, (_, i) => ['n' + i, i % 5]), snd:'https://example.com/s.mp3', vfx:'https://example.com/v.webm' },
    draw:{}, poll:{ title:'Кто?', opts:['a', 'b', 'c'], vk:{ vasya:0, petya:2 }, vround:'r1' },
    timer:{ label:'T', mode:'countdown', endText:'всё', endSound:'https://example.com/e.mp3' }, counter:{ label:'C', cmode:'chat', kw:'+' },
  };
  const out = {};
  for(const [type, over] of Object.entries(base)){
    const def = sanitizeEl({ id:'x', type, ...over }), e = { ...def };
    if(!def){ out[type] = null; continue; }
    for(const [k, v] of Object.entries(def)){
      if(k in over || ['id', 'type', 'hidden', 'parked', 'to', 'running', 'gw'].includes(k)) continue;
      if(typeof v === 'boolean') e[k] = !v;
      else if(typeof v === 'number') e[k] = Number.isInteger(v) && v !== 1 ? v + 1 : v * 0.77 + 0.01;
      else if(typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v)) e[k] = '#0a1b2c';
    }
    out[type] = sanitizeEl({ ...e, id:'c-' + type, type, x:33, y:44, rot:12, op:0.7, kf:undefined });
  }
  return out;
}
const diff = (a, b, at = '') => {
  if(JSON.stringify(a) === JSON.stringify(b)) return [];
  if(a && b && typeof a === 'object' && typeof b === 'object'){
    const r = []; for(const k of Object.keys(a)) r.push(...diff(a[k], b[k], at + '.' + k)); return r;
  }
  return [`${at}: ${JSON.stringify(a)?.slice(0, 80)} -> ${JSON.stringify(b)?.slice(0, 80)}`];
};
const dump = p => p.evaluate(() => { const o = {}; for(let i = 0; i < localStorage.length; i++) o[localStorage.key(i)] = localStorage.getItem(localStorage.key(i)); return o; });

async function run(dir){
  const ver = JSON.parse(fs.readFileSync(path.join(dir, 'server/package.json'))).version;
  const O = require(path.join(dir, 'tests/lib.js')), CLEAN = {};
  let next, code, saved, hostDir, want, oldEls;
  await step(`${ver}: the old panel fills everything`, async () => {
    const s = await O.stack(), { panel, host } = s; hostDir = host.dir;
    check(s.online, 'old panel is connected');
    if(O.autoKit) await O.autoKit(panel);
    oldEls = await panel.evaluate(fillScreen);
    for(const [k, v] of Object.entries(oldEls)) if(!v) check(false, 'fixture ' + k);
    await panel.evaluate(els => {
      beginChange();
      const { raffle, ...rest } = els;
      state.els = Object.values(rest); state.raffle = raffle; state.vol = 0.41; state.fxVol = 0.23;
      state.cs2auto = { ...state.cs2auto, on:true };
      changed(); commit();
      scenes[room] = [{ name:'Сцена А', els:snapshotEls() }]; saveScenes();
      const lib = (name, el) => { const c = { ...el }; delete c.id; library.push({ name, room, el:c }); };
      lib('Лого', els.text); lib('Кейс', els.case); lib('Колесо', els.roulette); saveLib();
      myAnims.push({ name:'Волна', mode:'loop', end:'stay', f:[{ t:0, x:0 }, { t:1, x:5 }] }); saveAnims();
      scnStore[room] = [{ id:'s1', name:'Кринж', on:false, trig:{ type:'chat', cmd:'!кринж', who:'subs', cd:33 }, acts:[{ t:'flash', el:'c-text', secs:7 }, { t:'sound', url:'https://example.com/b.mp3', vol:0.3 }, { t:'scene', scene:'Сцена А' }] },
        { id:'s2', name:'Эйс', on:true, trig:{ type:'cs2', ev:'ace', n:4, cd:5 }, acts:[{ t:'show', el:'c-case' }, { t:'anim', el:'c-roulette' }] }]; saveScn();
      const m = rafEntries(state.raffle.id); m.set('vasya', { user:'Vasya', color:'#ff0000', sub:true }); m.set('petya', { user:'Petya', color:'#00ff00', sub:false }); rafSave(state.raffle.id);
      lsSet('hudini.caseHist', [{ t:1700000000001, d:'D1', n:'Нож', r:6, c:'K' }]);
      lsSet('hudini.rouHist', [{ t:1700000000002, v:'V1', n:'Песня' }]);
      lsSet('overlay.msgSecs', 21); lsSet('overlay.msgReplace', false); lsSet('overlay.scnRun', false); lsSet('overlay.cmd', { mode:'modslist', list:'a b' });
      lsSet('overlay.bg', 'etsuitoku'); lsSet('overlay.bgView', false); lsSet('overlay.grid', true); lsSet('overlay.gridStep', 7); lsSet('overlay.tab', 'chat');
      const r = curRoom(); r.name = 'Моя комната'; r.chat = 'etsuitoku'; saveRooms();
      localStorage.setItem('hudini.ui', JSON.stringify({ v:1, lw:333, rw:444, fs:15, swap:true, motion:'min', hideL:false, hideR:true, tour:2 }));
    }, oldEls);
    await sleep(2500);
    want = await panel.evaluate(() => JSON.parse(JSON.stringify({ state, scenes, library, scnStore, myAnims, rooms, room })));
    code = want.room; saved = await dump(panel);
    // Hosts before 1.2.0-rc.3 keep the screen only in memory: a change in a panel left open is what gives it to the updated Host
    await host.stop(); next = T.startHost({ OVERLAY_HOST_DIR:hostDir }); await next.ready();
    check(await until(async () => (await panel.getAttribute('#status', 'class')).includes('ok'), 20000), 'the open old panel reconnects to the updated Host');
    eq(await panel.evaluate(() => state.els.length), want.state.els.length, 'the open old panel keeps its screen');
    await panel.evaluate(() => { beginChange(); changed(); commit(); publishNow(1); });
    check(await until(() => fs.existsSync(path.join(hostDir, 'screen.bin')), 8000), 'a change there gives the screen to the updated Host'); await sleep(1200);
    await next.stop(); await s.close(); await O.closeBrowser();
  });
  if(!saved) return;
  await step(`${ver}: the new panel opens it`, async () => {
    const web = await T.webServer(), host = T.startHost({ OVERLAY_HOST_DIR:hostDir }); await host.ready();
    const panel = await T.newPage('panel', { addHidden:null });
    await panel.context().addInitScript(d => { if(localStorage.getItem('__seeded')) return; localStorage.clear(); for(const k in d) localStorage.setItem(k, d[k]); localStorage.setItem('__seeded', '1'); }, saved);
    await panel.goto(`${web.url}/panel/moderator.html`);
    await panel.waitForFunction(() => window.hudiniReady && !!curRoom()?.k);
    eq(await panel.evaluate(() => room), code, 'the same room');
    const online = await until(async () => (await panel.getAttribute('#status', 'class')).includes('ok'), 15000);
    check(online, 'connected with the saved session', await panel.textContent('#status'));
    check(await until(() => panel.evaluate(() => state.els.length > 0), 10000), 'the screen came from the Host');
    await sleep(1500);
    const got = await panel.evaluate(() => JSON.parse(JSON.stringify({ state, scenes, library, scnStore, myAnims, rooms, room })));
    const byId = l => Object.fromEntries(l.map(e => [e.id, e]));
    eq(diff(byId(want.state.els), byId(got.state.els)), [], 'every element field');
    eq(diff(want.state.raffle, got.state.raffle), [], 'giveaway fields');
    // a field the old panel never set gets its default: nothing to compare
    for(const k of ['vol', 'fxVol', 'cs2auto', 'fonts', 'emx', 'lang', 'hidAll']) if(want.state[k] !== undefined) eq(diff(want.state[k], got.state[k]), [], 'screen ' + k);
    for(const k of ['scenes', 'library', 'scnStore', 'myAnims', 'rooms']) eq(diff(want[k], got[k]), [], k);
    eq(await panel.evaluate(() => [...rafEntries(state.raffle.id).keys()]), ['vasya', 'petya'], 'chat participants');
    eq(await panel.evaluate(() => [$('msgSecs').value, $('msgReplace').checked, $('scnRun').checked, $('cmdMode').value, $('cmdList').value, lsGet('overlay.bg'), lsGet('overlay.bgView'), lsGet('overlay.gridStep')]), ['21', false, false, 'modslist', 'a b', 'etsuitoku', false, 7], 'preferences');
    const ui = await panel.evaluate(() => JSON.parse(localStorage.getItem('hudini.ui')));
    eq([ui.lw, ui.rw, ui.fs, ui.swap, ui.motion, ui.hideR], [333, 444, 15, true, 'min', true], 'layout');
    console.log('   history rows:', await panel.evaluate(() => winnerRows(state.raffle)));
    // every kind can be opened and drawn
    for(const el of [...got.state.els, got.state.raffle]) await panel.evaluate(id => { select(id); renderAll(); }, el.id);
    // reload: nothing drops on a second start either
    await panel.evaluate(() => { beginChange(); state.vol = 0.42; changed(); commit(); saveScenes(); saveLib(); saveScn(); saveRooms(); }); await sleep(1500);
    await panel.reload(); await panel.waitForFunction(() => window.hudiniReady && !!curRoom()?.k);
    check(await until(() => panel.evaluate(() => state.vol === 0.42 && state.els.length), 15000), 'second start');
    const again = await panel.evaluate(() => JSON.parse(JSON.stringify({ state, scenes, library, scnStore, rooms })));
    eq(diff(byId(want.state.els), byId(again.state.els)), [], 'elements after a second start');
    for(const k of ['scenes', 'library', 'scnStore', 'rooms']) eq(diff(want[k], again[k]), [], k + ' after a second start');
    if(process.env.COMPAT_SHOT) await panel.screenshot({ path:process.env.COMPAT_SHOT + '-' + ver + '.png' });
    await host.stop(); await web.close(); await T.closeBrowser();
  });
}
(async () => {
  if(!OLD.length){ console.log('skipped: set HUDINI_COMPAT_OLD to a checked-out release'); process.exit(0); }
  for(const d of OLD) await run(d);
  process.exit(T.finish());
})();
