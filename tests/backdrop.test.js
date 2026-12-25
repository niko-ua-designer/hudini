// The road through the Host between two machines that cannot talk directly, against the real Hudini Host:
//  - the streamer's backdrop under the moderator's canvas (camera, and the screen that is also a layer);
//  - a page without WebRTC (the app on Linux: WebKitGTK has getUserMedia and MediaRecorder, but no RTCPeerConnection),
//    on the streamer's and on the moderator's side.
// HUDINI_TEST_SHOTS=<folder> keeps the screenshots.
'use strict';
const path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;
const shot = n => path.join(process.env.HUDINI_TEST_SHOTS || require('os').tmpdir(), `backdrop-${n}.png`);

T.extraArgs.push('--use-fake-device-for-media-stream=device-count=3', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen');

(async () => {
  const web = await T.webServer();
  const PORT = T.PORTS.host + 80;
  const host = T.startHost({ OVERLAY_PORT: String(PORT), OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: web.url });
  await host.ready();
  await host.api('/api/ui', { tourDone: true });
  const code = (await host.code()).data;
  const st = await host.api('/api/status');
  const online = p => until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 15000);
  // as WebKitGTK of a Linux distribution: no WebRTC at all
  const noRtc = p => p.addInitScript(() => { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; });
  // no usable ICE candidate: two machines with a VPN or a firewall between them
  const noDirect = p => p.evaluate(() => HudiniMedia.setAllowIp(() => false));

  const newWidget = async (rtc = true) => { const p = await T.newPage('widget', { w: 1920, h: 1080 }); if(!rtc) await noRtc(p); await p.goto(st.obsLink); return p; };
  const newMod = async (rtc = true, before) => {
    const p = await T.newPage('mod', { w: 1600, h: 900 });
    if(!rtc) await noRtc(p);
    await p.addInitScript(sess => { if(!localStorage.getItem('fake.seeded')){ const s = JSON.parse(localStorage.getItem('fake.store') || '{}'); s['app.sessions'] = [sess]; localStorage.setItem('fake.store', JSON.stringify(s)); localStorage.setItem('fake.seeded', '1'); } },
      { id: code.room, name: 'etsuitoku', pass: code.pass, fp: code.fp, addrs: [{ h: '127.0.0.1', port: host.modPort, net: 'lan' }], k: code.k, p: code.p, s: code.s, pinned: false, added: Date.now(), last: 0, lastNet: '' });
    await before?.(p);
    await p.goto(`${web.url}/panel/moderator.html?session=${code.room}`);
    check(await online(p), 'the moderator panel is online');
    return p;
  };
  const newStreamer = async (rtc = true) => {
    const p = await T.newPage('streamer', { app: false, view: 'live' });
    if(!rtc) await noRtc(p);
    // the third fake camera is called "OBS Virtual Camera"
    await p.addInitScript(() => {
      const md = navigator.mediaDevices; if(!md) return;
      const real = md.enumerateDevices.bind(md);
      md.enumerateDevices = async () => (await real()).map(d => d.kind === 'videoinput' && d.label === 'fake_device_2' ? { kind: d.kind, deviceId: d.deviceId, groupId: d.groupId, label: 'OBS Virtual Camera' } : d);
    });
    const k = await host.api('/api/streamer/open', {});
    await p.goto(`${k.url}?streamer=1#hk=${k.key}&port=${k.port}`);
    check(await online(p), 'the streamer panel is online');
    await p.waitForFunction(() => !!window.hudiniBroadcast);
    return p;
  };
  const bg = mod => mod.evaluate(() => {
    const h = hudiniBroadcast.hub, v = $('streamBg'), e = h && [...h.recvs.values()].find(x => x.purpose === 'bg') || h?.recvs.get('main|streamer|screen');
    return { on: !v.hidden && v.videoWidth > 0, black: !v.hidden && !v.videoWidth && getComputedStyle(v).visibility !== 'hidden', w: v.videoWidth, t: v.currentTime, path: e?.path || '', src: (v.getAttribute('src') || '').slice(0, 5),
      err: v.error?.message || '', note: $('bcBgViewState')?.textContent || '' };
  });
  const layers = page => page.evaluate(() => [...document.querySelectorAll('.el video.content')].map(v => ({ w: v.videoWidth, t: v.currentTime, src: (v.getAttribute('src') || '').slice(0, 5), err: v.error?.message || '' })));
  const moving = async read => { const a = await read(); return !!(await until(async () => { const b = await read(); return b.every((x, i) => x.w > 0 && x.t > a[i].t + 0.5); }, 12000, 250)); };
  const cameraBackdrop = async sp => {
    await T.shareClick(sp, '#bcSrcCam');
    check(await until(() => sp.evaluate(() => $('bcBgCam').selectedOptions[0]?.textContent === 'OBS Virtual Camera' && !$('bcBgCamGo').disabled), 10000), 'OBS Virtual Camera is chosen, the button works: ' + await sp.evaluate(() => $('bcBgCamState').textContent));
    await T.shareClick(sp, '#bcBgCamGo');
  };

  // ---------- both sides have WebRTC, but no direct road ----------
  let widget = await newWidget(), mod = await newMod(), sp = await newStreamer();
  await noDirect(mod); await noDirect(sp);

  await step('camera backdrop without a direct road: no black box while connecting, then the picture through the Host', async () => {
    await cameraBackdrop(sp);
    let black = 0, seen = false;
    const t0 = Date.now();
    while(Date.now() - t0 < 30000){ const m = await bg(mod); if(m.black) black++; if(m.on){ seen = true; break; } await sleep(250); }
    check(seen, 'streamBg has a picture: ' + JSON.stringify(await bg(mod)));
    eq(black, 0, 'a black video was never shown');
    const m = await bg(mod);
    check(m.path === 'host' && m.src === 'blob:', 'through MediaSource: ' + JSON.stringify(m));
    check(await moving(async () => [await bg(mod)]), 'and it moves');
    check(await until(async () => /через Host/.test((await bg(mod)).note), 5000), 'the moderator sees the road: ' + (await bg(mod)).note);
    await mod.screenshot({ path: shot('moderator-camera') });
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(async () => !(await bg(mod)).on, 8000), 'stopped');
    check(await until(() => mod.evaluate(() => $('bcBgViewState').hidden), 8000), 'the road line is gone with the backdrop');
  });

  await step('the screen that is a layer and the backdrop at once: both play through the Host', async () => {
    await T.shareClick(sp, '#bcSrcScreen');
    await T.shareClick(sp, '#bcScreen');
    check(await until(() => sp.evaluate(() => !!hudiniBroadcast.hub.local('screen')), 10000), 'the screen is on stream');
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(async () => (await bg(mod)).on && (await layers(mod))[0]?.w > 0, 30000), 'backdrop and layer have a picture: ' + JSON.stringify([await bg(mod), await layers(mod)]));
    await sleep(4000);   // across a segment border
    check(await moving(async () => [await bg(mod), ...await layers(mod)]), 'both move: ' + JSON.stringify([await bg(mod), await layers(mod)]));
    eq((await bg(mod)).err, '', 'no player error under the canvas');
    eq(await mod.evaluate(() => hudiniBroadcast.hub.recvs.size), 1, 'one stream is received for both');
    await mod.screenshot({ path: shot('moderator-screen') });
  });

  await step('a second copy of the layer plays too, and a removed one lets its player go', async () => {
    await sp.evaluate(() => { const e = state.els.find(x => x.type === 'stream'); addEl({ type: 'stream', owner: e.owner, kind: e.kind, x: 70, y: 20, w: 25 }); });
    check(await until(async () => { const l = await layers(mod); return l.length === 2 && l.every(x => x.w > 0); }, 15000), 'two layers with a picture: ' + JSON.stringify(await layers(mod)));
    check(await moving(async () => [await bg(mod), ...await layers(mod)]), 'all three move');
    const players = () => mod.evaluate(() => [...hudiniBroadcast.hub.recvs.values()][0].sinks.length);
    eq(await players(), 3, 'a player for each video');
    await sp.evaluate(() => { const l = state.els.filter(x => x.type === 'stream'); state.els = state.els.filter(x => x !== l[1]); commit(); });
    check(await until(async () => await players() === 2, 8000), 'the removed copy\'s player is dropped');
    await T.shareClick(sp, '#bcScreen');
    await sp.evaluate(() => { state.els = state.els.filter(x => x.type !== 'stream'); commit(); });
  });
  await step('sound shared with the screen: the moderator hears it only after turning the switch on', async () => {
    if(await sp.evaluate(() => !!hudiniBroadcast.hub.showInfo())) await T.shareClick(sp, '#bcBgCamGo');   // start from a stopped show
    await sp.evaluate(() => {
      const md = navigator.mediaDevices, was = md.getDisplayMedia;
      md.getDisplayMedia = async () => {
        md.getDisplayMedia = was;
        const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const g = cv.getContext('2d'); let i = 0;
        setInterval(() => { g.fillStyle = 'hsl(' + (i++ * 9 % 360) + ',80%,50%)'; g.fillRect(0, 0, 320, 180); }, 60);
        const ac = new AudioContext(), osc = ac.createOscillator(), dst = ac.createMediaStreamDestination(); osc.connect(dst); osc.start();
        const st = cv.captureStream(15); st.addTrack(dst.stream.getAudioTracks()[0]); return st;
      };
    });
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(async () => (await bg(mod)).on, 30000), 'the picture arrives: ' + JSON.stringify(await bg(mod)));
    const look = () => mod.evaluate(() => { const v = $('streamBg'); return { muted: v.muted, paused: v.paused, row: !$('bcBgSoundRow').hidden, sw: $('bcBgSound').checked, tracks: v.srcObject ? v.srcObject.getAudioTracks().length : /opus/.test([...hudiniBroadcast.hub.recvs.values()][0]?.mime || '') ? 1 : 0 }; });
    let r = await look();
    check(r.muted && r.row && !r.sw && r.tracks === 1, 'the sound has arrived, the switch is off, nothing is heard: ' + JSON.stringify(r));
    await mod.evaluate(() => $('bcBgSound').click());
    await mod.mouse.click(5, 5);
    check(await until(async () => { r = await look(); return !r.muted && !r.paused; }), 'the switch turns the sound on: ' + JSON.stringify(r));
    await mod.evaluate(() => { const r = $('bcBgSoundRow'); r.closest('details').open = true; r.scrollIntoView({ block: 'center' }); });
    await mod.screenshot({ path: shot('moderator-sound') });
    await mod.evaluate(() => $('bcBgSound').click());
    check(await until(async () => (await look()).muted), 'and off again');
    await T.shareClick(sp, '#bcBgCamGo');
  });
  await mod.context().close(); await sp.context().close(); await widget.context().close();

  // ---------- the streamer's page has no WebRTC (the Linux app) ----------
  widget = await newWidget(); mod = await newMod(); sp = await newStreamer(false);

  await step('streamer without WebRTC: nothing says "not supported"', async () => {
    eq(await sp.evaluate(() => [typeof window.RTCPeerConnection, HudiniMedia.supported('cam'), HudiniMedia.supported('screen'), HudiniMedia.supported('mic')]), ['undefined', true, true, true], 'capture is offered without RTCPeerConnection');
    eq(await sp.evaluate(() => [$('bcCam').disabled, $('bcScreen').disabled, $('bcMic').disabled]), [false, false, false], 'the three buttons work');
    eq(await sp.evaluate(() => { const MR = window.MediaRecorder; window.MediaRecorder = undefined; const r = HudiniMedia.supported('cam'); window.MediaRecorder = MR; return r; }), false, 'without both roads it is not offered');
  });

  await step('streamer without WebRTC: the camera backdrop reaches the moderator at once', async () => {
    const t0 = Date.now();
    await cameraBackdrop(sp);
    check(await until(async () => (await bg(mod)).on, 20000), 'streamBg has a picture: ' + JSON.stringify(await bg(mod)));
    check(Date.now() - t0 < 9000, 'without the 5 s wait for a direct road: ' + (Date.now() - t0) + ' ms');
    check(await moving(async () => [await bg(mod)]), 'and it moves');
    eq((await bg(mod)).path, 'host', 'through the Host');
    check(await until(() => sp.evaluate(() => hudiniBroadcast.hub.backdropInfo().path === 'host'), 8000), 'the streamer sees the road: ' + await sp.evaluate(() => $('bcBgCamState').textContent));
    await sp.evaluate(() => $('bcBgCamState').scrollIntoView({ block: 'center' }));
    await sp.screenshot({ path: shot('streamer-no-webrtc') });
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(async () => !(await bg(mod)).on, 8000), 'stopped');
  });

  // The Linux app: a press of the one button, the system's screen choice, then the picture under the moderator's canvas
  await step('streamer without WebRTC: «my screen» for the moderators alone reaches the canvas, not the stream', async () => {
    await T.shareClick(sp, '#bcSrcScreen');
    check(await sp.evaluate(() => /ничего не видят/.test($('bcBgCamState').textContent)), 'nothing is shown before the click');
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(async () => (await bg(mod)).on, 20000), 'streamBg has a picture: ' + JSON.stringify(await bg(mod)));
    check(await moving(async () => [await bg(mod)]), 'and it moves');
    eq((await bg(mod)).path, 'host', 'through the Host');
    check(await until(() => sp.evaluate(() => /^Смотрят: 1 · через Host/.test($('bcBgCamState').textContent)), 8000), 'the streamer reads what the moderators see: ' + await sp.evaluate(() => $('bcBgCamState').textContent));
    eq(await sp.evaluate(() => [state.els.filter(e => e.type === 'stream').length, !!hudiniBroadcast.hub.local('screen'), hudiniBroadcast.hub.backdrop()?.what]), [0, false, 'screen'], 'no layer: the picture is only a backdrop');
    eq(await widget.evaluate(() => media.recvs.size), 0, 'the widget receives nothing');
    await sp.screenshot({ path: shot('streamer-screen-only') }); await mod.screenshot({ path: shot('moderator-screen-only') });
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(async () => !(await bg(mod)).on, 8000), 'stopped');
    // a refusal of the system is said in the card
    await sp.evaluate(() => { const md = navigator.mediaDevices; window.__gdm = md.getDisplayMedia; md.getDisplayMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; });
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(() => sp.evaluate(() => /ничего не видят\. Экран не выбран/.test($('bcBgCamState').textContent) && $('bcBgCamState').classList.contains('warn')), 5000), 'the reason is in the status line: ' + await sp.evaluate(() => $('bcBgCamState').textContent));
    await sp.evaluate(() => { navigator.mediaDevices.getDisplayMedia = window.__gdm; });
  });

  // Two receivers join one stream: for the second the recording starts anew and the first one is cut off without its tail (the same
  // happens to a late receiver, who gets the stored header and then the next one). The player must reset its parser at the new
  // header, else it takes the header for the rest of an unfinished block and the picture stands still or stays black for good.
  await step('streamer without WebRTC: the camera layer reaches the widget and the moderator and keeps moving', async () => {
    await T.shareClick(sp, '#bcCam');
    check(await until(async () => (await layers(widget))[0]?.w > 0 && (await layers(mod))[0]?.w > 0, 30000), 'a picture in both: ' + JSON.stringify([await layers(widget), await layers(mod)]));
    for(const [name, p] of [['widget', widget], ['moderator', mod]]){
      const a = await layers(p), ok = await moving(() => layers(p));
      check(ok, name + ' moves: ' + JSON.stringify([a, await layers(p)]));
    }
    await T.shareClick(sp, '#bcCam');
    check(await until(() => widget.evaluate(() => media.recvs.size === 0), 12000), 'stopped');
    await sp.evaluate(() => { state.els = state.els.filter(x => x.type !== 'stream'); commit(); });
  });
  await mod.context().close(); await sp.context().close(); await widget.context().close();

  // ---------- the moderator's page has no WebRTC ----------
  widget = await newWidget(); mod = await newMod(false); sp = await newStreamer();

  await step('moderator without WebRTC: receives the backdrop through the Host', async () => {
    await cameraBackdrop(sp);
    check(await until(async () => (await bg(mod)).on, 20000), 'streamBg has a picture: ' + JSON.stringify(await bg(mod)));
    check(await moving(async () => [await bg(mod)]), 'and it moves');
    await T.shareClick(sp, '#bcBgCamGo');
  });

  // What the decoder of WebKitGTK does unlike Chromium (media.js): it believes the alpha mark of a Chromium recording, and it
  // does not put a new recording behind the buffered one by itself. The second is imitated here with the 'segments' mode.
  await step('moderator as the Linux app: opaque headers, every new recording is placed after the last one', async () => {
    const linux = await newMod(false, p => p.addInitScript(() => Object.defineProperty(SourceBuffer.prototype, 'mode', { configurable: true, get: () => 'segments', set(){} })));
    await cameraBackdrop(sp);
    const played = () => linux.evaluate(() => { const v = $('streamBg'), b = v.buffered; return { t: v.currentTime, end: b.length ? b.end(b.length - 1) : 0 }; });
    check(await until(async () => { const s = await played(); return s.end > 8 && s.t > 7; }, 30000), 'the picture runs on past two borders between recordings: ' + JSON.stringify(await played()));
    const head = await until(() => linux.evaluate(() => { const e = [...hudiniBroadcast.hub.recvs.values()].find(x => x.purpose === 'bg'); return e?.seg.length ? [...e.seg[0].subarray(0, 400)].map(x => x.toString(16).padStart(2, '0')).join(' ') : ''; }));
    check(head && !head.includes('53 c0 81 01') && head.includes('ec 82 00 00'), 'the alpha mark of the header is blanked: ' + head.slice(0, 600));
    await T.shareClick(sp, '#bcBgCamGo');
    await linux.context().close();
  });

  await step('moderator without WebRTC: sends his camera to the widget after the streamer allows it', async () => {
    await host.api('/api/perms', { perms: { cam: true } });
    check(await until(() => mod.evaluate(() => !$('bcCam').disabled), 10000), 'the button is on');
    await T.shareClick(mod, '#bcCam');
    const pending = async () => (await host.api('/api/status')).media.pending;
    check(await until(async () => (await pending()).length === 1, 15000), 'the request reached the streamer');
    await host.api('/api/control', { action: 'mediaallow', key: (await pending())[0].key });
    check(await until(async () => (await layers(widget))[0]?.w > 0, 30000), 'the widget plays it: ' + JSON.stringify(await layers(widget)));
    check(await moving(() => layers(widget)), 'and it moves');
    await T.shareClick(mod, '#bcCam');
  });

  await host.stop(); await web.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
