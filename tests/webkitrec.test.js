// The screen with sound from the app on Linux (WebKitGTK). Two things of that engine once left the moderators and OBS without a picture:
//  - its recorder writes sound and picture out of order, which Chromium refuses: panel/recording.js puts the blocks in order (webmCutter);
//  - a player that is muted before it gets a stream never starts and stops the capture: the page's own players get a
//    picture without sound and stay unmuted.
// fixtures/webkitgtk-sound.webm: 2.5 s recorded by WebKitGTK 2.54.3 from a canvas and an oscillator.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq } = T;
T.extraArgs.push('--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream');

(async () => {
  const web = await T.webServer();
  const p = await T.newPage('panel');
  await p.goto(`${web.url}/panel/moderator.html`);
  await p.waitForFunction(() => !!window.HudiniMedia && !!window.HudiniRecording);
  const file = fs.readFileSync(path.join(__dirname, 'fixtures/webkitgtk-sound.webm')).toString('base64');

  // Plays the pieces like the receiver does → the error of the player, the length and the size of the picture
  const play = pieceSize => p.evaluate(async ([b64, pieceSize]) => {
    const d = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), order = pieceSize && HudiniRecording.webmCutter(3000), pieces = [];
    if(!order) pieces.push(d);
    else for(let i = 0; i < d.length; i += pieceSize)for(const x of order(d.subarray(i, i + pieceSize), i + pieceSize >= d.length)) pieces.push(x.data);
    const v = document.createElement('video'), ms = new MediaSource(); v.muted = true; v.src = URL.createObjectURL(ms);
    await new Promise(r => ms.onsourceopen = r);
    const sb = ms.addSourceBuffer('video/webm;codecs=vp8,opus'); sb.mode = 'sequence';
    for(const x of pieces){ if(v.error || ms.readyState !== 'open') break; try{ sb.appendBuffer(x); }catch{ break; } await new Promise(r => sb.onupdateend = r); }
    await new Promise(r => setTimeout(r, 200));
    return { error: v.error?.message || '', sec: !v.error && sb.buffered.length ? sb.buffered.end(sb.buffered.length - 1) - sb.buffered.start(0) : 0, w: v.videoWidth };
  }, [file, pieceSize]);

  await step('a recording of WebKitGTK with sound plays in Chromium only after its blocks are put in order', async () => {
    const raw = await play(0);
    check(/before the previous block/.test(raw.error), 'as it is, Chromium refuses it: ' + raw.error);
    for(const size of [997, 9000, 1e6]){
      const r = await play(size);
      check(!r.error && r.w === 160 && r.sec > 2, `in order, pieces of ${size} bytes: ` + JSON.stringify(r));
    }
  });

  await step('sound without a new picture is not held back for long', async () => {
    const wait = await p.evaluate(async b64 => {
      const d = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), order = HudiniRecording.webmCutter(3000);
      const el = (id, body) => new Uint8Array([...id, 0x40 | body.length >> 8, body.length & 255, ...body]);
      const block = (track, ms) => el([0xa3], [0x80 | track, ms >> 8, ms & 255, 0x80, 1, 2, 3]);
      let at = 0; while(!(d[at] === 0x1f && d[at + 1] === 0x43 && d[at + 2] === 0xb6 && d[at + 3] === 0x75)) at++;
      order(d.subarray(0, at)); order(new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 1, 255, 255, 255, 255, 255, 255, 255, ...el([0xe7], [0])]));
      order(block(1, 0));   // one picture, then the screen stands still
      for(let ms = 0; ms < 3000; ms += 20) if(order(block(2, ms)).length && ms) return ms;
      return -1;
    }, file);
    check(wait > 0 && wait <= 600, `the sound goes on after ${wait} ms`);
  });

  // The order function alone, without a browser
  require('../web/panel/recording.js');
  // all the bytes the cutter gives for a piece
  const cutter = () => { const cut = HudiniRecording.webmCutter(3000); return (d, end) => new Uint8Array(Buffer.concat(cut(d, end).map(x => x.data))); };
  const rec = new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures/webkitgtk-sound.webm')));
  // Whole elements only, or it throws → [[track, time, content], ...]; the flags are left out: a frame with its length said has others
  const blocks = d => {
    const out = []; let time = 0;
    const head = at => {
      const idLen = Math.clz32(d[at]) - 23, sizeAt = at + idLen, n = Math.clz32(d[sizeAt]) - 23;
      if(idLen > 4 || n > 8) throw new Error('no element at ' + at);
      let id = 0, size = d[sizeAt] & (0xff >> n); for(let i = at; i < sizeAt; i++) id = id * 256 + d[i];
      for(let i = 1; i < n; i++) size = size * 256 + d[sizeAt + i];
      return { id, body: sizeAt + n, end: sizeAt + n + size };
    };
    for(let at = 0; at < d.length;){
      const e = head(at);
      if(e.id === 0x18538067 || e.id === 0x1f43b675){ at = e.body; continue; }
      if(e.end > d.length) throw new Error('a torn element at ' + at);
      if(e.id === 0xe7){ time = 0; for(let i = e.body; i < e.end; i++) time = time * 256 + d[i]; }
      let b = e.id === 0xa3 ? e.body : 0, end = e.end;
      if(e.id === 0xa0) for(let x = head(e.body); ; x = head(x.end)) if(x.id === 0xa1){ b = x.body; end = x.end; break; }
      if(b) out.push([d[b] & 0x7f, time + ((d[b + 1] << 8 | d[b + 2]) << 16 >> 16), Buffer.from(d.subarray(b + 4, end)).toString('base64')]);
      at = e.end;
    }
    return out;
  };
  const inOrder = list => list.every((b, i) => !i || b[1] >= list[i - 1][1]);
  const track = (list, n) => list.filter(b => b[0] === n).map(b => b[2]);
  const begins = (all, part) => part.every((x, i) => x === all[i]);
  const ordered = (d, cuts) => {
    const order = cutter(), out = []; let from = 0;
    for(const to of [...cuts, d.length]){ out.push(order(d.subarray(from, to), to === d.length)); from = to; }
    return new Uint8Array(Buffer.concat(out));
  };
  let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const someCuts = n => Array.from({ length: rnd(12) }, () => rnd(n)).sort((a, b) => a - b);
  const warn = console.warn;

  await step('the order: any cut gives every block once, a torn end loses only its last block', async () => {
    const all = blocks(rec), byByte = blocks(ordered(rec, rec.keys()));
    check(inOrder(byByte) && byByte.length === all.length && [1, 2].every(n => begins(track(all, n), track(byByte, n))), 'byte by byte: ' + byByte.length + ' of ' + all.length);
    let bad = '';
    for(let i = 0; i < 400 && !bad; i++){
      const n = rnd(rec.length), got = blocks(ordered(rec.slice(0, n), someCuts(n + 1)));
      if(!inOrder(got) || ![1, 2].every(t => begins(track(all, t), track(got, t)))) bad = 'cut at ' + n;
    }
    eq(bad, '', '400 recordings torn at random places');
  });

  await step('the order: a damaged recording never throws and never gives a torn element or a jump back', async () => {
    let bad = '', warned = 0; console.warn = () => warned++;
    for(let i = 0; i < 1500 && !bad; i++){
      let d = rec.slice(); const at = rnd(d.length);
      if(i % 3 === 0) for(let k = 0; k < 12; k++) d[rnd(d.length)] = rnd(256);
      else if(i % 3 === 1) for(let k = 0; k < 8; k++) d[rnd(400)] = rnd(256);
      else d = new Uint8Array(Buffer.concat([d.subarray(0, at), d.subarray(at + rnd(20000))]));   // a piece is missing
      try{ if(!inOrder(blocks(ordered(d, someCuts(d.length))))) bad = 'a jump back in ' + i; }catch(e){ bad = i + ': ' + e.message; }
    }
    console.warn = warn;
    eq(bad, '', '1500 damaged recordings');
    check(warned > 100, 'the damage was noticed: ' + warned);
    console.warn = () => {};
    const order = cutter(), before = order(rec), hit = order(new Uint8Array(64)), after = order(rec, true);
    console.warn = warn;
    const got = blocks(new Uint8Array(Buffer.concat([before, hit])));
    check(got.length === blocks(rec).length && inOrder(got) && !after.length, 'what came before the damage goes out, nothing after it');
  });

  await step('own capture is never heard: whatever the sound does, an unmuted player has none', async () => {
    const r = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const ac = new AudioContext(), osc = ac.createOscillator(); osc.start();
      const tone = () => { const out = ac.createMediaStreamDestination(); osc.connect(out); return out.stream.getAudioTracks()[0]; };
      const picture = () => { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 320; c.height = 180; const t = setInterval(() => { g.fillStyle = g.fillStyle === '#ffffff' ? '#000' : '#fff'; g.fillRect(0, 0, 320, 180); }, 50); return c.captureStream(20); };
      const hub = HudiniMedia.createHub({ id: 'a'.repeat(16), addr: () => 'streamer', keys: () => null, publish(){}, desired: () => [] });
      const loud = v => !v.muted && !!v.srcObject?.getAudioTracks().length;
      const layer = () => { const v = document.createElement('video'); v.autoplay = v.muted = true; return v; };
      const res = {};
      // a camera that brings sound of its own, a screen whose sound ends, a microphone, the backdrop
      const cam = picture(); cam.addTrack(tone());
      const screen = picture(), sound = tone(); screen.addTrack(sound);
      const src = { cam: await hub.share('cam', cam), screen: await hub.share('screen', screen), mic: await hub.share('mic', new MediaStream([tone()])) };
      const back = picture(); back.addTrack(tone()); src.back = hub.shareBackdrop(back);
      const v = { cam: layer(), screen: layer(), mic: layer() };
      const paint = () => { for(const k in v) hub.bind(v[k], hub.streamFor(hub.id, k), { muted: true, kind: k }); };
      paint(); await wait(600); sound.dispatchEvent(new Event('ended')); await wait(300); paint();
      res.loud = [...Object.values(v), src.cam.probe, src.screen.probe, src.back.probe].filter(loud).length;
      res.micMuted = v.mic.muted; res.micProbe = src.mic.probe; res.kept = src.screen.stream.getAudioTracks().length;
      // the same <video> gets a stream with sound afterwards: muted in the same turn
      hub.bind(v.cam, { stream: new MediaStream([...cam.getVideoTracks(), tone()]) }, { muted: true }); res.nextMuted = v.cam.muted;
      // replaced before it began to play: the first play() must not mute the second picture
      const quick = layer(), one = new MediaStream(cam.getVideoTracks()), two = new MediaStream(screen.getVideoTracks());
      hub.bind(quick, { stream: one, view: true, local: true }); hub.bind(quick, { stream: two, view: true, local: true });
      await wait(500); res.quick = [quick.muted, quick.videoWidth > 0, quick.paused];
      // a page that nobody has clicked may play only muted
      const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function(){ return this.muted ? play.call(this) : Promise.reject(new DOMException('no click', 'NotAllowedError')); };
      const shy = document.createElement('video'); hub.bind(shy, { stream: new MediaStream(cam.getVideoTracks()), view: true, local: true });
      await wait(500); HTMLMediaElement.prototype.play = play; res.shy = [shy.muted, shy.videoWidth > 0, shy.paused];
      hub.close(); ac.close(); return res;
    });
    eq(r, { loud: 0, micMuted: true, micProbe: null, kept: 1, nextMuted: true, quick: [false, true, false], shy: [true, true, false] }, 'camera, screen, microphone, backdrop');
  });

  await step('the page plays its own capture as a picture without sound, unmuted', async () => {
    const r = await p.evaluate(async () => {
      const ac = new AudioContext(), out = ac.createMediaStreamDestination();
      const stream = await HudiniMedia.capture('screen', { sound: false }); stream.addTrack(out.stream.getAudioTracks()[0]);
      const hub = HudiniMedia.createHub({ id: 'a'.repeat(16), addr: () => 'streamer', keys: () => null, publish(){}, desired: () => [] });
      const src = await hub.share('screen', stream), v = document.createElement('video'); v.muted = true;
      hub.bind(v, hub.streamFor(hub.id, 'screen'), { muted: true }); hub.bind(v, hub.streamFor(hub.id, 'screen'), { muted: true });
      await new Promise(r => setTimeout(r, 1500));
      const look = x => ({ sound: x.srcObject.getAudioTracks().length, muted: x.muted, picture: x.videoWidth > 0 });
      const res = { probe: look(src.probe), layer: look(v), recorded: src.stream.getAudioTracks().length };
      hub.close(); ac.close(); return res;
    });
    const want = { sound: 0, muted: false, picture: true };
    eq(r, { probe: want, layer: want, recorded: 1 }, 'the check of the frames and the layer have no sound, the recording has it');
  });

  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
