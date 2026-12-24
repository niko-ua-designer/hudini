// Screen share for several minutes: does the picture keep moving and the sound keep playing, on both roads to OBS
// (directly, and through the Host). The shared screen draws the current time as black and white squares, so the widget can
// read from the picture itself how old it is; a frozen, black or foreign picture gives no fresh time.
'use strict';
const { T, Stream } = require('./stack');
const { step, check, until, sleep } = T;

const LIMITS = {
  direct: { freeze: 700, silence: 700, delay: 500, fps: 22, sound: 97 },
  host: { freeze: 1000, silence: 1000, delay: 4000, fps: 22, sound: 90 },
};

// Init script of the sharing page: its "screen" is a canvas with a clock and a steady tone
function fakeScreen(){
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720;
    const g = canvas.getContext('2d');
    setInterval(() => {
      const time = Math.floor(Date.now() / 10) % 65536;
      g.fillStyle = `hsl(${time / 5 % 360},70%,45%)`; g.fillRect(0, 80, 1280, 640);
      g.fillStyle = '#fff'; g.fillRect(time * 3 % 1280, 300, 120, 120);
      for(let bit = 0; bit < 16; bit++){ g.fillStyle = time >> bit & 1 ? '#fff' : '#000'; g.fillRect(bit * 80, 0, 80, 80); }
    }, 33);
    const audio = new AudioContext(), tone = audio.createOscillator(), volume = audio.createGain(), out = audio.createMediaStreamDestination();
    volume.gain.value = 0.3; tone.connect(volume).connect(out); tone.start();
    const stream = canvas.captureStream(30); stream.addTrack(out.stream.getAudioTracks()[0]);
    return stream;
  };
}

// Runs in the widget: writes down every fresh picture and the loudness of the sound
function startMeter(){
  const video = () => [...nodes.values()].find(n => n._el.type === 'stream' && n._el.kind === 'screen')?.querySelector('video');
  const m = window.__meter = { frames: [], sound: [], muted: 0 };
  const strip = new OffscreenCanvas(16, 1).getContext('2d', { willReadFrequently: true });
  let last = -1, heard = null, analyser = null, ctx = null;
  setInterval(() => {
    const v = video(); if(!v?.videoWidth) return;
    for(let bit = 0; bit < 16; bit++) strip.drawImage(v, (bit * 80 + 30) * v.videoWidth / 1280, 30 * v.videoHeight / 720, 20, 20, bit, 0, 1, 1);
    const px = strip.getImageData(0, 0, 16, 1).data; let time = 0;
    for(let bit = 0; bit < 16; bit++) if(px[bit * 4] > 127) time |= 1 << bit;
    if(time === last) return;
    last = time;
    const now = Date.now(), delay = ((Math.floor(now / 10) - time) % 65536 + 65536) % 65536 * 10;
    if(delay < 60000) m.frames.push([now, delay]);   // anything else is not our clock
  }, 15);
  const samples = new Float32Array(2048);
  setInterval(() => {
    const v = video(); if(!v?.videoWidth) return;
    if(heard !== v || !analyser){   // a new player after a reconnect: listen to it
      const tracks = v.captureStream().getAudioTracks(); if(!tracks.length) return;
      ctx ||= new AudioContext(); analyser = ctx.createAnalyser(); ctx.createMediaStreamSource(new MediaStream(tracks)).connect(analyser); heard = v;
    }
    analyser.getFloatTimeDomainData(samples);
    const loud = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    m.sound.push([Date.now(), v.muted || v.paused ? 0 : loud]);
  }, 100);
}

const median = list => [...list].sort((a, b) => a - b)[list.length >> 1] ?? null;
const share = (list, part) => [...list].sort((a, b) => a - b)[Math.floor(list.length * part)] ?? null;
// The longest time between two moments, the edges of the measurement included
const longestGap = (moments, from, to) => { const all = [from, ...moments, to]; return Math.max(...all.slice(1).map((t, i) => t - all[i])); };

