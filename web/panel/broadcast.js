// Пульт: «Трансляция» (камера, экран, микрофон), показ чужих потоков в слоях и фон от стримера под холстом (экран или камера OBS).
// Загружается после moderator.js (boot.js): его общие переменные (room, KEYS, client, state, nodes, topics, addEl…) берутся только при вызове.
// Захват, WebRTC и запасной путь через Host: shared/media.js.
(function(){
  'use strict';
  const M = window.HudiniMedia;
  if(!M) return;
  const tr = s => window.HudiniI18n ? window.HudiniI18n.t(s) : s;
  const KIND_ICO = { cam:'📷', screen:'🖥', mic:'🎙' }, KIND_NAME = { cam:'Камера', screen:'Экран', mic:'Микрофон' };
  const BTN = { cam:'bcCam', screen:'bcScreen', mic:'bcMic' };
  const isStreamer = () => document.body.classList.contains('streamer-panel');
  // стример показывает своё без спроса, модератору нужно разрешение (streamer.js)
  const canShare = kind => isStreamer() || window.hudiniMediaOk?.(kind) === true;
  const pref = (k, d) => { const v = lsGet('overlay.' + k, d); return typeof v === 'boolean' ? v : d; };
  let hub = null, hubRoom = null, listSig = '';
  // выбранные камера и микрофон переживают перезапуск
  const devPick = () => lsGet('overlay.devPick', {}) || {};

  function ensureHub(){
    if(!room || !KEYS) return null;
    if(hub && hubRoom === room) return hub;
    hub?.shutdown(); listSig = ''; $('bcList')?.replaceChildren();
    hubRoom = room;
    // the streamer's panel is "streamer" for everybody; a moderator is known by his own id
    const str = isStreamer();
    hub = M.createHub({
      id:str ? 'streamer' : clientId, keys:() => KEYS, sign:true, now:nowMs,
      addr:() => str ? 'streamer' : 'm:' + (client?.options?.clientId || clientId + 'h'),
      publish:b => { if(client?.connected) client.publish(topics(room).base + '/rtc', b, { qos:0 }); },
      // тот же адрес, что у MQTT, только путь /media: сокет открывается к Hudini Host стримера
      mediaUrl:sid => homeInfo && /^wss?:\/\/.+\/mqtt$/.test(homeInfo.url) ? homeInfo.url.replace(/\/mqtt$/, '/media?sid=' + encodeURIComponent(sid)) : '',
      mediaAuth:() => !homeInfo ? null : str ? { u:'streamer', p:String(homeInfo.pass || '') } : { u:'mod', p:String(homeInfo.pass || ''), c:client?.options?.clientId || '' },
      forceP2:() => window.__hudiniForceP2 === true || qs.has('p2'),
      desired, onChange:() => { repaint(); ui(); },
      onSoundLost:() => toast('Звук экрана прервался. Чтобы вернуть его, покажи экран заново', 8000),
    });
    return hub;
  }
  // Какие чужие потоки нам нужны: те, что стоят слоем (кроме запрещённых стримером), и фон от стримера под холстом. Микрофоны не слушаем.
  function desired(){
    const out = [], seen = new Set();
    for(const e of state.els){
      if(e.type !== 'stream' || e.owner === hub?.id || e.kind === 'mic' || window.hudiniPermOff?.(e)) continue;
      const k = e.owner + '|' + e.kind; if(seen.has(k)) continue; seen.add(k); out.push({ owner:e.owner, kind:e.kind, purpose:'main' });
    }
    if(!isStreamer() && pref('bgView', true) && hub?.askBackdrop(seen.has('streamer|screen')) !== false) out.push({ owner:'', kind:'screen', purpose:'bg' });
    return out;
  }
  const infoText = (info, own) => {
    if(!info) return '';
    if(info.path === 'direct') return tr('прямое') + (info.ms != null ? ' · ' + info.ms + ' ' + tr('мс') : '');
    if(info.path === 'host' || info.path === 'both') return tr('через Host') + ' · ~1 ' + tr('с');
    if(info.path === 'pending') return tr('ждёт подтверждения стримера');
    if(info.path === 'wait') return own ? tr('ждёт приёмника') : tr('подключаюсь…');
    return tr('нет связи');
  };
  // как слой рисуется в пульте: картинка, заглушка «нет сигнала» и строка с путём и задержкой
  window.streamPaint = (node, el) => {
    const h = ensureHub(); if(!h) return;
    // the streamer's screen that already plays under the canvas is not played a second time; what I show myself media.js keeps silent
    const twice = el.owner === 'streamer' && el.kind === 'screen' && window.shareSound.live() && !window.shareSound.muted();
    h.paint(node, el, { muted:!el.sound || el.kind === 'cam' || !stageHears(el) || twice, volume:num(el.vol*masterVol()*(el.owner === 'streamer' ? 1 : num(hostCtl?.modVol, 100, 0, 100)/100), 1, 0, 1) });
    node.querySelector('.body').dataset.nosig = tr(KIND_NAME[el.kind]) + ' · ' + tr('нет сигнала');   // the caption of an empty frame (ui.css reads it from the body)
    let tag = node.querySelector(':scope > .sinfo');
    if(!tag){ tag = document.createElement('div'); tag.className = 'sinfo'; tag.setAttribute('data-i18n-skip', ''); node.appendChild(tag); }
    const t = infoText(h.info(el.owner, el.kind), el.owner === h.id);
    if(tag.textContent !== t) tag.textContent = t;
  };
  function repaint(){
    if(typeof nodes === 'undefined') return;
    for(const n of nodes.values()) if(n._el?.type === 'stream') paintNode(n, n._el, n._z);
    paintBg();
  }
  // картинка от стримера подложкой под слоями (у каждого модератора своя галочка)
  function paintBg(){
    const v = $('streamBg'); if(!v) return;
    const r = hub && pref('bgView', true) ? hub.bgFor() : null;
    // the sound of the streamer's screen: this moderator's own switch; a browser lets it sound only after a click on the page
    const sound = pref('bgSound', false) && navigator.userActivation?.hasBeenActive !== false;
    if(hub) hub.bind(v, r, { muted:!sound, volume:num(lsGet('overlay.bgVol', 1), 1, 0, 1), kind:'screen' });
    v.hidden = !r;
    // пока живая картинка есть, превью Twitch (или скриншот) под ней убрано; пропала — возвращается, плеер загружается заново
    const live = !!r && v.videoWidth > 0, stage = $('stage');
    v.style.visibility = r && !live ? 'hidden' : '';   // без кадра элемент чёрный: до первой картинки он не виден
    bgState(live);
    bgStrip(live);
    if(stage.classList.contains('live-bg') === live) return;
    stage.classList.toggle('live-bg', live);
    const f = !live && $('bgLayer').querySelector('iframe'); if(f) f.src = f.src;
  }
  $('streamBg').addEventListener('resize', paintBg);
  // строка над холстом модератора: стример показывает, а картинки нет (выключена у него или ещё не пришла)
  let noPicSince = 0;
  function bgStrip(live){
    const view = pref('bgView', true), layer = state.els.some(e => e.type === 'stream' && e.owner === 'streamer' && e.kind === 'screen');
    const on = !isStreamer() && !!hub?.streamerShows() && !live && (view || !layer);
    noPicSince = on && view ? noPicSince || Date.now() : 0;
    $('bgStrip').hidden = !on;
    if(!on) return;
    $('bgStripShow').hidden = view;
    setText($('bgStripText'), tr(!view ? 'Стример показывает экран' : Date.now() - noPicSince < 12000 ? 'Экран стримера: подключаюсь…' : 'Экран стримера: картинка не идёт'));
  }
  // у модератора под галочкой: каким путём идёт фон и идёт ли он вообще
  function bgState(live){
    const row = $('bcBgViewRow'); if(!row) return;
    let p = $('bcBgViewState');
    if(!p){ p = document.createElement('p'); p.id = 'bcBgViewState'; p.className = 'k-hint'; p.setAttribute('data-i18n-skip', ''); row.after(p); }
    const info = !isStreamer() && pref('bgView', true) ? hub?.bgInfo() : null;
    const text = info ? infoText(!live && (info.path === 'direct' || info.path === 'host') ? { path:'wait' } : info, false) : '';
    p.hidden = !text;
    if(p.textContent !== text) p.textContent = text;
  }

  // ---------- «Показать модераторам»: фон под холстом из экрана или камеры OBS, только в пульте стримера ----------
  // На стрим эта картинка не идёт: источник только для фона (hub.shareBackdrop). Если экран уже идёт на стрим слоем,
  // фоном становится он же (второй раз система экран не спрашивает).
  const bgSource = () => lsGet('overlay.bgSource', 'screen') === 'cam' ? 'cam' : 'screen';
  const savedCam = () => { const c = lsGet('overlay.bgCam', null); return c && typeof c === 'object' ? c : null; };
  let cams = null, bgBusy = false, bgErr = '';   // cams: ответ M.cameras(), пока не спрашивали: null
  // что сейчас видят модераторы: 'screen' | 'cam' | ''
  function shown(){
    if(!hub) return '';
    const b = hub.backdrop(); if(b) return b.what || 'cam';
    return hub.local('screen')?.bg ? 'screen' : '';
  }
  async function loadCams(ask){
    try{ cams = await M.cameras({ ask }); }
    catch(e){ cams = { list:[], hidden:false, error:e }; }
    paintCams(); ui();
  }
  function paintCams(){
    const sel = $('bcBgCam'), list = cams?.list || [], pick = M.pickCamera(list, savedCam());
    const opt = (v, text) => { const o = document.createElement('option'); o.value = v; o.setAttribute('data-i18n-skip', ''); o.textContent = text; return o; };
    sel.replaceChildren(...(pick ? [] : [opt('', (!list.length && savedCam()?.label) || tr('Выбери камеру'))]), ...list.map(d => opt(d.id, d.label)));
    sel.value = pick?.id || '';
  }
  async function startShow(){
    if(!isStreamer() || bgBusy) return;
    bgErr = '';
    const h = ensureHub(); if(!h){ bgErr = 'Нет связи с Hudini Host'; ui(); return; }
    const what = bgSource();
    if(what === 'screen'){
      const live = h.local('screen'); if(live){ h.setBg(live.sid, true); ui(); return; }
    }
    bgBusy = true; ui();
    try{
      let stream, cam = null;
      // экран спрашиваем сразу в ответ на щелчок: без этого система отказывает
      if(what === 'screen'){ stream = await shareScreen(); if(!stream) return; }
      else{
        await loadCams(true);
        cam = cams.list.find(x => x.id === $('bcBgCam').value);
        if(!cam){ bgErr = cams.error ? errText(cams.error) : 'Камера не выбрана'; return; }
        stream = await M.capture('cam', { deviceId:cam.id, quality:M.QUALITY.obs });
      }
      // пока захват открывался, могли смениться комната или источник
      if(h !== hub || bgSource() !== what){ stream.getTracks().forEach(t => t.stop()); return; }
      if(cam) lsSet('overlay.bgCam', { id:cam.id, label:cam.label });
      h.shareBackdrop(stream).what = what;
    }catch(e){
      bgErr = what === 'screen' && (e?.name === 'AbortError' || e?.name === 'NotAllowedError') ? 'Экран не выбран, или система не разрешила захват' : errText(e);
    }
    finally{ bgBusy = false; ui(); }
  }
  function stopShow(){
    hub?.stopBackdrop();
    const s = hub?.local('screen'); if(s?.bg) hub.setBg(s.sid, false);
    bgErr = ''; ui(); repaint();
  }
  function setSource(what){
    if(what === bgSource()) return;
    // источник один: выбрали другой — прежний показ заканчивается (слой на стриме остаётся)
    stopShow();
    lsSet('overlay.bgSource', what);
    if(what === 'cam') loadCams(true);
    ui();
  }
  const setText = (n, text) => { if(n.textContent !== text) n.textContent = text; };
  // пока показ идёт: кто на самом деле получает картинку → [текст, это беда]
  function liveText(what){
    const i = hub.showInfo();
    if(i.blank) return [tr(what === 'cam' ? 'Камера не даёт картинку: запусти виртуальную камеру в OBS' : 'Экран не даёт картинку'), true];
    if(i.watching) return [tr('Смотрят:') + ' ' + i.watching + ' · ' + tr(i.host ? 'через Host' : 'прямое') + (i.full ? '. ' + tr('Больше не подключить: мест') + ' ' + i.places : ''), i.full];
    if(i.linking) return [tr('Подключаюсь к модератору'), false];
    const mods = window.HostInfo?.mods?.();
    if(!mods) return [tr('Модераторы ничего не видят'), false];   // Host ещё не сказал, кто на связи
    return [tr(mods.length ? 'Модератор на связи, но картинку не смотрит' : 'Модераторов на связи нет'), false];
  }
  function bgUi(){
    const str = isStreamer(), what = bgSource(), cam = what === 'cam', live = shown();
    $('bcBack').hidden = !str;
    $('bcBgViewRow').hidden = str;
    $('bcBgView').checked = pref('bgView', true);
    $('bcBgSoundRow').hidden = str || !pref('bgView', true);
    $('bcBgSound').checked = pref('bgSound', false);
    $('bcBgCamBox').hidden = !cam;
    for(const b of [$('bcSrcScreen'), $('bcSrcCam')]) b.setAttribute('aria-checked', String(b.dataset.src === what));
    if(!str) return;
    if(cam && !cams){ cams = { list:[], hidden:true, error:null }; loadCams(false); return; }   // без запроса доступа: только по клику
    const go = $('bcBgCamGo'), label = tr(live ? '⏹ Остановить показ' : '▶ Начать показ');
    if(go.dataset.label !== label){ go.dataset.label = label; go.textContent = label; }   // по dataset: значки заменяют эмодзи в тексте кнопки
    const can = M.supported(what);
    go.disabled = !live && (bgBusy || !can);
    const noObs = cam && !!cams && !cams.hidden && !cams.list.some(d => M.isObsCam(d.label));
    let text, warn = false;
    if(live){ [text, warn] = liveText(live); }
    else if(!can){ text = tr('В этой системе это не поддерживается'); warn = true; }
    else if(bgBusy) text = tr('Открываю захват…');
    else if(bgErr){ text = tr('Модераторы ничего не видят') + '. ' + tr(bgErr); warn = true; }
    else if(cam && cams?.error && !cams.list.length){ text = tr('Модераторы ничего не видят') + '. ' + tr(errText(cams.error)); warn = true; }
    else if(noObs){ text = tr('Модераторы ничего не видят') + '. ' + tr('OBS Virtual Camera не найдена: нажми в OBS «Запустить виртуальную камеру» или выбери другую камеру.'); warn = true; }
    else text = tr('Модераторы ничего не видят');
    const st = $('bcBgCamState');
    setText(st, text);
    st.classList.toggle('warn', warn);
    setText($('bcBackSum'), tr(live === 'cam' ? 'камера OBS' : live ? 'мой экран' : 'выкл'));
  }

  // ---------- захват ----------
  function errText(e){
    const n = e?.name || '';
    if(n === 'NotSupportedError' || e?.message === 'unsupported') return 'В этой системе это не поддерживается';
    if(n === 'NotAllowedError' || n === 'SecurityError') return 'Доступ не разрешён: проверь разрешения системы и браузера';
    if(n === 'NotFoundError' || n === 'OverconstrainedError') return 'Устройство не найдено';
    if(n === 'NotReadableError') return 'Устройство занято другой программой';
    return 'Не удалось начать трансляцию';
  }
  // In the program the person first chooses whose sound goes with the screen (appsound.js); null: cancelled
  async function shareScreen(){
    const sound = window.HudiniAppSound;
    if(sound?.available()) return sound.share(() => M.capture('screen', { sound:false }));
    const stream = await M.capture('screen');
    if(sound?.noTools() && !stream.getAudioTracks().length) toast('Экран идёт без звука: для звука установи пакет pulseaudio-utils', 8000);
    return stream;
  }
  // сохранённое устройство могли отключить: тогда берём обычное
  const captureDevice = (kind, deviceId) => M.capture(kind, { deviceId }).catch(e => {
    if(!deviceId || (e?.name !== 'NotFoundError' && e?.name !== 'OverconstrainedError')) throw e;
    return M.capture(kind);
  });
  async function start(kind, deviceId){
    if(!canShare(kind)){ toast('Стример не разрешил'); return; }
    const h = ensureHub(); if(!h){ toast('Нет связи с Hudini Host'); return; }
    let stream;
    try{ stream = kind === 'screen' ? await shareScreen() : await captureDevice(kind, deviceId); }
    catch(e){ if(e?.name !== 'AbortError') toast(errText(e), 4500); return; }
    if(!stream) return;
    // while the choice was open, the room or the permission could change
    if(h !== hub || !canShare(kind)){ stream.getTracks().forEach(t => t.stop()); return; }
    // whoever chose a sound for the screen in the program wants it heard
    const sound = kind === 'mic' || (kind === 'screen' && !!window.HudiniAppSound?.available() && stream.getAudioTracks().length > 0);
    await h.share(kind, stream);
    if(!state.els.some(e => e.type === 'stream' && e.owner === h.id && e.kind === kind)){
      // камера, экран и микрофон появляются на стриме сразу; скрытыми, только если человек сам включил «Новые элементы скрытыми»
      addEl({ type:'stream', owner:h.id, kind, hidden:lsGet('overlay.addHidden', false) === true, ...place(), w:kind === 'cam' ? 25 : kind === 'screen' ? 60 : 20, sound, vol:1 });
    }
    ui(); refreshDevices(kind);
  }
  function stop(kind){ hub?.stopKind(kind); ui(); repaint(); }
  async function refreshDevices(kind){
    if(kind === 'screen') return;
    try{ const d = await M.devices(kind); const sel = document.querySelector(`#bcList [data-kind="${kind}"] select`); if(!sel) return;
      sel.replaceChildren(...d.map(x => { const o = document.createElement('option'); o.value = x.id; o.textContent = x.label; o.selected = x.id === devPick()[kind]; return o; }));
    }catch{}
  }

  // ---------- интерфейс ----------
  function ui(){
    if(!$('bcCam')) return;
    const own = hub ? [...hub.sources.values()].filter(s => !s.bgOnly) : [];
    for(const kind of M.KINDS){
      const b = $(BTN[kind]); if(!b) continue;
      const ok = canShare(kind), sup = M.supported(kind), on = own.some(s => s.kind === kind);
      b.setAttribute('aria-pressed', String(on));
      b.disabled = !on && (!ok || !sup);
      b.title = !sup ? tr('В этой системе это не поддерживается') : !ok ? tr('Стример не разрешил') : on ? tr('Остановить') : '';
    }
    const sig = own.map(s => s.kind).sort().join();
    const box = $('bcList');
    if(sig !== listSig){
      listSig = sig; box.replaceChildren();
      for(const s of own.sort((a, b) => M.KINDS.indexOf(a.kind) - M.KINDS.indexOf(b.kind))){
        const r = document.createElement('div'); r.className = 'bcrow'; r.dataset.kind = s.kind;
        const n = document.createElement('span'); n.className = 'bcn'; n.textContent = KIND_ICO[s.kind] + ' ' + tr(KIND_NAME[s.kind]);
        r.appendChild(n);
        if(s.kind !== 'screen'){
          const sel = document.createElement('select'); sel.className = 'bcdev k-inp'; sel.setAttribute('data-i18n-skip', ''); sel.setAttribute('aria-label', tr(KIND_NAME[s.kind]));
          sel.onchange = () => { lsSet('overlay.devPick', { ...devPick(), [s.kind]:sel.value }); start(s.kind, sel.value); };
          r.appendChild(sel);
        }
        const p = document.createElement('span'); p.className = 'bcp k-hint'; p.setAttribute('data-i18n-skip', ''); r.appendChild(p);
        const x = document.createElement('button'); x.type = 'button'; x.className = 'bcstop k-btn k-sm k-icon'; x.textContent = '⏹'; x.title = tr('Остановить'); x.setAttribute('aria-label', x.title);
        x.onclick = () => stop(s.kind); r.appendChild(x);
        box.appendChild(r);
        refreshDevices(s.kind);
      }
    }
    for(const r of box.children){
      const t = infoText(hub.info(hub.id, r.dataset.kind), true), p = r.querySelector('.bcp');
      if(p.textContent !== t) p.textContent = t;
    }
    bgUi();
    const hint = !isStreamer() && !canShare('cam') && !canShare('screen') && !canShare('mic') ? tr('Стример не разрешил модераторам камеру, экран и микрофон: включается переключателями в Hudini Host.') : '';
    setText($('bcHint'), hint); $('bcHint').hidden = !hint;
  }
  for(const kind of M.KINDS){
    const b = $(BTN[kind]);
    if(b) b.onclick = () => { if(hub?.local(kind)) stop(kind); else start(kind, devPick()[kind]); };
  }
  $('bcBgView').onchange = () => { lsSet('overlay.bgView', $('bcBgView').checked); hub?.refresh(); paintBg(); };
  $('bcBgSound').onchange = () => { lsSet('overlay.bgSound', $('bcBgSound').checked); paintBg(); };
  addEventListener('pointerdown', () => { if(pref('bgSound', false) && $('streamBg').muted) setTimeout(paintBg); });
  $('bgStripShow').onclick = () => { $('bcBgView').checked = true; $('bcBgView').onchange(); };
  $('bcSrcScreen').onclick = () => setSource('screen');
  $('bcSrcCam').onclick = () => setSource('cam');
  $('bcBgCam').onchange = () => {
    const d = cams?.list.find(x => x.id === $('bcBgCam').value); if(!d) return;
    lsSet('overlay.bgCam', { id:d.id, label:d.label });
    bgErr = '';
    if(hub?.backdrop()){ hub.stopBackdrop(); startShow(); } else { paintCams(); ui(); }
  };
  $('bcBgCamGo').onclick = () => { if(shown()) stopShow(); else startShow(); };
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if(cams && isStreamer() && bgSource() === 'cam') loadCams(false); });
  setInterval(() => {
    if(hub && hubRoom !== room){ hub.shutdown(); hub = null; hubRoom = null; listSig = ''; $('bcList').replaceChildren(); }
    ui(); if(hub){ for(const n of nodes.values()) if(n._el?.type === 'stream') window.streamPaint(n, n._el); paintBg(); }
  }, 1000);

  // тот же звук строкой во вкладке «Звук»: есть, пока модератору идёт картинка стримера
  window.shareSound = {
    live:() => !isStreamer() && !!($('streamBg').srcObject || $('streamBg').getAttribute('src')),
    get:() => num(lsGet('overlay.bgVol', 1), 1, 0, 1),
    muted:() => !pref('bgSound', false),
    set(volume, on){ if(on && volume == null && this.get() < 0.005) volume = 0.8; if(volume != null) lsSet('overlay.bgVol', volume); if(on != null) lsSet('overlay.bgSound', on); paintBg(); bgUi(); },
  };
  window.hudiniBroadcast = {
    // payload of the `rtc` topic (moderator.js onMessage)
    onPacket(buf){ ensureHub()?.onPacket(buf); },
    // topic `media` from the Host (sealed): the answer to our request to show something, or the end of a stream
    async onMedia(buf){
      const m = await unsealJSON(KEYS, buf, false); const h = ensureHub();
      if(!m || !h || typeof m !== 'object' || m.cid !== client?.options?.clientId || !M.KINDS.includes(m.kind)) return;
      if(m.ev === 'pending'){ h.setPending(m.kind, true); toast('Ждём подтверждения: стример увидит запрос в окне Hudini Host и в панели OBS', 6000); }
      else if(m.ev === 'ok'){ h.reoffer(m.kind); toast('Стример разрешил', 2500); }
      else if(m.ev === 'no' || m.ev === 'bye'){
        if(m.ev === 'bye' && h.local(m.kind) && !h.sources.has(m.sid)) return;   // the end of the previous stream: another camera was chosen
        h.stopKind(m.kind);
        toast(m.why === 'perm' ? 'Стример не разрешил' : m.why === 'denied' ? 'Стример отклонил' : m.why === 'busy' ? 'Слишком много запросов: попробуй позже' : 'Трансляция остановлена', 4500);
      }
      ui();
    },
    // after every redraw: start the streams that layers need, let go of the rest
    refresh(){ if(hub || state.els.some(e => e.type === 'stream')) ensureHub()?.refresh(); },
    // the streamer changed the permissions: stop what is no longer allowed
    perms(){
      if(hub) for(const kind of M.KINDS) if(hub.local(kind) && !canShare(kind)){ hub.stopKind(kind); toast('Стример отозвал разрешение: трансляция остановлена', 4500); }
      hub?.refresh(); ui(); repaint();
    },
    get hub(){ return hub; },
  };
  ui();
})();
