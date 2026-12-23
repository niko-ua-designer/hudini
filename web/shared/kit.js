// Behaviour of the shared components (kit.css), for the panel, the Host window, the OBS dock and the app screens:
// the «?» hint, the filled part of a slider and the confirmation and question dialogs. Loading this file does nothing until one of them is on the page.
(function(){
  'use strict';
  const $ = id => document.getElementById(id);

  // ---------- «?»: long explanations on demand ----------
  // helpTip(text) is a round "?" button; the text shows while the pointer or the focus is on it, a click keeps it open.
  // In the page: <span data-tip>text</span> (several <span>s inside are paragraphs), replaced by helpTips(); it is translated like any other text.
  // The kit look: <span data-tip class="k-help">, or helpTip(text, { kit:true }). Without it the page styles .htip and #tipPop itself (panel/ui.css).
  let tipOn = null, tipPinned = false, tipT = null, bound = false;
  function helpTip(content, { kit = false } = {}){
    const wrap = document.createElement('span'); wrap.className = kit ? 'k-help' : 'htip';
    const q = document.createElement('button'); q.type = 'button'; q.className = kit ? 'k-q' : 'htip-q'; q.setAttribute('aria-label', 'Подсказка');
    q.title = '';   // keeps the browser tooltip of a parent (a folding heading) from covering the hint
    if(kit) q.textContent = '?';
    else q.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>';
    const text = document.createElement('span'); text.className = 'htip-text'; text.hidden = true;
    text.append(...(typeof content === 'string' ? [content] : content));
    wrap.append(q, text);
    q.addEventListener('pointerenter', e => { if(e.pointerType === 'mouse') showTip(q); });
    q.addEventListener('pointerleave', e => { if(e.pointerType === 'mouse') laterHide(); });
    q.addEventListener('focus', () => { if(q.matches(':focus-visible')) showTip(q); });
    q.addEventListener('blur', () => { if(tipOn === q) hideTip(); });
    // inside a heading, a label or a summary the click must not fold, tick or open anything
    q.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); if(tipOn === q && tipPinned) hideTip(); else { showTip(q); tipPinned = true; } });
    return wrap;
  }
  function showTip(q){
    clearTimeout(tipT); bind();
    if(tipOn === q) return;
    hideTip(); tipOn = q;
    const pop = document.createElement('div'); pop.id = 'tipPop'; pop.setAttribute('role', 'tooltip');
    if(q.classList.contains('k-q')) pop.className = 'k-pop';
    pop.setAttribute('data-i18n-skip', '');   // the copy is already translated
    pop.append(...[...q.nextElementSibling.childNodes].map(n => n.cloneNode(true)));
    pop.addEventListener('pointerenter', () => clearTimeout(tipT));
    pop.addEventListener('pointerleave', e => { if(e.pointerType === 'mouse') laterHide(); });
    // a modal <dialog> is above everything in the page: the hint of a button inside it has to be inside it too
    ((q.classList.contains('k-q') && q.closest('dialog[open]')) || document.body).appendChild(pop); q.setAttribute('aria-expanded', 'true'); q.setAttribute('aria-describedby', 'tipPop');
    const r = q.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    pop.style.top = Math.max(8, r.bottom + 6 + h > innerHeight - 8 ? r.top - h - 6 : r.bottom + 6) + 'px';
  }
  function hideTip(){
    clearTimeout(tipT);
    $('tipPop')?.remove(); tipOn?.setAttribute('aria-expanded', 'false'); tipOn?.removeAttribute('aria-describedby'); tipOn = null; tipPinned = false;
  }
  function laterHide(){ clearTimeout(tipT); if(!tipPinned) tipT = setTimeout(hideTip, 200); }
  // what closes an open hint; added once, when the first page asks for hints
  function bind(){
    if(bound) return;
    bound = true;
    addEventListener('pointerdown', e => { if(tipOn && !tipOn.contains(e.target) && !$('tipPop')?.contains(e.target)) hideTip(); }, true);
    // Escape closes the hint only: with preventDefault a <dialog> around a kit hint stays open
    addEventListener('keydown', e => { if(e.key === 'Escape' && tipOn){ e.stopPropagation(); if(tipOn.classList.contains('k-q')) e.preventDefault(); hideTip(); } }, true);
    addEventListener('scroll', e => { if(tipOn && e.target !== $('tipPop')) hideTip(); }, true);
    addEventListener('resize', hideTip);
  }
  function helpTips(root = document){
    for(const n of root.querySelectorAll('[data-tip]')) n.replaceWith(helpTip([...n.childNodes], { kit:n.classList.contains('k-help') }));
    bind();
  }

  // ---------- slider: the part left of the thumb is filled ----------
  // It follows the user by itself; after setting a value from code call HudiniKit.fill(input or any parent).
  function fillOne(r){
    const min = +r.min || 0, max = r.max === '' ? 100 : +r.max;
    r.style.setProperty('--k-fill', (max > min ? (r.value - min) / (max - min) * 100 : 0) + '%');
  }
  function fill(root = document){
    if(root.matches?.('.k-rng')) fillOne(root);
    else root.querySelectorAll('.k-rng').forEach(fillOne);
  }
  addEventListener('input', e => { if(e.target.classList?.contains('k-rng')) fillOne(e.target); }, true);

  // ---------- confirmation dialog instead of window.confirm, alert and prompt ----------
  // WebKit before 15.4 (macOS 10.15 without a newer Safari) has no <dialog>: the same box over a dimmed layer, with the
  // close() and returnValue the code around it counts on
  function openOld(d){
    const back = document.createElement('div'); back.className = 'k-overlay k-oldback';
    back.addEventListener('pointerdown', e => { if(e.target === back){ e.preventDefault(); d.close(); } });
    d.returnValue = ''; d.tabIndex = -1; d.setAttribute('open', '');
    d.close = value => { if(value !== undefined) d.returnValue = value; back.remove(); d.dispatchEvent(new Event('close')); };
    d.addEventListener('keydown', e => { if(e.key === 'Escape'){ e.preventDefault(); d.close(); } });
    back.append(d); document.body.append(back);
  }
  // kitDialog(dialog): puts a <dialog class="k-dialog"> on the page and opens it. Escape and a press outside the box close it
  // without a returnValue; page shortcuts do not act under it. The caller removes it on 'close'.
  function kitDialog(d){
    d.addEventListener('pointerdown', e => { const b = d.getBoundingClientRect(); if(e.target === d && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) d.close(); });
    d.addEventListener('keydown', e => e.stopPropagation());
    document.body.append(d);
    if(d.showModal) d.showModal(); else openOld(d);
  }
  // kitConfirm(text, { title, ok, cancel, danger }) -> Promise<boolean>. Escape and a press outside the box answer "no".
  // cancel:'' leaves one button (a message). input:{ value, maxLength } adds a field: the answer is its text, or false.
  // The strings are translated here, so pass the Russian keys; for text built from parts translate it first and pass raw:true.
  function kitConfirm(text, { title = '', ok = 'Да', cancel = 'Отмена', danger = false, raw = false, input = null } = {}){
    const tr = s => window.HudiniI18n ? window.HudiniI18n.t(s) : s;
    const el = (tag, cls, txt) => { const n = document.createElement(tag); if(cls) n.className = cls; if(txt) n.textContent = txt; return n; };
    return new Promise(done => {
      const d = el('dialog', 'k-dialog'), row = el('div', 'k-row k-end');
      d.setAttribute('data-i18n-skip', '');
      if(title) d.append(el('h2', 'k-title', raw ? title : tr(title)));
      if(text) d.append(el('p', '', raw ? text : tr(text)));
      let field = null;
      if(input){
        field = el('input', 'k-inp'); field.type = 'text'; field.value = input.value || ''; if(input.maxLength) field.maxLength = input.maxLength;
        field.setAttribute('aria-label', raw ? title || text : tr(title || text));
        d.append(field);
      }
      const no = el('button', 'k-btn', tr(cancel || '')), yes = el('button', 'k-btn ' + (danger ? 'k-danger k-solid' : 'k-primary'), tr(ok));
      no.type = yes.type = 'button'; no.autofocus = danger;
      no.onclick = () => d.close(); yes.onclick = () => d.close('yes');
      d.addEventListener('keydown', e => { if(field && e.target === field && e.key === 'Enter'){ e.preventDefault(); yes.click(); } });
      d.addEventListener('close', () => { const a = d.returnValue === 'yes'; d.remove(); done(a && field ? field.value : a); });
      if(cancel) row.append(no);
      row.append(yes); d.append(row); kitDialog(d);
      if(field){ field.focus(); field.select(); } else (danger && cancel ? no : yes).focus();
    });
  }
  // kitPrompt(question, value, { ok }) -> Promise<string | null>: one text field instead of window.prompt; null: cancelled
  async function kitPrompt(q, value = '', opts = {}){
    const a = await kitConfirm(q, { ok:'Сохранить', ...opts, input:{ value } });
    return a === false ? null : a;
  }

  window.helpTip = helpTip; window.helpTips = helpTips; window.kitConfirm = kitConfirm; window.kitPrompt = kitPrompt;
  window.HudiniKit = { helpTip, helpTips, hideTip, fill, confirm:kitConfirm, prompt:kitPrompt, dialog:kitDialog };
})();
