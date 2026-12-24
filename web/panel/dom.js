// Small helpers for building parts of the panel from JavaScript (people.js, host/*). Text goes in through textContent only:
// a moderator's name is never HTML. A Russian text put here is translated by the page (i18n.js), raw() and say() are not.
window.HudiniDom = (() => {
  'use strict';
  const el = (tag, cls = '', ...kids) => { const n = document.createElement(tag); if(cls) n.className = cls; n.append(...kids.filter(k => k != null)); return n; };
  // text that must stay as it is: names, addresses, numbers
  const raw = (tag, cls, text) => { const n = el(tag, cls, String(text)); n.setAttribute('data-i18n-skip', ''); return n; };
  const tr = text => window.HudiniI18n ? window.HudiniI18n.t(text) : text;
  // a phrase with values: the whole template is one translation key
  const say = (text, values = {}) => tr(text).replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);
  const btn = (text, cls, onclick, title) => { const b = el('button', 'k-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.onclick = onclick; if(title) b.title = title; return b; };
  // a «?» with a longer explanation
  const tip = (...lines) => window.helpTip(lines.map(l => el('span', '', l)), { kit:true });
  function toggle(label, on, onchange, help){
    const i = el('input', 'k-sw'); i.type = 'checkbox'; i.checked = on; i.setAttribute('aria-label', label); i.onchange = () => onchange(i.checked);
    const row = el('label', 'k-tg', el('span', 'k-tl', label), help ? tip(help) : null, i);
    if(help) row.htmlFor = i.id = 'tg' + Math.random().toString(36).slice(2);   // without «for» a press on the row would go to the «?»
    return row;
  }
  const head = (title, extra) => el('span', 'k-chw', el('h3', 'k-h', title), extra);
  const card = (title, ...body) => el('section', 'k-card', el('div', 'k-ch', head(title)), el('div', 'k-cb', ...body));
  // a folding card; the panel remembers it by its key (ui.js)
  function fold(key, title, open, body, help){
    const d = el('details', 'k-card', el('summary', 'k-ch', head(title, help && tip(help))), el('div', 'k-cb', ...body));
    d.dataset.fold = key; d.open = open; return d;
  }
  // true when the data is the same as last time: a block is rebuilt only when it changed, a button does not vanish under the pointer
  const same = (box, data) => { const s = JSON.stringify(data); if(box._sig === s) return true; box._sig = s; return false; };
  async function copy(text, done){
    try{ await navigator.clipboard.writeText(text); }
    catch{
      const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select();
      const ok = document.execCommand('copy'); t.remove();
      if(!ok) return toast('Не удалось скопировать');
    }
    toast(done || 'Скопировано ✓');
  }
  return { el, raw, tr, say, btn, tip, toggle, card, fold, same, copy };
})();
