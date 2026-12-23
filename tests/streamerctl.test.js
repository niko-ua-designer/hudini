// Стример решает сам: права модераторов (настройки Hudini Host), быстрые выключатели и глазики в доке OBS.
// Главная защита на стороне стримера: виджет не показывает запрещённое, что бы ни прислал пульт.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel, widget, host } = S;
  // opacity of each widget node by element id ('' while it fades in)
  const shown = () => widget.evaluate(() => Object.fromEntries([...nodes].map(([id, n]) => [id, n.style.opacity !== '0'])));
  const put = els => panel.evaluate(els => { for(const e of els){ const x = sanitizeEl(e); if(x) state.els.push(x); } renderAll(); publishNow(1); }, els);
  const perms = p => host.api('/api/perms', { perms: p });

  await step('setup: text, picture, poll and video on the screen', async () => {
    await put([{ id: 'tx1', type: 'text', text: 'всегда' }, { id: 'im1', type: 'image', src: 'https://example.com/a.png' }, { id: 'po1', type: 'poll', title: 'Карта?', opts: ['A', 'B'] }, { id: 'vi1', type: 'video', src: 'https://example.com/a.mp4' }, { id: 'ro1', type: 'roulette' }]);
    const s = await until(async () => { const s = await shown(); return s.tx1 && s.im1 && s.po1 && s.vi1 && s; });
    check(s, 'all four are on stream: ' + JSON.stringify(await shown()));
    eq((await host.api('/api/status')).perms, { av: true, web: true, fx: true, games: true, cam: false, screen: false, mic: false }, 'everything is allowed by default, except camera, screen and microphone');
  });

  await step('«Кейсы, розыгрыши, опросы, CS2» off: the poll leaves the stream, the panel hides the tiles', async () => {
    const r = await perms({ games: false });
    eq(r.perms.games, false, 'saved');
    check(await until(async () => { const s = await shown(); return !s.po1 && s.tx1 && s.im1; }), 'poll is hidden on stream, the rest stays: ' + JSON.stringify(await shown()));
    check(await widget.evaluate(() => blockedEl({ id: 'ro1', type: 'roulette' })), 'the roulette is blocked while games are off');
    check(await widget.evaluate(() => nodes.get('ro1')?._el?.hidden === true), 'the roulette on stream is hidden (and silent)');
    check(await until(() => panel.evaluate(() => document.querySelector('[data-add="poll"]').classList.contains('perm-off') && document.querySelector('[data-tab="raffle"]').classList.contains('perm-off'))), 'poll tile and the giveaways tab are hidden in the panel');
    check(/кейсы, розыгрыши, опросы, CS2/.test(await panel.textContent('#permNote')), 'the panel says what the streamer turned off: ' + await panel.textContent('#permNote'));
    check(await panel.evaluate(() => nodes.get('po1').classList.contains('host-off') && !nodes.get('tx1').classList.contains('host-off')), 'the poll on the panel canvas is marked');
    const cfgFile = JSON.parse(fs.readFileSync(path.join(host.dir, 'overlay-host.json'), 'utf8'));
    eq(cfgFile.perms.games, false, 'kept in the Host settings');
    check(/Moderator permissions: cases, giveaways, polls, CS2 — denied/.test(host.log()), 'the change is in the log');
  });

  await step('a moderator cannot publish the perms topic', async () => {
    // a second connection with the moderator's password (a rejected publish drops the connection)
    await panel.evaluate(async () => {
      const c = mqttClient(homeInfo.url, 'x', { username: 'mod', password: homeInfo.pass });
      await new Promise(r => c.on('connect', r));
      c.publish(topics(room).base + '/perms', await sealJSON(KEYS, { av: true, web: true, fx: true, games: true }, false), { qos: 0, retain: true });
      await new Promise(r => setTimeout(r, 300)); c.end(true);
    });
    await sleep(800);
    eq(await widget.evaluate(() => PERMS.games), false, 'widget still has games off');
    check(!(await shown()).po1, 'the poll stays hidden');
  });

  await step('«Сайты и файлы» off hides pictures; «Звуки и видео» off hides video and mutes sounds', async () => {
    await perms({ web: false, av: false });
    check(await until(async () => { const s = await shown(); return !s.im1 && !s.vi1 && s.tx1; }), 'picture and video are hidden');
    check(await until(() => panel.evaluate(() => document.getElementById('addUrl').closest('[data-permrow]').classList.contains('perm-off') && document.getElementById('playSound').classList.contains('perm-off'))), 'link, file and sound buttons are hidden in the panel');
    await widget.evaluate(() => { window.__snd = 0; const A = window.Audio; window.Audio = function(...a){ window.__snd++; return new A(...a); }; });
    await panel.evaluate(() => sendFx({ type: 'sound', src: 'https://example.com/a.mp3', vol: 0.5 }));
    await sleep(800);
    eq(await widget.evaluate(() => window.__snd), 0, 'a sound from the panel does not play');
    await perms({ av: true });
    check(await until(async () => { await panel.evaluate(() => sendFx({ type: 'sound', src: 'https://example.com/a.mp3', vol: 0.5 })); return widget.evaluate(() => window.__snd > 0); }, 8000, 600), 'with sounds allowed again it plays');
    check(await until(async () => (await shown()).vi1), 'video is back');
  });

  await step('«Чат, рисование, эффекты» off: confetti and shake do not run', async () => {
    await perms({ fx: false });
    await panel.evaluate(() => sendFx({ type: 'confetti' }));
    await sleep(800);
    eq(await widget.evaluate(() => StageFx.flying()), 0, 'no confetti on stream');
    await perms({ fx: true });
    check(await until(async () => { await panel.evaluate(() => sendFx({ type: 'confetti' })); return widget.evaluate(() => StageFx.flying() > 0); }, 8000, 600), 'confetti runs when allowed');
  });

  await step('all back on: everything returns', async () => {
    await perms({ av: true, web: true, fx: true, games: true });
    check(await until(async () => { const s = await shown(); return s.tx1 && s.im1 && s.po1 && s.vi1; }), 'all four are on stream again');
    check(await until(() => panel.evaluate(() => !document.getElementById('permNote') && !document.querySelector('.perm-off'))), 'the panel shows every button again');
  });

  // the dock in OBS calls this from http://localhost:<port> without the management cookie
  const control = async body => { const r = await fetch(host.base + '/api/control', { method: 'POST', headers: { origin: host.base, 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };

  await step('quick switches in the dock: chat and CS2-HUD off on stream right now', async () => {
    await put([{ id: 'ms1', type: 'msg', user: 'viewer', text: 'привет' }, { id: 'cs1', type: 'cs2', view: 'card' }]);
    check(await until(async () => { const s = await shown(); return s.ms1 && s.cs1; }), 'message and CS2 are on stream');
    const r = await control({ action: 'off', key: 'chat', on: true });
    eq([r.status, r.ctl?.off?.chat], [200, true], 'chat is switched off');
    await control({ action: 'off', key: 'cs2', on: true });
    check(await until(async () => { const s = await shown(); return !s.ms1 && !s.cs1 && s.tx1; }), 'message and CS2 leave the stream, text stays: ' + JSON.stringify(await shown()));
    check(await until(() => panel.evaluate(() => nodes.get('ms1').classList.contains('host-off') && /выключено на стриме/.test(nodes.get('cs1').textContent))), 'the panel marks them as off on stream');
    check(/Стример выключил на стриме: чат, CS2-HUD/.test(await panel.textContent('#permNote')), 'the panel says which switches are off: ' + await panel.textContent('#permNote'));
    eq(JSON.parse(fs.readFileSync(path.join(host.dir, 'overlay-host.json'), 'utf8')).ctlOff.chat, true, 'switches survive a restart (kept in the settings)');
    check(/Streamer turned off on stream: chat/.test(host.log()), 'logged');
    eq((await control({ action: 'off', key: 'evil', on: true })).status, 400, 'unknown switch → 400');
    const foreign = await fetch(host.base + '/api/control', { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: JSON.stringify({ action: 'off', key: 'fx', on: true }) });
    eq(foreign.status, 403, 'another site cannot flip a switch');
  });

  await step('quick switches: sounds and effects off', async () => {
    await control({ action: 'off', key: 'sound', on: true }); await control({ action: 'off', key: 'fx', on: true });
    await until(() => widget.evaluate(() => OFF.sound && OFF.fx));
    await until(() => widget.evaluate(() => StageFx.flying() === 0), 12000);   // confetti of the step above has fallen
    const before = await widget.evaluate(() => window.__snd);
    await panel.evaluate(() => { sendFx({ type: 'sound', src: 'https://example.com/b.mp3', vol: 0.5 }); sendFx({ type: 'confetti' }); });
    await sleep(1000);
    eq(await widget.evaluate(() => [window.__snd, StageFx.flying()]), [before, 0], 'no sound and no confetti');
    for(const key of ['chat', 'cs2', 'sound', 'fx']) await control({ action: 'off', key, on: false });
    check(await until(async () => { const s = await shown(); return s.ms1 && s.cs1; }), 'message and CS2 are back');
    check(await until(async () => { await panel.evaluate(() => sendFx({ type: 'sound', src: 'https://example.com/b.mp3', vol: 0.5 })); return widget.evaluate(b => window.__snd > b, before); }, 8000, 600), 'sounds play again');
    check(await until(() => panel.evaluate(() => !document.getElementById('permNote'))), 'the panel note is gone');
  });

  await step('«Звук модераторов»: turns down the moderator\'s screen and microphone on stream, not the streamer\'s', async () => {
    await perms({ screen: true, mic: true });
    await put([{ id: 'snm', type: 'stream', owner: 'modA', kind: 'screen', sound: true, vol: 0.8 }, { id: 'smi', type: 'stream', owner: 'modA', kind: 'mic', sound: true, vol: 1 }, { id: 'sns', type: 'stream', owner: 'streamer', kind: 'screen', sound: true, vol: 0.8 }]);
    const vols = () => widget.evaluate(() => ['snm', 'smi', 'sns'].map(id => Math.round((nodes.get(id)?.querySelector('video').volume ?? -1) * 100)));
    const are = async (want, msg) => { await until(async () => String(await vols()) === String(want)); eq(await vols(), want, msg); };
    await are([80, 100, 80], 'the layers\' own volume at first');
    const r = await control({ action: 'modvol', value: 25 });
    eq([r.status, r.ctl?.modVol], [200, 25], 'saved');
    await are([20, 25, 80], 'multiplied for the moderator only');
    await panel.evaluate(() => { state.vol = 0.5; publishNow(1); });
    await are([10, 13, 40], 'on top of the master volume');
    eq(JSON.parse(fs.readFileSync(path.join(host.dir, 'overlay-host.json'), 'utf8')).modVol, 25, 'kept in the Host settings');
    eq((await control({ action: 'modvol', value: 'loud' })).status, 400, 'not a number → 400');
    eq((await control({ action: 'modvol', value: 500 })).ctl.modVol, 100, 'no louder than 100%');
    // the host topic is the program's: a moderator cannot raise the volume back
    await control({ action: 'modvol', value: 0 });
    await are([0, 0, 40], 'silent');
    await panel.evaluate(async () => {
      const c = mqttClient(homeInfo.url, 'x', { username: 'mod', password: homeInfo.pass });
      await new Promise(r => c.on('connect', r));
      c.publish(topics(room).base + '/host', await sealJSON(KEYS, { modVol: 100 }, false), { qos: 0, retain: true });
      await new Promise(r => setTimeout(r, 300)); c.end(true);
    });
    await sleep(800);
    eq(await vols(), [0, 0, 40], 'a moderator cannot publish the host topic');
    await control({ action: 'modvol', value: 100 });
    await panel.evaluate(() => { state.vol = 1; state.els = state.els.filter(e => e.type !== 'stream'); renderAll(); publishNow(1); });
    await perms({ screen: false, mic: false });
  });

  await step('the dock and the Host page cannot be put in a frame', async () => {
    for(const [base, p] of [[host.base, '/dock'], [host.admin, '/']]){
      const r = await fetch(base + p, { headers: { 'x-hudini-token': host.token } });
      eq(r.headers.get('x-frame-options'), 'DENY', p + ' x-frame-options');
      check(/frame-ancestors 'none'/.test(r.headers.get('content-security-policy') || ''), p + ' frame-ancestors');
    }
  });

  // ---------- the new OBS dock: tabs Статус / Элементы / Люди / CS2 ----------
  const dock = await T.newPage('dock', { w: 360, h: 640, app: false });
  await dock.goto(host.base + '/dock');
  const tab = async t => { await dock.click(`#tabs [data-tab="${t}"]`); };

  await step('dock: four tabs, status pills and the quick switches', async () => {
    eq(await dock.$$eval('#tabs button', b => b.map(x => x.textContent)), ['Статус', 'Элементы', 'Люди', 'CS2'], 'tabs as in the chosen design');
    check(await until(async () => /OBS видит оверлей/.test(await dock.textContent('#pills'))), 'status pills: ' + await dock.textContent('#pills'));
    eq(await dock.$$eval('#togs .k-sw', b => b.map(x => x.dataset.tog + ':' + x.getAttribute('aria-checked'))), ['chat:true', 'cs2:true', 'sound:true', 'draw:true', 'fx:true', 'tab:true'], 'six switches (with the CS2 auto tab), all on');
    await dock.click('#togs [data-tog="tab"]');
    check(await until(() => /Streamer turned off on stream: CS2 auto-tab/.test(host.log())), 'the auto tab switch is logged by its name');
    check(await until(() => panel.evaluate(() => !$('taOffNote').hidden)), 'the panel says the auto tab is off on stream');
    await dock.click('#togs [data-tog="tab"]');
    check(await until(() => panel.evaluate(() => $('taOffNote').hidden)), 'and that it is back');
    await dock.click('#togs [data-tog="chat"]');
    check(await until(async () => !(await shown()).ms1), 'the chat switch in the dock hides the message on stream');
    check(await until(() => dock.$eval('#togs [data-tog="chat"]', b => b.getAttribute('aria-checked') === 'false')), 'the switch shows it is off');
    await dock.click('#togs [data-tog="chat"]');
    check(await until(async () => (await shown()).ms1), 'and brings it back');
  });

  await step('«Звук модераторов»: one value in the dock and the Host window', async () => {
    await host.api('/api/ui', { tourDone: true, seenWhatsNew: true }); await host.api('/api/notice', { id: 'room' });
    const win = await T.newPage('host', { w: 1100, h: 900, app: false });
    await win.goto(host.admin + '/auth?t=' + host.token);
    await win.waitForSelector('#modVol', { state: 'attached' });
    await tab('stat');
    await dock.fill('#modVol', '40');
    check(await until(() => win.evaluate(() => $('modVol').value === '40' && $('modVolV').textContent === '40%')), 'the dock sets it, the Host window shows it');
    await win.evaluate(() => show('mods'));
    await win.fill('#modVol', '70');
    check(await until(() => dock.$eval('#modVol', r => r.value === '70')), 'and the other way round');
    fs.mkdirSync(path.join(__dirname, '..', 'temp', 'stage'), { recursive: true });
    await dock.screenshot({ path: path.join(__dirname, '..', 'temp', 'stage', 'modvol-dock.png') });
    await win.locator('#permCard').screenshot({ path: path.join(__dirname, '..', 'temp', 'stage', 'modvol-host.png') });
    await control({ action: 'modvol', value: 100 });
    await win.close();
  });

  await step('dock: elements with eyes; the eye hides on stream only', async () => {
    await tab('els');
    check(await until(async () => (await dock.textContent('#els')).includes('всегда')), 'the dock lists the screen: ' + await dock.textContent('#els'));
    const st = await fetch(host.base + '/api/status').then(r => r.json());
    check(st.els.every(e => JSON.stringify(Object.keys(e)) === '["id","type","name","hidden"]'), 'the status gives only id, type, name and hidden of each element');
    eq(st.els.find(e => e.id === 'im1')?.name, 'example.com', 'a picture is named by its site, without the full address');
    await dock.click('#els [data-eye="tx1"]');
    check(await until(async () => !(await shown()).tx1), 'the text is hidden on stream');
    eq(await panel.evaluate(() => byId('tx1').hidden), false, 'the moderators\' screen is not changed');
    check(await until(() => panel.evaluate(() => /скрыто стримером/.test(nodes.get('tx1').textContent))), 'the panel marks it as hidden by the streamer');
    await dock.click('#els [data-eye="tx1"]');
    check(await until(async () => (await shown()).tx1), 'the second click brings it back');
  });

  await step('dock: a big screen (over 16 KB, e.g. a drawing) is still listed', async () => {
    const strokes = Array.from({ length: 60 }, (_, i) => ({ id: 'stk' + String(i).padStart(4, '0'), tool: 'pen', color: '#ffffff', size: 6, t: 1, pts: Array.from({ length: 200 }, (_, j) => (i * 7 + j * 3) % 1000) }));
    await put([{ id: 'big1', type: 'text', text: 'большой экран' }, { id: 'pad0', type: 'draw', x: 50, y: 50, strokes, del: [], hidden: true }]);
    check(await panel.evaluate(() => JSON.stringify(state).length) > 20000, 'the screen is bigger than 16 KB');
    check(await until(async () => (await fetch(host.base + '/api/status').then(r => r.json())).els?.some(e => e.id === 'big1')), 'the dock sees the new element');
    await panel.evaluate(() => { state.els = state.els.filter(e => e.id !== 'big1' && !e.id.startsWith('pad')); renderAll(); publishNow(1); });
  });

  await step('dock: a broadcast layer is listed by what it shows', async () => {
    await tab('els');
    await put([{ id: 'str1', type: 'stream', owner: 'streamer', kind: 'cam' }]);
    const row = await until(async () => { const r = await dock.$('#els .row:has([data-eye="str1"])'); const t = r && await r.textContent(); return /Камера/.test(t) && t; });
    check(row && /Трансляция/.test(row) && !/stream|•/.test(row), 'camera name and type: ' + row);
    await panel.evaluate(() => { state.els = state.els.filter(e => e.id !== 'str1'); renderAll(); publishNow(1); });
  });

  await step('dock: the parked views of a giveaway are not listed', async () => {
    const listed = async () => (await fetch(host.base + '/api/status').then(r => r.json())).els.map(e => e.id);
    // one giveaway in two views (the case on screen, the wheel parked) and a parked view whose siblings were removed
    await put([{ id: 'gwa', type: 'case', gw: 'g1', hidden: true, items: [{ n: 'a', r: 6, p: 100 }] }, { id: 'gwb', type: 'roulette', gw: 'g1', parked: true, hidden: true }, { id: 'gwc', type: 'roulette', gw: 'g2', parked: true, hidden: true }]);
    check(await until(async () => (await listed()).includes('gwc')), 'a view left alone is an ordinary hidden element: ' + await listed());
    eq((await listed()).filter(id => id.startsWith('gw')), ['gwa', 'gwc'], 'the view that is hidden by its eye stays, the parked one is not there');
    check(await until(async () => await dock.$('#els [data-eye="gwa"]') && !await dock.$('#els [data-eye="gwb"]')), 'and the dock shows the same');
    await panel.evaluate(() => { state.els = state.els.filter(e => !e.id.startsWith('gw')); renderAll(); publishNow(1); });
  });

  await step('dock: who is online, masked address, kick one moderator', async () => {
    const online = async () => (await panel.getAttribute('#status', 'class')).includes('ok');
    await tab('ppl');
    const t = await until(async () => { const t = await dock.textContent('#ppl'); return /Модератор/.test(t) && t; });
    check(/127\.x\.x\.1/.test(t) && !/127\.0\.0\.1/.test(t), 'the moderator is listed with a masked address: ' + t);
    const same = await dock.evaluate(() => {
      const b = document.querySelector('#ppl .kick'), p = s.ppl.find(x => !x.me);
      p.rtt = 1234; renderPpl();
      return [b.isConnected, b === document.querySelector('#ppl .kick'), /1234/.test(b.closest('.row').textContent), b.closest('.row').querySelector('.dot').classList.contains('bad')];
    });
    eq(same, [true, true, true, true], 'a new ping is written in place: the button is not made again');
    await dock.click('#ppl .kick');
    check(await until(() => /Streamer disconnected a moderator/.test(host.log())), 'kick is logged');
    check(await until(async () => !await online()), 'the panel is off');
    await sleep(8000);   // the panel reconnects after 3 s: twice the time it needs
    eq([await online(), (await host.api('/api/status')).modList.filter(m => !m.me).length], [false, 0], 'the disconnected panel does not come back');
    const out = (await host.api('/api/status')).kicked;
    eq(out.length, 1, 'the Host remembers whom');
    await host.api('/api/mods/allow', { id: out[0].id });
    check(await until(online, 30000), 'let back in, the panel returns by itself');
  });

  await step('dock: CS2 score and the «Файт» hint over the tabs', async () => {
    const token = JSON.parse(fs.readFileSync(path.join(host.dir, 'overlay-host.json'), 'utf8')).gsiToken;
    const gsi = { auth: { token }, provider: { steamid: '7' }, map: { name: 'de_mirage', phase: 'live', round: 4, team_ct: { score: 3 }, team_t: { score: 1 } }, player: { steamid: '7', name: 'etsu', team: 'CT', state: { health: 77 } } };
    eq((await fetch(host.base + '/gsi', { method: 'POST', body: JSON.stringify(gsi) })).status, 200, 'GSI packet accepted');
    await tab('cs2');
    const t = await until(async () => { const t = await dock.textContent('#cs2'); return /3:1/.test(t.replace(/\s/g, '')) && t; });
    check(t && /mirage/.test(t) && /etsu/.test(t) && /HP 77/.test(t), 'score, map and the player: ' + t);
    // the fight hint comes from CS2 (another part of the Host): here the status is faked to see the dock show it
    await dock.route('**/api/status', async r => { const res = await r.fetch(); const j = await res.json(); j.fight = { a: { slot: 3, name: 'SaiYeah' }, b: { slot: 7, name: 'gospoja' } }; await r.fulfill({ json: j }); });
    check(await until(async () => (await dock.isVisible('#fight')) && /Файт: 3 SaiYeah ↔ 7 gospoja/.test(await dock.textContent('#fight'))), 'the hint shows over the tabs: ' + await dock.textContent('#fight'));
    await tab('els');
    check(await dock.isVisible('#fight'), 'on any tab');
    await dock.unroute('**/api/status');
    check(await until(async () => !(await dock.isVisible('#fight'))), 'and goes away with the fight');
  });

  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
