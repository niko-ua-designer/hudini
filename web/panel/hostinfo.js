// window.HostInfo: что пульт знает от Hudini Host (канал Twitch, версии, модераторы на связи, смайлы через Host)
// и что говорит ему о себе (имя модератора и версия пульта).
// Тема info: публикует только Host (1.2.0-rc.2 и новее), шифрована ключом комнаты. Тема me: имя и версия, подписана
// ключом модератора. me уходит только после info того же подключения: старый Host за незнакомую тему рвёт соединение.
// Общие переменные moderator.js (room, KEYS, homeClient, homeHttp, curRoom, TOPIC_PREFIX) берутся только при вызове:
// файл подключается раньше него, чтобы остальные скрипты сразу могли подписаться (HostInfo.onChange).
(function(){
  'use strict';
  const NAME_KEY = 'overlay.modName', NAME_MAX = 24;
  const TAURI = window.__TAURI__;
  let data = null, dataRoom = null;   // последнее info и комната, к которой оно относится
  let conn = null, live = false;      // подключение к Host и пришло ли по нему info (значит, ему можно слать me)
  let appVer = '', verKnown = false, sent = '', lastRoom = null, lastSig = '', staleT = 0, nameT = 0, myRev = 0;
  const subs = new Set();

  // как cleanName в server.js: одна строка до 24 символов без управляющих и невидимых
  function cleanName(v){
    const t = String(v ?? '').slice(0, 200).replace(/\p{Surrogate}/gu, '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
      .replace(/[\u00ad\u034f\u061c\u115f\u1160\u180e\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\ufff9-\ufffd]/g, '').replace(/\s+/g, ' ').trim();
    const cut = Array.from(t).slice(0, NAME_MAX).join('').trim();
    return /[\p{L}\p{N}\p{P}\p{S}]/u.test(cut) ? cut : '';
  }
  const curCode = () => typeof room !== 'undefined' ? room : null;
  const ready = () => !!data && dataRoom === curCode();
  function getName(){
    let v = '';
    try{ v = localStorage.getItem(NAME_KEY) || ''; }catch{}
    return cleanName(v || window.HudiniStore?.get(NAME_KEY, '') || '');
  }
  // localStorage и хранилище пульта (в приложении это файл на диске, переживает очистку данных окна)
  function setName(name){
    const n = cleanName(name), changed = n !== getName();
    try{ localStorage.setItem(NAME_KEY, n); }catch{}
    window.HudiniStore?.set(NAME_KEY, n);
    clearTimeout(nameT); nameT = setTimeout(send, 300);   // имя могут сохранять на каждую букву: Host берёт не чаще нескольких раз в секунду
    if(changed) fire(true);   // без перемены не зовём: подписчик может сам сохранять имя
    return n;
  }
  function fire(always){
    const sig = JSON.stringify([ready(), ready() ? [data.channel, data.ver, data.mods, data.host] : null, curCode(), appVer]);
    if(!always && sig === lastSig) return;
    lastSig = sig;
    for(const fn of [...subs]) try{ fn(); }catch(e){ console.error(e); }
  }
  const kinds = v => (Array.isArray(v) ? v : []).filter(k => ['cam', 'screen', 'mic'].includes(k));
  function clean(d){
    const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
    return { ver:str(d.ver, 30), channel:/^[a-z0-9_]{3,25}$/.test(d.channel) ? d.channel : '', chset:d.chset === true,
      et:/^[A-Za-z0-9_-]{16,64}$/.test(d.et) ? d.et : '', emy:Number(d.emy) || 0,
      mods:(Array.isArray(d.mods) ? d.mods : []).slice(0, 100).map(m => ({ name:cleanName(m?.name), ver:str(m?.ver, 30), old:m?.old === true, id:str(m?.id, 64), live:kinds(m?.live) })),
      host:{ name:cleanName(d.host?.name), live:kinds(d.host?.live) } };
  }
  // имя и версия пульта; из пульта стримера, пока в Host канал не задавали, ещё и канал этой комнаты (перенос со старой версии)
  async function send(){
    const c = conn;
    if(!c?.connected || !live || !verKnown || !ready()) return;
    const me = { name:getName(), ver:appVer };
    const chan = !data.chset && document.body.classList.contains('streamer-panel') && typeof curRoom === 'function' ? curRoom()?.chat : '';
    if(chan) me.chan = chan;
    const sig = JSON.stringify(me);
    if(sig === sent) return;
    sent = sig;
    const topic = `${TOPIC_PREFIX}/${dataRoom}/me`, keys = KEYS;
    try{
      const box = await sealJSON(keys, { ...me, t:Date.now() }, true);
      if(conn === c && live && c.connected && curCode() === c._hiRoom) c.publish(topic, box, { qos:1 });
    }catch(e){ console.warn('HostInfo', e); sent = ''; }
  }
  async function onInfo(c, topic, payload){
    if(conn !== c || !payload.length || topic !== `${TOPIC_PREFIX}/${c._hiRoom}/info`) return;
    const keys = KEYS, d = await unsealJSON(keys, payload, false);
    if(conn !== c || curCode() !== c._hiRoom || !d || d.v !== 1 || typeof d.ver !== 'string') return;
    const next = clean(d), token = data?.et, first = !live || dataRoom !== c._hiRoom;
    data = next; dataRoom = c._hiRoom; live = true; clearTimeout(staleT);
    if(typeof ThirdEmotes !== 'undefined'){
      ThirdEmotes.setMine?.(next.emy); myRev = next.emy;
      if(first || token !== next.et) ThirdEmotes.retry?.();
    }
    send(); fire();
  }
  function onConnect(c){
    if(conn !== c) return;
    live = false; sent = '';
    c.subscribe(`${TOPIC_PREFIX}/${c._hiRoom}/info`, { qos:1 });
    // этот Host info не шлёт (например, вернулись на старую версию): прежние данные забываем
    clearTimeout(staleT);
    staleT = setTimeout(() => { if(conn === c && c.connected && !live && data){ data = null; fire(); } }, 5000);
  }
  function attach(c){
    conn = c; live = false; sent = '';
    if(!c) return;
    c._hiRoom = curCode();
    c.on('connect', () => onConnect(c));
    c.on('close', () => { if(conn === c){ live = false; sent = ''; } });
    c.on('message', (topic, payload) => { onInfo(c, topic, payload).catch(e => console.warn('HostInfo', e)); });
    if(c.connected) onConnect(c);
  }
  // за подключением и комнатой moderator.js следим снаружи: так он не зависит от этого файла
  function watch(){
    const c = typeof homeClient !== 'undefined' ? homeClient : null;
    if(c !== conn) attach(c);
    const r = curCode();
    if(r !== lastRoom){
      lastRoom = r;
      if(data && dataRoom !== r){ data = null; dataRoom = null; }
      if(myRev && typeof ThirdEmotes !== 'undefined'){ myRev = 0; ThirdEmotes.setMine?.(0); }
      fire();
    }
  }
  setInterval(watch, 250);

  // смайлы через Host стримера: тот же адрес, что у файлов, и пропуск из info
  if(typeof ThirdEmotes !== 'undefined') ThirdEmotes.host = () => {
    if(!ready() || !data.et || typeof homeHttp !== 'function') return null;
    const h = homeHttp();
    return h ? { base:h.base, token:data.et } : null;
  };

  // версия этого пульта: есть только в приложении
  (async () => {
    try{ appVer = String((TAURI?.app?.getVersion ? await TAURI.app.getVersion() : (await TAURI?.core.invoke('app_state'))?.version) || ''); }catch{}
    verKnown = true; send(); fire();
  })();

  window.HostInfo = {
    ready,
    channel:() => ready() ? data.channel : '',
    hostVersion:() => ready() ? data.ver : '',
    mods:() => ready() ? data.mods.map(m => ({ ...m })) : null,   // модераторы на связи; null: Host ещё не сказал
    host:() => ready() ? data.host : null,   // имя стримера и что он показывает
    appVersion:() => appVer,
    outdatedMods:() => ready() && document.body.classList.contains('streamer-panel') ? data.mods.filter(m => m.old).map(({ name, ver }) => ({ name, ver })) : [],
    getName, setName,
    onChange(fn){ subs.add(fn); return () => subs.delete(fn); },
  };
})();
