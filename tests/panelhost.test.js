// What the panel does with the data of Hudini Host (window.HostInfo, replaced here by a stand-in): the moderator's name,
// the Twitch channel from the Host, the version and beta strips, and the tab asked for in the address.
'use strict';
const T = require('./lib');
const { step, check, eq, until } = T;

// The stand-in keeps its values in sessionStorage, so they survive a reload; window.__host(patch) changes them like the Host would.
function stub(initial){
  const KEY = 'test.host';
  const read = () => { try{ return JSON.parse(sessionStorage.getItem(KEY)) || initial; }catch{ return initial; } };
  let v = read(); const subs = [];
  const H = {
    ready:() => !!v.ready, channel:() => v.channel || '', hostVersion:() => v.host || '', appVersion:() => v.app || '', outdatedMods:() => v.mods || [], mods:() => null, host:() => ({ name:'', live:[] }),
    getName:() => localStorage.getItem('overlay.modName') || '',
    setName:n => { localStorage.setItem('overlay.modName', n); (window.__sent ||= []).push(n); subs.forEach(f => f()); },
    onChange:f => subs.push(f),
  };
  window.__host = patch => { v = { ...v, ...patch }; sessionStorage.setItem(KEY, JSON.stringify(v)); subs.forEach(f => f()); };
  // the panel's own hostinfo.js must not replace the stand-in
  Object.defineProperty(window, 'HostInfo', { configurable:false, get:() => H, set:() => {} });
}

