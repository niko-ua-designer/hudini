// Updates of the app in the moderator role: Stable / Beta channel, automatic download, the offer of a new version,
// «what is new» after an update and the list of changes. The Host program inside the app checks and installs updates;
// this role has no management page, so the pages ask it through the app (command app_ui, answer in the event hudini-info).
// Nothing here restarts the app by itself: only the buttons do. Used by the start screen and the moderator panel,
// and by the streamer panel for the update button. A restart is confirmed in a window of its own: always in the
// moderator role, and in the streamer role when the program says the stream is (or may be) live.
// In the streamer's panel the same windows talk to the program directly: start({ program }), see panel/host/program.js.
(function(){
  'use strict';
  const tauri = window.__TAURI__;
  const tr = s => window.HudiniI18n ? window.HudiniI18n.t(s) : s;
  const fmt = (s, v) => tr(s).replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  const lang = () => window.HudiniI18n?.lang || 'ru';
  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => { const n = document.createElement(tag); if(text != null) n.textContent = text; if(cls) n.className = cls; return n; };
  // text built here is already translated and may hold server text: the page translator leaves it alone
  const raw = (n, text) => { n.setAttribute('data-i18n-skip', ''); if(n.textContent !== text) n.textContent = text; };
  const session = (k, v) => { try{ if(v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); }catch{} return null; };
  const KINDS = { hotfix:['хотфикс', 'Вышло исправление'], version:['новая версия', 'Вышла новая версия'], beta:['бета', 'Вышла новая бета-версия'] };
  const LATER = 'hudini.upd.later', HEARD = 'hudini.upd.heard', WAIT = 'hudini.upd.rbWait';
  let on = false, popups = false, listening = false, info = null, entries = null, view = null, poll = 0, retry = 0;
  let program = null;   // the streamer's panel: { ask(request) → the same answer, run(action, confirmed), live() → '', 'on' or 'unknown' }

  // ---------- the program ----------
  function ask(op = 'info', value, more){
    clearTimeout(retry);
    if(!on) return;
    const request = { op, value, lang:lang(), log:!entries, ...more };
    // right after the role is chosen the program may still be starting: ask again until it has answered once
    const again = () => { clearTimeout(retry); if(on && !info) retry = setTimeout(() => ask(), 1500); };
    if(program) program.ask(request).then(got, e => say(tr(e.message))).then(again);
    else tauri.core.invoke('app_ui', { request }).then(again, again);
  }
  function got(i){
    if(!on || !i?.upd) return;
    info = i; clearTimeout(retry);
    if(i.entries){ entries = i.entries; if(view === 'settings') fillLog(); }
    if(i.error) say(tr(i.error));
    clearTimeout(poll);
    if(i.upd.state === 'checking' || i.upd.state === 'downloading') poll = setTimeout(() => ask(), 1000);
    announce(); heldBack();
    if(view === 'settings') render();
    if(popups) popup();
  }
  const found = () => { const u = info?.upd; return u && (u.state === 'ready' || u.state === 'available') ? String(u.latest) : ''; };
  // «update available» is heard once per version
  async function announce(){
    const ver = found(); if(!ver) return;
    await window.HudiniStore?.ready;
    if(session(HEARD) === ver) return;
    session(HEARD, ver); window.HudiniSounds?.event('update');
  }
  // what to show by itself (start screen): first what is new, then a downloaded update
  function popup(){
    if(view === 'settings') return;
    if(program && window.HudiniUI?.tourPending()) return;   // the panel's tour comes first
    if(info.ui?.whatsNew){ if(view !== 'news' && entries) news(); return; }
    const u = info.upd;
    if(popups !== 'news' && u.state === 'ready' && session(LATER) !== String(u.latest)){ if(view !== 'offer') offer(); }
    else if(view === 'news') close();
  }

  // ---------- the question before a restart ----------
  // The older version takes over the settings: up to 1.1 a program installs updates by itself when idle
  const IDLE = 'В версии {v} программа стримера снова сама ставит обновления в простое: когда OBS не подключён и модераторов нет. Отключается галочкой «Обновлять автоматически».';
  let pending = null;   // the request of this page that the program may answer with «confirm first» (event hudini-confirm)
  // ui: busy(true/false) switches the buttons that started the request, error(text) shows why it failed
  function run(action, confirmed, ui){
    pending = { action, ui };
    if(program) return runHere(action, confirmed, ui);
    if(action === 'rollback') return ask('rollback', undefined, { confirm:confirmed });
    ui.busy(true);
    tauri.core.invoke('apply_update', { confirmed }).catch(e => { ui.busy(false); ui.error(String(e?.message || e)); });
  }
  async function runHere(action, confirmed, ui){
    ui.busy(true);
    const held = info?.upd?.held?.n;
    try{ await program.run(action, confirmed); waiting = confirmed ? null : { action, ui, held }; ui.busy(false); ask(); }
    catch(e){ ui.busy(false); e.ask ? onConfirm(e.ask) : ui.error(tr(e.message)); }
  }
  // downloaded, but not restarted: the stream began meanwhile
  let waiting = null;
  function heldBack(){
    const held = info.upd.held;
    if(!waiting || !held || held.n === waiting.held) return;
    pending = waiting; waiting = null; onConfirm(held);
  }
  // Every restart is confirmed. The moderator's program cannot see the stream, the panel may know it from the streamer's widget
  function restart(action, ver, download, ui){
    const live = program ? program.live() : window.hudiniStreamLive?.() || null;
    confirmBox({ action, mod:!program, live, ver, download }, () => run(action, !program || !!live, ui));
  }
  function onConfirm(q){
    if(!pending || q?.action !== pending.action) return;
    const { action, ui } = pending, mod = q.live === 'mod';
    pending = null; ui.busy(false);
    confirmBox({ ...q, mod, live:mod ? window.hudiniStreamLive?.() || null : q.live }, () => run(action, true, ui));
  }
  function confirmBox({ action, mod, live, ver, download }, yes){
    styles(); closeConfirm();
    const from = document.activeElement, back = action === 'rollback', risk = live === 'on' || live === 'unknown';
    const m = el('div', null, 'upm upask k-overlay'); m.id = 'auConfirm';
    const box = el('div', null, 'upbox k-dialog'); box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'auAskTitle'); box.setAttribute('aria-describedby', 'auAskText');
    const h = el('h2', live === 'on' ? 'Сейчас идёт стрим' : live === 'unknown' ? 'Возможно, сейчас идёт стрим' : back ? 'Откатить версию?' : 'Перезапустить приложение?', 'k-title'); h.id = 'auAskTitle';
    const text = el('div', null, 'upask-text'); text.id = 'auAskText';
    const para = (t, cls) => text.append(el('p', t, cls)), filled = (t, cls) => { const n = el('p', null, cls); raw(n, fmt(t, { v:ver })); text.append(n); };
    if(live === 'unknown') para(mod ? 'Виджет стримера не сообщает, идёт ли трансляция.' : 'OBS подключён, но не сообщает, идёт ли трансляция.');
    if(mod) para(risk ? 'Приложение и пульт перезапустятся: несколько секунд управлять оверлеем будет нельзя. Сам оверлей останется на стриме.' : 'Приложение и пульт перезапустятся, соединение со стримером прервётся на пару секунд.');
    else para(live === 'on' ? 'Программа перезапустится, и оверлей пропадёт со стрима на несколько секунд.' : 'Если стрим идёт, при перезапуске оверлей пропадёт с него на несколько секунд.');
    if(back){ filled('Откат на версию {v}: сначала сохранится копия настроек.'); if(/^(0\.|1\.[01]\.)/.test(ver)) filled(IDLE, 'upwarn'); }
    if(download) para('Сначала скачается нужная версия, перезапуск будет сразу после загрузки.', 'uphint');
    const done = () => { closeConfirm(); if(from?.isConnected) from.focus?.(); };
    // красная кнопка только когда перезапуск может задеть стрим и при откате
    const go = button('auYes', '', () => { done(); yes(); }, risk || back ? 'k-danger k-solid k-multi' : 'k-primary k-multi');
    if(back) raw(go, fmt('Откатиться на {v}', { v:ver })); else go.textContent = risk ? 'Всё равно перезапустить' : download ? '⬇ Скачать и перезапустить' : '🔄 Обновить и перезапустить';
    const row = el('div', null, 'k-row k-wrap k-end'); row.append(button('auNo', 'Отмена', done), go);
    box.append(h, text, row); m.append(box); document.body.append(m);
    $('auNo').focus();
  }
  function closeConfirm(){ $('auConfirm')?.remove(); }
  // while the question is open, keys reach nothing behind it (registered before the panel's own shortcuts)
  addEventListener('keydown', e => {
    const m = $('auConfirm'); if(!m) return;
    e.stopImmediatePropagation();
    if(e.key === 'Escape'){ e.preventDefault(); $('auNo').click(); }
    else if(e.key === 'Tab'){
      const all = [...m.querySelectorAll('button')], i = all.indexOf(document.activeElement);
      e.preventDefault(); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }else if(!m.contains(document.activeElement)){ e.preventDefault(); $('auNo').focus(); }
  }, true);

  // ---------- window ----------
  function frame(kind, title){
    close();
    view = kind;
    const m = el('div', null, 'upm k-overlay'); m.id = 'auModal'; m.dataset.view = kind;
    const box = el('div', null, 'upbox k-dialog'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'auTitle');
    const head = el('div', null, 'k-row uphead'), h = el('h2', null, 'k-title k-grow'); h.id = 'auTitle'; raw(h, title);
    head.append(h); box.append(head); m.append(box); document.body.append(m);
    return box;
  }
  function close(){ $('auModal')?.remove(); view = null; }
  function button(id, text, onclick, cls){ const b = el('button', text, 'k-btn' + (cls ? ' ' + cls : '')); b.type = 'button'; b.id = id; b.onclick = onclick; return b; }
  // a long explanation behind «?»
  const hint = (title, text) => window.helpTip([el('b', title), el('span', text)], { kit:true });
  function say(text){ const n = $('auErr'); if(n){ raw(n, text); n.hidden = false; } }
  function notes(box, sections){
    for(const s of Array.isArray(sections) ? sections : []){
      if(s?.title) box.append(el('h4', String(s.title)));
      const ul = el('ul'); for(const i of Array.isArray(s?.items) ? s.items : []) ul.append(el('li', String(i)));
      if(ul.childElementCount) box.append(ul);
    }
  }
  function entryBody(box, e, beta){
    if(beta) box.append(el('h3', tr('Что входит в бету')));
    notes(box, e.sections);
    if(beta && e.testing?.length){ const ul = el('ul'); for(const i of e.testing) ul.append(el('li', String(i))); box.append(el('h3', tr('Что тестируется')), ul); }
  }
  // the buttons of the windows of this file
  const windowUi = { busy:b => { for(const id of ['auApply', 'auNow']) if($(id)) $(id).disabled = b; }, error:t => say(t) };
  const apply = () => restart('apply', found(), info?.upd?.state === 'available', windowUi);

  function news(){
    const w = info.ui.whatsNew, e = entries?.find(x => x.ver === w.ver), beta = !!w.beta;
    const box = frame('news', fmt(beta ? 'Что нового в бете {v}' : 'Что нового в версии {v}', { v:w.ver }));
    const body = el('div', null, 'upnotes'); body.tabIndex = 0; body.setAttribute('data-i18n-skip', '');
    if(e) entryBody(body, e, beta); else body.append(el('p', tr('Список изменений пока не загрузился.')));
    const row = el('div', null, 'k-row k-end'); row.append(button('auOk', 'Понятно', () => { info.ui.whatsNew = null; close(); ask('seen'); popup(); }, 'k-primary'));
    box.append(body, row); $('auOk').focus();
  }
  function offer(){
    const u = info?.upd, ver = found(); if(!ver) return settings();
    const kind = KINDS[u.kind] || KINDS.version;
    const box = frame('offer', tr(kind[1]));
    const vers = el('div', null, 'upvers'); raw(vers, 'v' + info.current + ' → v' + ver);
    const body = el('div', null, 'upnotes'); body.setAttribute('data-i18n-skip', ''); notes(body, u.notes?.sections); body.hidden = !body.childElementCount;
    const err = el('div', null, 'k-banner k-bad'); err.id = 'auErr'; err.hidden = true;
    const row = el('div', null, 'k-row k-wrap k-end');
    row.append(button('auLater', 'Позже', () => { session(LATER, ver); close(); }),
      button('auNow', u.state === 'ready' ? '🔄 Обновить и перезапустить' : '⬇ Скачать и перезапустить', apply, 'k-primary k-multi'));
    box.append(vers, body, el('p', program ? 'Оверлей пропадёт со стрима на пару секунд.' : 'Приложение перезапустится, соединение со стримером прервётся на пару секунд.'), err, row); $('auLater').focus();
  }

  function settings(){
    const box = frame('settings', tr('Обновления'));
    const x = button('auClose', '✕', () => { close(); if(popups && info) popup(); }, 'k-sm k-icon'); x.title = 'Закрыть'; box.firstChild.append(x);
    const state = el('div'), mark = el('span', '🛈'), stateTxt = el('p', null, 'k-txt'); state.id = 'auState'; mark.id = 'auMark'; stateTxt.id = 'auStateTxt'; mark.hidden = true; state.append(mark, stateTxt);
    const bar = el('div', null, 'upbar'); bar.id = 'auBar'; bar.append(el('i'));
    const when = el('div', null, 'k-hint'); when.id = 'auWhen';
    const err = el('div', null, 'k-banner k-bad'); err.id = 'auErr'; err.hidden = true;
    const row = el('div', null, 'k-row k-wrap');
    row.append(button('auCheck', '🔄 Проверить', () => { raw($('auStateTxt'), tr('Проверяю…')); ask('check'); }), button('auApply', '', apply, 'k-primary k-grow k-multi'));
    const roll = el('div', null, 'k-banner k-warn uproll'); roll.id = 'auRoll';
    const rollTxt = el('span'); rollTxt.id = 'auRollTxt';
    const rollRow = el('div', null, 'k-row k-wrap');
    rollRow.append(button('auRollNow', '', () => { const v = info?.upd?.rollback?.ver; if(v) restart('rollback', String(v), true, windowUi); }, 'k-multi'),
      button('auRollWait', 'Ждать новую стабильную', () => { try{ localStorage.setItem(WAIT, String(info?.upd?.rollback?.ver)); }catch{} render(); }, 'k-multi'));
    roll.append(el('b', 'Твоя версия новее последней стабильной'), rollTxt, rollRow);
    const chan = el('div', null, 'k-fld'); chan.id = 'auChan';
    const chanLabel = el('div', null, 'k-fl'), chanName = el('span', 'Канал обновлений'); chanName.id = 'auChanName';
    chanLabel.append(chanName, hint('Канал обновлений', 'Бета получает новое раньше, но в ней возможны ошибки.'));
    const seg = el('div', null, 'k-seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-labelledby', 'auChanName');
    for(const [v, name] of [['stable', 'Стабильная'], ['beta', 'Бета']]){
      const l = el('label'), r = el('input'); r.type = 'radio'; r.name = 'auChannel'; r.value = v; r.onchange = () => { if(r.checked) ask('channel', v); };
      l.append(r, el('span', name)); seg.append(l);
    }
    const chanValue = el('div', null, 'k-fc'); chanValue.append(seg); chan.append(chanLabel, chanValue);
    const auto = el('label', null, 'k-tg'), box2 = el('input', null, 'k-sw'); box2.type = 'checkbox'; box2.id = 'auAuto'; box2.onchange = () => ask('auto', box2.checked);
    auto.append(el('span', 'Скачивать обновления автоматически', 'k-tl'), hint('Скачивать обновления автоматически', 'Программа не перезапускается сама: когда обновление скачано, она спросит.'), box2);
    const news = el('details', null, 'k-card'), summary = el('summary', null, 'k-ch'), chw = el('span', null, 'k-chw'), sum = el('span', null, 'k-sum'); sum.id = 'auNewsSum';
    chw.append(el('h3', 'Что нового', 'k-h'), sum); summary.append(chw);
    const body = el('div', null, 'k-cb'), list = el('div'); list.id = 'auLog'; list.setAttribute('data-i18n-skip', '');
    body.append(list); news.append(summary, body);
    box.append(state, bar, when, row, err, roll, chan, auto, news);
    fillLog(); render(); ask(); $('auClose').focus();
  }
  function render(){
    if(view !== 'settings') return;
    const u = info?.upd;
    for(const id of ['auBar', 'auRoll', 'auApply', 'auCheck', 'auChan', 'auAuto']) { const n = id === 'auAuto' ? $(id).parentElement : $(id); n.hidden = !u; }
    // a version to get or a failure is a banner, everything else a line of text
    const kind = u && (u.state === 'ready' || u.state === 'available') && u.compiled ? 'k-banner k-info' : u?.state === 'error' && u.compiled ? 'k-banner k-bad' : 'k-text';
    if($('auState').className !== kind) $('auState').className = kind;
    $('auMark').hidden = kind !== 'k-banner k-info';
    raw($('auNewsSum'), info?.current || '');
    if(!u) return raw($('auStateTxt'), tr('Проверяю…'));
    const v = { v:u.latest }, pct = u.prog?.total ? ' ' + Math.round(100 * u.prog.done / u.prog.total) + '%' : '';
    raw($('auStateTxt'), !u.compiled ? tr('Запущено из исходников: обновляй через git pull') :
      u.state === 'checking' ? tr('Проверяю…') : u.state === 'downloading' ? fmt('Скачиваю версию {v}…', v) + pct :
      u.state === 'ready' ? fmt('Скачана версия {v}. Перезапусти программу, когда будет удобно.', v) :
      u.state === 'available' ? fmt('Вышла версия {v}. Программа скачает её, когда нажмёшь кнопку.', v) :
      u.state === 'error' ? '⚠ ' + tr(u.err) : u.state === 'latest' ? fmt('✓ Версия {v} — последняя', { v:info.current }) : fmt('Версия {v}', { v:info.current }));
    const dl = u.state === 'downloading';
    $('auBar').hidden = !(dl || u.state === 'checking'); $('auBar').classList.toggle('busy', !(dl && u.prog?.total));
    $('auBar').firstChild.style.width = dl && u.prog?.total ? pct.trim() : '';
    raw($('auWhen'), !u.compiled ? '' : u.checkedAt ? tr('Последняя проверка:') + ' ' + new Date(u.checkedAt).toLocaleString(lang(), { dateStyle:'medium', timeStyle:'short' }) : tr('Ещё не проверялось'));
    $('auApply').hidden = !found();
    // written in Russian when it changes: the page translates it and draws the icon
    const act = u.state === 'available' ? '⬇ Скачать и перезапустить' : '🔄 Обновить и перезапустить';
    if($('auApply').dataset.act !== act){ $('auApply').dataset.act = act; $('auApply').textContent = act; }
    for(const r of document.querySelectorAll('input[name=auChannel]')) r.checked = r.value === u.channel;
    $('auAuto').checked = !!u.auto;
    const back = u.rollback?.ver ? String(u.rollback.ver) : '';
    $('auRoll').hidden = !back;
    if(back){
      let waiting = false; try{ waiting = localStorage.getItem(WAIT) === back; }catch{}
      raw($('auRollTxt'), fmt(waiting ? 'Ждём новую стабильную версию. Откатиться на {v} можно в любой момент.' : 'Сейчас стоит {cur}, а последняя стабильная — {v}. Можно откатиться сейчас (сначала сохранится копия настроек) или дождаться новой стабильной.', { v:back, cur:info.current }));
      raw($('auRollNow'), fmt('Откатиться на {v}', { v:back }));
      $('auRollWait').hidden = waiting;
    }
  }
  function fillLog(){
    const list = $('auLog'); if(!list || !entries) return;
    const date = d => { const t = new Date(d); return d && !isNaN(t) ? t.toLocaleDateString(lang(), { dateStyle:'medium', timeZone:'UTC' }) : String(d || ''); };
    list.replaceChildren(...entries.filter(e => e?.ver).map(e => {
      const d = el('details'), sum = el('summary'), body = el('div', null, 'upnotes flat');
      d.open = e.ver === info?.current;
      sum.append(el('span', 'v' + e.ver));
      if(e.beta) sum.append(el('span', tr('бета'), 'k-tag k-warn'));
      if(e.ver === info?.current) sum.append(el('span', tr('установлена'), 'k-tag k-ok'));
      sum.append(el('span', date(e.date), 'upwhen'));
      entryBody(body, e, e.beta); d.append(sum, body); return d;
    }));
  }
  // Escape closes an open «?» first (kit.js), then the window
  addEventListener('keydown', e => { if(e.key === 'Escape' && view === 'settings' && !$('tipPop')){ e.stopPropagation(); $('auClose').click(); } }, true);

  // the windows' stylesheet: a file, the app's policy refuses styles made by a script
  function styles(){
    if($('auCss')) return;
    const css = document.createElement('link'); css.id = 'auCss'; css.rel = 'stylesheet'; css.href = new URL('updates.css?v=2', SRC).href; document.head.append(css);
  }
  addEventListener('hudini:tourend', () => { if(program && popups && info) popup(); });
  tauri?.event?.listen('hudini-confirm', e => onConfirm(e.payload));

  window.HudiniUpdates = {
    // the program is running: start asking it. popups: show «what is new» and a downloaded update by itself ('news': only the first)
    start(opts = {}){
      if(!tauri && !opts.program) return;
      popups = opts.popups || false; program = opts.program || null;
      if(on) return;
      on = true;
      styles();
      if(!listening && tauri?.event){ listening = true; tauri.event.listen('hudini-info', e => got(e.payload)); tauri.event.listen('hudini-update', () => ask()); }
      ask();
    },
    stop(){ on = false; info = null; entries = null; pending = waiting = program = null; clearTimeout(poll); clearTimeout(retry); close(); closeConfirm(); },
    active:() => on,
    open:() => { if(on) settings(); },
    offer:() => { if(on) offer(); },
    // a one-click update button: the moderator role asks first, the streamer's program asks back while the stream is live
    install(ui){
      if(!tauri && !on) return;
      if(on) restart('apply', found(), info?.upd?.state === 'available', ui); else run('apply', false, ui);
    },
  };
  const SRC = document.currentScript.src;
  if(tauri) styles();
})();
