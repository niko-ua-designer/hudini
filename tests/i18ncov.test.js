// Every Russian phrase written in the HTML of the app windows must have an en, uk and de translation in web/shared/i18n.js (static check).
// A phrase that is only built in JavaScript is not seen here: add its translation by hand and keep the key identical to the shown text.
'use strict';
const fs = require('fs'), path = require('path');
const { check, eq, step, finish, ROOT } = require('./lib.js');
const CYR = /[А-Яа-яЁёІіЇїЄєҐґ]/;
// not translated on purpose: chat commands, language names, user-content examples inside data-i18n-skip areas
const ALLOW = new Set(['!опрос', '!опрос 60', '!опрос стоп', '!таймер 5м', '!таймер стоп', '!участвую', '!крутить', 'Русский', 'Українська', 'старт', 'сброс', 'Вид',
  // stream texts keyed by language in moderator.js (sT table), units and chat command words
  'Вариант', 'Заказ песни', 'Ещё одна попытка', 'ЧАС!', 'Глядач', 'До Нового року', 'Ще одна спроба', 'З НОВИМ РОКОМ!', 'КБ', 'ГБ', 'голосование', 'опрос', 'розыгрыш', 'не картинка',
  'начать ·', 'закрыть через 60 с ·', 'запустить на 5 минут ·', 'копировать и вставить (и в другую комнату) ·', 'вырезать ·']);
