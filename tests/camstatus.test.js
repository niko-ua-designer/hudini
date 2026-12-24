// "Show to moderators" in the streamer panel: the status line says that moderators see the picture only when somebody really gets it.
// Real Hudini Host, a streamer panel with a fake camera, a moderator who comes later, switches the view off, and a camera without frames.
// The moderator gets a line with a button while the view is off; the streamer reads when the places are taken.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

T.extraArgs.push('--use-fake-device-for-media-stream=device-count=3', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen');

(async () => {
  const web = await T.webServer();
  const PORT = T.PORTS.host + 90;
  const host = T.startHost({ OVERLAY_PORT: String(PORT), OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: web.url });
  await host.ready();
  await host.api('/api/ui', { tourDone: true });
  const code = (await host.code()).data;
  const online = p => until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 15000);

  const sp = await T.newPage('streamer', { app: false, view: 'live' });
  await sp.addInitScript(() => {
    const md = navigator.mediaDevices; if(!md) return;   // about:blank
    const list = md.enumerateDevices.bind(md), open = md.getUserMedia.bind(md);
    md.enumerateDevices = async () => (await list()).map(d => d.kind === 'videoinput' && d.label === 'fake_device_2' ? { kind: d.kind, deviceId: d.deviceId, groupId: d.groupId, label: 'OBS Virtual Camera' } : d);
    // window.__still: a device that opens but never gives a frame
    md.getUserMedia = async c => { if(!window.__still) return open(c); const k = document.createElement('canvas'); k.width = 1280; k.height = 720; k.getContext('2d'); return k.captureStream(0); };
    const share = md.getDisplayMedia.bind(md);
    md.getDisplayMedia = async c => { if(!window.__still) return share(c); const k = document.createElement('canvas'); k.width = 1280; k.height = 720; window.__canvas = k; return k.captureStream(0); };
  });
  const k = await host.api('/api/streamer/open', {});
  await sp.goto(`${k.url}?streamer=1#hk=${k.key}&port=${k.port}`);
  check(await online(sp), 'the streamer panel is online');
  const status = () => sp.evaluate(() => $('bcBgCamState').textContent);
  const claims = async () => /^Смотрят: [1-9]/.test(await status());
  const setView = (p, on) => p.evaluate(on => { $('bcBgView').checked = on; $('bcBgView').dispatchEvent(new Event('change')); }, on);
  const seen = p => p.evaluate(() => !$('streamBg').hidden && $('streamBg').videoWidth > 0);

  await step('nobody is connected', async () => {
    await T.shareClick(sp, '#bcSrcCam');
    check(await until(() => sp.evaluate(() => $('bcBgCam').selectedOptions[0]?.textContent === 'OBS Virtual Camera')), 'OBS Virtual Camera is chosen');
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(() => sp.evaluate(() => !!hudiniBroadcast.hub?.backdrop())), 'the camera is open');
    await sleep(2500);
    check(!(await claims()), 'the panel does not say that moderators see it', await status());
    eq(await status(), 'Модераторов на связи нет', 'it says that nobody is there');
  });

  const mod = await T.newPage('mod');
  await step('a moderator who comes later', async () => {
    await mod.addInitScript(sess => { const s = JSON.parse(localStorage.getItem('fake.store') || '{}'); if(!s['app.sessions']){ s['app.sessions'] = [sess]; localStorage.setItem('fake.store', JSON.stringify(s)); } },
      { id: code.room, name: 'Test', pass: code.pass, fp: code.fp, addrs: [{ h: '127.0.0.1', port: host.modPort, net: 'lan' }], k: code.k, p: code.p, s: code.s, pinned: false, added: Date.now(), last: 0, lastNet: '' });
    await mod.goto(`${web.url}/panel/moderator.html?session=${code.room}`);
    check(await online(mod), 'the moderator panel is online');
    check(await until(() => seen(mod), 20000), 'the picture is under his canvas');
    check(await until(claims, 8000), 'the streamer reads that it is seen', await status());
    check(await mod.evaluate(() => $('bgStrip').hidden && getComputedStyle($('emptyHint')).display === 'none'), 'no line over the live picture, no empty-screen hint on it');
  });

  await step('the only moderator switched the view off', async () => {
    await setView(mod, false);
    check(await until(async () => !(await seen(mod)), 5000), 'he has no picture');
    check(await until(async () => await status() === 'Модератор на связи, но картинку не смотрит', 8000), 'the panel says he is not watching', await status());
    check(await until(() => mod.evaluate(() => !$('bgStrip').hidden && !$('bgStripShow').hidden && $('bgStripText').textContent === 'Стример показывает экран'), 12000), 'he reads that the streamer is showing, with a button');
    await mod.click('#bgStripShow');
    check(await until(() => seen(mod), 20000), 'on again: the picture is back');
  });

  await step('the camera opens but gives no frames', async () => {
    await T.shareClick(sp, '#bcBgCamGo');
    await sp.evaluate(() => { window.__still = true; });
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(() => sp.evaluate(() => [...(hudiniBroadcast.hub.backdrop()?.peers.values() || [])].some(p => p.state === 'connected')), 20000), 'the link to the moderator is up');
    await sleep(8000);
    check(!(await seen(mod)), 'the moderator has no picture');
    check(!(await claims()), 'the panel does not say that moderators see it', await status());
    eq(await status(), 'Камера не даёт картинку: запусти виртуальную камеру в OBS', 'the streamer reads why');
    check(await until(() => mod.evaluate(() => !$('bgStrip').hidden && /картинка не идёт/.test($('bgStripText').textContent)), 20000), 'the moderator reads that no picture comes', await mod.evaluate(() => $('bgStripText').textContent));
  });

  await step('a direct link without frames: the Host road is taken', async () => {
    check(await mod.evaluate(() => [...hudiniBroadcast.hub.recvs.values()].every(e => e.path !== 'direct')), 'the frameless link was never taken for a working one');
  });

  await step('the screen gives no frames, then it does', async () => {
    await T.shareClick(sp, '#bcSrcScreen');
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(async () => await status() === 'Экран не даёт картинку', 10000), 'the streamer reads it', await status());
    check(await sp.evaluate(() => $('bcBgCamState').classList.contains('warn')), 'as a warning');
    eq(await sp.evaluate(() => ['en', 'uk', 'de'].map(l => HUDINI_DICT[l]['Экран не даёт картинку'])), ['The screen gives no picture', 'Екран не дає картинку', 'Der Bildschirm liefert kein Bild'], 'in every language');
    await sp.evaluate(() => { const g = __canvas.getContext('2d'); let n = 0; window.__draw = setInterval(() => { g.fillStyle = n++ % 2 ? '#fff' : '#08f'; g.fillRect(0, 0, 1280, 720); hudiniBroadcast.hub.backdrop()?.stream.getVideoTracks()[0].requestFrame(); }, 100); });
    check(await until(claims, 25000), 'with the first frames the warning goes and the moderator sees the screen', await status());
    await sp.evaluate(() => { clearInterval(__draw); window.__still = false; });
    await T.shareClick(sp, '#bcBgCamGo');
    await T.shareClick(sp, '#bcSrcCam');
    await sp.evaluate(() => { window.__still = true; });
    check(await until(() => sp.evaluate(() => !$('bcBgCamGo').disabled)), 'back to the camera');
    await T.shareClick(sp, '#bcBgCamGo');
  });

  await step('a camera started for the stream is shown, unless «New elements hidden» was chosen', async () => {
    for (const [saved, hidden, what] of [[null, false, 'never chosen'], [true, true, 'chosen'], [false, false, 'switched off']]) {
      await sp.evaluate(v => { state.els = state.els.filter(e => e.type !== 'stream'); if(hudiniBroadcast.hub.local('cam')) hudiniBroadcast.hub.stopKind('cam'); window.__still = false; if(v === null) HudiniStore.remove('overlay.addHidden'); else lsSet('overlay.addHidden', v); }, saved);
      await T.shareClick(sp, '#bcCam');
      check(await until(() => sp.evaluate(() => state.els.some(e => e.type === 'stream' && e.kind === 'cam'))), what + ': the layer is added');
      eq(await sp.evaluate(() => state.els.find(e => e.type === 'stream' && e.kind === 'cam')?.hidden), hidden, what + ': hidden ' + hidden);
    }
    await sp.evaluate(() => { state.els = state.els.filter(e => e.type !== 'stream'); hudiniBroadcast.hub.stopKind('cam'); changed(); });
  });

  await step('the fight hint and the line about the streamer\'s screen do not cover each other', async () => {
    const r = await mod.evaluate(() => { const f = $('fightBar'), b = $('bgStrip'), was = [f.hidden, b.hidden]; f.hidden = b.hidden = false; const x = f.getBoundingClientRect(), y = b.getBoundingClientRect(); [f.hidden, b.hidden] = was; return [x.height > 0 && y.height > 0, y.top >= x.bottom || x.top >= y.bottom]; });
    eq(r, [true, true], 'stacked');
  });

  await step('the eight places are taken', async () => {
    await T.shareClick(sp, '#bcBgCamGo');
    await sp.evaluate(() => { window.__still = false; });
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(claims, 20000), 'seen again', await status());
    await sp.evaluate(() => { const s = hudiniBroadcast.hub.backdrop(); for(let i = 0; i < 7; i++) s.peers.set('x' + i, { addr:'m:x' + i, state:'connected', sent:true }); });
    check(await until(async () => /^Смотрят: 8 · .*Больше не подключить: мест 8$/.test(await status()), 3000), 'the streamer reads that the places are taken', await status());
    await sp.evaluate(() => { const s = hudiniBroadcast.hub.backdrop(); s.peers.delete('x6'); s.peers.set('obs', { addr:'widget', state:'connected', sent:true }); });
    check(await until(async () => /^Смотрят: 7 · .*Больше не подключить: мест 7$/.test(await status()), 3000), 'with the OBS widget on one place the moderators have seven', await status());
    await sp.evaluate(() => { const s = hudiniBroadcast.hub.backdrop(); s.peers.delete('obs'); for(let i = 0; i < 6; i++) s.peers.delete('x' + i); });
  });

  await host.stop(); await web.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
