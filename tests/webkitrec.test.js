// The screen with sound from the app on Linux (WebKitGTK). Two things of that engine once left the moderators and OBS without a picture:
//  - its recorder writes sound and picture out of order, which Chromium refuses: media.js puts the blocks in order (webmOrder);
//  - a player that is muted before it gets a stream never starts and stops the capture: the page's own players get a
//    picture without sound and stay unmuted.
// fixtures/webkitgtk-sound.webm: 2.5 s recorded by WebKitGTK 2.54.3 from a canvas and an oscillator.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq } = T;
T.extraArgs.push('--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen');

(async () => {
  const web = await T.webServer();
  const p = await T.newPage('panel');
  await p.goto(`${web.url}/panel/moderator.html`);
  await p.waitForFunction(() => !!window.HudiniMedia);
  const file = fs.readFileSync(path.join(__dirname, 'fixtures/webkitgtk-sound.webm')).toString('base64');

  // Plays the pieces like the receiver does → the error of the player, the length and the size of the picture
  const play = pieceSize => p.evaluate(async ([b64, pieceSize]) => {
    const d = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), order = pieceSize && HudiniMedia.webmOrder(), pieces = [];
    if(!order) pieces.push(d);
    else for(let i = 0; i < d.length; i += pieceSize){ const x = order(d.subarray(i, i + pieceSize), i + pieceSize >= d.length); if(x.length) pieces.push(x); }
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
      const d = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), order = HudiniMedia.webmOrder();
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