const src = fs.readFileSync(path.join(ROOT, 'web/shared/i18n.js'), 'utf8');
const dicts = new Function(src.slice(src.indexOf('const HUDINI_DICT'), src.indexOf('// ---------- runtime')) + ';return HUDINI_DICT')();
const strip = s => s.replace(/^[^\p{L}\p{N}«"(]+/u, '');
const pages = ['server/ui.html', 'server/dock.html', 'web/panel/moderator.html', 'web/app/index.html', 'web/app/start.html'];

(async () => {
  for(const f of pages) await step(f + ': every Russian phrase is translated into en, uk and de', async () => {
    const h = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
    const phrases = new Set();
    for(const m of h.matchAll(/>([^<>]+)</g)){ const t = m[1].replace(/\s+/g, ' ').trim(); if(CYR.test(t)) phrases.add(t); }
    for(const m of h.matchAll(/\b(?:title|placeholder|aria-label|alt)="([^"]+)"/g)){ const t = m[1].trim(); if(CYR.test(t)) phrases.add(t); }
    for(const t of phrases){
      if(ALLOW.has(t)) continue;
      for(const lang of ['en', 'uk', 'de']){ const d = dicts[lang]; check(!!(d[t] || d[strip(t)]), `${lang}: "${t.slice(0, 70)}"`); }
    }
  });
  // Russian string literals inside the scripts of the Host window and the dock (text built in JavaScript): the whole text, or a known fragment of it, must have a key.
  const SCRIPTS = ['server/ui.html', 'server/dock.html', 'web/panel/dom.js', 'web/panel/people.js', 'web/panel/host/api.js', 'web/panel/host/live.js', 'web/panel/host/notices.js', 'web/panel/host/room.js', 'web/panel/host/settings.js', 'web/panel/host/emotes.js', 'web/panel/host/program.js', 'web/panel/moderator.js', 'web/panel/raffle.js', 'web/panel/raffle-stages.js', 'web/panel/pcm-worklet.js', 'web/panel/appsound-dialog.js', 'web/panel/appsound.js', 'web/panel/raffle-tab.js', 'web/panel/raffle-run.js', 'web/panel/raffle-people.js', 'web/panel/raffle-prizes.js', 'web/panel/streamer.js', 'web/panel/broadcast.js', 'web/panel/cursors.js', 'web/panel/draw.js', 'web/panel/ui.js', 'web/shared/kit.js', 'web/shared/media.js', 'web/shared/sounds.js', 'web/app/updates.js'];
  for(const f of SCRIPTS) await step(f + ': Russian strings built in JavaScript are translated', async () => {
    const raw = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const js = f.endsWith('.html') ? [...raw.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n') : raw;
    const keys = Object.keys(dicts.en).filter(k => k.length > 2);
    for(const m of js.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*?)\1/g)){
      const t = m[2].replace(/\\n/g, ' ').replace(/\\'/g, "'").trim();
      if(!CYR.test(t) || t.length < 2 || ALLOW.has(t) || /[іїєґІЇЄҐ]/.test(t) || /[A-Za-z]{3}.*[А-Яа-я]{3}.*\$\{/.test(t) && false) continue;   // Ukrainian text is the preset content of the Ukrainian scenarios
      for(const lang of ['en', 'uk', 'de']){ const d = dicts[lang]; check(!!(d[t] || d[strip(t)] || Object.keys(d).some(k => k.length > 2 && CYR.test(k) && t.includes(k))), `${lang}: "${t.slice(0, 70)}"`); }
    }
  });
  // User-facing error strings of the Host server (JSON errors, HttpErr, update/CS2 failures shown in the Host window and the panel): each Russian fragment needs en, uk and de.
  await step('server/server.js: error messages shown to the user are translated', async () => {
    const s = fs.readFileSync(path.join(ROOT, 'server/server.js'), 'utf8');
    const lit = '(["\'`])((?:\\\\.|(?!\\1)[^\\\\\\n])*)\\1';
    const pats = ['error\\s*:\\s*' + lit, 'HttpErr\\(\\s*\\d+\\s*,\\s*' + lit, 'throw new Error\\(\\s*' + lit, '\\bupd\\.err\\s*=\\s*' + lit].map(p => new RegExp(p, 'g'));
    const found = new Set();
    for(const re of pats) for(const m of s.matchAll(re)) if(CYR.test(m[2])) for(const frag of m[2].split(/\$\{[^}]*\}/)) if(frag.replace(/[^А-Яа-яЁё]/g, '').length > 3) found.add(frag.replace(/\\'/g, "'").trim());
    check(found.size > 20, 'the scan found the server messages (' + found.size + ')');
    for(const t of found) for(const lang of ['en', 'uk', 'de']){ const d = dicts[lang]; check(!!(d[t] || d[strip(t)] || Object.keys(d).some(k => k.length > 2 && CYR.test(k) && t.includes(k) && t.replace(k, '').replace(/[^А-Яа-яЁё]/g, '').length < 3)), `${lang}: "${t.slice(0, 80)}"`); }
  });
  await step('the connection guides and the help name the session button as it is written on screen', async () => {
    const read = f => { const window = {}; new Function('window', fs.readFileSync(path.join(ROOT, 'web/shared', f), 'utf8'))(window); return window; };
    const guides = read('connect-guides.js').HUDINI_CONNECT, help = JSON.stringify(read('help-content.js').HUDINI_HELP.en);
    for(const lang of ['en', 'uk', 'de']){
      const steps = Object.values(guides[lang].methods).map(m => m.m.at(-1));
      check(steps.length > 3 && steps.every(s => s.includes(dicts[lang]['Войти'])), `${lang}: “${dicts[lang]['Войти']}” in every way to connect`, steps);
    }
    check(!/<b>Enter<\/b> button/.test(help), 'en: no “Enter” button in the help');
  });
  await step('runtime: a key with line breaks, and the connection hint, are translated whole', async () => {
    const code = fs.readFileSync(path.join(ROOT, 'web/shared/i18n.js'), 'utf8');
    for(const lang of ['en', 'uk', 'de']){
      const win = { alert(){}, confirm(){}, prompt(){} };
      const doc = { documentElement:{ hasAttribute:() => false }, addEventListener(){} };
      new Function('window', 'document', 'localStorage', 'location', 'MutationObserver', code)(win, doc,
        { getItem:k => k === 'hudini.lang' ? lang : null, setItem(){} }, { search:'' }, class { observe(){} });
      const multi = Object.keys(dicts[lang]).filter(k => k.includes('\n'));
      check(multi.length > 0 && multi.every(k => win.HudiniI18n.t(k) === dicts[lang][k]), `${lang}: every key with line breaks (${multi.length})`);
      const hint = 'Экран стримера меняется только через программу Hudini Host.';
      check(!!dicts[lang][hint] && win.HudiniI18n.t(hint) === dicts[lang][hint], `${lang}: the connection hint`);
    }
  });
  await step('runtime: translation loads on WebKit before 16.4, which has no regex lookbehind', async () => {
    const code = fs.readFileSync(path.join(ROOT, 'web/shared/i18n.js'), 'utf8');
    const Old = function(src, flags){ if(/\(\?<[=!]/.test(src)) throw new SyntaxError('Invalid regular expression: invalid group specifier name'); return new RegExp(src, flags); };
    for(const lang of ['en', 'uk', 'de']){
      const win = { alert(){}, confirm(){}, prompt(){} };
      const doc = { documentElement:{ hasAttribute:() => false }, addEventListener(){} };
      let t = null;
      try{
        new Function('window', 'document', 'localStorage', 'location', 'MutationObserver', 'RegExp', code)(win, doc,
          { getItem:k => k === 'hudini.lang' ? lang : null, setItem(){} }, { search:'' }, class { observe(){} }, Old);
        t = win.HudiniI18n.t;
      }catch(e){ check(false, `${lang}: ${e.message}`); continue; }
      const key = 'Нечего отменять', d = dicts[lang][key];
      eq([t(`1) ${key}.`), t(`ы${key}`), t(`${key} ${key}`)], [`1) ${d}.`, `ы${key}`, `${d} ${d}`], `${lang}: phrases are replaced inside a text, only as whole words`);
    }
  });
  process.exit(finish());
})().catch(e => { console.error(e); process.exit(1); });
