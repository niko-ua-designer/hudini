// "Show to moderators" in the streamer panel: the status line says that moderators see the picture only when somebody really gets it.
// Real Hudini Host, a streamer panel with a fake camera, a moderator who comes later, switches the view off, and a camera without frames.
'use strict';
const T = require('./lib');
const { step, check, until, sleep } = T;

T.extraArgs.push('--use-fake-device-for-media-stream=device-count=3', '--use-fake-ui-for-media-stream');

(async () => {
  const web = await T.webServer();
  const PORT = T.PORTS.host + 90;
  const host = T.startHost({ OVERLAY_PORT: String(PORT), OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: web.url });
  await host.ready();
  await host.api('/api/ui', { tourDone: true });
  const code = (await host.code()).data;
  const online = p => until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 15000);

  const sp = await T.newPage('streamer', { app: false });
  await sp.addInitScript(() => {
    const md = navigator.mediaDevices; if(!md) return;   // about:blank
    const list = md.enumerateDevices.bind(md), open = md.getUserMedia.bind(md);
    md.enumerateDevices = async () => (await list()).map(d => d.kind === 'videoinput' && d.label === 'fake_device_2' ? { kind: d.kind, deviceId: d.deviceId, groupId: d.groupId, label: 'OBS Virtual Camera' } : d);
    // window.__still: a device that opens but never gives a frame
    md.getUserMedia = async c => { if(!window.__still) return open(c); const k = document.createElement('canvas'); k.width = 1280; k.height = 720; k.getContext('2d'); return k.captureStream(0); };
  });
  const k = await host.api('/api/streamer/open', {});
  await sp.goto(`${k.url}?streamer=1#hk=${k.key}&port=${k.port}`);
  check(await online(sp), 'the streamer panel is online');
  const status = () => sp.evaluate(() => $('bcBgCamState').textContent);
  const claims = async () => (await status()).startsWith('Модераторы видят');
  const setView = (p, on) => p.evaluate(on => { $('bcBgView').checked = on; $('bcBgView').dispatchEvent(new Event('change')); }, on);
  const seen = p => p.evaluate(() => !$('streamBg').hidden && $('streamBg').videoWidth > 0);

  await step('nobody is connected', async () => {
    await sp.click('#bcSrcCam');
    check(await until(() => sp.evaluate(() => $('bcBgCam').selectedOptions[0]?.textContent === 'OBS Virtual Camera')), 'OBS Virtual Camera is chosen');
    await sp.click('#bcBgCamGo');
    check(await until(() => sp.evaluate(() => !!hudiniBroadcast.hub?.backdrop())), 'the camera is open');
    await sleep(2500);
    check(!(await claims()), 'the panel does not say that moderators see it', await status());
  });

  const mod = await T.newPage('mod');
  await step('a moderator who comes later', async () => {
    await mod.addInitScript(sess => { const s = JSON.parse(localStorage.getItem('fake.store') || '{}'); if(!s['app.sessions']){ s['app.sessions'] = [sess]; localStorage.setItem('fake.store', JSON.stringify(s)); } },
      { id: code.room, name: 'Test', pass: code.pass, fp: code.fp, addrs: [{ h: '127.0.0.1', port: host.modPort, net: 'lan' }], k: code.k, p: code.p, s: code.s, pinned: false, added: Date.now(), last: 0, lastNet: '' });
    await mod.goto(`${web.url}/panel/moderator.html?session=${code.room}`);
    check(await online(mod), 'the moderator panel is online');
    check(await until(() => seen(mod), 20000), 'the picture is under his canvas');
    check(await until(claims, 8000), 'the streamer reads that it is seen', await status());
  });

  await step('the only moderator switched the view off', async () => {
    await setView(mod, false);
    check(await until(async () => !(await seen(mod)), 5000), 'he has no picture');
    check(await until(async () => !(await claims()), 20000), 'the panel does not say that moderators see it', await status());
    await setView(mod, true);
    check(await until(() => seen(mod), 20000), 'on again: the picture is back');
  });

  await step('the camera opens but gives no frames', async () => {
    await sp.click('#bcBgCamGo');
    await sp.evaluate(() => { window.__still = true; });
    await sp.click('#bcBgCamGo');
    check(await until(() => sp.evaluate(() => [...(hudiniBroadcast.hub.backdrop()?.peers.values() || [])].some(p => p.state === 'connected')), 20000), 'the link to the moderator is up');
    await sleep(8000);
    check(!(await seen(mod)), 'the moderator has no picture');
    check(!(await claims()), 'the panel does not say that moderators see it', await status());
  });

  await host.stop(); await web.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
