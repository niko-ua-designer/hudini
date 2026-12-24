// Sound of chosen programs with the shared screen. Only in the program, on Windows 11 and on Linux: the program captures
// the sound (app/appsound) and sends it here, and it is added to the screen stream as its sound track.
// Elsewhere available() is false and the system's screen dialog gives the sound, as before.
// The question to the person is in appsound-dialog.js, the playback of the chunks in pcm-worklet.js.
(function(){
  'use strict';
  const core = window.__TAURI__?.core;
  const tr = s => window.HudiniI18n ? window.HudiniI18n.t(s) : s;
  const BEAT_EVERY = 50;   // chunks of 40 ms: the sign of life every 2 s
  const STEADY = 125;   // chunks, 5 s: this much sound means the capture works again
  const live = new Set();   // the tracks being shared: a collected one would come back without its own stop()
  const RETRIES = 10, RETRY_MS = 1500;   // the sound system restarts, or the computer wakes up: the capture starts again
  let support = false, linux = false;
  const ask = () => { if(core?.invoke && core.Channel) core.invoke('media_support').then(r => { support = r?.appsound === true; linux = r?.os === 'linux'; }, () => {}); };
  ask();
  // Not yet: the sound system may start, or its tools be installed, later than the program
  const available = () => { if(!support) ask(); return support; };

  // Asks whose sound, then captures. capture() opens the system's screen choice. -> the stream, or null when cancelled
  const share = capture => window.HudiniSoundDialog(() => core.invoke('appsound_list'), choice => shareWith(capture, choice));

  // Runs inside the click: the AudioContext and the screen choice are both born there. The screen comes first, then the sound.
  async function shareWith(capture, { mode, ids }){
    const ctx = mode === 'off' ? null : new AudioContext({ sampleRate:48000, sinkId:{ type:'none' } });
    ctx?.resume().catch(() => {});
    // nothing is played aloud: the headphones may come and go
    if(ctx) ctx.onstatechange = () => { if(ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); };
    let stream;
    try{ stream = await capture(); }catch(e){ ctx?.close(); throw e; }
    if(ctx) await addSound(stream, ctx, mode, ids);
    // the sharing was ended in the system while the sound was starting
    if(!stream.getVideoTracks().some(t => t.readyState === 'live')){ stream.getTracks().forEach(t => t.stop()); return null; }
    return stream;
  }

  // Sound problems never stop the picture, and the sound track is never ended: that would end the whole share
  async function addSound(stream, ctx, mode, ids){
    try{
      const { node, track } = await player(ctx);
      const stop = await startCapture(ctx, node, mode, ids);
      closeOnStop(track, () => { stop(); ctx.close().catch(() => {}); });
      stream.addTrack(track);
    }catch(e){
      console.warn('[appsound]', e?.message || e);
      ctx.close().catch(() => {});
      toast(tr('Звук программ не удалось взять: экран идёт без звука'), 6000);
    }
  }

  // The capture in the program, started again when it breaks off. -> stop()
  async function startCapture(ctx, node, mode, ids){
    const told = new Set();
    let id = null, channel = null, stopped = false, tries = 0;
    const end = () => { channel.onmessage = () => {}; if(id !== null) core.invoke('appsound_stop', { id }).catch(() => {}); id = null; };
    async function open(){
      channel = new core.Channel();
      channel.onmessage = receiver(ctx, node, () => id, told, { onSound(){ tries = 0; }, onEnd(){ end(); again(); } });
      id = await core.invoke('appsound_start', { mode, ids, on:channel });
      if(stopped) end();
    }
    function again(){
      if(stopped) return;
      if(++tries > RETRIES) return toast(tr('Звук программ прервался: экран идёт без звука'), 6000);
      setTimeout(() => { if(!stopped) open().catch(again); }, RETRY_MS);
    }
    await open();
    return () => { stopped = true; end(); };
  }

  // The worklet that plays the chunks into a track, never to the speakers
  async function player(ctx){
    await ctx.audioWorklet.addModule('pcm-worklet.js?v=1');
    const node = new AudioWorkletNode(ctx, 'hudini-pcm', { numberOfInputs:0, outputChannelCount:[2] });
    const out = ctx.createMediaStreamDestination();
    node.connect(out);
    return { node, track:out.stream.getAudioTracks()[0] };
  }

  // What the program sends: chunks of sound, and words about the capture. captureId() is null until it has started;
  // told: the programs already named to the person
  function receiver(ctx, node, captureId, told, { onSound, onEnd }){
    let chunks = 0;
    return m => {
      if(m instanceof ArrayBuffer || Array.isArray(m)){
        const buf = m instanceof ArrayBuffer ? m : new Uint8Array(m).buffer;   // an array: the IPC without its own protocol
        if(ctx.state === 'running') node.port.postMessage(buf, [buf]);   // a paused player would only pile the chunks up
        chunks++;
        if(chunks === STEADY) onSound();
        // the sign of life is counted here and not by a timer, which is slowed down in a hidden window
        if(chunks % BEAT_EVERY === 0 && captureId() !== null) core.invoke('appsound_beat', { id:captureId() }).catch(() => {});
      }else if(m?.t === 'skipped' && Array.isArray(m.apps)){
        const fresh = m.apps.filter(a => !told.has(a)); fresh.forEach(a => told.add(a));
        if(fresh.length) toast(tr('Не удалось отделить звук:') + ' ' + fresh.join(', '), 6000);
      }else if(m?.t === 'end') onEnd();
    };
  }

  // stop() from code fires no 'ended' event: the capture is closed from the call itself, once
  function closeOnStop(track, close){
    const stop = track.stop.bind(track);
    live.add(track);
    let closed = false;
    track.stop = () => {
      stop();
      if(closed) return;
      closed = true;
      live.delete(track);
      close();
    };
  }

  // noTools: Linux without pactl and parec (pulseaudio-utils), where the system gives no sound of its own either
  window.HudiniAppSound = { available, noTools:() => linux && !support, share };
})();
