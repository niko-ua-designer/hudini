// Camera, screen and microphone: capture, transport and display. Shared by the panel and the OBS widget (load after core.js).
//
// Two paths, chosen automatically (a page without WebRTC, like the app's WebKitGTK on Linux, takes path 2 at once, both ways:
// as a sender its offer carries p2:true and a stub SDP, and only the recording goes over /media):
//  1. WebRTC straight between the two machines (iceServers: [], host candidates only, DTLS-SRTP). Low latency.
//     The offer/answer and the ICE candidates travel over the room's MQTT topic `rtc`, sealed with the room key,
//     so the DTLS fingerprint in the SDP cannot be swapped without the key.
//  2. Fallback when ICE does not come up in ICE_MS: MediaRecorder cuts WebM pieces, every piece is sealed with the room key
//     and goes through the Host's WebSocket /media?sid=. The receiver unseals it and plays it through MediaSource.
//
// `rtc` topic payload: [u16 BE header length][JSON header <= 300 bytes][sealed body], all together <= 64 KB.
//   header: { v:1, sid, kind:'cam'|'screen'|'mic', t:'offer'|'answer'|'ice'|'bye'|'want'|'have', to?:'widget'|'streamer'|'m:<mqtt client id>', from }  (the Host reads this and stamps `from` itself:
//     the real address of the sender; a receiver trusts only this field and drops a body whose `a` disagrees. `tkt` is the Host's alone.)
//   body (sealed JSON, the Host cannot read it): { t, kind, sid, from:<hub id>, a:<own Host address>, to:<hub id>|'*', sdp?, cand?, mime?, bg?, p2?, owner? }
//   p2 in a `want`: the receiver asks for the road through the Host; p2 in an `offer`: the sender has no other road.
// The body repeats kind, sid and t: a receiver rejects the message when they differ from the header.
// Discovery: a receiver sends `want` {owner, kind} (any sid); the owner answers with an `offer`, the Host registers the receiver as a peer of that sid.
// Media frame on /media: [1 byte: 0 = first piece of a recording (stream header), 1 = next piece][sealed: 8 bytes sender time (float64) + WebM bytes].
// First text message on /media: { u:'mod', p:<password> } | { u:'streamer', p:<panel session> } | { u:'widget' }, plus t:<ticket>.
// The ticket is made by the Host for one MQTT connection and one sid, and sent to that connection alone on the `rtc` topic (t:'tkt', from the Host)
// when it owns the stream or is addressed by an offer/have. Without it /media does not let anyone in.
// Sound belongs to a microphone and a screen (what the system dialog lets the person share with it); the audio tracks of a camera
// are never played, a microphone has no picture. A screen is silent until the layer or the moderator's backdrop switch asks for it.
// Panel backdrop: the streamer's screen, or a video device of the streamer's computer (OBS Virtual Camera). The device goes out as a
// second source of kind 'screen' marked bgOnly: it answers nothing but a moderator's backdrop `want`, sends no `have` and never reaches
// the widget (OBS would show its own picture inside itself). While it runs, the streamer sends a `want` that asks for nothing
// (no owner, no bg) every HAVE_MS: the Host passes a `want` on without opening a session, and a panel that has not touched media
// yet starts asking for the backdrop. A receiver sees an ordinary backdrop offer.
(function(root){
  'use strict';
  const KINDS = ['cam', 'screen', 'mic'];
  const SID_RE = /^[A-Za-z0-9_-]{8,32}$/, ID_RE = /^[A-Za-z0-9_-]{1,40}$/, ADDR_RE = /^(widget|streamer|m:[\w.:-]{1,64})$/;
  const RTC_T = ['offer', 'answer', 'ice', 'bye', 'want', 'have', 'tkt'];   // tkt: only the Host makes it (the /media ticket), see onPacket
const TK_RE = /^[A-Za-z0-9_-]{16,64}$/;
  const MIMES = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'audio/webm;codecs=opus'];
  // What a recording of a kind may carry: a camera shows a picture only, a screen may come with sound, a microphone has sound only. Anything else is not played.
  const KIND_MIMES = { cam:['video/webm;codecs=vp8'], screen:['video/webm;codecs=vp8', 'video/webm;codecs=vp8,opus'], mic:['audio/webm;codecs=opus'] };
  const ICE_MS = 5000, STATS_MS = 1000, HAVE_MS = 4000, WANT_MS = 3000, P2_KEEP_MS = 12000, MAX_PEERS = 8, MAX_SDP = 60000, MAX_CHUNK = 900 * 1024, SEG_MS = 3000, QUEUE_BYTES = 600 * 1024;
  // Quality presets: camera 720p30, screen 1080p30, the panel background 720p15 on a smaller bitrate,
  // the backdrop from a video device 720p30 (a live picture to place layers by; every moderator costs the streamer one more encoder)
  const QUALITY = {
    cam:{ w:1280, h:720, fps:30, bps:2500000 },
    screen:{ w:1920, h:1080, fps:30, bps:4000000 },
    bg:{ w:1280, h:720, fps:15, bps:800000 },
    obs:{ w:1280, h:720, fps:30, bps:1500000 },
    mic:{ bps:64000 },
    screenSound:{ bps:128000 },   // music and game sound, not a voice
  };
  const REC_BPS = { cam:2000000, screen:3500000, mic:64000 };   // the recorder for path 2: together with sound under 4 Mbit/s
  // The pieces of the current segment are kept for a second player of the same stream (the backdrop beside a layer, two copies of a layer)
  const SEG_KEEP = 60, SEG_KEEP_BYTES = 8 * 1024 * 1024, PEND_MAX = 80;
  const NO_RTC_SDP = 'v=0\r\n';   // the offer of a sender without WebRTC (an older receiver cannot use it and takes the Host road after its wait)

  // uniform pick from the alphabet: bytes at or above the largest multiple of the length are thrown away (no modulo bias)
  const rnd = (n, abc) => { const lim = 256 - (256 % abc.length); let s = ''; while(s.length < n){ for(const b of crypto.getRandomValues(new Uint8Array(n * 2))){ if(b < lim && s.length < n) s += abc[b % abc.length]; } } return s; };
  const newSid = () => rnd(12, 'abcdefghijklmnopqrstuvwxyz0123456789');
  const isStr = v => typeof v === 'string';

  // ---------- wire format ----------
  function wrapRtc(head, sealed){
    if(!head || head.v !== 1 || !KINDS.includes(head.kind) || !SID_RE.test(head.sid) || !RTC_T.includes(head.t)) throw new Error('bad rtc header');
    const h = TE.encode(JSON.stringify(head)); if(h.length > 300) throw new Error('bad rtc header');
    const out = new Uint8Array(2 + h.length + sealed.length);
    out[0] = h.length >> 8; out[1] = h.length & 255; out.set(h, 2); out.set(sealed, 2 + h.length);
    return out;
  }
  function unwrapRtc(buf){
    const b = new Uint8Array(buf); if(b.length < 2 + 10 + 30 || b.length > 65536) return null;
    const n = (b[0] << 8) | b[1]; if(n < 10 || n > 300 || b.length < 2 + n + 30) return null;
    let h; try{ h = JSON.parse(TD.decode(b.subarray(2, 2 + n))); }catch{ return null; }
    if(!h || typeof h !== 'object' || h.v !== 1 || !isStr(h.sid) || !SID_RE.test(h.sid) || !KINDS.includes(h.kind) || !RTC_T.includes(h.t)) return null;
    if(h.to !== undefined && (!isStr(h.to) || !(ADDR_RE.test(h.to) || h.to === '*'))) return null;
    if(h.from !== undefined && (!isStr(h.from) || !(ADDR_RE.test(h.from) || h.from === 'host'))) return null;
    return { head:{ sid:h.sid, kind:h.kind, t:h.t, to:h.to, from:h.from }, body:b.subarray(2 + n) };
  }

  // ---------- addresses and SDP ----------
  // Only addresses that cannot be reached from the internet go out: private, loopback, link-local, VPN (CGNAT, Radmin 26.x, Hamachi 25.x) and mDNS names.
  function ipOk(ip){
    if(/^[0-9a-f-]{36}\.local$/i.test(ip)) return true;   // Chromium hides real addresses behind a random mDNS name
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
    if(m){
      const a = +m[1], b = +m[2];
      return a === 10 || a === 25 || a === 26 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
    }
    const v6 = ip.toLowerCase();
    return v6 === '::1' || /^f[cd][0-9a-f]{2}:/.test(v6) || /^fe[89ab][0-9a-f]:/.test(v6);
  }
  // → { ip, proto, type } or null
  function parseCand(s){
    if(!isStr(s) || s.length > 400) return null;
    const m = /^candidate:\S+ [12] (udp|tcp) \d+ (\S+) (\d{1,5}) typ (host|srflx|relay|prflx)(?: |$)/i.exec(s);
    return m ? { proto:m[1].toLowerCase(), ip:m[2], type:m[4].toLowerCase() } : null;
  }
  let allowIp = ipOk;   // the Host can narrow this to the networks it knows
  const candOk = s => { const c = parseCand(s); return !!c && c.type === 'host' && allowIp(c.ip); };
  const stripCands = sdp => sdp.split(/\r?\n/).filter(l => !/^a=(candidate|end-of-candidates)/.test(l)).join('\r\n') + (sdp.endsWith('\n') ? '' : '\r\n');
  function cleanSdp(sdp){
    if(!isStr(sdp) || sdp.length > MAX_SDP || !sdp.startsWith('v=0')) return null;
    if((sdp.match(/^m=/gm) || []).length > 4) return null;
    return stripCands(sdp);
  }
  // Sanitizes a decrypted `rtc` body. Everything that is not a plain, short, known value is dropped.
  function cleanRtc(m){
    if(!m || typeof m !== 'object' || Array.isArray(m)) return null;
    if(!RTC_T.includes(m.t) || !KINDS.includes(m.kind) || !isStr(m.sid) || !SID_RE.test(m.sid) || !isStr(m.from) || !ID_RE.test(m.from)) return null;
    if(m.t === 'tkt' && m.from !== 'host') return null;
    const to = m.to === undefined || m.to === '*' ? '*' : isStr(m.to) && ID_RE.test(m.to) ? m.to : null; if(!to) return null;
    const o = { t:m.t, kind:m.kind, sid:m.sid, from:m.from, to, a:isStr(m.a) && ADDR_RE.test(m.a) ? m.a : '' };
    if(m.t === 'offer' || m.t === 'answer'){ const s = cleanSdp(m.sdp); if(!s) return null; o.sdp = s; }
    if(m.t === 'ice'){
      const c = m.cand; if(!c || typeof c !== 'object' || !isStr(c.candidate) || !candOk(c.candidate)) return null;
      o.cand = { candidate:c.candidate, sdpMid:isStr(c.sdpMid) ? c.sdpMid.slice(0, 16) : null, sdpMLineIndex:Number.isInteger(c.sdpMLineIndex) && c.sdpMLineIndex >= 0 && c.sdpMLineIndex < 4 ? c.sdpMLineIndex : 0 };
    }
    if(m.t === 'offer' || m.t === 'have'){ o.bg = m.bg === true; o.mime = MIMES.includes(m.mime) && KIND_MIMES[m.kind].includes(m.mime) ? m.mime : ''; }
    if(m.t === 'offer') o.p2 = m.p2 === true;
    if(m.t === 'tkt'){ if(!isStr(m.tk) || !TK_RE.test(m.tk)) return null; o.tk = m.tk; }
    if(m.t === 'want'){ o.bg = m.bg === true; o.p2 = m.p2 === true; o.owner = isStr(m.owner) && ID_RE.test(m.owner) ? m.owner : ''; }
    if((m.t === 'offer' || m.t === 'want') && !o.a) return null;   // nowhere to answer
    return o;
  }

  // ---------- capture ----------
  const hasRtc = () => typeof root.RTCPeerConnection === 'function';
  const canRecord = kind => !!root.MediaRecorder && KIND_MIMES[kind].some(m => MediaRecorder.isTypeSupported(m));
  // Chromium marks the VP8 track of every recording as one with an alpha channel (AlphaMode = 1), also when a camera or a
  // screen has none. The decoder of WebKitGTK (the app on Linux) believes the mark, misses the alpha data and fails: no frame
  // is ever shown. In a stream header the element is replaced by a Void one of the same size, so the picture is read as opaque.
  function opaqueHeader(data){
    for(let i = 0; i + 4 <= data.length; i++){
      if(data[i] === 0x1f && data[i + 1] === 0x43 && data[i + 2] === 0xb6 && data[i + 3] === 0x75) break;   // the first Cluster: the track list is behind
      if(data[i] === 0x53 && data[i + 1] === 0xc0 && data[i + 2] === 0x81 && data[i + 3] === 0x01){ data.set([0xec, 0x82, 0, 0], i); break; }
    }
    return data;
  }
  // The recorder of WebKitGTK writes sound and picture as they come out of their encoders, so the time jumps back all the
  // time, and Chromium (OBS, the moderators) refuses such a recording with its first jump. This puts the blocks in order.
  // One per recording: takes the recorder's pieces, gives back pieces of the same recording (a piece may come out empty).
  // Always whole elements; where the recording turns out to be damaged it ends, and the next one (SEG_MS) starts anew.
  const WEBM = { SEGMENT:0x18538067, CLUSTER:0x1f43b675, TIME:0xe7, BLOCK:0xa3, GROUP:0xa0, GROUP_BLOCK:0xa1 };
  const ORDER_HOLD_MS = 500;   // how long the sound waits for a picture that has no new frame (nothing moves on the screen)
  function webmOrder(){
    let rest = new Uint8Array(0), waiting = [], clusterTime = 0, last = 0, started = false, broken = false;
    const newest = new Map();   // track → the time of its newest block
    // The element at `at` → { id, body, end } (end: Infinity when its size is not known), or null when its head is not whole yet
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
    // Where the track number of the block begins (a group keeps its block among other elements)
    function blockAt(d, e){
      if(e.id === WEBM.BLOCK) return e.body;
      for(let at = e.body; at < e.end;){ const x = element(d, at); if(x.id === WEBM.GROUP_BLOCK) return x.body; at = x.end; }
      throw new Error('a group without a block');
    }
    function hold(d, at, e){
      const data = d.slice(at, e.end), pos = blockAt(d, e) - at;   // our recordings have two tracks: the number takes one byte
      if(!(data[pos] & 0x80) || pos + 4 > data.length) throw new Error('a block without a head');
      const track = data[pos], time = clusterTime + new DataView(data.buffer).getInt16(pos + 1);
      newest.set(track, Math.max(time, newest.get(track) ?? 0));
      waiting.push({ data, pos, time });
    }
    // The blocks up to this time as clusters of their own
    function release(upTo){
      const out = waiting.filter(b => b.time <= upTo).sort((a, b) => a.time - b.time);
      if(!out.length) return [];
      waiting = waiting.filter(b => b.time > upTo);
      const parts = [];
      let from = 0;
      for(let i = 0; i < out.length; i++){
        out[i].time = last = Math.max(last, out[i].time);   // one that came too late even so
        if(i + 1 === out.length || out[i + 1].time - out[from].time > 30000){ parts.push(...cluster(out.slice(from, i + 1))); from = i + 1; }
      }
      return parts;
    }
    function cluster(blocks){
      const start = blocks[0].time, head = new Uint8Array(22), v = new DataView(head.buffer);
      v.setUint32(0, WEBM.CLUSTER); v.setBigUint64(4, BigInt(10 + blocks.reduce((n, b) => n + b.data.length, 0))); head[4] = 1;   // the size in 8 bytes
      head[12] = WEBM.TIME; head[13] = 0x88; v.setBigUint64(14, BigInt(start));
      for(const b of blocks) new DataView(b.data.buffer).setInt16(b.pos + 1, b.time - start);
      return [head, ...blocks.map(b => b.data)];
    }
    // Takes the whole elements of `d` in; the finished header goes to `parts` → where the unfinished rest begins
    function read(d, parts){
      let at = 0;
      while(at < d.length){
        const e = element(d, at); if(!e) break;
        if(e.id === WEBM.SEGMENT && !started){ parts.push(new Uint8Array([0x18, 0x53, 0x80, 0x67, 1, 255, 255, 255, 255, 255, 255, 255])); at = e.body; continue; }   // its size is not known
        if(e.id === WEBM.CLUSTER){ started = true; at = e.body; continue; }
        if(e.end === Infinity) throw new Error('an element without an end');
        if(e.end > d.length) break;
        if(e.id === WEBM.TIME){
          clusterTime = 0; for(let i = e.body; i < e.end; i++) clusterTime = clusterTime * 256 + d[i];
          if(clusterTime > Number.MAX_SAFE_INTEGER) throw new Error('a wrong time');
        }
        else if(e.id === WEBM.BLOCK || e.id === WEBM.GROUP) hold(d, at, e);
        else if(!started) parts.push(d.slice(at, e.end));   // the header; an index at the end has wrong places now
        at = e.end;
      }
      return at;
    }
    // end:true with the last piece: nothing waits any more
    return (piece, end) => {
      if(broken) return new Uint8Array(0);
      const d = new Uint8Array(rest.length + piece.length); d.set(rest); d.set(piece, rest.length);
      const parts = [];
      try{ rest = d.slice(read(d, parts)); }
      catch(err){ broken = true; rest = new Uint8Array(0); console.warn('[media] recording:', err.message); }
      const times = [...newest.values()];
      parts.push(...release(end || broken ? Infinity : Math.max(times.length > 1 ? Math.min(...times) : 0, Math.max(0, ...times) - ORDER_HOLD_MS)));
      const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
      let n = 0; for(const p of parts){ out.set(p, n); n += p.length; }
      return out;
    };
  }
  // A picture goes out by WebRTC or, without it, as a recording through the Host
  const supported = kind => !!((hasRtc() || canRecord(kind)) && navigator.mediaDevices && (kind === 'screen' ? navigator.mediaDevices.getDisplayMedia : navigator.mediaDevices.getUserMedia));
  async function devices(kind){
    if(!navigator.mediaDevices?.enumerateDevices) return [];
    const want = kind === 'mic' ? 'audioinput' : 'videoinput';
    return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === want).map((d, i) => ({ id:d.deviceId, label:d.label || (kind === 'mic' ? 'Mic ' : 'Cam ') + (i + 1) }));
  }
  // ---------- video devices for the backdrop ----------
  // "OBS Virtual Camera" (Windows, macOS, Linux), "OBS-Camera" and "OBS-Camera2" (older plugins), "OBS Camera"
  const OBS_CAM_RE = /(^|[^a-z])obs[\s_-]*(virtual[\s_-]*)?cam(era)?(?![a-z])/i;
  const isObsCam = label => isStr(label) && OBS_CAM_RE.test(label);
  // The video devices with their names. Before the camera permission the browser gives neither names nor ids;
  // with ask:true (only on a click of the user) the camera is opened for a moment to get them, and closed again.
  // → { list:[{ id, label }], hidden:true when the names are still not known, error:Error of the refused request }
  async function cameras(opts = {}){
    const md = navigator.mediaDevices;
    if(!md?.enumerateDevices) return { list:[], hidden:false, error:null };
    const read = async () => (await md.enumerateDevices()).filter(d => d.kind === 'videoinput');
    let all = await read(), error = null;
    if(opts.ask && all.some(d => !d.label) && md.getUserMedia){
      let probe = null;
      try{ probe = await md.getUserMedia({ video:true, audio:false }); }catch(e){ error = e; }
      try{ all = await read(); }finally{ probe?.getTracks().forEach(t => t.stop()); }
    }
    const list = all.filter(d => d.deviceId).map((d, i) => ({ id:d.deviceId, label:d.label || 'Cam ' + (i + 1) }));
    return { list, hidden:all.some(d => !d.label), error };
  }
  // The device to preselect: the saved choice (by id, then by name: ids may change between launches), else OBS Virtual Camera.
  // No other camera is ever picked by itself: it could show the streamer's face.
  function pickCamera(list, saved){
    return (saved?.id && list.find(d => d.id === saved.id)) || (saved?.label && list.find(d => d.label === saved.label)) || list.find(d => isObsCam(d.label)) || null;
  }

  async function capture(kind, opts = {}){
    if(!supported(kind)) throw Object.assign(new Error('unsupported'), { name:'NotSupportedError' });
    const dev = opts.deviceId ? { deviceId:{ exact:opts.deviceId } } : {};
    if(kind === 'screen'){
      const q = QUALITY.screen;
      // sound as it is, without voice processing; a system that cannot give it returns the picture alone
      // sound:false: the program takes the sound itself (appsound.js)
      const sound = opts.sound !== false;
      return navigator.mediaDevices.getDisplayMedia({ video:{ width:{ ideal:q.w }, height:{ ideal:q.h }, frameRate:{ ideal:q.fps } },
        audio:sound && { echoCancellation:false, noiseSuppression:false, autoGainControl:false, restrictOwnAudio:true }, systemAudio:sound ? 'include' : 'exclude' });
    }
    if(kind === 'mic') return navigator.mediaDevices.getUserMedia({ audio:{ ...dev, echoCancellation:true, noiseSuppression:true, autoGainControl:true }, video:false });
    const q = opts.quality || QUALITY.cam;
    return navigator.mediaDevices.getUserMedia({ video:{ ...dev, width:{ ideal:q.w }, height:{ ideal:q.h }, frameRate:{ ideal:q.fps } }, audio:false });
  }
  // The type of the recording follows the tracks: a camera or screen has no sound, a microphone has no picture
  function pickMime(kind, stream){
    if(!root.MediaRecorder) return '';
    const v = stream ? stream.getVideoTracks().length > 0 : kind !== 'mic', au = stream ? stream.getAudioTracks().length > 0 : kind === 'mic';
    const list = v ? (au ? ['video/webm;codecs=vp8,opus'] : ['video/webm;codecs=vp8']) : ['audio/webm;codecs=opus'];
    return list.find(m => MediaRecorder.isTypeSupported(m)) || '';
  }

  // ---------- the hub: one per page ----------
  // o: { id, addr() → own Host address ('widget' | 'streamer' | 'm:<mqtt id>'), keys(), sign, publish(bytes), mediaUrl(sid) → ws url | '',
  //      mediaAuth() → first /media message | null, desired() → [{ owner, kind, purpose:'main'|'bg' }], onChange(), now(), forceP2() }
  function createHub(o){
    const me = o.id, now = o.now || Date.now;
    const sources = new Map();   // sid → local capture offered to others
    const recvs = new Map();     // key → remote stream we receive
    const hub = { sources, recvs, id:me };
    const change = () => { try{ o.onChange?.(); }catch(e){ console.warn(e); } };
    let quiet = false;           // after shutdown() nothing more goes out (the room has changed)
    const timers = [], every = (f, ms) => { const t = setInterval(f, ms); timers.push(t); return t; };
    const tickets = new Map();   // sid → the Host's one-time ticket for /media (it comes on the rtc topic, for this connection alone)
    const ticketFor = sid => tickets.get(sid) || '';
    // the first /media message: the page's login plus the ticket; without a ticket the socket is not opened
    const loginOf = sid => { const a = o.mediaAuth?.(sid), t = ticketFor(sid); return a && t ? JSON.stringify({ ...a, t }) : ''; };

    // m: { t, kind, sid, ...body }, hostTo: the header's `to` (a Host address) or undefined
    async function send(m, hostTo){
      const keys = o.keys(); if(!keys || quiet) return;
      try{
        const head = { v:1, sid:m.sid, kind:m.kind, t:m.t }; if(hostTo) head.to = hostTo;
        const body = await seal(keys, TE.encode(JSON.stringify({ from:me, a:o.addr(), to:'*', ...m })), !!o.sign);
        o.publish(wrapRtc(head, body));
      }catch(e){ console.warn('[media]', e.message); }
    }

    // ---------- sender ----------
    // This page plays its own capture as a picture without sound (src.view), so the player needs no mute. In WebKitGTK (the app on
    // Linux) a player that is muted before it gets a stream never starts, and the frames it holds stop the whole capture.
    function playView(v, view){
      v.muted = false; v.srcObject = view;
      // refused before a click on the page: a muted one may start. A play() cut short by the next stream must not mute that one
      v.play?.()?.catch(() => { if(v.srcObject !== view) return; v.muted = true; v.play().catch(() => {}); });
    }
    // A device may open and never give a frame (a virtual camera that is not running): a player that is not in the page tells
    function watchFrames(src){
      if(!root.document || !src.stream.getVideoTracks().length) return;
      src.view = new MediaStream(src.stream.getVideoTracks());
      src.probe = document.createElement('video'); playView(src.probe, src.view);
    }
    // The sound of a screen ended by itself (its device was unplugged or switched): the picture goes on. Silence takes the place
    // of the track, because the receivers of the Host road were promised a recording with sound
    function loseSound(src, t){
      if(t.kind !== 'audio' || !src.stream.getVideoTracks().some(v => v.readyState === 'live')) return false;
      src.stream.removeTrack(t);
      const ac = new AudioContext(), zero = new ConstantSourceNode(ac, { offset:0 }), out = ac.createMediaStreamDestination();
      zero.connect(out); zero.start();   // without a source the recorder gets no sound at all and holds the picture back
      src.stream.addTrack(out.stream.getAudioTracks()[0]);
      if(src.rec) ensureRecorder(src);
      return true;
    }
    function addSource(kind, stream, more){
      const src = { sid:newSid(), kind, stream, bg:false, bgOnly:false, peers:new Map(), wanters:new Map(), mime:pickMime(kind, stream), rec:null, ws:null, p2Until:0, p2peers:new Map(), hb:null, pending:false, q:[], since:now(), sentAt:0, refusedAt:0, probe:null, view:null, ...more };
      sources.set(src.sid, src);
      watchFrames(src);
      for(const t of stream.getTracks()) t.addEventListener('ended', () => { if(!loseSound(src, t)) hub.stop(src.sid); });
      return src;
    }
    async function share(kind, stream, opts = {}){
      if(!KINDS.includes(kind)) throw new Error('bad kind');
      hub.stopKind(kind);
      const src = addSource(kind, stream, { bg:!!opts.bg });
      src.hb = every(() => announce(src), HAVE_MS);
      announce(src); change();
      return src;
    }
    hub.share = share;
    // A backdrop-only picture (the streamer's panel): no layer, no `have`; moderators find it with their backdrop `want`
    hub.shareBackdrop = stream => {
      hub.stopBackdrop();
      const src = addSource('screen', stream, { bg:true, bgOnly:true });
      // "a backdrop is on": a `want` that nobody can answer
      const notice = () => send({ t:'want', kind:'screen', sid:src.sid, owner:'', bg:false });
      src.hb = every(notice, HAVE_MS);
      notice(); change();
      return src;
    };
    hub.backdrop = () => [...sources.values()].find(s => s.bgOnly) || null;
    hub.stopBackdrop = () => { const s = hub.backdrop(); if(s) hub.stop(s.sid); };
    // `have` goes to the widget: it registers the stream with the Host (a moderator's request reaches the streamer's dock at once)
    // and tells the widget to ask for the picture
    const announce = src => send({ t:'have', kind:src.kind, sid:src.sid, bg:src.bg, mime:src.mime }, 'widget');
    hub.setBg = (sid, on) => { const s = sources.get(sid); if(s && !s.bgOnly && s.bg !== !!on){ s.bg = !!on; if(!s.bg) for(const k of [...s.peers.keys()]) if(s.peers.get(k).bg) closePeer(s, k); announce(s); change(); } };
    hub.stop = sid => {
      const s = sources.get(sid); if(!s) return;
      sources.delete(sid); clearInterval(s.hb);
      if(s.probe) s.probe.srcObject = null;
      for(const k of [...s.peers.keys()]) closePeer(s, k);
      stopRecorder(s); try{ s.ws?.close(); }catch{}
      for(const t of s.stream.getTracks()){ try{ t.stop(); }catch{} }
      send({ t:'bye', kind:s.kind, sid:s.sid });
      change();
    };
    // "by kind" means the sources of the layers; the backdrop-only one lives beside them
    const ofKind = kind => [...sources.values()].filter(s => s.kind === kind && !s.bgOnly);
    hub.stopKind = kind => { for(const s of ofKind(kind)) hub.stop(s.sid); };
    hub.stopAll = () => { for(const s of [...sources.values()]) hub.stop(s.sid); };
    hub.local = kind => ofKind(kind)[0] || null;
    // The Host asked the streamer, answered: send the offers again (the first ones were held back)
    hub.reoffer = kind => { for(const s of ofKind(kind)){ s.pending = false; announce(s); for(const [from, w] of s.wanters) offerTo(s, { from, a:w.a, bg:w.bg }); } change(); };
    hub.setPending = (kind, on) => { for(const s of ofKind(kind)) s.pending = !!on; change(); };

    function closePeer(src, key){
      const p = src.peers.get(key); if(!p) return; src.peers.delete(key);
      clearTimeout(p.dead); clearInterval(p.stats);
      try{ p.pc?.close(); }catch{}
    }
    async function offerTo(src, m){
      closePeer(src, m.from);
      // no WebRTC here: the offer only opens the session on the Host and sends the receiver to the Host road
      if(!hasRtc()) return send({ t:'offer', to:m.from, sid:src.sid, kind:src.kind, sdp:NO_RTC_SDP, bg:!!m.bg, mime:src.mime, p2:true }, m.a);
      if(src.peers.size >= MAX_PEERS){ if(m.a.startsWith('m:')) src.refusedAt = now(); return; }
      const pc = new RTCPeerConnection({ iceServers:[], bundlePolicy:'max-bundle' });
      const peer = { pc, addr:m.a, bg:!!m.bg, state:'new', sent:false, rtt:null, dead:null, stats:null, at:now(), early:[] };
      src.peers.set(m.from, peer);
      for(const t of src.stream.getTracks()) pc.addTrack(t, src.stream);
      // candidates go out after the offer: the Host passes them only to a receiver it already knows from an offer
      const sendIce = cand => send({ t:'ice', to:m.from, sid:src.sid, kind:src.kind, cand }, m.a);
      pc.onicecandidate = e => { if(e.candidate && candOk(e.candidate.candidate)){ if(peer.early) peer.early.push(e.candidate.toJSON()); else sendIce(e.candidate.toJSON()); } };
      pc.onconnectionstatechange = () => {
        peer.state = pc.connectionState;
        if(peer.state === 'connected'){
          clearTimeout(peer.dead);
          clearInterval(peer.stats);
          // "connected" alone is not a picture: something of it has to have left
          const look = async() => { try{ const r = await pc.getStats(); r.forEach(x => {
            if(x.type === 'candidate-pair' && x.nominated && x.currentRoundTripTime != null) peer.rtt = Math.round(x.currentRoundTripTime * 1000 / 2);
            if(x.type === 'outbound-rtp' && (src.kind === 'mic' ? x.packetsSent : x.framesSent ?? x.framesEncoded) > 0) peer.sent = true;
          }); change(); }catch{} };
          peer.stats = setInterval(look, STATS_MS); look();
        } else if(peer.state === 'failed' || peer.state === 'closed') closePeer(src, m.from);
        change();
      };
      peer.dead = setTimeout(() => { if(peer.state !== 'connected') closePeer(src, m.from); }, 15000);
      try{
        await pc.setLocalDescription(await pc.createOffer());
        // the bandwidth by kind; the background copy of the screen gets less
        const q = src.bgOnly ? QUALITY.obs : peer.bg ? QUALITY.bg : QUALITY[src.kind];
        for(const s of pc.getSenders()){
          if(!s.track) continue;
          const p = s.getParameters(); if(!p.encodings?.length) p.encodings = [{}];
          p.encodings[0].maxBitrate = s.track.kind === 'audio' ? (src.kind === 'screen' ? QUALITY.screenSound : QUALITY.mic).bps : q.bps;
          if(s.track.kind === 'video'){
            if(q.fps) p.encodings[0].maxFramerate = q.fps;
            const h = s.track.getSettings?.().height; if(peer.bg && h > q.h) p.encodings[0].scaleResolutionDownBy = h / q.h;
          }
          // the backdrop keeps its size and gives up frame rate: a camera would start at a quarter of it and grow for many seconds
          if(src.bgOnly) p.degradationPreference = 'maintain-resolution';
          await s.setParameters(p).catch(() => {});
        }
        if(src.peers.get(m.from) !== peer) return;   // stopped or replaced while the offer was being made: nothing goes out after the `bye`
        await send({ t:'offer', to:m.from, sid:src.sid, kind:src.kind, sdp:pc.localDescription.sdp, bg:peer.bg, mime:src.mime }, m.a);
        const early = peer.early; peer.early = null;   // from here on a new candidate goes out at once, none is left behind
        for(const c of early){ if(src.peers.get(m.from) !== peer) return; await sendIce(c); }
      }catch(e){ console.warn('[media] offer', e.message); if(src.peers.get(m.from) === peer) closePeer(src, m.from); }
    }
    // A receiver asks (discovery: any sid, names the owner) or asks for the Host road (our real sid, p2)
    function onWant(m){
      // the backdrop-only source answers a moderator's backdrop request and nothing else (never the widget, never a layer)
      const modBackdrop = m.bg && m.a.startsWith('m:');
      let src;
      if(m.p2) src = sources.get(m.sid);
      else src = [...sources.values()].find(s => s.kind === m.kind && (s.bgOnly ? modBackdrop && !m.owner : m.owner === me || (m.bg && s.bg && !m.owner)));
      if(!src || src.kind !== m.kind || (m.bg && !src.bg) || (src.bgOnly && !modBackdrop)) return;
      if(m.p2){
        const t = now(), seen = src.p2peers.get(m.from), fresh = !seen || t - seen.at > P2_KEEP_MS;
        src.p2peers.set(m.from, { at:t, since:fresh ? t : seen.since, a:m.a }); src.p2Until = t + P2_KEEP_MS;
        for(const [k, v] of src.p2peers) if(t - v.at > P2_KEEP_MS) src.p2peers.delete(k);
        if(!src.rec || fresh) ensureRecorder(src);   // a new receiver needs a fresh stream header
        return;
      }
      src.wanters.set(m.from, { a:m.a, bg:!!m.bg, at:now() });
      for(const [k, w] of src.wanters) if(now() - w.at > 15000) src.wanters.delete(k);
      const p = src.peers.get(m.from);
      // already on its way; but a request for the layer replaces a link that was made as a backdrop copy
      if(p && !(p.bg && !m.bg) && (p.state === 'connected' || now() - p.at < 8000)) return;
      offerTo(src, { from:m.from, a:m.a, bg:m.bg });
    }
    // ---- path 2, sender: MediaRecorder → sealed pieces → WS /media ----
    function ensureWs(src){
      if(src.ws && src.ws.readyState <= 1) return;
      const url = o.mediaUrl?.(src.sid); if(!url) return;
      const login = loginOf(src.sid);
      if(!login){ if(!quiet && sources.has(src.sid) && !src.tkWait){ src.tkWait = setTimeout(() => { src.tkWait = null; if(src.rec) ensureWs(src); }, 300); } return; }   // the ticket comes with the Host's answer to our `have`
      try{
        const ws = new WebSocket(url); ws.binaryType = 'arraybuffer'; src.ws = ws;
        let opened = 0;
        ws.onopen = () => { opened = now(); ws.send(login); const q = src.q.splice(0); src.qBytes = 0; for(const fr of q) ws.send(fr); };   // what was cut while the socket was opening (the header first)
        ws.onerror = () => {};
        // turned away at the door (a stale ticket): forget the ticket, the Host sends a fresh one with its answer to our next `have`; do not hoard pieces meanwhile
        ws.onclose = () => { if(src.ws === ws){ src.ws = null; if(now() - (opened || now()) < 1500){ tickets.delete(src.sid); src.q.length = 0; src.qBytes = 0; src.qSkip = true; } } };
      }catch{}
    }
    function stopRecorder(src){ src.q.length = 0; src.qBytes = 0; src.qSkip = false; clearTimeout(src.segT); if(src.rec){ const r = src.rec; r._last = false; src.rec = null; try{ if(r.state !== 'inactive') r.stop(); }catch{} } }
    // While the socket is not open, only the newest header and what follows it is kept (a piece without its header cannot be played anyway)
    function enqueue(src, type, fr){
      if(type === 0){ src.q = [fr]; src.qBytes = fr.length; src.qSkip = false; return; }
      if(src.qSkip) return;
      if(src.qBytes + fr.length > QUEUE_BYTES){ src.q.length = 0; src.qBytes = 0; src.qSkip = true; return; }   // too much: wait for the next header instead of sending a torn tail
      src.q.push(fr); src.qBytes += fr.length;
    }
    // The recording is cut into segments: every SEG_MS a new recorder starts on the same stream, so a stream header and a key frame open each segment.
    // The Host drops pieces for a lagging receiver and resumes at the next header; the receiver restarts its picture there.
    function startRecorder(src){
      let first = true, rec;
      try{ rec = new MediaRecorder(src.stream, { mimeType:src.mime, videoBitsPerSecond:src.bgOnly ? QUALITY.obs.bps : REC_BPS[src.kind], audioBitsPerSecond:src.kind === 'mic' ? REC_BPS.mic : 96000 }); }catch{ return; }
      src.rec = rec;
      const order = !hasRtc() && src.mime.includes(',') ? webmOrder() : null;   // without WebRTC it is WebKitGTK; one track is always in order
      rec.ondataavailable = e => {
        if(!e.data || (!e.data.size && !order) || src.rec !== rec) return;
        const end = rec.state === 'inactive';
        // pieces go out strictly in order (sealing is asynchronous)
        src.chain = (src.chain || Promise.resolve()).then(async () => {
          let raw = new Uint8Array(await e.data.arrayBuffer());
          if(order) raw = order(raw, end);
          if(!raw.length || raw.length > MAX_CHUNK) return;   // after the ordering: it needs every piece
          const type = first ? 0 : 1; first = false;
          const plain = new Uint8Array(8 + raw.length);
          new DataView(plain.buffer).setFloat64(0, now()); plain.set(raw, 8);
          const sealed = await seal(o.keys(), plain, !!o.sign);
          if(src.rec !== rec && !rec._last) return;
          ensureWs(src);
          const fr = new Uint8Array(1 + sealed.length); fr[0] = type; fr.set(sealed, 1);
          if(src.ws?.readyState === 1){ src.ws.send(fr); src.sentAt = now(); }
          else if(!src.ws || src.ws.readyState === 0) enqueue(src, type, fr);   // the socket is still opening (or waits for the ticket)
        }).catch(() => {});
      };
      rec.start(250);
      src.segT = setTimeout(() => {
        if(src.rec !== rec || quiet) return;
        rec._last = true;   // its last piece (given on stop) still goes out
        rec.onstop = () => { if(src.rec === rec){ src.rec = null; startRecorder(src); } };
        try{ rec.stop(); }catch{ src.rec = null; startRecorder(src); }
      }, o.segMs || SEG_MS);
    }
    function ensureRecorder(src){
      ensureWs(src);
      stopRecorder(src);
      if(!root.MediaRecorder || !src.mime) return;
      startRecorder(src);
    }
    every(() => { for(const s of sources.values()) if(s.rec && now() > s.p2Until){ stopRecorder(s); try{ s.ws?.close(); }catch{} s.ws = null; } }, 3000);

    // ---------- receiver ----------
    const keyOf = (d, owner) => d.purpose === 'bg' ? 'bg||' + d.kind : 'main|' + (owner ?? d.owner) + '|' + d.kind;
    const bgSids = new Map();    // sid → true when the owner offers this screen as a backdrop (from its `have`)
    const rsids = new Map();     // desire key → the sid we put into our `want`s
    let bgHave = { sid:'', at:0 };   // the last announcement of a streamer's screen offered as a backdrop
    let layerSince = 0;
    let showSid = '', showAt = 0;   // the streamer's "a backdrop is on"
    hub.streamerShows = () => now() - Math.max(showAt, bgHave.at) < HAVE_MS * 2 + 1000;
    // Is a separate backdrop to be asked for? Always when no layer shows the streamer's screen. With such a layer only when that
    // screen is not the backdrop itself (one connection per source serves both): a separate backdrop is already held, or the layer
    // has been there long enough for its owner to announce a backdrop and nobody did.
    hub.askBackdrop = hasLayer => {
      if(!hasLayer){ layerSince = 0; return true; }
      const t = now(); layerSince ||= t;
      if(t - bgHave.at < HAVE_MS * 2 + 1000) return false;
      return [...recvs.values()].some(e => e.purpose === 'bg') || t - layerSince > HAVE_MS + 1500;
    };
    // A moderator who switches the backdrop off says so: his place is freed and the streamer stops counting him at once
    function leave(e, want){
      if(e.purpose === 'bg' && o.addr().startsWith('m:') && !want.some(x => x.owner === e.owner && x.kind === e.kind)) send({ t:'bye', to:e.owner, sid:e.sid, kind:e.kind }, e.addr);
      closeRecv(e);
    }
    function closeRecv(e){
      recvs.delete(e.key);
      clearTimeout(e.tkWait); clearTimeout(e.timer); clearInterval(e.stats); clearInterval(e.keep);
      try{ e.pc?.close(); }catch{}
      closeP2(e);
      change();
    }
    // Ask the owners of everything we want and do not have yet; let go of what is not wanted any more
    function sendWants(){
      if(quiet) return;
      const want = o.desired() || [], keys = new Set();
      for(const d of want){
        const key = keyOf(d); keys.add(key);
        const cur = d.purpose === 'bg' ? [...recvs.values()].find(x => x.purpose === 'bg' && x.kind === d.kind) : recvs.get(key);
        if(cur && (cur.path === 'direct' || (cur.path === 'host' && now() - cur.lastFrame < 8000) || now() - cur.started < ICE_MS + 4000)) continue;
        let rs = rsids.get(key); if(!rs){ rs = newSid(); rsids.set(key, rs); }
        send({ t:'want', kind:d.kind, sid:rs, owner:d.owner || '', bg:d.purpose === 'bg' });
      }
      for(const k of [...rsids.keys()]) if(!keys.has(k)) rsids.delete(k);
      for(const e of [...recvs.values()]){
        const d = want.find(x => x.purpose === e.purpose && x.kind === e.kind && (e.purpose === 'bg' || x.owner === e.owner));
        if(!d) leave(e, want);
      }
    }
    hub.refresh = sendWants;
    every(sendWants, WANT_MS);
    // a receiver whose sender fell silent is let go; the next `want` brings a fresh offer
    // (a receiver that gave up for good, path 'none', goes too: the next `want` brings a fresh offer)
    every(() => { const t = now(); for(const e of [...recvs.values()]) if((e.path === 'host' && t - (e.lastFrame || e.started) > 10000) || (e.path === 'none' && t - e.started > ICE_MS + 4000)) closeRecv(e); }, 2000);

    async function onOffer(m, signed){
      if(!signed) return;
      const want = o.desired() || [];
      // the backdrop screen is the streamer's alone (the Host-made address in the header decides, m.a)
      const d = want.find(x => x.kind === m.kind && (x.purpose === 'bg' ? m.bg && m.a === 'streamer' : (x.owner === m.from && !m.bg)));
      if(!d) return;
      // a moderator's hub id must belong to the Host address that sent it: the address is 'm:' + clientId + a short suffix (the Host stamps it, the hub id comes from the body)
      if(d.purpose !== 'bg' && m.from !== 'streamer' && !(m.a.startsWith('m:' + m.from) && m.a.length <= m.from.length + 2 + 4)) return;
      const key = keyOf(d, m.from), old = d.purpose === 'bg' ? [...recvs.values()].find(x => x.purpose === 'bg' && x.kind === d.kind) : recvs.get(key);
      if(old){
        // the same sid again while the link is alive: nothing to do; a dead or stuck one (path 'none', 'lost', ICE never came up) starts over
        const alive = old.path === 'direct' || (old.path === 'host' && now() - old.lastFrame < 8000) || now() - old.started < ICE_MS + 4000;
        if(alive && (old.sid === m.sid || old.addr !== m.a)) return;   // a live entry belongs to whoever opened it
        closeRecv(old);
      }
      // sinks: one MediaSource for each <video> that plays the Host road (a MediaSource serves a single element); seg: the current segment so far
      const e = { key, sid:m.sid, owner:m.from, addr:m.a, kind:m.kind, purpose:d.purpose, mime:m.mime, pc:null, stream:null, path:'wait', ms:null, started:now(), lastFrame:0,
        timer:null, stats:null, keep:null, ws:null, sinks:[], seg:[], segBytes:0, queue:Promise.resolve(), icePend:[],
        get url(){ return this.sinks[0]?.url || ''; }, get mse(){ return this.sinks[0] || null; } };
      recvs.set(key, e); change();
      if(o.forceP2?.() || m.p2 || !hasRtc()){ goP2(e); return; }
      e.timer = setTimeout(() => goP2(e), ICE_MS);
      const pc = new RTCPeerConnection({ iceServers:[], bundlePolicy:'max-bundle' }); e.pc = pc;
      // only the tracks the kind allows: a camera carries no sound, a microphone no picture (the sender's own checks are not trusted)
      pc.ontrack = ev => {
        if(e.pc !== pc || (e.kind !== 'screen' && ev.track.kind !== (e.kind === 'mic' ? 'audio' : 'video'))) return;
        if(!e.stream) e.stream = new MediaStream();
        e.stream.addTrack(ev.track); change();
      };
      pc.onicecandidate = ev => { if(ev.candidate && candOk(ev.candidate.candidate)) send({ t:'ice', to:e.owner, sid:e.sid, kind:e.kind, cand:ev.candidate.toJSON() }, e.addr); };
      pc.onconnectionstatechange = () => {
        if(e.pc !== pc) return;
        const s = pc.connectionState;
        if(s === 'connected'){
          // the link works once the first frame is here; without one in ICE_MS the Host road is taken
          clearTimeout(e.timer); clearInterval(e.stats);
          if(e.path !== 'direct') e.timer = setTimeout(() => goP2(e), ICE_MS);
          const look = async() => { try{
            const r = await pc.getStats(); if(e.pc !== pc || pc.connectionState !== 'connected') return;
            let got = false;
            r.forEach(x => {
              if(x.type === 'candidate-pair' && x.nominated && x.currentRoundTripTime != null) e.ms = Math.round(x.currentRoundTripTime * 1000 / 2);
              if(x.type === 'inbound-rtp' && (e.kind === 'mic' ? x.packetsReceived : x.framesDecoded) > 0) got = true;
            });
            if(got && e.path !== 'direct'){ clearTimeout(e.timer); e.path = 'direct'; closeP2(e); }
            change();
          }catch{} };
          let n = 0;
          e.stats = setInterval(() => { if(e.path !== 'direct' || ++n % 8 === 0) look(); }, 250); look();
        } else if(s === 'failed' || s === 'closed' || s === 'disconnected'){
          clearInterval(e.stats);
          // the stream stays: the same tracks come back if the link recovers (it is shown only while the path is 'direct')
          if(e.path === 'direct'){ e.path = 'wait'; clearTimeout(e.timer); e.timer = setTimeout(() => goP2(e), s === 'disconnected' ? 2000 : 0); }
        }
        change();
      };
      try{
        await pc.setRemoteDescription({ type:'offer', sdp:m.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await send({ t:'answer', to:e.owner, sid:e.sid, kind:e.kind, sdp:pc.localDescription.sdp }, e.addr);
        for(const c of e.icePend.splice(0)) await pc.addIceCandidate(c).catch(() => {});
      }catch(err){ console.warn('[media] answer', err.message); }
    }
    function goP2(e){
      if(!recvs.has(e.key) || e.path === 'host' || e.path === 'direct') return;
      if(!o.mediaUrl?.(e.sid)){ e.path = 'none'; change(); return; }
      e.path = 'host'; e.lastFrame = now(); openP2(e);
      clearInterval(e.keep); e.keep = setInterval(() => wantP2(e), 5000);
      change();
    }
    const wantP2 = e => send({ t:'want', kind:e.kind, sid:e.sid, owner:e.owner, bg:e.purpose === 'bg', p2:true }, e.addr);
    function closeP2(e){
      clearInterval(e.keep);
      try{ e.ws?.close(); }catch{} e.ws = null;
      for(const s of e.sinks.splice(0)) dropSink(s);
      e.seg = []; e.segBytes = 0; if(e.path === 'host') e.path = 'wait';
    }
    // ---- path 2, receiver ----
    function openP2(e){
      const url = o.mediaUrl(e.sid); if(!url) return;
      const login = loginOf(e.sid);
      if(!login){ clearTimeout(e.tkWait); e.tkWait = setTimeout(() => { if(recvs.get(e.key) === e && e.path === 'host' && !e.ws && !quiet) openP2(e); }, 300); return; }   // the ticket comes with the offer
      let ws; try{ ws = new WebSocket(url); }catch{ return; }
      ws.binaryType = 'arraybuffer'; e.ws = ws;
      ws.onopen = () => { ws.send(login); wantP2(e); };   // ask for the stream only when the socket is ready, so the header is not missed
      ws.onmessage = ev => { if(!(ev.data instanceof ArrayBuffer) || ev.data.byteLength > MAX_CHUNK + 200) return; e.queue = e.queue.then(() => p2Frame(e, new Uint8Array(ev.data))).catch(() => {}); };
      ws.onclose = () => { if(e.ws === ws){ e.ws = null; if(e.path === 'host'){ e.path = 'lost'; change(); setTimeout(() => { if(recvs.get(e.key) === e && e.path === 'lost'){ e.path = 'wait'; goP2(e); } }, 2000); } } };
    }
    async function p2Frame(e, fr){
      if(fr.length < 29 || fr[0] > 2 || e.ws == null) return;
      const plain = await unseal(o.keys(), fr.subarray(1), true);   // only moderators sign
      if(!plain || plain.length < 16 || e.path !== 'host') return;
      e.lastFrame = now();
      const ts = new DataView(plain.buffer, plain.byteOffset, 8).getFloat64(0), header = fr[0] === 0;
      const data = header ? opaqueHeader(plain.slice(8)) : plain.slice(8);
      if(Number.isFinite(ts)) e.ms = Math.max(0, Math.round(now() - ts));
      if(header){ e.seg = [data]; e.segBytes = data.length; }
      else if(e.seg.length){
        e.seg.push(data); e.segBytes += data.length;
        if(e.seg.length > SEG_KEEP || e.segBytes > SEG_KEEP_BYTES){ e.seg = []; e.segBytes = 0; }   // too long to hand to a late player: it waits for the next header
      }
      if(!e.sinks.length){ if(header && addSink(e, [data])) change(); return; }
      let rebuilt = false;
      for(let i = 0; i < e.sinks.length; i++){
        let s = e.sinks[i];
        // a new header in the middle of the stream (the sender cuts the recording into segments, the Host resumes a lagging receiver at one):
        // a healthy buffer takes it as a new initialisation segment ('sequence' mode continues the timeline); a broken or missing one is rebuilt
        if(header && (!s.sb || s.bad || s.ms.readyState !== 'open')){
          const n = makeSink(e, [data]); if(!n) return;
          n.el = s.el; dropSink(s); e.sinks[i] = n; rebuilt = true; continue;
        }
        s.pend.push({ data, header }); if(s.pend.length > PEND_MAX) s.pend.splice(0, s.pend.length - 10);
        pump(s);
      }
      if(rebuilt) change();
    }
    // A player of the Host road: its own MediaSource, fed from `first` (a stream header and what followed it) on
    function makeSink(e, first){
      const mime = e.mime && KIND_MIMES[e.kind].includes(e.mime) && root.MediaSource?.isTypeSupported(e.mime) ? e.mime : KIND_MIMES[e.kind][0];
      if(!root.MediaSource || !MediaSource.isTypeSupported(mime)){ e.path = 'none'; change(); return null; }
      const ms = new MediaSource(), s = { ms, sb:null, url:URL.createObjectURL(ms), el:null, pend:first.map((data, i) => ({ data, header:i === 0 })), fed:false, bad:false, gone:false };
      ms.addEventListener('sourceopen', () => {
        if(s.gone || s.sb) return;
        try{ s.sb = ms.addSourceBuffer(mime); s.sb.mode = 'sequence'; s.sb.addEventListener('updateend', () => pump(s)); s.sb.addEventListener('error', () => { s.bad = true; }); pump(s); }catch{ e.path = 'none'; change(); }
      });
      return s;
    }
    function addSink(e, first){ const s = makeSink(e, first); if(s) e.sinks.push(s); return s; }
    function dropSink(s){ s.gone = true; s.pend = []; try{ URL.revokeObjectURL(s.url); }catch{} }
    // The player of this <video>: its own one, else one that nobody has taken, else a new one from the start of the current segment
    function sinkFor(e, v){
      const s = e.sinks.find(x => x.el === v) || e.sinks.find(x => !x.el) || addSink(e, e.seg);
      if(s) s.el = v;
      return s;
    }
    function pump(s){
      const sb = s.sb; if(s.gone || !sb || sb.updating || s.ms.readyState !== 'open') return;
      try{
        // do not hoard: drop what was played more than 6 s ago
        const v = s.el;
        if(v && sb.buffered.length && v.currentTime - sb.buffered.start(0) > 10){ sb.remove(0, v.currentTime - 4); return; }
        const next = s.pend.shift(); if(!next) return;
        // What came before a new header may end in the middle of a block (the Host hands a late receiver the last stream header and
        // resumes at the next one): without a reset the parser swallows the new header as the rest of that block and the picture stays black
        if(next.header && s.fed){
          sb.abort();
          // Each recording of the sender starts its clock anew. Chromium's 'sequence' mode puts it after what is buffered by
          // itself; WebKitGTK needs the place said, or it writes every segment over the first one and the picture stands.
          const b = sb.buffered; if(b.length) sb.timestampOffset = b.end(b.length - 1);
        }
        s.fed = true;
        sb.appendBuffer(next.data);
      }catch(err){ if(err.name === 'QuotaExceededError') s.pend.splice(0, s.pend.length - 2); else s.bad = true; }
    }
    // keep the picture near the live edge; let go of the players whose <video> is gone or shows something else now
    every(() => {
      for(const e of recvs.values()){
        if(e.path !== 'host') continue;
        for(let i = e.sinks.length - 1; i >= 0; i--){
          const s = e.sinks[i], v = s.el; if(!v) continue;
          if(!v.isConnected || v._src !== s.url){ e.sinks.splice(i, 1); dropSink(s); continue; }
          if(!s.sb) continue;
          try{
            const b = v.buffered; if(!b.length) continue;
            const end = b.end(b.length - 1);
            // a player that joined in the middle of a stream may sit before its first buffered second
            if(end - v.currentTime > 1.2 || v.currentTime < b.start(0)) v.currentTime = Math.max(b.start(0), end - 0.3);
            if(v.paused && v.readyState >= 2) v.play().catch(() => {});
          }catch{}
        }
      }
    }, 500);

    // ---------- incoming signaling ----------
    // buf: payload of the `rtc` topic. A stranger's, unsealable or malformed message is dropped silently.
    hub.onPacket = async buf => {
      const w = unwrapRtc(buf); if(!w) return;
      const plain = await unseal(o.keys(), w.body, false); if(!plain) return;
      const signed = w.body[1] === 1;   // a verified signature: only the moderators' and the streamer's panels can make one
      let raw; try{ raw = JSON.parse(TD.decode(plain)); }catch{ return; }
      // the open header must repeat what is inside
      const m = cleanRtc(raw); if(!m || m.kind !== w.head.kind || m.sid !== w.head.sid || m.t !== w.head.t || m.from === me) return;
      // the Host stamps the real sender into the header; the body must agree with it (nobody can speak for the streamer or for the Host)
      const hf = w.head.from; if(!hf) return;
      if(m.from === 'host' || hf === 'host'){ if(m.from !== hf) return; }
      else if(m.a !== hf || (m.from === 'streamer') !== (hf === 'streamer')) return;
      if(m.to !== '*' && m.to !== me) return;
      if(m.t === 'tkt'){   // the Host's ticket for /media, made for this connection alone
        if(hf !== 'host') return;
        tickets.set(m.sid, m.tk); if(tickets.size > 100) tickets.delete(tickets.keys().next().value);
        return;
      }
      if(m.t === 'bye' && bgHave.sid === m.sid && (m.a === 'streamer' || hf === 'host')) bgHave = { sid:'', at:0 };
      if(m.t === 'bye' && showSid === m.sid && (m.a === 'streamer' || hf === 'host')){ showSid = ''; showAt = 0; }
      if(m.t === 'bye' && m.from === 'host' && w.head.from === 'host'){   // the Host cut the stream off (permission taken back, the streamer pressed stop)
        if(sources.has(m.sid)) hub.stop(m.sid);
        for(const x of [...recvs.values()]) if(x.sid === m.sid) closeRecv(x);
        return;
      }
      const src = sources.get(m.sid);
      if(src){   // we are the sender of this sid: answers, candidates and wishes come from receivers
        if(m.t === 'want') return onWant(m);
        if(m.t === 'bye' && src.p2peers.get(m.from)?.a === m.a) src.p2peers.delete(m.from);
        const p = src.peers.get(m.from);
        if(!p || p.addr !== m.a) return;
        if(m.t === 'answer' && p.pc.signalingState === 'have-local-offer') p.pc.setRemoteDescription({ type:'answer', sdp:m.sdp }).catch(() => {});
        else if(m.t === 'ice') p.pc.addIceCandidate(m.cand).catch(() => {});
        else if(m.t === 'bye') closePeer(src, m.from);
        return;
      }
      if(m.t === 'want'){
        // the streamer's "a backdrop is on": ask for it now, not at the next round
        if(signed && m.a === 'streamer' && !m.owner && !m.bg){ showSid = m.sid; showAt = now(); if(![...recvs.values()].some(e => e.purpose === 'bg')) sendWants(); return; }
        onWant(m); return;   // a discovery `want` carries a sid of the receiver's own making
      }
      if(m.t === 'have'){
        if(!signed || m.a !== 'streamer') return;
        bgSids.set(m.sid, m.bg); if(bgSids.size > 100) bgSids.delete(bgSids.keys().next().value);
        if(m.kind === 'screen'){
          if(m.bg) bgHave = { sid:m.sid, at:now() };
          else {
            if(bgHave.sid === m.sid) bgHave = { sid:'', at:0 };
            // its owner took this screen back as a backdrop: drop the copy at once, the next `want` finds another
            for(const x of [...recvs.values()]) if(x.purpose === 'bg' && x.sid === m.sid) closeRecv(x);
          }
        }
        sendWants(); change(); return;
      }
      if(m.t === 'offer') return onOffer(m, signed);
      const e = [...recvs.values()].find(x => x.sid === m.sid && x.kind === m.kind);
      if(!e || e.owner !== m.from || e.addr !== m.a || !signed) return;
      if(m.t === 'bye'){ closeRecv(e); return; }
      if(m.t === 'ice'){ if(e.pc?.remoteDescription) e.pc.addIceCandidate(m.cand).catch(() => {}); else if(e.icePend.length < 30) e.icePend.push(m.cand); }
    };

    // ---------- what the page paints ----------
    // What can be played of a received stream now: the WebRTC tracks once the link is up, the recording once its header has come.
    // Tracks of a link that is not up have no picture: shown, they would paint a black box.
    const playable = e => e.path === 'host' ? (e.sinks.length || e.seg.length ? { mse:true, entry:e } : null) : e.path === 'direct' && e.stream ? { stream:e.stream, entry:e } : null;
    // → { stream } | { mse, entry } | null for a layer of this owner and kind. Own capture is shown without the network.
    hub.streamFor = (owner, kind) => {
      if(owner === me){ const s = hub.local(kind); return s ? { stream:s.view || s.stream, view:!!s.view, local:true } : null; }
      const e = recvs.get('main|' + owner + '|' + kind); return e ? playable(e) : null;
    };
    function sourceInfo(s){
      if(!s) return null;
      if(s.pending) return { path:'pending', ms:null, peers:0 };
      const peers = [...s.peers.values()]; const ok = peers.filter(p => p.state === 'connected');
      const p2 = s.rec && now() < s.p2Until;
      return { path:ok.length ? (p2 ? 'both' : 'direct') : p2 ? 'host' : 'wait', ms:ok.length ? Math.max(...ok.map(p => p.rtt ?? 0)) : null, peers:peers.length + (p2 ? 1 : 0) };
    }
    hub.backdropInfo = () => sourceInfo(hub.backdrop());
    // Who really gets what the streamer shows to moderators (the backdrop, or the screen layer offered as one); null when nothing is shown.
    // → { watching, host:some of them through the Host, linking, places, full, blank:the device gives no frame }
    hub.showInfo = () => {
      const s = hub.backdrop() || ofKind('screen').find(x => x.bg); if(!s) return null;
      const t = now(), got = new Map(); let linking = false;
      let others = 0;   // the OBS widget takes a place too when this source is also a layer on stream
      for(const [id, p] of s.peers){
        if(!p.addr.startsWith('m:')){ others++; continue; }
        if(p.state === 'connected' && p.sent) got.set(id, false);
        else if(p.state === 'new' || p.state === 'connecting' || p.state === 'connected') linking = true;
      }
      for(const [id, v] of s.p2peers){
        if(!v.a.startsWith('m:') || t - v.at > P2_KEEP_MS) continue;
        if(t - s.sentAt < 8000 && t - v.since > 1500) got.set(id, true); else { got.delete(id); linking = true; }
      }
      const places = MAX_PEERS - others;   // for moderators
      return { watching:got.size, host:[...got.values()].includes(true), linking, places, full:got.size >= places || t - s.refusedAt < 16000,
        blank:!!s.probe && !s.probe.videoWidth && t - s.since > 3000 };
    };
    // how the connection looks: 'direct' | 'host' | 'both' | 'wait' | 'pending' | 'none'
    hub.info = (owner, kind) => {
      if(owner === me) return sourceInfo(hub.local(kind));
      const e = recvs.get('main|' + owner + '|' + kind); return e ? { path:e.path, ms:e.ms } : null;
    };
    // The receiver that feeds the panel's backdrop → its entry or null
    const bgEntry = () => {
      // the backdrop copy, or the streamer's screen we already receive for a layer (one connection per sender serves both)
      let e = [...recvs.values()].find(x => x.purpose === 'bg' && x.kind === 'screen');
      if(!e){ const m = recvs.get('main|streamer|screen'); if(m && bgSids.get(m.sid)) e = m; }   // only when its owner offers it as a backdrop
      return e || null;
    };
    // The background copy of somebody's screen (panel only) → { stream, owner } | { mse, entry, owner } | null
    hub.bgFor = () => { const e = bgEntry(), r = e && playable(e); return r ? { ...r, owner:e.owner } : null; };
    hub.bgInfo = () => { const e = bgEntry(); return e ? { path:e.path, ms:e.ms } : null; };
    // Put a stream (or nothing) into a <video>. Sound only when asked: the local copy never plays its own microphone back.
    hub.bind = (v, r, opts = {}) => {
      const url = r?.mse ? sinkFor(r.entry, v)?.url || null : null;   // each <video> gets its own player of the Host road
      const key = r ? (r.stream || url) : null;
      if(v._src !== key){
        v._src = key;
        if(r?.view){ v.removeAttribute('src'); playView(v, r.stream); }
        else if(r?.stream){ v.removeAttribute('src'); v.srcObject = r.stream; }
        else if(url){ v.srcObject = null; v.src = url; }
        else { v.srcObject = null; v.removeAttribute('src'); v.load?.(); }
        if(key && !r.view) v.play?.().catch(() => { v.muted = true; v.play().catch(() => {}); });
      }
      if(!r?.view) v.muted = !!(opts.muted || r?.local || opts.kind === 'cam');   // a camera is never played aloud
      if(opts.volume != null) v.volume = Math.min(1, Math.max(0, opts.volume));
      return !!key;
    };
    hub.paint = (node, el, opts = {}) => {
      const v = node.querySelector('video.content'); if(!v) return false;
      const ok = hub.bind(v, hub.streamFor(el.owner, el.kind), { ...opts, kind:el.kind });
      if(!v._rs){ v._rs = true; v.addEventListener('resize', () => { if(v.videoWidth && v.videoHeight){ v._ar = v.videoWidth + ' / ' + v.videoHeight; if(!(node._el?.hh > 0)) v.style.aspectRatio = v._ar; } }); }
      node.classList.toggle('nosig', !ok);
      return ok;
    };
    hub.close = () => { hub.stopAll(); for(const e of [...recvs.values()]) closeRecv(e); };
    hub.shutdown = () => { quiet = true; hub.close(); for(const t of timers.splice(0)) clearInterval(t); for(const s of sources.values()) clearTimeout(s.tkWait); };
    return hub;
  }

  root.HudiniMedia = { KINDS, QUALITY, MAX_PEERS, supported, devices, cameras, isObsCam, pickCamera, capture, createHub, wrapRtc, unwrapRtc, cleanRtc, cleanSdp, parseCand, ipOk, candOk, stripCands, pickMime,
    webmOrder, setAllowIp(f){ allowIp = typeof f === 'function' ? f : ipOk; }, newSid };
})(typeof window !== 'undefined' ? window : globalThis);
