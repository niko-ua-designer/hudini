// The recording of a camera, screen or microphone for the road through the Host (shared/media.js seals and sends it).
//   HudiniRecording.record(stream, recorderOptions, segMs, onPiece) -> { stop() }
// onPiece(bytes, start) gets whole WebM elements. A piece with start:true begins with the stream header and a key frame, about every
// segMs; it is played from there without what came before. The recording itself is not interrupted, so the sound has no gaps.
(function(root){
  'use strict';
  const SLICE_MS = 100;   // how often the recorder gives its data
  const WEBM = { SEGMENT:0x18538067, TRACKS:0x1654ae6b, TRACK:0xae, NUMBER:0xd7, TYPE:0x83, CLUSTER:0x1f43b675, TIME:0xe7, BLOCK:0xa3, GROUP:0xa0, GROUP_BLOCK:0xa1, DURATION:0x9b };
  const SOUND_OFF_MS = 40;     // a sound packet this far from its place is really late or early
  const ORDER_HOLD_MS = 500;   // how long the sound waits for a picture that has no new frame

  // ---------- a still picture ----------
  // A screen where nothing moves gives no frames. The recorder then holds the sound back, and the players stop. steady-worker.js
  // repeats the last frame instead. Only Chromium can do it; the recording of other engines is taken as it is.
  function steady(stream){
    const track = stream.getVideoTracks()[0];
    if(!track || !root.MediaStreamTrackProcessor || !root.MediaStreamTrackGenerator) return { stream, keysOnTime:false, stop(){} };
    const { readable } = new MediaStreamTrackProcessor({ track }), out = new MediaStreamTrackGenerator({ kind:'video' }), worker = new Worker('steady-worker.js?v=1');
    worker.postMessage({ readable, writable:out.writable }, [readable, out.writable]);
    return { stream:new MediaStream([out, ...stream.getAudioTracks()]), keysOnTime:true, stop(){ worker.terminate(); out.stop(); } };
  }

  // ---------- the WebM ----------
  // The element at `at` -> { id, body, end } (end: Infinity when its size is not known), or null when its head is not whole yet
  function element(d, at){
    const idLen = Math.clz32(d[at]) - 23, sizeAt = at + idLen, sizeLen = Math.clz32(d[sizeAt]) - 23;
    if(!(idLen > 0 && idLen < 5) || !(sizeLen > 0 && sizeLen < 9) || sizeAt + sizeLen > d.length){
      if(d.length - at >= 12) throw new Error('not a WebM');
      return null;
    }
    let id = 0, size = d[sizeAt] & (0xff >> sizeLen), unknown = size === (0xff >> sizeLen);
    for(let i = at; i < sizeAt; i++) id = id * 256 + d[i];
    for(let i = 1; i < sizeLen; i++){ size = size * 256 + d[sizeAt + i]; unknown &&= d[sizeAt + i] === 0xff; }
    const body = sizeAt + sizeLen;
    return { id, body, end:unknown ? Infinity : body + size };
  }
  // The elements inside e
  function* inside(d, e){
    for(let at = e.body; at < e.end;){
      const x = element(d, at); if(!x || x.end > e.end) throw new Error('a torn element');
      yield x; at = x.end;
    }
  }
  // -> { count, video: the number of the picture's track, 0 when there is none }
  function readTracks(d, tracks){
    let count = 0, video = 0;
    for(const t of inside(d, tracks)){
      if(t.id !== WEBM.TRACK) continue;
      const own = [...inside(d, t)], value = id => { const e = own.find(x => x.id === id); return e ? d[e.body] : 0; };
      count++;
      if(value(WEBM.TYPE) === 1) video = value(WEBM.NUMBER);
    }
    return { count, video };
  }
  // Where the track number of the block begins (a group keeps its block among other elements)
  function blockAt(d, e){
    if(e.id === WEBM.BLOCK) return e.body;
    for(const x of inside(d, e)) if(x.id === WEBM.GROUP_BLOCK) return x.body;
    throw new Error('a group without a block');
  }
  function joined(parts){
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let n = 0; for(const p of parts){ out.set(p, n); n += p.length; }
    return out;
  }
  // A frame of the picture as a group that says how long it lasts. Otherwise a player guesses the length of the last frame before a
  // new start, takes the pause for a break in the recording and throws the picture away until the next key frame
  function withDuration(b, ms){
    const e = element(b.data, 0);
    let body = b.data.slice(e.body);
    if(e.id === WEBM.BLOCK){
      body[3] &= 0x7f;   // the mark of a key frame of a simple block: a group has a reference to another frame instead
      const size = new Uint8Array(9); size[0] = WEBM.GROUP_BLOCK; new DataView(size.buffer).setBigUint64(1, BigInt(body.length)); size[1] = 1;
      body = joined([size, body, b.key ? [] : [0xfb, 0x81, 0xff]]);
    }else if([...inside(b.data, e)].some(x => x.id === WEBM.DURATION)) return b.data;
    const head = new Uint8Array(9), tail = new Uint8Array([WEBM.DURATION, 0x84, 0, 0, 0, 0]);
    head[0] = WEBM.GROUP; new DataView(head.buffer).setBigUint64(1, BigInt(body.length + tail.length)); head[1] = 1;
    new DataView(tail.buffer).setUint32(2, ms);
    return joined([head, body, tail]);
  }
  // How long an Opus packet plays, ms (RFC 6716, 3.1)
  function opusMs(toc, second){
    const kind = toc >> 3, frame = kind < 12 ? [10, 20, 40, 60][kind & 3] : kind < 16 ? [10, 20][kind & 1] : [2.5, 5, 10, 20][kind & 3];
    return frame * [1, 2, 2, second & 0x3f][toc & 3];
  }
  // 20 ms of silence as a block of this track
  const silence = track => new Uint8Array([WEBM.BLOCK, 0x87, track, 0, 0, 0x80, 0xfc, 0xff, 0xfe]);
  // The head of a Cluster. Its size is left open: more blocks come with the next piece
  function clusterHead(time){
    const head = new Uint8Array(22), v = new DataView(head.buffer);
    v.setUint32(0, WEBM.CLUSTER); head.fill(0xff, 4, 12); head[4] = 1;
    head[12] = WEBM.TIME; head[13] = 0x88; v.setBigUint64(14, BigInt(time));
    return head;
  }

  // Cuts one recording: takes the recorder's data, gives back [{ data, start }].
  // The recorder of WebKitGTK writes sound and picture as they come out of their encoders, so the time jumps back all the
  // time, and Chromium (OBS, the moderators) refuses such a recording with its first jump. The blocks are put in order here.
  // Where the recording turns out to be damaged it ends, and record() starts the next one.
  function webmCutter(segMs){
    let rest = new Uint8Array(0), waiting = [], clusterTime = 0, last = 0, started = false, broken = false;
    let count = 0, video = 0, startAt = null, clusterAt = 0;   // clusterAt: the time of the open Cluster
    const header = [], newest = new Map();   // track -> the time of its newest block
    let zero = null;      // the time of the first Cluster
    let soundAt = null;   // where the next sound packet belongs
    function hold(d, at, e){
      const data = d.slice(at, e.end), pos = blockAt(d, e) - at;   // our recordings have two tracks: the number takes one byte
      if(!(data[pos] & 0x80) || pos + 4 > data.length) throw new Error('a block without a head');
      const track = data[pos], came = clusterTime + new DataView(data.buffer).getInt16(pos + 1);
      const time = (track & 0x7f) === video ? came : placeSound(came, track, opusMs(data[pos + 4], data[pos + 5]));
      if(time === null) return;
      newest.set(track, Math.max(time, newest.get(track) ?? 0));
      const picture = (track & 0x7f) === video, key = !video || (picture && !(data[pos + 4] & 1));   // VP8 marks a key frame in the lowest bit
      waiting.push({ data, pos, time, key, picture });
    }
    // The recorder stamps the sound packets a few ms early or late. A player cuts what overlaps and closes the gaps, so the sound
    // runs ahead of the picture, a second in half a minute, and then stops for want of data. Here every packet follows the
    // one before; what is really missing is filled with silence. -> its time, null: left out, the sound is ahead
    function placeSound(came, track, ms){
      const off = soundAt === null ? 0 : came - soundAt;
      if(off < -SOUND_OFF_MS && off > -1000) return null;
      if(soundAt === null || Math.abs(off) > 5000 || off <= -1000) soundAt = came;
      else if(off > SOUND_OFF_MS) for(; came - soundAt >= 20; soundAt += 20) waiting.push({ data:silence(track), pos:2, time:Math.round(soundAt), key:!video, picture:false });
      const time = Math.round(soundAt);
      soundAt += ms;
      return time;
    }
    // The blocks up to this time
    function release(upTo){
      waiting.sort((a, b) => a.time - b.time);
      const out = waiting.filter(b => b.time <= upTo), pieces = [];
      waiting = waiting.filter(b => b.time > upTo);
      for(const b of out) b.time = last = Math.max(last, b.time);   // one that came too late even so
      for(const [i, b] of out.entries()){
        const start = startAt === null || (b.key && b.time - startAt >= segMs);
        if(start) startAt = b.time;
        if(start || !pieces.length) pieces.push({ start, parts:start ? [...header] : [] });
        const parts = pieces.at(-1).parts;
        if(start || b.time - clusterAt > 30000) parts.push(clusterHead(clusterAt = b.time));
        new DataView(b.data.buffer).setInt16(b.pos + 1, b.time - clusterAt);
        const after = b.picture && (out.slice(i + 1).find(x => x.picture) || waiting.find(x => x.picture));   // the next frame
        parts.push(after && after.time > b.time ? withDuration(b, after.time - b.time) : b.data);
      }
      return pieces.map(p => ({ start:p.start, data:joined(p.parts) }));
    }
    // Takes the whole elements of `d` in -> where the unfinished rest begins
    function read(d){
      let at = 0;
      while(at < d.length){
        const e = element(d, at); if(!e) break;
        if(e.id === WEBM.SEGMENT && !started){ header.push(new Uint8Array([0x18, 0x53, 0x80, 0x67, 1, 255, 255, 255, 255, 255, 255, 255])); at = e.body; continue; }   // its size is not known
        if(e.id === WEBM.CLUSTER){ started = true; at = e.body; continue; }
        if(e.end === Infinity) throw new Error('an element without an end');
        if(e.end > d.length) break;
        if(e.id === WEBM.TIME){
          clusterTime = 0; for(let i = e.body; i < e.end; i++) clusterTime = clusterTime * 256 + d[i];
          if(clusterTime > Number.MAX_SAFE_INTEGER) throw new Error('a wrong time');
          zero ??= clusterTime; clusterTime -= zero;   // WebKitGTK goes on with the clock of the recording before
        }
        else if(e.id === WEBM.BLOCK || e.id === WEBM.GROUP) hold(d, at, e);
        else if(!started){   // the header; an index at the end has wrong places now
          if(e.id === WEBM.TRACKS) ({ count, video } = readTracks(d, e));
          header.push(d.slice(at, e.end));
        }
        at = e.end;
      }
      return at;
    }
    // end:true with the last data: nothing waits any more
    return (data, end) => {
      if(broken) return [];
      const d = joined([rest, data]);
      try{ rest = d.slice(read(d)); }
      catch(err){ broken = true; rest = new Uint8Array(0); console.warn('[media] recording:', err.message); }
      if(end || broken || !newest.size) return release(Infinity);
      // all tracks have come this far, and the newest frame of the picture waits for the next one to know how long it lasts
      const times = [...newest].map(([track, time]) => (track & 0x7f) === video ? time - 1 : time);
      return release(Math.max(times.length < count ? 0 : Math.min(...times), Math.max(...times) - ORDER_HOLD_MS));
    };
  }

  // ---------- the recorder ----------
  function record(stream, options, segMs, onPiece){
    const source = steady(stream);
    let rec = null, stopped = false, startedAt = 0, chain = Promise.resolve();
    function begin(){
      const cut = webmCutter(segMs);
      let mine;
      startedAt = performance.now();
      try{ mine = new MediaRecorder(source.stream, { ...options, videoKeyFrameIntervalDuration:segMs }); }catch(e){ console.warn('[media] recorder:', e.message); return; }
      rec = mine;
      mine.ondataavailable = e => {
        const end = mine.state === 'inactive';
        chain = chain.then(async () => {
          const data = new Uint8Array(await e.data.arrayBuffer());
          if(stopped) return;
          for(const p of cut(data, end)){ if(p.start) startedAt = performance.now(); onPiece(p.data, p.start); }
        }).catch(e => console.warn('[media] recording:', e.message));
      };
      mine.start(SLICE_MS);
    }
    // No new start for a while: the engine does not make key frames on request (all but Chromium), or the recording broke.
    // The next recording begins with one
    const watch = setInterval(() => {
      if(performance.now() - startedAt < segMs * (source.keysOnTime ? 2 : 1)) return;
      startedAt = performance.now();
      if(!rec || rec.state === 'inactive') return begin();
      rec.onstop = () => { if(!stopped) begin(); };
      rec.stop();
    }, segMs / 6);
    begin();
    return { stop(){ if(stopped) return; stopped = true; clearInterval(watch); if(rec && rec.state !== 'inactive') rec.stop(); source.stop(); } };
  }

  root.HudiniRecording = { record, webmCutter };
})(typeof window !== 'undefined' ? window : globalThis);
