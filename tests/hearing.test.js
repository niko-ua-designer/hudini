// Who hears what while the widget is on stream: the streamer only through OBS (the streamer's panel is silent), a moderator from
// the panel, and nobody hears their own shared screen twice.
// The screens are canvases and the sounds are counted, not played aloud: nothing real is captured.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;
T.extraArgs.push('--autoplay-policy=no-user-gesture-required');

// Counts every tone and noise a page starts
function countSounds(){
  window.__sounds = 0;
  for(const node of [AudioScheduledSourceNode, AudioBufferSourceNode]){
    const start = node.prototype.start;
    node.prototype.start = function(...a){ window.__sounds++; return start.apply(this, a); };
  }
}
// Shares a canvas with a tone as this page's screen
function shareTone(){
  const hub = hudiniBroadcast.hub, cv = document.createElement('canvas'), g = cv.getContext('2d'), ac = new AudioContext(), tone = ac.createOscillator(), out = ac.createMediaStreamDestination(); let i = 0;
  cv.width = 640; cv.height = 360; setInterval(() => { g.fillStyle = `hsl(${i++ * 9 % 360},80%,50%)`; g.fillRect(0, 0, 640, 360); }, 50);
  tone.connect(out); tone.start();
  const stream = cv.captureStream(20); stream.addTrack(out.stream.getAudioTracks()[0]); hub.share('screen', stream);
  addEl({ type: 'stream', owner: hub.id, kind: 'screen', x: 50, y: 50, w: 40, sound: true, vol: 1 });
}

(async () => {
  const web = await T.webServer(), PORT = T.PORTS.host + 90;
  const host = T.startHost({ OVERLAY_PORT: String(PORT), OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: web.url });
  await host.ready(); await host.api('/api/ui', { tourDone: true }); await host.api('/api/perms', { perms: { screen: true } });
  const code = (await host.code()).data, { obsLink } = await host.api('/api/status');
  const online = async p => check(await until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 15000), 'online');

  const widget = await T.newPage('widget', { w: 1920, h: 1080 }); await widget.addInitScript(countSounds); await widget.goto(obsLink);
  const newMod = async name => {
    const p = await T.newPage(name); await p.addInitScript(countSounds);
    await p.addInitScript(sess => localStorage.setItem('fake.store', JSON.stringify({ ...JSON.parse(localStorage.getItem('fake.store') || '{}'), 'app.sessions': [sess] })),
      { id: code.room, name: 'etsuitoku', pass: code.pass, fp: code.fp, addrs: [{ h: '127.0.0.1', port: host.modPort, net: 'lan' }], k: code.k, p: code.p, s: code.s, pinned: false, added: Date.now(), last: 0, lastNet: '' });
    await p.goto(`${web.url}/panel/moderator.html?session=${code.room}`); await online(p); await p.click('[data-tab=raffle]'); return p;
  };
  const mod = await newMod('mod'), other = await newMod('mod2');
  const streamer = await T.newPage('streamer', { app: false }); await streamer.addInitScript(countSounds);
  const key = await host.api('/api/streamer/open', {}); await streamer.goto(`${key.url}?streamer=1#hk=${key.key}&port=${key.port}`); await online(streamer);
  await streamer.click('[data-tab=raffle]');
  const pages = [streamer, mod, other, widget], sounds = () => Promise.all(pages.map(p => p.evaluate(() => window.__sounds)));

  for(const view of ['reel', 'case', 'wheel', 'capsule']) for(const solid of [false, true])
    await step(`a giveaway, ${view}${solid ? ' in 3D' : ''}: heard on stream and by the moderators, not from the streamer's panel`, async () => {
      if(await mod.isVisible(`#gNew [data-v=${view}]`)) await mod.click(`#gNew [data-v=${view}]`);
      await mod.evaluate(() => { for(const d of document.querySelectorAll('#gRoot details[data-step]')) d.open = true; });
      await mod.click(`#gViews [data-v=${view}]`); if(await mod.isChecked('#g3d') !== solid) await mod.click('#g3d');
      await mod.click('#gSrc [data-v=one]'); await mod.fill('#gNick', 'etsuitoku');
      const look = solid ? { reel: 'reel3d', case: 'case3d', wheel: 'wheel3d', capsule: 'caps3d' }[view] : { reel: 'entry', case: 'case', wheel: 'wheel', capsule: 'caps' }[view];
      const drawn = p => p.evaluate(v => !!document.querySelector('.gm-host .v-' + v), look);
      check(await until(async () => (await Promise.all(pages.map(drawn))).every(Boolean), 20000), 'every page draws it this way');
      for(const p of pages) await p.evaluate(() => { window.__sounds = 0; });
      await T.spin(mod);
      const end = await mod.evaluate(() => { const e = giveCurrent(); return e.type === 'raffle' ? rafOpen(e) + RAFFLE_SPIN : e.type === 'case' ? 15000 : rouDur(e); });
      await sleep(end + 1500);
      const [own, first, second, stream] = await sounds();
      eq(own, 0, 'the streamer\'s panel is silent'); check(first > 5 && second > 5 && stream > 5, 'the spin and the win', { first, second, stream });
    });
  await mod.click('#gDelete');

  // of the shared screen in each page: 'loud', 'silent' or 'none'
  const hears = p => p.evaluate(() => { const l = [...document.querySelectorAll('.el video.content')].filter(v => v.videoWidth), sound = v => !v.srcObject || v.srcObject.getAudioTracks().length > 0; return !l.length ? 'none' : l.some(v => !v.muted && !v.paused && v.volume > 0 && sound(v)) ? 'loud' : 'silent'; });
  const share = async (page, want, what) => {
    await until(() => page.evaluate(() => { hudiniBroadcast.onPacket(new Uint8Array(1)); return !!hudiniBroadcast.hub; })); await page.evaluate(shareTone);
    const ask = page !== streamer && await until(async () => (await host.api('/api/status')).media.pending[0], 10000);
    if(ask) await host.api('/api/control', { action: 'mediaallow', key: ask.key });
    let got; await until(async () => (got = await Promise.all(pages.map(hears))).join() === want.join(), 20000); await sleep(1000);
    eq(await Promise.all(pages.map(hears)), want, what);
    await page.evaluate(() => { beginChange(); state.els = state.els.filter(e => e.type !== 'stream'); commit(); hudiniBroadcast.hub.stopKind('screen'); });
    await until(async () => (await Promise.all(pages.map(hears))).every(x => x === 'none'));
  };
  await step('a moderator shares a screen with sound', () => share(mod, ['silent', 'silent', 'loud', 'loud'], 'not heard by the one who shares, nor twice by the streamer; the others and the stream hear it'));
  await step('the streamer shares a screen with sound', () => share(streamer, ['silent', 'loud', 'loud', 'loud'], 'both moderators and the stream hear it, the streamer\'s panel does not play it'));

  await host.stop(); await web.close(); await T.closeBrowser(); process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
