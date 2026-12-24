// Hudini panel: your own layout (stored only in this browser), first-run tour, help menu,
// and small contextual animations. Loaded after moderator.js.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const KEY = 'hudini.ui', BAK = 'hudini.ui.bak';
  const HELP_URL = '../help.html';
  const reportUrl = () => 'https://niko-ua-designer.github.io/hudini/report.html?lang=' + (window.HudiniI18n?.lang || 'en');
  const TABS = ['add', 'scenes', 'chat', 'auto', 'raffle', 'cs2', 'sound', 'host', 'room'];
  const TOUR_VER = 3;   // ui.tour keeps the version of the tour already seen: a newer tour runs once more after an update
  const DEF = { v:1, lw:300, rw:310, bw:360, swap:false, compact:false, fs:14, motion:'auto', free:false, win:{}, tabs:TABS.slice(), fold:{}, tour:0, hideL:false, hideR:false, view:'live' };
  // Ready layouts: one click, then everything can still be tuned by hand
  const PRESETS = {
    classic:{ name:'Классика', lw:300, rw:310, compact:false, fs:14, free:false },
    stage:{ name:'Большой холст', lw:250, rw:270, compact:true, fs:13, free:false },
    laptop:{ name:'Ноутбук', lw:240, rw:255, compact:true, fs:12, free:false },
    free:{ name:'Свободные окна', compact:true, fs:13, free:true },
  };
  const PRESET_ICO = { classic:'🎛', stage:'🖥', laptop:'💻', free:'🪟' };
  // a layout as a tile «icon + caption»
  function presetTile(key){
    const b = document.createElement('button'); b.type = 'button'; b.className = 'k-tile'; b.dataset.preset = key;
    const i = document.createElement('span'); i.className = 'k-ti'; i.textContent = PRESET_ICO[key];
    const t = document.createElement('span'); t.textContent = PRESETS[key].name;
    b.append(i, t); return b;
  }

  // ---------- settings: load with fallback ----------
  // Anything odd in storage is rejected field by field; if parsing fails we fall back to the last good copy, then to defaults.
  function clean(o){
    if(!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('not an object');
    const n = (v, lo, hi, d) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d;
    const tabs = Array.isArray(o.tabs) ? o.tabs.filter(t => TABS.includes(t)) : [];
    for(const t of TABS) if(!tabs.includes(t)) tabs.push(t);
    const fold = {};
    if(o.fold && typeof o.fold === 'object') for(const [k, v] of Object.entries(o.fold).slice(0, 80)) if(/^[a-z]+\.[a-z0-9]+$/.test(k) && typeof v === 'boolean') fold[k] = v;
    const win = {};
    for(const k of ['left', 'right']){ const w = o.win?.[k]; if(w && typeof w === 'object') win[k] = { x:n(w.x, 0, 8000, 0), y:n(w.y, 0, 8000, 0), w:n(w.w, 220, 1400, 300), h:n(w.h, 200, 3000, 600) }; }
    return { v:1, lw:n(o.lw, 220, 560, DEF.lw), rw:n(o.rw, 240, 600, DEF.rw), bw:n(o.bw, 260, 720, DEF.bw), swap:o.swap === true, compact:o.compact === true,
      fs:n(o.fs, 12, 17, DEF.fs), motion:['auto', 'bright', 'soft', 'min'].includes(o.motion) ? o.motion : 'auto', free:o.free === true, win, tabs:[...new Set(tabs)], fold,
      tour:n(o.tour, 0, 99, 0), hideL:o.hideL === true, hideR:o.hideR === true, view:o.view === 'canvas' ? 'canvas' : 'live' };
  }
  const read = k => { const raw = localStorage.getItem(k); return raw == null ? null : clean(JSON.parse(raw)); };
  let ui = { ...DEF }, loadNote = '';
  try{ ui = read(KEY) || { ...DEF }; }
  catch(e){
    console.warn('ui settings', e);
    try{ const b = read(BAK); if(b){ ui = b; loadNote = 'Настройки вида не загрузились: вернул прошлую сохранённую версию'; } else throw 0; }
    catch{ ui = { ...DEF }; loadNote = 'Настройки вида не загрузились: вернул стандартные'; }
  }
  let saveT = null;
  function save(){
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try{
        const prev = localStorage.getItem(KEY);
        if(prev){ try{ clean(JSON.parse(prev)); localStorage.setItem(BAK, prev); }catch{} }   // keep the last good copy
        localStorage.setItem(KEY, JSON.stringify(ui));
      }catch(e){ console.warn(e); }
    }, 300);
  }

  // ---------- apply ----------
  // motion: "auto" follows the system setting (reduced motion → almost none), otherwise soft
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)');
  function applyMotion(){
    const b = document.body, m = ui.motion === 'auto' ? (REDUCE.matches ? 'min' : 'soft') : ui.motion;
    b.classList.toggle('nomotion', m === 'min'); b.classList.toggle('motion', m !== 'min'); b.classList.toggle('bright', m === 'bright');
  }
  REDUCE.addEventListener('change', applyMotion);
  // ---------- «Эфир | Холст»: only the streamer has the choice, a moderator always works on the canvas ----------
  // The page beside the rail is remembered apart for the two: in «Эфир» it starts closed, a rail tab opens it and the canvas stays away.
  let livePage = false;
  const isLive = () => ui.view === 'live' && document.body.classList.contains('streamer-panel');
  const pageKey = () => ui.swap ? 'hideR' : 'hideL';   // the setting that stands for the #left element
  const pageClosed = () => isLive() ? !livePage : ui[pageKey()];
  function openPage(on){
    if(on && isLive() && $('tabs').querySelector('[data-tab="add"].on')) return toCanvas();   // what is added is placed on the canvas
    if(isLive()) livePage = on; else ui[pageKey()] = !on;
    apply(); save();
  }
  function setView(v){ ui.view = v; if(v === 'live') livePage = false; apply(); save(); dispatchEvent(new Event('hudini:view')); }
  // the canvas with the page of the open tab beside it
  function toCanvas(){ ui[pageKey()] = false; setView('canvas'); }
  // a tab opens its page; in «Эфир», where the page covers a part of it, a click on the open tab closes the page
  function railClicks(){
    let was = null;
    const nav = $('tabs');
    nav.addEventListener('click', e => { was = pageClosed() ? null : nav.querySelector('[data-tab].on')?.dataset.tab; }, true);
    nav.addEventListener('click', e => { const t = e.target.closest('[data-tab]')?.dataset.tab; if(t) openPage(!isLive() || t !== was); });
  }
  function apply(){
    const b = document.body;
    b.style.setProperty('--lw', ui.lw + 'px'); b.style.setProperty('--rw', ui.rw + 'px'); b.style.setProperty('--bw', ui.bw + 'px'); b.style.setProperty('--fs', ui.fs + 'px');
    b.classList.toggle('swap', ui.swap); b.classList.toggle('compact', ui.compact);
    // the header buttons mean the physical sides; with swapped columns the left side is the #right panel
    b.classList.toggle('view-live', isLive()); b.classList.toggle('page-closed', pageClosed()); b.classList.toggle('hide-right', ui.swap ? ui.hideL : ui.hideR);
    for(const t of document.querySelectorAll('#tabs [data-tab]')) if(t.classList.contains('on') && !pageClosed()) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    panelState();
    applyMotion();
    b.classList.toggle('free', ui.free && !isLive());   // free windows float over the canvas; over «Эфир» they would cover its buttons
    placeWindows();
    const nav = $('tabs');
    for(const t of ui.tabs){ const btn = nav.querySelector(`[data-tab="${t}"]`); if(btn) nav.appendChild(btn); }
    for(const d of foldable()){
      if(d.dataset.openByDefault === undefined) continue;
      const open = d.dataset.fold in ui.fold ? !ui.fold[d.dataset.fold] : d.dataset.openByDefault === '1';
      if(d.open !== open) d.open = open;
    }
    window.dispatchEvent(new Event('resize'));   // the stage re-fits to the new column widths
  }
  const foldable = () => document.querySelectorAll('details[data-fold]');

  // ---------- free windows: the side panels float over the canvas ----------
  const WIN = { left:'Инструменты', right:'Слои и настройки' };
  function defWin(k){ const top = Math.round(($('toolbar')?.getBoundingClientRect().bottom || 100) + 10);
    return k === 'left' ? { x:12, y:top, w:300, h:Math.max(300, innerHeight - top - 24) } : { x:Math.max(12, innerWidth - 332), y:top, w:320, h:Math.max(300, innerHeight - top - 24) }; }
  function placeWindows(){
    for(const k of ['left', 'right']){
      const el = $(k); if(!el) continue;
      if(!ui.free || isLive()){ el.style.cssText = ''; continue; }
      const w = ui.win[k] || defWin(k);
      const W = Math.min(w.w, innerWidth - 16), H = Math.min(w.h, innerHeight - 16);
      Object.assign(el.style, { left:Math.max(0, Math.min(innerWidth - 80, w.x)) + 'px', top:Math.max(0, Math.min(innerHeight - 40, w.y)) + 'px', width:W + 'px', height:H + 'px' });
    }
  }
  function windows(){
    for(const k of ['left', 'right']){
      const el = $(k);
      const bar = document.createElement('div'); bar.className = 'winbar'; bar.title = 'Потяни, чтобы передвинуть окно';
      bar.innerHTML = `<span>⠿ ${WIN[k]}</span><button type="button" class="k-x" title="Вернуть панели на место (раскладка «Классика»)">📌</button>`;
      el.prepend(bar);
      bar.querySelector('button').onclick = () => usePreset('classic');
      bar.addEventListener('pointerdown', e => {
        if(e.target.closest('button') || !ui.free) return;
        e.preventDefault(); bar.setPointerCapture(e.pointerId);
        const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        const move = ev => { ui.win[k] = { ...(ui.win[k] || defWin(k)), x:Math.round(ev.clientX - dx), y:Math.round(ev.clientY - dy) }; placeWindows(); };
        const up = () => { bar.removeEventListener('pointermove', move); save(); };
        bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up, { once:true }); bar.addEventListener('pointercancel', up, { once:true });
      });
      // the native corner resize; remember the size
      new ResizeObserver(() => {
        if(!ui.free) return;
        const r = el.getBoundingClientRect(), w = ui.win[k] || defWin(k);
        if(Math.abs(r.width - w.w) > 2 || Math.abs(r.height - w.h) > 2){ ui.win[k] = { ...w, w:Math.round(r.width), h:Math.round(r.height) }; save(); }
      }).observe(el);
    }
    addEventListener('resize', placeWindows);
  }
  function usePreset(key){
    const p = PRESETS[key]; if(!p) return;
    const { name, ...vals } = p;
    ui = { ...ui, ...vals }; if(!p.free) ui.win = ui.win || {};
    apply(); save(); syncSettings();
    toast('Раскладка: ' + name);
  }
  let syncSettings = () => {};

  // ---------- column resizers ----------
  function resizers(){
    const main = $('wrap');
    for(const [id, side] of [['rzL', 'lw'], ['rzR', 'rw']]){
      const r = document.createElement('div'); r.className = 'rz'; r.id = id; r.title = 'Потяни, чтобы изменить ширину · двойной клик — по умолчанию';
      main.appendChild(r);
      r.addEventListener('pointerdown', e => {
        e.preventDefault(); r.setPointerCapture(e.pointerId); r.classList.add('on');
        const x0 = e.clientX, w0 = ui[side];
        // left resizer grows the column on its side; with swapped columns the sides flip
        const sign = (id === 'rzL') !== ui.swap ? 1 : -1;
        const move = ev => { ui[side] = Math.min(side === 'lw' ? 560 : 600, Math.max(side === 'lw' ? 220 : 240, w0 + sign * (ev.clientX - x0))); apply(); };
        const up = () => { r.classList.remove('on'); r.removeEventListener('pointermove', move); save(); };
        r.addEventListener('pointermove', move); r.addEventListener('pointerup', up, { once:true }); r.addEventListener('pointercancel', up, { once:true });
      });
      r.addEventListener('dblclick', () => { ui[side] = DEF[side]; apply(); save(); });
    }
    // the browser column on the far right: its resizer sits on its left edge and drags the width the other way
    const web = $('web'), rb = document.createElement('div'); rb.className = 'rz'; rb.id = 'rzB'; rb.title = 'Потяни, чтобы изменить ширину · двойной клик — по умолчанию';
    web.appendChild(rb);
    rb.addEventListener('pointerdown', e => {
      e.preventDefault(); rb.setPointerCapture(e.pointerId); rb.classList.add('on');
      const x0 = e.clientX, w0 = ui.bw;
      const move = ev => { ui.bw = Math.min(720, Math.max(260, w0 - (ev.clientX - x0))); apply(); };
      const up = () => { rb.classList.remove('on'); rb.removeEventListener('pointermove', move); save(); };
      rb.addEventListener('pointermove', move); rb.addEventListener('pointerup', up, { once:true }); rb.addEventListener('pointercancel', up, { once:true });
    });
    rb.addEventListener('dblclick', () => { ui.bw = DEF.bw; apply(); save(); });
  }

  // ---------- header buttons: hide the left / right panel ----------
  // On a window too narrow for the canvas, both panels and the browser column, the open browser column stands in
  // for the right panel (body.web-auto, ui.css). The panel's own button brings it back until the column is closed.
  const NARROW = matchMedia('(max-width:1700px)');
  const sideBtn = () => ui.swap ? 'hideLBtn' : 'hideRBtn';   // the button that stands for the #right element
  const pageBtn = () => ui.swap ? 'hideRBtn' : 'hideLBtn';
  const covered = () => NARROW.matches && !ui.free && document.body.classList.contains('web') && document.body.classList.contains('web-auto');
  function panelState(){
    for(const [id, hidden] of [['hideLBtn', ui.hideL], ['hideRBtn', ui.hideR]]){
      const btn = $(id), on = !(id === pageBtn() ? pageClosed() : hidden) && !(id === sideBtn() && covered()); if(!btn) continue;
      btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on));
    }
  }
  function panelButtons(){
    for(const [id, key] of [['hideLBtn', 'hideL'], ['hideRBtn', 'hideR']]) $(id).onclick = () => {
      if(id === pageBtn()) return openPage(pageClosed());
      if(id === sideBtn() && covered()){ document.body.classList.remove('web-auto'); ui[key] = false; } else ui[key] = !ui[key];
      apply(); save();
    };
    let web = false;
    const follow = () => {
      const now = document.body.classList.contains('web'); if(now === web) return; web = now;
      document.body.classList.toggle('web-auto', now); panelState(); window.dispatchEvent(new Event('resize'));
    };
    new MutationObserver(follow).observe(document.body, { attributes:true, attributeFilter:['class'] });
    NARROW.addEventListener('change', panelState);
    follow();
  }

  // ---------- tabs: drag to reorder ----------
  function dragTabs(){
    const nav = $('tabs');
    nav.querySelectorAll('button').forEach(b => {
      b.draggable = true;
      b.addEventListener('dragstart', e => { b.classList.add('dragging'); e.dataTransfer.setData('text/x-hudini-tab', b.dataset.tab); e.dataTransfer.effectAllowed = 'move'; });
      b.addEventListener('dragend', () => { b.classList.remove('dragging'); nav.querySelectorAll('.drag-over').forEach(x => x.classList.remove('drag-over')); });
      b.addEventListener('dragover', e => { if(e.dataTransfer.types.includes('text/x-hudini-tab')){ e.preventDefault(); b.classList.add('drag-over'); } });
      b.addEventListener('dragleave', () => b.classList.remove('drag-over'));
      b.addEventListener('drop', e => {
        e.preventDefault(); b.classList.remove('drag-over');
        const t = e.dataTransfer.getData('text/x-hudini-tab'), moving = nav.querySelector(`[data-tab="${t}"]`);
        if(!moving || moving === b) return;
        nav.insertBefore(moving, b);
        ui.tabs = [...nav.querySelectorAll('button')].map(x => x.dataset.tab).filter(x => TABS.includes(x)); save();
      });
    });
  }

  // ---------- foldable sections: which cards are open is remembered, only where it differs from the page ----------
  function folds(){
    for(const d of foldable()) d.dataset.openByDefault = d.open ? '1' : '';
    addEventListener('toggle', e => {
      const d = e.target; if(!d.matches?.('details[data-fold]') || d.dataset.openByDefault === undefined) return;
      const same = d.open === (d.dataset.openByDefault === '1'), key = d.dataset.fold;
      if(same ? !(key in ui.fold) : ui.fold[key] === !d.open) return;
      if(same) delete ui.fold[key]; else ui.fold[key] = !d.open;
      save();
    }, true);
    // a click on a field in a card header must not fold the card
    document.addEventListener('click', e => { if(e.target.closest?.('summary .flashset')) e.preventDefault(); });
  }

  // ---------- «Размер текста» and «Анимации»: one control in the settings and in the tour ----------
  const SIZES = [['12', 'Мелкий'], ['13', 'Компактный'], ['14', 'Обычный'], ['15', 'Крупный'], ['16', 'Очень крупный']];
  const MOTIONS = [['auto', 'Как в системе'], ['bright', 'Яркие'], ['soft', 'Мягкие'], ['min', 'Почти без']];
  // fills a .k-seg with buttons; returns the function that marks the chosen one
  function choice(row, items, get, set, size){
    const draw = () => row.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(get()))));
    row.replaceChildren(...items.map(([v, name], i) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.v = v; b.onclick = () => { set(v); draw(); };
      // a size is shown by a letter of that size, its name stays in the hint
      if(size){ b.textContent = 'A'; b.style.fontSize = 11 + i * 1.5 + 'px'; b.title = name; b.setAttribute('aria-label', name); } else b.textContent = name;
      return b;
    }));
    draw(); return draw;
  }
  const sizeSeg = (row, after) => choice(row, SIZES, () => ui.fs, v => { ui.fs = +v; apply(); save(); after?.(); }, true);
  const motionSeg = (row, after) => choice(row, MOTIONS, () => ui.motion, v => { ui.motion = v; apply(); save(); after?.(); });

  // ---------- settings section (Настройки → Вид пульта) ----------
  function settingsSection(){
    $('uiPresets').replaceChildren(...Object.keys(PRESETS).map(presetTile));
    const drawFs = sizeSeg($('uiFs'), () => sync()), drawMotion = motionSeg($('uiMotion'));
    const sync = () => { drawFs(); drawMotion(); $('uiSwap').checked = ui.swap; $('uiCompact').checked = ui.compact; $('uiSounds').checked = window.HudiniSounds?.answer() === true;
      document.querySelectorAll('#uiPresets button').forEach(b => b.setAttribute('aria-pressed', String(presetNow() === b.dataset.preset))); };
    syncSettings = sync; sync();
    document.querySelectorAll('#uiPresets button').forEach(b => b.onclick = () => usePreset(b.dataset.preset));
    $('uiSwap').onchange = e => { ui.swap = e.target.checked; apply(); save(); };
    $('uiCompact').onchange = e => { ui.compact = e.target.checked; apply(); save(); sync(); };
    $('uiSounds').onchange = e => window.HudiniSounds?.setOn(e.target.checked);
    $('uiTour').onclick = () => tour(0);
    $('aboutReport').href = reportUrl();
    // the moderator role of the app and the streamer's panel
    const showUpd = () => { $('uiUpdates').hidden = !window.HudiniUpdates?.active(); };
    showUpd(); addEventListener('hudini:modupdates', showUpd);
    $('uiUpdates').onclick = () => window.HudiniUpdates.open();
    $('uiReset').onclick = () => { const keep = { tour:ui.tour }; ui = { ...DEF, tabs:TABS.slice(), fold:{}, win:{}, ...keep }; apply(); save(); sync(); toast('↺ Вернул стандартный вид'); };
    $('uiExport').onclick = () => {
      const blob = new Blob([JSON.stringify({ hudiniUi:1, lang:window.HudiniI18n?.lang, ui }, null, 2)], { type:'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hudini-view.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('⬇ Вид пульта сохранён в файл');
    };
    $('uiImport').onclick = () => $('uiFile').click();
    $('uiFile').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if(!f) return;
      try{
        if(f.size > 64 * 1024) throw new Error('слишком большой файл');
        const j = JSON.parse(await f.text());
        if(j?.hudiniUi !== 1) throw new Error('это не файл вида Hudini');
        ui = { ...clean(j.ui), tour:ui.tour }; apply(); save(); sync();
        toast('⬆ Вид пульта загружен');
      }catch(err){ toast('Не загрузилось: ' + (err.message || err), 4000); }
    };
  }

  function presetNow(){
    for(const [k, p] of Object.entries(PRESETS)){ const { name, ...v } = p; if(Object.entries(v).every(([f, x]) => ui[f] === x)) return k; }
    return '';
  }

  // ---------- help menu ----------
  function helpButton(){
    const b = document.createElement('button'); b.type = 'button'; b.id = 'helpBtn'; b.className = 'k-btn k-icon'; b.textContent = '❓'; b.title = 'Гайд и справка';
    $('moreBtn').before(b);
    b.onclick = e => {
      e.stopPropagation();
      if($('helpMenu')){ $('helpMenu').remove(); return; }
      const m = document.createElement('div'); m.id = 'helpMenu'; m.className = 'k-card';
      const lang = window.HudiniI18n?.lang || 'ru';
      const items = [
        ['🎓 Показать обучение ещё раз', () => tour(0)],
        ['📖 Справка по программе', () => openHelp()],
        ['⌨ Клавиши', () => { showTab('room'); revealTabs(); const d = $('keysCard'); d.open = true; d.scrollIntoView({ behavior:'smooth', block:'start' }); }],
        ...(ownPanel() ? [] : [['🎩 Как подключить стримера', () => showHostTip()]]),
        ['🐞 Предложить идею или сообщить о проблеме', reportUrl()],
      ];
      for(const [label, act] of items){
        const it = document.createElement(typeof act === 'string' ? 'a' : 'button');
        it.textContent = label; it.className = 'k-item';
        if(typeof act === 'string'){ it.href = act; it.target = '_blank'; it.rel = 'noopener'; }
        else { it.type = 'button'; it.onclick = () => { m.remove(); act(); }; }
        m.appendChild(it);
      }
      document.body.appendChild(m);
      const r = b.getBoundingClientRect(); m.style.top = (r.bottom + 6) + 'px'; m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px';
      setTimeout(() => addEventListener('pointerdown', ev => { if(!m.contains(ev.target)) m.remove(); }, { once:true }), 0);
    };
  }

  // ---------- help drawer: the same texts as help.html on the site ----------
  let helpLoad = null;
  const loadScript = src => new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  async function openHelp(id){
    if(!window.HUDINI_HELP) await (helpLoad ||= loadScript('../shared/connect-guides.js?v=5').catch(() => {}).then(() => loadScript('../shared/help-content.js?v=24'))).catch(() => {});
    const lang = window.HudiniI18n?.lang || 'ru', H = window.HUDINI_HELP?.[lang] || window.HUDINI_HELP?.en;
    if(!H){ window.open(HELP_URL, '_blank', 'noopener'); return; }
    $('helpDrawer')?.remove();
    const d = document.createElement('div'); d.id = 'helpDrawer';
    d.innerHTML = `<div class="help-bar"><b>📖</b><input type="search" id="hdQ" class="k-inp"><a id="hdSite" class="k-btn k-icon" target="_blank" rel="noopener" title="Открыть справку на сайте">↗</a><button type="button" id="hdClose" class="k-btn k-icon" title="Закрыть">✕</button></div><div class="hd-body" data-i18n-skip></div>`;
    document.body.appendChild(d);
    $('hdQ').placeholder = H.search; $('hdQ').setAttribute('aria-label', H.search); $('hdSite').href = `${HELP_URL}?lang=${lang}${id ? '#' + id : ''}`;
    const body = d.querySelector('.hd-body');
    for(const [sid, title, html] of H.sections){
      const sec = document.createElement('details'); sec.className = 'k-card'; sec.id = 'hd-' + sid; sec.open = !id || sid === id;
      const sum = document.createElement('summary'); sum.className = 'k-ch';
      const w = document.createElement('span'); w.className = 'k-chw';
      const h = document.createElement('h3'); h.className = 'k-h'; h.textContent = title;
      w.appendChild(h); sum.appendChild(w); sec.appendChild(sum);
      const c = document.createElement('div'); c.className = 'k-cb'; c.innerHTML = html; sec.appendChild(c);   // trusted text from help-content.js
      body.appendChild(sec);
    }
    $('hdQ').oninput = e => { const w = e.target.value.trim().toLowerCase(); body.querySelectorAll('details').forEach(x => { const ok = !w || x.textContent.toLowerCase().includes(w); x.hidden = !ok; if(w && ok) x.open = true; }); };
    $('hdClose').onclick = () => d.remove();
    if(id) $('hd-' + id)?.scrollIntoView({ block:'start' });
  }
  addEventListener('keydown', e => { if(e.key === 'Escape' && $('helpDrawer') && !$('tour')) $('helpDrawer').remove(); });

  // ---------- guided tour ----------
  // `own` replaces texts in the streamer's panel window, `mod` steps are for moderators only, `streamer` steps for the streamer
  const STEPS = [
    { sel:null, title:'👋 Привет! Это Hudini', text:'Отсюда ты показываешь на экране стримера текст, картинки, таймеры и эффекты. Пройдём по всей программе по порядку.',
      own:{ text:'Отсюда ты показываешь на своём стриме текст, картинки, таймеры и эффекты. Пройдём по всей программе по порядку.' } },
    { sel:'#viewSeg', streamer:true, title:'Эфир и холст', text:'«Эфир»: спрятать оверлей, остановить звуки, поставить модераторов на паузу. «Холст»: экран стрима, где двигают элементы.' },
    { sel:'#left', tab:'add', view:'canvas', title:'Добавляй здесь', text:'Текст, картинки, GIF, видео, таймеры и счётчики. Картинку можно просто перетащить на холст или вставить через Ctrl+V.', sample:true },
    { sel:'#stage', view:'canvas', title:'Это экран стримера', text:'Всё, что здесь, видно на стриме. Тащи элемент мышкой, меняй размер за уголок, крути за кружок. Ctrl+Z отменяет.',
      own:{ title:'Это экран твоего стрима' } },
    { sel:'#right', view:'canvas', title:'Слои и настройки', text:'Кликни по элементу, и здесь появятся цвет, шрифт и анимации. Глазик 👁 прячет элемент со стрима, не удаляя его.' },
    { sel:'#toSessions', mod:true, title:'Связь со стримером', text:'Стример присылает тебе код из Hudini Host. Вставь его на экране «Сессии» и нажми «Войти»: пульт подключится сам.' },
    { sel:'#conn', title:'Всё ли на связи', text:'Полоски и миллисекунды: связь с программой стримера и её задержка. Рядом видно, работает ли виджет в OBS. Если что-то не так, нажми на плашку.',
      own:{ text:'Здесь видно связь пульта с Hudini Host на этом компьютере и работает ли виджет в OBS. Если что-то не так, нажми на плашку.' } },
    { sel:'#peopleBtn', title:'Кто на связи', text:'Здесь видно, кто сейчас в комнате и кто что показывает.', own:{ text:'Здесь видно, кто сейчас в комнате и кто что показывает. Отсюда можно отключить модератора.' } },
    { sel:'[data-fold="host.code"]', tab:'host', streamer:true, title:'Это отдай модератору', text:'Нажми «Скопировать» и отправь код модератору в личные сообщения. Он вставит его в Hudini и войдёт. Больше ему ничего не нужно.' },
    { sel:'[data-fold="host.obs"]', tab:'host', streamer:true, title:'А это только тебе', text:'Ссылку вставь в свой OBS как источник «Браузер». Модератору её не давай. Код и ссылку не показывай на стриме.' },
    { sel:'[data-fold="host.perms"]', tab:'host', streamer:true, title:'Что можно модераторам', text:'Здесь ты решаешь, что им доступно. Камера, экран и микрофон выключены, пока ты их не включишь.' },
    { sel:'#left', tab:'scenes', title:'Сцены', text:'Запомни весь экран как сцену и возвращай его одной кнопкой: заставка, перерыв, конец стрима. В библиотеке лежат отдельные элементы.' },
    { sel:'#left', tab:'chat', title:'Чат Twitch', text:'Подключи канал и нажми на сообщение: оно появится на стриме. Здесь же лента чата для экрана и смайлы 7TV, BTTV и FFZ.' },
    { sel:'#left', tab:'auto', title:'Сценарии', text:'Если случилось одно, пульт сам сделает другое: команда в чате запускает конфетти, конец таймера меняет сцену.' },
    { sel:'#left', tab:'raffle', title:'Розыгрыш', text:'Зрители пишут слово в чат и попадают в список. Победителя выбирает лента, кейс, колесо или капсулы.' },
    { sel:'#left', tab:'cs2', title:'CS2', text:'Счёт, игроки и карты прямо из игры. Таблица сама выезжает в паузах, а серия карт считается сама.' },
    { sel:'#left', tab:'sound', title:'Звук', text:'Громкость всего оверлея и каждого звука на стриме. «Звуки оверлея» меняют только то, что слышишь ты.',
      own:{ text:'Громкость всего оверлея и каждого звука на стриме. Сам оверлей ты слышишь из OBS.' } },
    { sel:'#left', tab:'room', title:'Настройки', text:'Вид пульта, бэкап и клавиши. Внизу «О программе»: версия и ссылка, чтобы сообщить о проблеме.' },
    { sel:'#helpBtn', title:'Гайд всегда здесь', text:'Кнопка ❓ покажет обучение ещё раз и откроет справку прямо в пульте.' },
    { sel:null, title:'🔊 Звуки программы', text:'Короткие тихие сигналы: связь со стримером, ответ на запрос показа и новая версия. На стриме их не слышно. Включить? Поменять можно потом: Настройки → Вид пульта.', sound:true },
    { sel:null, title:'🎛 Настроим под тебя', text:'Выбери, как пульт будет выглядеть. Всё это можно поменять потом: Настройки → Вид пульта.', setup:true },
  ];
  // The question about sounds is asked while it has no answer
  let steps = STEPS, skipped = false, viewBefore = '', tabBefore = '';   // where the tour started: it ends there
  const ownPanel = () => document.body.classList.contains('streamer-panel');   // known after login, so asked when needed
  const soundsOpen = () => !!window.HudiniSounds && window.HudiniSounds.answer() === null && (!ownPanel() || !!window.HostApi?.get());   // the streamer's answer is kept by the program
  const tabOf = name => $('tabs').querySelector(`[data-tab="${name}"]`);
  const tourSteps = () => STEPS.filter(s => (!s.sound || soundsOpen()) && !(ownPanel() ? s.mod : s.streamer) && (!s.tab || tabOf(s.tab).offsetParent))   // a tab the streamer took away is not explained
    .map(s => ownPanel() && s.own ? { ...s, ...s.own } : s);
  function tour(i){
    $('tour')?.remove(); $('helpMenu')?.remove();
    if(i === 0){ steps = tourSteps(); skipped = false; viewBefore ||= ui.view; tabBefore ||= $('tabs').querySelector('[data-tab].on')?.dataset.tab || 'add'; }
    const s = steps[i]; if(!s){ endTour(); return; }
    if(s.view && isLive()) setView(s.view); else if(!s.view && ui.view !== viewBefore) setView(viewBefore);
    if(s.tab){ showTab(s.tab); if(pageClosed()) openPage(true); }
    const t = document.createElement('div'); t.id = 'tour';
    t.className = 'k-tour';
    t.innerHTML = '<div id="tourHole" class="k-tour-hole"></div><div id="tourBox" class="k-tour-box k-dialog" role="dialog" aria-modal="true"><small id="tourCount" class="k-tour-n" data-i18n-skip></small><h3 class="k-title"></h3><p></p><div class="extra"></div><div class="k-row k-wrap" id="tourSound" hidden></div><div class="k-row k-wrap k-end k-tour-nav"><button type="button" id="tourSkip" class="k-btn k-tour-skip">Пропустить тур</button><button type="button" id="tourBack" class="k-btn">Назад</button><button type="button" id="tourNext" class="k-btn k-primary"></button></div></div>';
    document.body.appendChild(t);
    t.querySelector('h3').textContent = s.title; t.querySelector('p').textContent = s.text;
    $('tourCount').textContent = (window.HudiniI18n?.t('{n} из {m}') || '{n} из {m}').replace('{n}', i + 1).replace('{m}', steps.length);
    const last = i === steps.length - 1;
    $('tourBack').hidden = i === 0;
    $('tourNext').textContent = last ? 'Готово' : 'Далее';
    $('tourSkip').hidden = last || !!s.sound; $('tourNext').hidden = !!s.sound; $('tourSound').hidden = !s.sound;
    $('tourNext').onclick = () => tour(i + 1); $('tourBack').onclick = () => { skipped = false; tour(i - 1); };
    // skipping still asks about sounds when that was never answered
    $('tourSkip').onclick = () => { const k = steps.findIndex(x => x.sound); if(k >= 0 && soundsOpen()){ skipped = true; tour(k); } else endTour(); };
    if(s.sound) for(const [id, on, label] of [['tourMute', false, '🔇 Без звуков'], ['tourSoundOn', true, '🔊 Включить звуки']]){
      const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = label; b.className = on ? 'k-btn k-primary' : 'k-btn';
      b.onclick = () => { window.HudiniSounds.setOn(on); syncSettings(); if(skipped) endTour(); else tour(i + 1); };
      $('tourSound').appendChild(b);
    }
    if(s.setup){
      const ex = t.querySelector('.extra');
      const group = (label, kind) => {
        const g = document.createElement('div'); g.className = 'tset';
        const l = document.createElement('div'); l.className = 'k-hint'; l.textContent = label; g.appendChild(l);
        const row = document.createElement('div'); row.className = kind; g.appendChild(row); ex.appendChild(g); return row;
      };
      const tiles = group('Раскладка', 'k-tiles');
      for(const k of Object.keys(PRESETS)){ const b = presetTile(k); b.dataset.v = k; b.onclick = () => { const { name, ...vals } = PRESETS[k]; void name; ui = { ...ui, ...vals }; apply(); save(); syncSettings(); draw(); place(); }; tiles.appendChild(b); }
      const draw = () => tiles.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === presetNow())));
      draw();
      const changed = () => { syncSettings(); place(); };
      motionSeg(group('Анимации', 'k-seg seg2'), changed);
      sizeSeg(group('Размер текста', 'k-seg'), changed);
    }
    if(s.sample){
      const b = document.createElement('button'); b.type = 'button'; b.className = 'k-btn k-multi'; b.textContent = '➕ Добавить «Привет, чат! 👋»';
      b.onclick = () => { addText(window.HudiniI18n?.t('Привет, чат! 👋') || 'Привет, чат! 👋'); b.disabled = true; b.textContent = '✓ Добавлено на холст'; };
      t.querySelector('.extra').appendChild(b);
    }
    if(s.tab === 'host') document.querySelector(s.sel)?.scrollIntoView({ block:'nearest' });
    const target = s.sel && [...document.querySelectorAll(s.sel)].find(n => n.offsetParent);
    const hole = $('tourHole'), box = $('tourBox');
    const place = () => {
      hole.classList.toggle('k-none', !target);
      if(!target){ Object.assign(hole.style, { left:'50%', top:'50%', width:'0px', height:'0px' }); box.style.left = (innerWidth - box.offsetWidth) / 2 + 'px'; box.style.top = (innerHeight - box.offsetHeight) / 2 + 'px'; return; }
      const r = target.getBoundingClientRect(), pad = 6;
      Object.assign(hole.style, { left:r.left - pad + 'px', top:r.top - pad + 'px', width:r.width + pad * 2 + 'px', height:r.height + pad * 2 + 'px' });
      const bw = box.offsetWidth, bh = box.offsetHeight;
      let x = r.right + 16, y = r.top;                                    // right of the target if it fits,
      if(x + bw > innerWidth - 8) x = r.left - bw - 16;                   // else left,
      if(x < 8){ x = Math.min(innerWidth - bw - 8, Math.max(8, r.left)); y = r.bottom + 14; }   // else below
      if(y + bh > innerHeight - 8) y = Math.max(8, r.top - bh - 14);
      box.style.left = x + 'px'; box.style.top = Math.max(8, Math.min(innerHeight - bh - 8, y)) + 'px';
    };
    requestAnimationFrame(place); setTimeout(place, 350);   // again when the page of the tab has slid in
    t._place = place;
  }
  addEventListener('resize', () => $('tour')?._place?.());
  addEventListener('keydown', e => {
    if(!$('tour')) return;
    if(e.key === 'Escape'){ e.stopPropagation(); endTour(); }
  }, true);
  function endTour(){ $('tour')?.remove(); ui.tour = TOUR_VER; save(); if(tabBefore) showTab(tabBefore); if(viewBefore) setView(viewBefore); viewBefore = tabBefore = ''; if(window.hudiniAskedTab){ showTab(window.hudiniAskedTab); revealTabs(); } dispatchEvent(new Event('hudini:tourend')) }
  // a tab asked for from outside (?tab= / #tab=): its panel must be on screen
  function revealTabs(){ if(pageClosed()) openPage(true); }
  addEventListener('hudini:asktab', revealTabs);
  const tourDue = () => ui.tour < TOUR_VER && !new URLSearchParams(location.search).has('notour');

  // ---------- empty stage hint and contextual motion ----------
  function emptyHint(){
    const h = document.createElement('div'); h.id = 'emptyHint';
    h.innerHTML = '<span class="arrow">⬅</span><b>Экран пока пустой</b><span>Добавь текст или картинку слева,<br>или просто перетащи файл сюда</span>';
    $('stage').appendChild(h);
    const sync = () => { h.hidden = !!$('elLayer').children.length; };
    new MutationObserver(sync).observe($('elLayer'), { childList:true }); sync();
  }
  function motionHooks(){
    let ready = false; setTimeout(() => { ready = true; }, 1500);   // no bursts during the first render
    new MutationObserver(muts => {
      if(!ready) return;
      for(const m of muts) for(const n of m.addedNodes) if(n.classList?.contains('el')){ n.classList.add('born'); setTimeout(() => n.classList.remove('born'), 400); }
    }).observe($('elLayer'), { childList:true });
    const layers = $('layers');
    if(layers) new MutationObserver(muts => {
      if(!ready) return;
      for(const m of muts) for(const n of m.addedNodes) if(n.classList?.contains('layer') && !known.has(n.dataset.id)){ n.classList.add('fresh'); }
      known = new Set([...layers.querySelectorAll('.layer')].map(x => x.dataset.id));
    }).observe(layers, { childList:true });
    let known = new Set();
    const cheered = new Set();
    for(const id of ['status', 'obsStatus']){
      const el = $(id); let last = el.className.replace(' changed', '');
      new MutationObserver(() => {
        const now = el.className.replace(' changed', ''); if(now === last) return; last = now;
        el.classList.remove('changed'); void el.offsetWidth; el.classList.add('changed');
        // bright mode: a small celebration the first time the Host and then OBS come online
        if(/\bok\b/.test(now) && !cheered.has(id) && document.body.classList.contains('bright')){ cheered.add(id); cheer(el); }
      }).observe(el, { attributes:true, attributeFilter:['class'] });
    }
  }

  function cheer(from){
    const cv = document.createElement('canvas'); cv.id = 'cheer'; cv.width = innerWidth; cv.height = innerHeight; document.body.appendChild(cv);
    const ctx = cv.getContext('2d'), r = from.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.bottom;
    const cols = ['#7c5cff', '#b9a8ff', '#2ecc71', '#f5b83d', '#ff5c7a', '#4cc9f0'];
    const ps = Array.from({ length:60 }, () => ({ x:cx, y:cy, vx:(Math.random() - .5) * 9, vy:Math.random() * 6 + 2, s:3 + Math.random() * 4, c:cols[Math.random() * cols.length | 0], r:Math.random() * 6 }));
    let t = 0;
    (function frame(){
      ctx.clearRect(0, 0, cv.width, cv.height);
      for(const p of ps){ p.vy += .25; p.x += p.vx; p.y += p.vy; p.r += .2; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); }
      if(++t < 70) requestAnimationFrame(frame); else cv.remove();
    })();
  }

  // ---------- «?» and the language list of the header in the shared look ----------
  function kitLook(){
    document.querySelectorAll('[data-tip]').forEach(n => n.classList.add('k-help'));
    helpTips();
    // the «?» is a button standing before the control: without «for» a press on the row would go to the «?» instead of the control
    // not label:has(.k-help): WebKit before 15.4 throws on :has, and the rest of the start would not run
    document.querySelectorAll('label .k-help').forEach(q => { const l = q.closest('label'), c = l.querySelector('input,select,textarea'); if(c?.id) l.htmlFor = c.id; });
    const lang = document.querySelector('header [data-i18n-switch] select');
    if(lang){ lang.removeAttribute('style'); lang.className = 'k-inp'; lang.setAttribute('aria-label', 'Language'); }
    // the filled part of a slider follows the values the panel sets itself
    setInterval(() => window.HudiniKit?.fill(), 250);
  }

  // ---------- start ----------
  folds(); settingsSection(); kitLook(); windows(); panelButtons(); apply(); resizers(); dragTabs(); helpButton(); emptyHint(); motionHooks();
  if(loadNote) setTimeout(() => toast(loadNote, 5000), 800);
  if(window.hudiniAskedTab) revealTabs();
  function whenReady(){
    // after the language picker and the password lock
    const langChosen = (() => { try{ return !!localStorage.getItem('hudini.lang'); }catch{ return true; } })();
    if(!window.hudiniReady || !langChosen || $('lock')?.offsetParent || !$('nameDlg').hidden){ setTimeout(whenReady, 400); return; }   // the name question comes first
    if(tourDue()) setTimeout(() => tour(0), 500);
  }
  whenReady();
  // the "instructions for the streamer" link in the connection dialog opens the right help section
  document.querySelector('#hostTipNoHost .guide-link')?.addEventListener('click', e => { e.preventDefault(); $('hostTip').hidden = true; openHelp('streamer'); });
  railClicks();
  addEventListener('hudini:streamer', apply);   // the login came after this file
  window.HudiniUI = { isLive, setView, toCanvas, apply, openPage, tour, tourPending:() => !!$('tour') || tourDue(), openHelp, reset:() => $('uiReset').click(), settings:() => ({ ...ui }) };
})();
