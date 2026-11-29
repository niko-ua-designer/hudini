// Behaviour that is easy to lose: one way to connect (the streamer's code), «Clear all» and scenes with a chat giveaway,
// one question before a case or a roulette is removed, a name for every CS2 element, the streamer's panel without
// password offers and the Host window after the OBS dock buttons.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel: p, widget: wid, web } = S;
  // every question of the panel is recorded; __answer decides it
  // the giveaway questions are the panel's own dialog: it is read and answered the same way
  await p.evaluate(() => { window.__asked = []; window.__answer = true; window.confirm = t => { __asked.push(t); return __answer; };
    new MutationObserver(() => { const d = document.querySelector('dialog.k-dialog[open]'); if(!d || d._seen) return; d._seen = true; __asked.push(d.textContent); d.querySelectorAll('.k-row .k-btn')[__answer ? 1 : 0].click(); }).observe(document.body, { childList: true }); });
  const asked = async () => { await sleep(150); return p.evaluate(() => __asked.splice(0)); };
  const answer = v => p.evaluate(v => { __answer = v; __asked.length = 0; }, v);
  const screen = () => p.evaluate(() => ({ els: state.els.map(e => e.type), raffle: state.raffle && { id: state.raffle.id, phase: state.raffle.phase, in: rafEntries(state.raffle.id).size } }));
  const onStream = () => wid.evaluate(() => [document.querySelectorAll('.el .txt').length, document.querySelectorAll('.el .raf').length]);
  const reset = () => p.evaluate(() => { beginChange(); state.els = []; state.raffle = null; selectedId = null; msel.clear(); commit(); });
  // a text and a giveaway with entrants
  const setup = async (phase = 'closed', names = ['alice', 'bob'], extra = {}) => { await reset(); await p.evaluate(([phase, names, extra]) => {
    addText('HELLO'); addRaffle(); const r = state.raffle; for(const n of names) rafEntries(r.id).set(n, { user: n, color: '#ffffff', sub: false }); rafSave(r.id);
    beginChange(); Object.assign(r, { n: names.length, phase }, extra); commit(); }, [phase, names, extra]); await answer(true); };

  await step('the only way to connect is the code of the streamer', async () => {
    await p.click('#moreBtn');
    eq(await p.locator('#moreMenu input').count(), 0, 'no link field under «More»');
    await p.click('#moreBtn');
    const all = await p.evaluate(() => document.getElementById('moreMenu').textContent + document.getElementById('hostTip').textContent + document.getElementById('moreBtn').title);
    check(/Скопировать код/.test(all) && /Сессии/.test(all) && !/отправ\S* ссылку|ссылка для (стримера|Hudini)/i.test(all), 'the steps speak about the code', all.replace(/\s+/g, ' '));
    await p.evaluate(() => HudiniUI.tour(0));
    const tour = [];
    for(let i = 0; i < 14 && await p.$('#tour'); i++){ tour.push(await p.textContent('#tourBox p')); if(await p.$('#tourMute')) await p.click('#tourMute'); else await p.click('#tourNext'); }
    check(tour.some(t => /присылает тебе код/.test(t)) && !tour.some(t => /ссылку стримеру/.test(t)), 'the tour step about the connection too', tour);
  });

  await step('«Clear all» with a giveaway: asked when it has entrants, removed from the stream, undo brings everything back', async () => {
    await setup();
    check(await until(async () => JSON.stringify(await onStream()) === '[1,1]'), 'the text and the giveaway are on stream', await onStream());
    await answer(false); await p.evaluate(() => document.getElementById('clearAll').click());
    eq([(await asked()).length, (await screen()).els, !!(await screen()).raffle], [1, ['text'], true], '«no» changes nothing');
    await answer(true); await p.evaluate(() => document.getElementById('clearAll').click());
    eq([(await asked()).length, await screen()], [1, { els: [], raffle: null }], '«yes» clears the giveaway too');
    check(await until(async () => JSON.stringify(await onStream()) === '[0,0]'), 'and it leaves the stream', await onStream());
    await p.evaluate(() => undo());
    eq(await screen(), { els: ['text'], raffle: { id: 'raffle', phase: 'closed', in: 2 } }, 'undo: the screen and the entrants are back');
    check(await until(async () => JSON.stringify(await onStream()) === '[1,1]'), 'on stream again');
    await p.evaluate(() => redo());
    eq(await screen(), { els: [], raffle: null }, 'redo clears again');
    await p.evaluate(() => addRaffle());
    eq((await screen()).raffle?.in, 0, 'a new giveaway starts without the old entrants');
    await p.evaluate(() => { undo(); undo(); });
    eq((await screen()).raffle, { id: 'raffle', phase: 'closed', in: 2 }, 'two steps back: the old giveaway still has its entrants');
    // a second round: the other id
    const clear = async () => { await p.evaluate(() => document.getElementById('clearAll').click()); await until(() => p.evaluate(() => !state.raffle && !state.els.length)); };
    await clear();
    await p.evaluate(() => { addRaffle(); rafEntries(state.raffle.id).set('carl', { user: 'carl', color: '#ffffff', sub: false }); state.raffle.n = 1; });
    await clear();
    await p.evaluate(() => addRaffle());
    eq((await screen()).raffle?.in, 0, 'also empty after clearing twice');
    await p.evaluate(() => { undo(); undo(); });
    eq((await screen()).raffle?.in, 1, 'and the previous one comes back with its entrant');
    await reset(); await p.evaluate(() => { addRaffle(); beginChange(); rafReset(state.raffle); commit(); }); await answer(false);
    await p.evaluate(() => document.getElementById('clearAll').click());
    eq([(await asked()).length, await screen()], [0, { els: [], raffle: null }], 'only an empty giveaway on screen: cleared without a question');
  });

  await step('undo does not fire the timers that ran out while the giveaway was away', async () => {
    await setup('collect', ['alice'], { closeAt: Date.now() + 700 });
    await p.evaluate(() => document.getElementById('clearAll').click()); await sleep(1100);
    await p.evaluate(() => undo()); await sleep(900);
    eq((await screen()).raffle, { id: await p.evaluate(() => state.raffle.id), phase: 'closed', in: 1 }, 'the collection is over, nothing spins by itself');
    await p.evaluate(() => redo()); eq((await screen()).raffle, null, 'redo still works');
    // the time to answer runs out while the giveaway is off the screen
    await setup('spin', ['alice', 'bob'], { confirm: 30, winner: 'alice', wlogin: 'alice', spinAt: Date.now() - 20000, cUntil: Date.now() + 1500, ok: false, winners: [] });
    await p.evaluate(() => document.getElementById('clearAll').click()); await sleep(3500);
    await p.evaluate(() => undo()); await sleep(1500);
    eq(await p.evaluate(() => [state.raffle.winner, state.raffle.cUntil > Date.now() + 20000]), ['alice', true], 'the winner gets the time to answer again, no re-spin');
  });

  await step('a scene replaces the giveaway too; adding on top and scenarios keep it', async () => {
    await reset(); await p.evaluate(() => { addText('SCENE'); scenes[room] = [{ name: 'S1', els: snapshotEls() }]; saveScenes(); renderScenes(); });
    await p.click('#tabs [data-tab=scenes]');
    await setup(); await answer(false); await p.click('#sceneList .scene .name');
    eq([(await asked()).length, !!(await screen()).raffle], [1, true], '«no» keeps the screen');
    eq(await p.evaluate(() => state.els[0].text), 'HELLO', 'the scene is not applied');
    await answer(true); await p.click('#sceneList .scene .name', { modifiers: ['Shift'] });
    eq([(await asked()).length, (await screen()).els.length, !!(await screen()).raffle], [0, 2, true], 'Shift+click adds on top and keeps the giveaway');
    await p.click('#sceneList .scene .name');
    eq([(await asked()).length, await screen()], [1, { els: ['text'], raffle: null }], '«yes»: only the scene remains');
    await p.evaluate(() => undo());
    eq((await screen()).raffle, { id: await p.evaluate(() => state.raffle.id), phase: 'closed', in: 2 }, 'undo returns the giveaway with its entrants');
    await answer(true); await p.evaluate(() => runAction({ t: 'scene', scene: 'S1' }, {}));
    eq([(await asked()).length, !!(await screen()).raffle], [0, true], 'a scenario cannot ask: a giveaway with entrants stays');
    await p.evaluate(() => { beginChange(); rafReset(state.raffle); commit(); }); await p.evaluate(() => runAction({ t: 'scene', scene: 'S1' }, {}));
    eq((await screen()).raffle, null, 'an empty one goes with the screen');
  });

  await step('a case and a wheel: the same single question on every way of removing them', async () => {
    await p.click('#tabs [data-tab=add]');
    const add = async fn => { await reset(); await p.evaluate(fn => { window[fn](); document.activeElement.blur(); }, fn); };
    const ways = { 'the trash in the layers':() => p.click('#layers .layer button[data-act=del]'), 'the toolbar':() => p.click('#tDel'),
      'the inspector':() => p.click('#bDel'), 'the Del key':() => p.keyboard.press('Delete'), 'Backspace':() => p.keyboard.press('Backspace') };
    for(const [fn, q] of [['addRoulette', /Удалить розыгрыш\?/], ['addCase', /Удалить розыгрыш\?/]]) for(const [name, way] of Object.entries(ways)){
      await add(fn);
      await answer(false); await way(); const a = await asked();
      check(a.length === 1 && q.test(a[0]) && (await screen()).els.length === 1, `${fn}, ${name}: asked once, «no» keeps it`, a);
      await answer(true); await way();
      eq([(await asked()).length, (await screen()).els.length], [1, 0], `${fn}, ${name}: «yes» removes it`);
    }
    await add('addRoulette'); await p.click('#tabs [data-tab=raffle]'); await p.evaluate(() => { document.querySelector('#gRoot details[data-step="4"]').open = true; });
    await answer(false); await p.click('#gDelete'); const a = await asked();
    check(a.length === 1 && /Удалить розыгрыш\?/.test(a[0]) && (await screen()).els.length === 1, 'the button in the tab asks the same', a);
    await answer(true); await p.click('#gDelete'); eq([(await asked()).length, (await screen()).els.length], [1, 0], 'and removes');
    await add('addRoulette'); await p.evaluate(() => { addCase(); addText('x'); msel.clear(); state.els.forEach(e => msel.add(e.id)); selectedId = state.els[0].id; renderAll(); document.activeElement.blur(); });
    await answer(false); await p.keyboard.press('Delete'); eq([(await asked()).length, (await screen()).els.length], [1, 3], 'a selection with them: one question for all');
    await add('addRoulette'); await p.evaluate(() => { beginChange(); state.els[0].g = 'g1'; commit(); addText('x'); beginChange(); state.els[1].g = 'g1'; commit(); });
    await answer(false); await p.click('#layers .layer.folder button[data-act=del]'); eq([(await asked()).length, (await screen()).els.length], [1, 2], 'a folder with a roulette asks too');
    await add('addRoulette'); await answer(false);
    await p.evaluate(() => document.dispatchEvent(new ClipboardEvent('cut', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true })));
    eq([(await asked()).length, (await screen()).els.length], [0, 0], 'cutting does not ask: the element is in the clipboard');
    await reset(); await p.evaluate(() => addText('plain')); await answer(false); await p.click('#tDel');
    eq([(await asked()).length, (await screen()).els.length], [0, 0], 'other elements are removed at once');
  });

  await step('every kind of CS2 element has a name in the layers', async () => {
    await reset();
    const names = await p.evaluate(() => CS2_VIEWS.map(view => elName({ type: 'cs2', view, side: 'both' })));
    eq(names.filter(n => /undefined/.test(n) || n === 'CS2 · '), [], 'no «undefined»');
    eq(new Set(names).size, names.length, 'and all different');
    const en = await T.newPage('names-en', { lang: 'en' });
    await en.goto(`${web.url}/panel/moderator.html`); await en.waitForFunction(() => window.hudiniReady);
    eq(await en.evaluate(names => names.map(n => HudiniI18n.t(n)).filter(n => /[А-Яа-я]/.test(n)), names), [], 'all of them are translated');
    await en.context().close();
  });

  await step('texts: the keys list knows redo, the help counts seven permissions', async () => {
    check(/Ctrl\+Y\s*вернуть/.test(await p.textContent('section[data-pane=room] .keys')), 'Ctrl+Y in the keys list');
    eq(await p.evaluate(() => /дважды/.test(document.body.textContent)), false, 'no «counted twice» warning');
    await p.evaluate(() => HudiniUI.openHelp('perms')); await p.waitForSelector('#hd-perms p');
    const help = await p.evaluate(() => Object.entries(HUDINI_HELP).map(([l, h]) => [l, h.sections.map(s => s[2]).join(' ')]));
    for(const [l, t] of help) check(/Семь переключателей|Seven switches|Сім перемикачів|Sieben Schalter/.test(t) && !/дважды|counted twice|двічі\.|doppelt gezählt|ползунками в Hudini|sliders in Hudini|повзунками в Hudini|Reglern in Hudini/.test(t), `help (${l}) is up to date`);
  });

  // ---------- a Host with its own room: its streamer panel and its window ----------
  const PORT = T.PORTS.host + 60;
  const host = T.startHost({ OVERLAY_PORT: String(PORT), OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: web.url }); await host.ready();
  await host.api('/api/ui', { tourDone: true }); await host.api('/api/notice', { id: 'room' });
  const own = await T.newPage('streamer', { app: false, w: 1440, h: 900 });
  await own.addInitScript(() => localStorage.removeItem('store:overlay.vaultWarn'));
  const k = await host.api('/api/streamer/open', {});
  await own.goto(`${k.url}?streamer=1#hk=${k.key}&port=${k.port}`);
  await until(async () => (await own.getAttribute('#status', 'class')).includes('ok'), 15000);
  const popup = () => own.$$eval('#connPop dl > *', n => n.map(x => x.textContent));

  await step('the streamer panel offers no password', async () => {
    eq(await own.isVisible('#vaultWarn'), false, 'no warning card');
    await own.click('#moreBtn');
    eq([await own.isVisible('#passBtn'), await own.isVisible('#lockBtn'), await own.isVisible('#clearAll')], [false, false, true], 'nothing about the password under «More»');
    check(!/парол/i.test(await own.getAttribute('#moreBtn', 'title')), 'nor in the hint of the button');
    await own.click('#moreBtn');
    await own.evaluate(() => { vaultPass = 'secret1'; renderLockBtns(); });
    await own.click('#moreBtn'); eq(await own.isVisible('#passBtn'), true, 'a password that is already set can still be changed or removed'); await own.click('#moreBtn');
    await own.evaluate(() => { vaultPass = null; renderLockBtns(); });
  });

  await step('the streamer sees OBS and the moderators in the connection details', async () => {
    await own.click('#status');
    eq(await popup(), ['OBS', 'не видно', 'Модераторы', 'пока никого'], 'nobody yet');
    const obs = await T.newPage('widget2', { w: 1920, h: 1080 });
    await obs.goto((await host.api('/api/status')).obsLink);
    check(await until(async () => (await popup())[1] === 'виден · 1920×1080', 10000), 'OBS appears while the popup is open', await popup());
    const code = (await host.code()).data;
    const mod = await T.newPage('mod2');
    await mod.addInitScript(s => { localStorage.setItem('hudini.modName', 'x'); const st = JSON.parse(localStorage.getItem('fake.store') || '{}'); st['app.sessions'] = [s]; st['overlay.modName'] = 'Вася'; localStorage.setItem('fake.store', JSON.stringify(st)); localStorage.setItem('overlay.modName', 'Вася'); },
      { id: code.room, name: 'streamer', pass: code.pass, fp: code.fp, addrs: [{ h: '127.0.0.1', port: host.modPort, net: 'lan' }], k: code.k, p: code.p, s: code.s, pinned: false, added: Date.now(), last: 0, lastNet: '' });
    await mod.goto(`${web.url}/panel/moderator.html?session=${code.room}`);
    check(await until(async () => (await popup())[3] === 'Вася', 15000), 'the moderator appears by name', await popup());
    await host.api('/api/control', { action: 'pause' });
    check(await until(async () => /пауз/.test((await popup()).join(' ')), 8000), 'a pause is shown', await popup());
    await host.api('/api/control', { action: 'resume' });
    await until(async () => (await mod.getAttribute('#status', 'class')).includes('ok'), 15000);
    await mod.click('#status'); await sleep(200);
    check((await mod.$$eval('#connPop dt', n => n.map(x => x.textContent))).includes('Задержка'), 'the moderator keeps the network details');
    await mod.context().close(); await obs.context().close();
  });

  await step('the Host window shows what the dock buttons switched off, with a way back', async () => {
    const obs = await T.newPage('widget3', { w: 1920, h: 1080 });
    await obs.goto((await host.api('/api/status')).obsLink);
    const ui = await T.newPage('ui', { app: false, w: 980, h: 760 });
    await ui.goto(`${host.admin}/auth?t=${host.token}`); await ui.waitForURL(u => new URL(u).pathname === '/');
    const view = () => ui.evaluate(() => ({ hero: heroTitle.textContent, on: modsOn.checked, tag: modsClosed.hidden ? '' : modsClosed.textContent, bars: ['stHidden', 'stPaused', 'stMedia'].filter(id => !document.getElementById(id).hidden) }));
    check(await until(async () => (await view()).hero === 'Всё готово к стриму', 12000), 'ready at first', await view());
    eq(await view(), { hero: 'Всё готово к стриму', on: true, tag: '', bars: [] }, 'no strips');
    for(const [action, bar] of [['hide', 'stHidden'], ['pause', 'stPaused'], ['mediaoff', 'stMedia']]){
      await host.api('/api/control', { action });
      check(await until(async () => (await view()).bars.join() === bar), `${action}: its strip`, await view());
      eq((await view()).hero, 'Кое-что выключено', `${action}: no «ready to stream»`);
      eq([(await view()).on, (await view()).tag], action === 'pause' ? [false, 'пауза'] : [true, ''], `${action}: the moderators switch tells the truth`);
      await ui.click('#nav [data-go="rights"]'); check(await ui.isVisible('#' + bar), 'seen from another section too');
      eq(await ui.evaluate(() => perm_cam.closest('.k-tg').classList.contains('over')), action === 'mediaoff', 'the stream permissions are dimmed only while the streams are off');
      await ui.click(`#${bar} button`);
      check(await until(async () => (await view()).bars.length === 0 && (await view()).hero === 'Всё готово к стриму'), `${action}: «Restore» brings it back`, await view());
      const c = (await host.api('/api/status')).ctl;
      eq([c.hidden, c.paused, c.mediaOff], [false, false, false], 'in the program too');
      await ui.click('#nav [data-go="home"]');
    }
    // the switch itself ends a pause, and opens a closed entrance with it
    await host.api('/api/mods', { on: false }); await host.api('/api/control', { action: 'pause' });
    check(await until(async () => (await view()).tag === 'пауза'), 'paused');
    await ui.click('#codeCard label.k-tg');
    check(await until(async () => { const s = await host.api('/api/status'); return s.modsOn && !s.ctl.paused; }), 'switching it on lets the moderators in');
    check(await until(async () => (await view()).on && (await view()).tag === ''), 'and the window agrees', await view());
    await ui.click('#codeCard label.k-tg');
    check(await until(async () => (await view()).tag === 'вход закрыт' && /вход модераторам закрыт/.test(await ui.textContent('#heroSub'))), 'a closed entrance is named in the status line', await view());
    await ui.context().close(); await obs.context().close();
  });

  await host.stop(); await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
