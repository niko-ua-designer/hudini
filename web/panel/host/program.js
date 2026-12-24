// What the streamer's panel takes over from the program's old window: its sounds, the windows about updates, a report of a crash.
(() => {
  'use strict';
  const TAURI = window.__TAURI__?.core;

  // ---------- updates: the windows of app/updates.js, asked of the program itself ----------
  const OPS = {
    check:() => HostApi.change('/api/update/check'),
    auto:value => HostApi.change('/api/update/auto', { auto:value }),
    channel:value => HostApi.change('/api/update/channel', { channel:value }),
    seen:() => HostApi.change('/api/ui', { seenWhatsNew:true }),
  };
  const updates = {
    async ask({ op, value, lang, log }){
      await OPS[op]?.(value);
      const s = await HostApi.call('/api/status');
      const entries = log ? (await HostApi.call('/api/changelog?lang=' + lang)).entries : undefined;
      return { upd:s.upd, ui:s.ui, current:s.version, entries };
    },
    run:(action, confirmed) => HostApi.change('/api/update/' + action, confirmed ? { confirm:true } : {}),
    live:() => { const live = HostApi.get()?.live; return live && live !== 'off' ? live : ''; },
  };

  // ---------- sounds: the program says when to play, the stream stays open while they are on ----------
  let feed = null;
  async function listen(){
    const mine = feed = new AbortController();
    try{
      const reader = (await HostApi.call('/api/sounds', null, mine.signal)).body.getReader(), text = new TextDecoder();
      for(let rest = '';;){
        const { done, value } = await reader.read(); if(done) break;
        const lines = (rest + text.decode(value, { stream:true })).split('\n'); rest = lines.pop();
        for(const line of lines) if(line.startsWith('data: ')) HudiniSounds.play(line.slice(6).trim());
      }
    }catch{}   // closed or refused: the next status opens it again
    if(feed === mine) feed = null;
  }
  function sounds(s){
    const on = s?.ui?.sounds === true;
    $('uiSounds').checked = on;
    if(on && !feed) listen();
    if(!on && feed){ feed.abort(); feed = null; }
  }

  function start(){
    HudiniSounds.useProgram({ answer:() => HostApi.get()?.ui?.sounds ?? null, set:on => HostApi.send('/api/ui', { sounds:on }) });
    HostApi.onChange(sounds);
    HostApi.refresh();
    HudiniUpdates.start({ program:updates, popups:'news' });
    dispatchEvent(new Event('hudini:modupdates'));
    TAURI?.invoke('app_state').then(a => { if(a?.crash) HudiniNotices.crash(a.crash); }).catch(() => {});
  }

  // ---------- «Ещё»: the old window and the choice of the role ----------
  if(TAURI) for(const id of ['oldHostBtn', 'roleBtn']) $(id).hidden = false;
  $('oldHostBtn').onclick = () => TAURI.invoke('host_window').catch(e => toast('⚠ ' + (e?.message || e), 5000));
  // stops the server; the program itself returns the window to its first screen
  $('roleBtn').onclick = async () => {
    if(await kitConfirm('Программа остановит сервер: оверлей пропадёт со стрима, модераторы отключатся.', { title:'Сменить роль?', ok:'Сменить роль', danger:true })) TAURI.invoke('change_role').catch(e => toast('⚠ ' + (e?.message || e), 5000));
  };

  if(HostApi.on()) start(); else addEventListener('hudini:streamer', start, { once:true });
})();