(async () => {
  const web = await T.webServer();
  const url = `${web.url}/panel/moderator.html`;
  const open = async ({ host, store, local, query = '', ...opts } = {}) => {
    const p = await T.newPage('host', { irc:true, app:false, ...opts });
    await p.context().route(/twitch\.tv\//, r => r.fulfill({ body:'', contentType:'text/html' }));
    if(host) await p.addInitScript(stub, host);
    await p.addInitScript(([s, l]) => { try{ if(!sessionStorage.getItem('seeded')){ sessionStorage.setItem('seeded', '1');
      for(const [k, x] of Object.entries(s || {})) localStorage.setItem('store:' + k, JSON.stringify(x));
      for(const [k, x] of Object.entries(l || {})) localStorage.setItem(k, x); } }catch{} }, [store, local]);
    await p.goto(url + query);
    await p.waitForFunction(() => window.hudiniReady && window.Cursors && window.HudiniUI, null, { timeout:15000 });
    return p;
  };
  const shown = (p, sel) => p.isVisible(sel);
  const chat = p => p.evaluate(() => ({ chan:chatChanNow, field:document.getElementById('chatChan').value, ro:document.getElementById('chatChan').readOnly, room:curRoom().chat || '', off:!!curRoom().chatOff }));

  await step('undo and redo are inactive while there is nothing to undo or redo', async () => {
    const p = await open();
    const st = () => p.evaluate(() => [document.getElementById('undoBtn').disabled, document.getElementById('redoBtn').disabled]);
    eq(await st(), [true, true], 'an untouched screen');
    await p.fill('#newText', 'A'); await p.click('#addText');
    eq(await st(), [false, true], 'after a change');
    await p.click('#undoBtn');
    eq([await st(), await p.evaluate(() => state.els.length)], [[true, false], 0], 'undone');
    await p.click('#redoBtn');
    eq([await st(), await p.evaluate(() => state.els.length)], [[false, true], 1], 'redone with the arrow');
    await p.click('#undoBtn'); await p.click('#addText'); await p.fill('#newText', 'B'); await p.click('#addText');
    eq((await st())[1], true, 'a new change drops the redo');
    await p.context().close();
  });

  await step('one button groups the selection and ungroups a selected group', async () => {
    const p = await open();
    for(const t of ['A', 'B', 'C']){ await p.fill('#newText', t); await p.click('#addText'); }
    const btn = () => p.evaluate(() => { const b = document.getElementById('tGroup'); return [b.disabled, b.dataset.mode, b.title, b.querySelectorAll('svg').length]; });
    await p.evaluate(() => select(state.els[0].id));
    eq((await btn()).slice(0, 2), [true, 'group'], 'one element: nothing to group');
    await p.click('#stage', { position:{ x:3, y:3 } }); await p.keyboard.press('Control+KeyA');
    eq(await btn(), [false, 'group', 'Сгруппировать (Ctrl+G)', 1], 'several elements');
    await p.click('#tGroup');
    check(await p.evaluate(() => new Set(state.els.map(e => e.g)).size === 1 && !!state.els[0].g), 'grouped');
    eq(await btn(), [false, 'un', 'Разгруппировать (Ctrl+Shift+G)', 1], 'a selected group: the same button ungroups');
    await p.click('#tGroup');
    check(await p.evaluate(() => state.els.every(e => !e.g)), 'ungrouped');
    eq((await btn())[1], 'group', 'and groups again');
    // a group together with a loose element: grouping makes one group of them
    await p.evaluate(() => { select(state.els[0].id); }); await p.evaluate(() => { msel.add(state.els[1].id); renderAll(); }); await p.click('#tGroup');
    await p.evaluate(() => { msel.add(state.els.find(e => !e.g).id); renderAll(); });
    eq((await btn())[1], 'group', 'a mixed selection is grouped');
    await p.context().close();
  });

  await step('the element actions stay at the top and are inactive without a selection', async () => {
    const p = await open();
    const st = () => p.evaluate(() => { const b = [...document.querySelectorAll('#inspActs button')]; const top = e => e.getBoundingClientRect().top;
      return { n:b.length, off:b.filter(x => x.disabled).length, above:top(document.getElementById('inspActs')) < top(document.getElementById(document.getElementById('insp').hidden ? 'insp-empty' : 'insp')) }; });
    eq(await st(), { n:8, off:8, above:true }, 'nothing selected');
    await p.fill('#newText', 'A'); await p.click('#addText');
    await p.evaluate(() => select(state.els[0].id));
    eq(await st(), { n:8, off:0, above:true }, 'selected');
    eq(await p.evaluate(() => [...document.querySelectorAll('#inspActs button')].map(b => b.id)), ['bigEye', 'flashBtn', 'bCenter', 'bRot0', 'bUp', 'bDown', 'bDup', 'bLib'], 'on stream, show for a while, center, rotation, order, copy, library: no delete tile');
    await p.context().close();
  });

  await step('the settings tab keeps only the data backup; saved rooms appear only when there is more than the session list', async () => {
    const p = await open();
    await p.click('[data-tab=room]');
    for(const id of ['roomNew', 'roomRename', 'roomInvite', 'roomJoin', 'roomRekey', 'roomDel']) check(!(await p.$('#' + id)), id + ' is gone');
    check(await shown(p, '#roomExport') && await shown(p, '#roomImport'), 'backup and restore');
    check(!(await shown(p, '#roomBox')), 'one room: no selector');
    await p.evaluate(async () => { rooms.push(await makeRoom('Old')); saveRooms(); renderRooms(); });
    check(await shown(p, '#roomSel'), 'a room outside the session list: the selector appears');
    await p.context().close();
  });

  await step('a moderator is asked for a name once; the name is saved, sent to the Host and can be changed in the menu', async () => {
    const p = await open({ askName:true, host:{} });
    check(await until(() => shown(p, '#nameDlg')), 'the question');
    await p.fill('#nameIn', '  Anna  '); await p.click('#nameOk');
    eq([await shown(p, '#nameDlg'), await p.evaluate(() => [localStorage.getItem('overlay.modName'), window.__sent])], [false, ['Anna', ['Anna']]], 'saved through HostInfo');
    await p.reload(); await p.waitForFunction(() => window.hudiniReady);
    check(!(await shown(p, '#nameDlg')), 'not asked again');
    await p.click('#moreBtn');
    check((await p.textContent('#nameBtn')).includes('Anna'), 'the menu shows the name');
    await p.click('#nameBtn');
    eq(await p.inputValue('#nameIn'), 'Anna', 'the field holds the name');
    await p.fill('#nameIn', 'Bob'); await p.keyboard.press('Enter');
    eq(await p.evaluate(() => modName()), 'Bob', 'changed');
    await p.context().close();
  });

  await step('the question can be postponed, works without HostInfo and is not asked in the streamer\'s panel', async () => {
    const p = await open({ askName:true });
    check(await until(() => shown(p, '#nameDlg')), 'asked');
    await p.keyboard.press('Escape');
    await p.reload(); await p.waitForFunction(() => window.hudiniReady);
    eq([await shown(p, '#nameDlg'), await p.evaluate(() => modName())], [false, ''], 'postponed');
    await p.evaluate(() => setModName('A<b>\u0001 very long name that does not fit'));
    eq(await p.evaluate(() => [modName(), localStorage.getItem('overlay.modName')]), ['Ab very long name that d', 'Ab very long name that d'], 'cleaned and cut to 24');
    await p.evaluate(() => { localStorage.removeItem('overlay.modName'); localStorage.removeItem('overlay.nameAsked'); document.body.classList.add('streamer-panel'); askNameOnce(); });
    check(!(await shown(p, '#nameDlg')), 'the streamer is not asked');
    await p.context().close();
  });

  await step('the nick of the old cursor field becomes the name', async () => {
    const p = await open({ askName:true, store:{ 'overlay.curName':'OldNick' } });
    eq(await p.evaluate(() => [modName(), lsGet('overlay.curName', ''), !document.getElementById('nameDlg').hidden, !!document.getElementById('curName')]), ['OldNick', '', false, false], 'carried over, nothing to ask');
    await p.context().close();
    const q = await open({ store:{ 'overlay.curName':'OldNick' }, local:{ 'overlay.modName':'Kept' } });
    eq(await q.evaluate(() => modName()), 'Kept', 'an existing name wins');
    await q.context().close();
  });

  await step('an old Host: the channel is typed in the panel as before', async () => {
    const p = await open({ host:{ ready:false, channel:'ignored' } });
    await p.click('[data-tab=chat]');
    check(!(await shown(p, '#chatChanNote')), 'no note');
    await p.fill('#chatChan', 'mychan'); await p.click('#chatBtn');
    eq(await chat(p), { chan:'mychan', field:'mychan', ro:false, room:'mychan', off:false }, 'connected to the typed channel');
    await p.click('#chatBtn');
    eq((await chat(p)).room, '', 'disconnecting forgets it');
    await p.context().close();
  });

  await step('the channel from the Host: read only, connected by itself, also in the chat layer, browser column and preview', async () => {
    const p = await open({ host:{ ready:true, channel:'hostchan' } });
    check(await until(async () => (await chat(p)).chan === 'hostchan'), 'the chat connects');
    eq(await chat(p), { chan:'hostchan', field:'hostchan', ro:true, room:'hostchan', off:false }, 'shown read only');
    await p.click('[data-tab=chat]');
    eq((await p.textContent('#chatChanNote')).trim(), 'Канал задаёт стример', 'the note');
    await p.click('[data-tab=add]'); await p.click('#addChatFeed');
    await p.evaluate(() => select(state.els[0].id));
    eq(await p.evaluate(() => [state.els[0].chan, iChChan.value, iChChan.readOnly, webChan.value, webChan.readOnly, webChatUrl().includes('/hostchan/')]), ['hostchan', 'hostchan', true, 'hostchan', true, true], 'the layer and the browser column');
    eq(await p.evaluate(() => [bgInput.value, document.querySelector('#bgLayer iframe')?.src.includes('channel=hostchan')]), ['hostchan', true], 'an empty preview field shows the channel');
    await p.evaluate(() => window.__host({ channel:'second' }));
    check(await until(async () => (await chat(p)).chan === 'second'), 'a new channel: reconnected');
    eq(await p.evaluate(() => [iChChan.value, bgInput.value]), ['second', 'second'], 'the fields follow');
    // disconnected stays disconnected until asked again
    await p.click('[data-tab=chat]'); await p.click('#chatBtn');
    await p.waitForTimeout(1500);
    eq(await chat(p), { chan:'', field:'second', ro:true, room:'second', off:true }, 'the reader switched the chat off');
    await p.click('#chatBtn');
    eq([(await chat(p)).chan, (await chat(p)).off], ['second', false], 'and on again');
    // own picture and a cleared field are respected
    await p.evaluate(() => applyBg('https://example.invalid/shot.png'));
    await p.evaluate(() => window.__host({ channel:'third' }));
    eq(await p.evaluate(() => bgInput.value), 'https://example.invalid/shot.png', 'a picture link stays');
    await p.evaluate(() => applyBg(''));
    await p.waitForTimeout(1200);
    eq(await p.evaluate(() => [bgInput.value, !!document.querySelector('#bgLayer iframe')]), ['', false], 'a cleared preview stays empty');
    // the channel is gone: the fields can be typed in again
    await p.evaluate(() => window.__host({ channel:'' }));
    eq(await p.evaluate(() => [chatChan.readOnly, iChChan.readOnly, chatChanNote.hidden]), [false, false, true], 'editable, no note without a channel');
    await p.context().close();
  });

  await step('the chat layer follows the Host channel on a connected panel', async () => {
    const host = T.startHost({ OVERLAY_SITE:'off' }); await host.ready();
    const p = await open({ host:{ ready:false }, app:true });
    await p.waitForFunction(() => !!curRoom()?.k);
    await host.api('/api/link', { link:await T.panelLink(p) });
    await T.attach(p, host);
    check(await until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 15000), 'online');
    await p.evaluate(() => { addEl({ type:'chat', chan:'typed', x:16, y:64, fs:2.4, bw:26, bh:55 }); });
    await p.evaluate(() => window.__host({ ready:true, channel:'fromhost' }));
    check(await until(() => p.evaluate(() => state.els[0].chan === 'fromhost'), 8000), 'the layer takes the channel');
    await p.evaluate(() => undo());
    eq(await p.evaluate(() => state.els.length), 0, 'undo of the added layer still works');
    await p.context().close(); await host.stop();
  });

  await step('versions: the moderator is told who has to update; the cross closes the strip', async () => {
    const p = await open({ host:{ ready:true, host:'1.2.0', app:'1.2.0-rc.2' } });
    check(await until(() => shown(p, '#verStrip')), 'shown');
    eq((await p.textContent('#verText')).trim(), 'У стримера Hudini 1.2.0, у тебя 1.2.0-rc.2: обнови пульт', 'newer Host');
    check(await shown(p, '#verUpdate'), 'with a button');
    await p.click('#verClose'); await p.waitForTimeout(1300);
    check(!(await shown(p, '#verStrip')), 'closed');
    await p.evaluate(() => window.__host({ host:'1.1.3' }));
    check(await shown(p, '#verStrip') && !(await shown(p, '#verUpdate')), 'another difference is shown again, without the button');
    eq((await p.textContent('#verText')).trim(), 'У стримера старая версия 1.1.3: некоторые функции могут не работать', 'older Host');
    await p.evaluate(() => window.__host({ host:'1.2.0-rc.2' }));
    check(!(await shown(p, '#verStrip')), 'equal versions: nothing');
    await p.evaluate(() => window.__host({ host:'' }));
    check(!(await shown(p, '#verStrip')), 'unknown version: nothing');
    eq(await p.evaluate(() => [['1.2.0-rc.10', '1.2.0-rc.9'], ['1.2.0', '1.2.0-rc.9'], ['1.10.0', '1.9.9'], ['1.2.0-rc.1', '1.2.0-rc.1'], ['junk', '1.0.0']].map(([a, b]) => cmpVer(a, b))), [1, 1, 1, 0, 0], 'version order');
    await p.context().close();
  });

  await step('versions: the streamer sees the moderators with an old version, names as text', async () => {
    const p = await open({ host:{ ready:true, host:'1.2.0', app:'1.2.0', mods:[] } });
    await p.evaluate(() => { document.body.classList.add('streamer-panel'); window.__host({ mods:[{ name:'<img src=x onerror=1>', ver:'1.1.3' }, { name:'', ver:'1.2.0-rc.1' }] }); });
    check(await until(() => shown(p, '#verStrip')), 'shown');
    eq((await p.textContent('#verText')).trim(), 'Старая версия Hudini у модераторов: <img src=x onerror=1> (1.1.3), Модератор (1.2.0-rc.1)', 'the list');
    eq(await p.evaluate(() => document.querySelectorAll('#verStrip img').length), 0, 'no markup');
    await p.evaluate(() => window.__host({ mods:[] }));
    check(!(await shown(p, '#verStrip')), 'nobody old: gone');
    await p.context().close();
  });

  await step('beta strip: closed until the restart or hidden until the next version', async () => {
    const p = await open({ host:{ ready:true, app:'1.2.0-rc.2' } });
    check(await until(() => shown(p, '#betaStrip')), 'a beta version');
    eq(await p.getAttribute('#betaStrip a', 'href'), 'https://t.me/Hudini_DEV', 'the report link');
    await p.click('#betaClose');
    await p.reload(); await p.waitForFunction(() => window.hudiniReady); await p.waitForTimeout(1300);
    check(!(await shown(p, '#betaStrip')), 'closed in this run');
    await p.evaluate(() => window.__host({ app:'1.2.0-rc.3' }));
    check(await shown(p, '#betaStrip'), 'the next version shows it again');
    await p.click('#betaNever');
    await p.evaluate(() => sessionStorage.removeItem('overlay.betaClosed'));
    await p.reload(); await p.waitForFunction(() => window.hudiniReady); await p.waitForTimeout(1300);
    check(!(await shown(p, '#betaStrip')), 'not shown again for this version');
    await p.evaluate(() => window.__host({ app:'1.2.0' }));
    check(!(await shown(p, '#betaStrip')), 'a release has no strip');
    await p.context().close();
    const q = await open();
    check(!(await shown(q, '#betaStrip')) && !(await shown(q, '#verStrip')), 'without HostInfo there are no strips');
    await q.context().close();
  });

  await step('long explanations are behind a "?": hover shows, a click keeps, nothing folds or ticks', async () => {
    const p = await open();
    await p.click('[data-tab=chat]');
    eq(await p.evaluate(() => [...document.querySelectorAll('[data-pane=chat] .k-hint:not(.hostnote)')].filter(n => n.offsetParent && (n.textContent.includes('аккаунт') || n.textContent.includes('серверов'))).length), 0, 'the long hints are gone from the tab');
    const q = '[data-pane=chat] .phead .k-q';
    await p.waitForTimeout(500);   // the tab may still be settling, and a scroll closes an open hint
    await p.hover(q);
    check((await p.textContent('#tipPop')).includes('без входа в аккаунт'), 'hover shows the text');
    await p.mouse.move(700, 500); await p.waitForTimeout(400);
    check(!(await p.$('#tipPop')), 'and it goes away');
    await p.click(q); await p.mouse.move(700, 500); await p.waitForTimeout(400);
    check(await shown(p, '#tipPop'), 'a click keeps it');
    await p.keyboard.press('Escape');
    check(!(await p.$('#tipPop')), 'Escape closes');
    await p.click('[data-fold="chat.emotes"] .k-q');
    eq(await p.evaluate(() => [document.querySelector('[data-fold="chat.emotes"]').open, !!document.getElementById('tipPop')]), [false, true], 'in the header of a card: the card stays closed');
    await p.mouse.click(700, 500);
    await p.click('[data-tab=raffle]'); await p.click('#gNew [data-v=wheel]'); await p.evaluate(() => { gMore1.closest('details[data-step]').open = true; gMore1.open = true; });
    await p.click('#gMore1 [data-gshow="src-list,src-one"] .k-q');
    eq(await p.evaluate(() => [gMore1.open, document.querySelectorAll('#tipPop > span').length]), [true, 2], 'in the giveaway tab: two paragraphs, the block stays as it was');
    await p.mouse.click(700, 500);
    check(!(await p.$('#tipPop')), 'a click elsewhere closes');
    await p.click('[data-tab=add]');
    await p.click('#bgCard>summary');
    await p.click('#bcBgViewRow .k-q');
    eq(await p.evaluate(() => [bcBgView.checked, !!document.getElementById('tipPop')]), [true, true], 'in a label: the tick stays');
    eq(await p.evaluate(() => { const t = helpTip('Проверка', { kit:true }); return [t.className, t.querySelector('.htip-text').textContent]; }), ['k-help', 'Проверка'], 'helpTip(text)');
    await p.context().close();
    const en = await open({ lang:'en' });
    await en.click('[data-tab=chat]'); await en.hover(q);
    check(!/[А-Яа-я]/.test(await en.textContent('#tipPop')), 'translated: ' + await en.textContent('#tipPop'));
    await en.context().close();
  });

  await step('the tab can be asked for in the address, at the start and while the window is open', async () => {
    const tab = p => p.evaluate(() => [document.querySelector('#tabs button.on').dataset.tab, !document.querySelector('section[data-pane="raffle"]').hidden, location.search + location.hash]);
    const p = await open({ query:'?tab=raffle', store:{ 'overlay.tab':'sound' } });
    eq(await tab(p), ['raffle', true, ''], '?tab=raffle');
    await p.click('[data-tab=add]'); await p.click('#hideLBtn');
    await p.evaluate(() => { location.hash = 'tab=raffle'; });
    check(await until(() => shown(p, 'section[data-pane="raffle"]')), '#tab=raffle opens the tab and the hidden panel');
    eq(await tab(p), ['raffle', true, ''], 'the address is clean again');
    await p.click('[data-tab=add]'); await p.evaluate(() => { location.hash = 'tab=raffle'; });
    check(await until(() => shown(p, 'section[data-pane="raffle"]')), 'asked a second time');
    await p.evaluate(() => { location.hash = 'tab=nosuch'; }); await p.waitForTimeout(200);
    eq((await tab(p))[0], 'raffle', 'an unknown name changes nothing');
    await p.context().close();
    const q = await open({ query:'?tab=raffle', tour:true });
    check(await until(() => shown(q, '#tour')), 'the first-run tour');
    await q.click('#tourNext'); await q.click('#tourSkip');
    if(await q.$('#tourMute')) await q.click('#tourMute');
    check(await until(() => shown(q, 'section[data-pane="raffle"]')), 'after the tour the asked tab is back');
    await q.context().close();
  });

  await T.closeBrowser(); await web.close();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