function measure({ frames, sound }, from, to){
  const inTime = list => list.filter(([t]) => t >= from && t <= to);
  const pictures = inTime(frames), loud = inTime(sound).filter(([, level]) => level > 0.02), delays = pictures.map(([, d]) => d);
  const seconds = (to - from) / 1000, perSecond = Array(Math.floor(seconds)).fill(0);
  for(const [t] of pictures){ const n = Math.floor((t - from) / 1000); if(n < perSecond.length) perSecond[n]++; }
  const quarter = delays.length >> 2;
  return { seconds: Math.round(seconds), fps: +(pictures.length / seconds).toFixed(1), slowestSecondFps: Math.min(...perSecond), longestFreezeMs: longestGap(pictures.map(([t]) => t), from, to),
    delayMs: median(delays), delay95Ms: share(delays, 0.95), delayFirstQuarterMs: median(delays.slice(0, quarter)), delayLastQuarterMs: median(delays.slice(-quarter)),
    soundLevel: +(median(loud.map(([, l]) => l)) || 0).toFixed(3), soundPlayingPercent: +(100 * loud.length / Math.max(1, inTime(sound).length)).toFixed(1), longestSilenceMs: longestGap(loud.map(([t]) => t), from, to), perSecond };
}

// → { direct: {…numbers}, host: {…numbers} }
async function checkScreenShare({ minutes }){
  const numbers = {}, s = await new Stream().start();
  try{
    await step(`screen share for ${minutes} min`, async () => {
      const streamer = await s.page('streamer-screen', { app: false });
      await streamer.addInitScript(fakeScreen);
      const key = await s.host.api('/api/streamer/open', {});
      await streamer.goto(`${key.url}?streamer=1#hk=${key.key}&port=${key.port}`);
      await streamer.waitForFunction(() => window.hudiniBroadcast && document.getElementById('status').className.includes('ok'), null, { timeout: 20000 });
      const widgets = { direct: await s.widget(), host: await s.widget({ throughHost: true }) };
      await streamer.click('#bcScreen');
      check(await until(() => streamer.evaluate(() => state.els.some(e => e.kind === 'screen')), 10000), 'the screen is on stream');
      await streamer.evaluate(() => { beginChange(); Object.assign(state.els.find(e => e.kind === 'screen'), { sound: true, vol: 1 }); commit(); });
      for(const w of Object.values(widgets)) await w.evaluate(startMeter);
      for(const [road, w] of Object.entries(widgets))
        check(await until(() => w.evaluate(() => __meter.frames.length > 5 && __meter.sound.some(x => x[1] > 0.02)), 30000), `${road}: picture and sound have come`);
      await sleep(3000);
      const from = Date.now();
      while(Date.now() - from < minutes * 60000) await sleep(1000);
      const to = Date.now();
      for(const [road, w] of Object.entries(widgets)){
        const n = numbers[road] = measure(await w.evaluate(() => __meter), from, to), limit = LIMITS[road];
        const path = await w.evaluate(() => [...media.recvs.values()].find(r => r.kind === 'screen')?.path);
        check(path === road, `${road}: went by its own road`, path);
        check(n.fps >= limit.fps, `${road}: ${n.fps} pictures a second (at least ${limit.fps})`);
        check(n.longestFreezeMs <= limit.freeze, `${road}: the longest freeze is ${n.longestFreezeMs} ms (up to ${limit.freeze})`);
        check(n.longestSilenceMs <= limit.silence, `${road}: the longest silence is ${n.longestSilenceMs} ms (up to ${limit.silence})`);
        check(n.soundPlayingPercent >= limit.sound, `${road}: the sound plays ${n.soundPlayingPercent}% of the time (at least ${limit.sound})`);   // many short gaps
        check(n.delay95Ms <= limit.delay, `${road}: the picture is ${n.delayMs} ms old, at worst (95%) ${n.delay95Ms} (up to ${limit.delay})`);
      }
    });
  }finally{ await s.close(); }
  return numbers;
}

module.exports = { checkScreenShare, measure };
