// The dialog «Sound with the screen»: whose sound goes with the shared screen. The last choice is preselected.
//   HudiniSoundDialog(listApps, onChoose) -> Promise
// listApps() -> Promise<[{ id, name }]> are the programs with sound now. onChoose({ mode, ids }) is called inside the click
// on «Выбрать экран» (the engine wants a live gesture there) and its result is the answer. Cancelled: null.
(function(){
  'use strict';
  const tr = s => window.HudiniI18n ? window.HudiniI18n.t(s) : s;
  const MODES = [['all', 'Весь'], ['only', 'Только эти'], ['except', 'Все, кроме этих'], ['off', 'Без звука']];
  const KEY = 'overlay.shareSound', MAX_APPS = 64, LIST_MS = 2000;
  let open = false;

  const el = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text) n.textContent = text; return n; };
  const isApp = a => !!a && typeof a.id === 'string' && typeof a.name === 'string' && a.id.length > 0 && a.id.length <= 200;

  function saved(){
    const v = lsGet(KEY, null);
    return { mode:MODES.some(m => m[0] === v?.mode) ? v.mode : 'all', apps:Array.isArray(v?.apps) ? v.apps.filter(isApp).slice(0, MAX_APPS) : [] };
  }

  function modeSwitch(mode, onChange){
    const seg = el('div', 'k-seg'); seg.setAttribute('role', 'radiogroup');
    for(const [value, text] of MODES){
      const label = el('label'), input = el('input'); input.type = 'radio'; input.name = 'appsnd'; input.value = value; input.checked = value === mode;
      input.onchange = () => onChange(value);
      label.append(input, el('span', '', tr(text))); seg.append(label);
    }
    return seg;
  }

  // One switch per program: the running ones and the ticked ones. `ticked` (id -> name) is changed in place.
  // Rows are only added and updated, so the focus and the scroll position stay.
  function appList(ticked, onTick){
    const list = el('div', 'k-togs appsnd-list'), notes = new Map();
    function addRow(id, name){
      const label = el('label', 'k-tg'), box = el('input', 'k-sw'), note = el('span', 'k-hint');
      box.type = 'checkbox'; box.checked = ticked.has(id);
      box.onchange = () => { if(box.checked) ticked.set(id, name); else ticked.delete(id); onTick(); };
      label.dataset.app = id; label.append(box, el('span', 'k-tl', name), note);
      list.insertBefore(label, [...list.children].find(x => x.dataset.app.localeCompare(id) > 0) || null);
      notes.set(id, note);
    }
    // running: the programs with sound now, null while unknown
    function show(running){
      const apps = new Map([...ticked, ...(running || []).map(a => [a.id, a.name])]);
      for(const [id, name] of apps){
        if(!notes.has(id)) addRow(id, name);
        notes.get(id).textContent = running && !running.some(a => a.id === id) ? tr('не запущено') : '';
      }
    }
    return { node:list, show };
  }

  window.HudiniSoundDialog = function(listApps, onChoose){
    if(open) return Promise.resolve(null);
    open = true;
    return new Promise(done => {
      const was = saved(), ticked = new Map(was.apps.map(a => [a.id, a.name]));
      let mode = was.mode, running = null, failed = false, chosen = false;

      const d = el('dialog', 'k-dialog appsnd'); d.setAttribute('data-i18n-skip', '');
      const list = appList(ticked, () => paint());
      const hint = el('p', 'k-hint'), own = el('p', 'k-hint', tr('Звук Hudini не передаётся.'));
      const row = el('div', 'k-row k-end'), no = el('button', 'k-btn', tr('Отмена')), go = el('button', 'k-btn k-primary', tr('Выбрать экран'));
      no.type = go.type = 'button';
      row.append(no, go);
      d.append(el('h2', 'k-title', tr('Звук вместе с экраном')), modeSwitch(mode, value => { mode = value; paint(); }), list.node, hint, own, row);

      function paint(){
        const picking = mode === 'only' || mode === 'except';
        list.show(running);
        list.node.hidden = !picking || !list.node.children.length;
        hint.hidden = !picking;
        hint.textContent = tr(failed ? 'Не удалось получить список программ' : 'Нет нужной программы? Включи в ней звук.');
        own.hidden = mode === 'off';
        go.disabled = mode === 'only' && !ticked.size;
      }
      // the next question only after the answer: a slow system does not collect them
      let timer = 0;
      const load = () => listApps().then(
        a => { running = Array.isArray(a) ? a.filter(isApp) : []; failed = false; },
        () => { running = null; failed = true; }).then(() => { if(d.open){ paint(); timer = setTimeout(load, LIST_MS); } });

      go.onclick = () => {
        chosen = true;
        const apps = [...ticked].slice(0, MAX_APPS).map(([id, name]) => ({ id, name }));
        lsSet(KEY, { mode, apps });
        const answer = onChoose({ mode, ids:mode === 'all' ? [] : apps.map(a => a.id) });
        d.close();
        done(answer);
      };
      no.onclick = () => d.close();
      d.addEventListener('close', () => { clearTimeout(timer); d.remove(); open = false; if(!chosen) done(null); });

      paint();
      HudiniKit.dialog(d);
      load();
    });
  };
})();
