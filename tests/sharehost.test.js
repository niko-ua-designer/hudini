// The sound and the picture of a shared screen on the way to OBS, against the real Hudini Host. Through the Host: no pause in the
// sound while the picture moves, slows down or stands still, and nobody is disturbed by a second viewer. Directly: stereo.
// The screen is a canvas and the sound a tone: no real screen or device is captured.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;
T.extraArgs.push('--autoplay-policy=no-user-gesture-required');

// In the panel: shares a canvas redrawn every `ms` (0: drawn once) with a tone in the left channel only
const share = (panel, ms) => panel.evaluate(ms => {
  const hub = hudiniBroadcast.hub, cv = document.createElement('canvas'), g = cv.getContext('2d'); let i = 0;
  cv.width = 1280; cv.height = 720;
  const draw = () => { i++; for(let k = 0; k < 40; k++){ g.fillStyle = `hsl(${(i * 3 + k * 20) % 360},80%,50%)`; g.fillRect((k * 97 + i * 7) % 1280, (k * 53 + i * 3) % 720, 120, 80); } };
  window.__redraw = ms => { clearInterval(window.__draw); if(ms) window.__draw = setInterval(draw, ms); };
  draw(); __redraw(ms);
  const ac = window.__ac ||= new AudioContext(), osc = ac.createOscillator(), left = ac.createChannelMerger(2), out = ac.createMediaStreamDestination();
  osc.connect(left, 0, 0).connect(out); osc.start();
  const stream = cv.captureStream(30); stream.addTrack(window.__sound = out.stream.getAudioTracks()[0]);
  hub.share('screen', stream);
  if(!state.els.some(e => e.type === 'stream')) addEl({ type: 'stream', owner: hub.id, kind: 'screen', hidden: false, x: 5, y: 5, w: 60, sound: true, vol: 1 });
}, ms);
const playing = (wid, ms = 30000) => until(() => wid.evaluate(() => { const v = document.querySelector('video.content'); return !!v && v.videoWidth > 0 && v.currentTime > 0 && !v.paused; }), ms);
// What a viewer gets: the pauses in the sound and the frames, for `ms`
const watch = (wid, ms) => wid.evaluate(async ms => {
  const v = document.querySelector('video.content'), ac = window.__ac ||= new AudioContext(), an = ac.createAnalyser(); an.fftSize = 1024;
  (v.__tap ||= ac.createMediaElementSource(v)).connect(an);
  const events = []; for(const x of ['waiting', 'pause', 'seeking']) v['on' + x] = () => events.push(x + '@' + Math.round(performance.now() - t0));
  const buf = new Float32Array(1024), t0 = performance.now(), from = v.currentTime; let least = 9, last = t0, silent = 0, stands = 0, at = from;
  while(last - t0 < ms){
    await new Promise(r => setTimeout(r, 20));
    const now = performance.now(); an.getFloatTimeDomainData(buf);
    if(Math.hypot(...buf) < 0.5) silent += now - last;
    if(v.currentTime === at) stands += now - last;
    at = v.currentTime; last = now; if(v.buffered.length) least = Math.min(least, v.buffered.end(v.buffered.length - 1) - at);
  }
  return { silent: Math.round(silent), stands: Math.round(stands), played: +(v.currentTime - from).toFixed(1), src: (v.getAttribute('src') || '').slice(0, 5), muted: v.muted, least: +least.toFixed(2), events: events.join() };
}, ms);
const smooth = (r, sec) => r.src === 'blob:' && r.silent < 250 && r.stands < 250 && r.played > sec * 0.9 && r.played < sec * 1.1;

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel, host } = S;
  const newWidget = async p2 => { const w = await T.newPage('widget', { w: 1280, h: 720 }), u = new URL(S.obsLink); if(p2) u.searchParams.set('p2', '1'); await w.goto(u.href); return w; };
  await host.api('/api/perms', { perms: { screen: true } });
  await until(() => panel.evaluate(() => { hudiniBroadcast.onPacket(new Uint8Array(1)); return !$('bcScreen').disabled && !!hudiniBroadcast.hub; }));   // any packet makes the hub
  await S.widget.close();
  let wid = await newWidget(true);

  await step('through the Host: a moving screen plays without a pause in the sound', async () => {
    await share(panel, 33);
    const ask = await until(async () => (await (await fetch(`http://localhost:${host.port}/api/status`)).json()).media.pending[0], 10000);
    await host.api('/api/control', { action: 'mediaallow', key: ask.key });
    check(await playing(wid), 'the picture arrives'); await sleep(4000);
    const r = await watch(wid, 45000);   // a sound that runs ahead of the picture stops only after half a minute
    check(smooth(r, 45), 'smooth for 45 s: ' + JSON.stringify(r));
  });

  await step('the screen slows down to a frame in 1.5 s, then stands still: the sound goes on', async () => {
    await panel.evaluate(() => __redraw(1500));
    const r = await watch(wid, 10000);
    check(smooth(r, 10), 'slow: ' + JSON.stringify(r));
    await panel.evaluate(() => __redraw(0));
    const s = await watch(wid, 8000);
    check(smooth(s, 8), 'still: ' + JSON.stringify(s));
  });

  await step('a share that begins with a still screen is seen and heard', async () => {
    await share(panel, 0); await sleep(500);
    check(await playing(wid), 'the picture arrives'); await sleep(4000);
    const r = await watch(wid, 6000);
    check(smooth(r, 6), 'and the sound: ' + JSON.stringify(r));
  });

  await step('a second viewer opens: the first one does not notice', async () => {
    await panel.evaluate(() => __redraw(33));
    const first = watch(wid, 9000); await sleep(1500);
    const second = await newWidget(true);
    check(await playing(second, 15000), 'the second one plays');
    const r = await first; check(smooth(r, 9), 'the first one: ' + JSON.stringify(r));
    await sleep(3500); const s = await watch(second, 5000); check(smooth(s, 5), 'the second one: ' + JSON.stringify(s));
    await second.close();
  });

  await step('the sound device goes away: the picture goes on and the person is told', async () => {
    await panel.evaluate(() => { $('toast').classList.remove('show'); __sound.stop(); __sound.dispatchEvent(new Event('ended')); });
    check(await until(() => panel.evaluate(() => $('toast').classList.contains('show') && /Звук экрана прервался/.test($('toast').textContent))), 'a message');
    await sleep(5000); const r = await watch(wid, 5000);
    check(r.stands < 250 && r.silent > 4500, 'silence, not a stop: ' + JSON.stringify(r));
  });

  await step('directly: the sound of the screen stays stereo', async () => {
    await wid.close(); wid = await newWidget(false);
    await share(panel, 33);
    check(await until(() => wid.evaluate(() => [...media.recvs.values()].some(e => e.path === 'direct')), 30000), 'the direct road');
    const side = () => wid.evaluate(async () => {
      const ac = window.__ac ||= new AudioContext(), st = document.querySelector('video.content').srcObject, split = ac.createChannelSplitter(2), an = [ac.createAnalyser(), ac.createAnalyser()];
      ac.createMediaStreamSource(new MediaStream(st.getAudioTracks())).connect(split); an.forEach((a, i) => split.connect(a, i)); await new Promise(r => setTimeout(r, 700));
      return an.map(a => { const b = new Float32Array(a.fftSize); a.getFloatTimeDomainData(b); return +Math.max(...b).toFixed(2); });
    });
    let v; check(await until(async () => { v = await side(); return v[0] > 0.5 && v[1] < 0.1; }, 10000), 'a tone on the left is heard on the left only');
    console.log('    left, right: ' + v);
  });

  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
