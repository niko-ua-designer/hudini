// Finds text left in Russian and text that does not fit, in an open page. No picture recognition: the page itself knows both.
'use strict';

// Runs inside the page → [{ kind: 'russian' | 'clipped', text, where }]
function scan(lang){
  const NOT_TRANSLATED = new Set(['Русский', 'Українська']);
  const words = typeof HUDINI_DICT === 'undefined' ? {} : HUDINI_DICT[lang] || {};
  const found = [];
  const where = el => el.closest('[id]')?.id ? '#' + el.closest('[id]').id : el.tagName.toLowerCase();
  const add = (kind, el, text) => found.push({ kind, text: text.slice(0, 80), where: where(el) });
  const visible = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });

  function isRussian(raw){
    const text = raw.replace(/![\p{L}]+/gu, '');   // chat commands keep their language
    if(lang === 'ru' || NOT_TRANSLATED.has(text)) return false;
    if(lang !== 'uk') return /[А-Яа-яЁёІіЇїЄєҐґ]/.test(text);
    return /[ыэъё]/i.test(text) || Object.hasOwn(words, text) && words[text] !== text;   // Ukrainian shares the alphabet: letters it lacks, or a known untranslated phrase
  }
  // The nearest box that cuts its content; null when the text can be scrolled to
  function cutter(el, axis){
    for(let e = el; e && e !== document.body; e = e.parentElement){
      const o = getComputedStyle(e)['overflow' + axis];
      if(o === 'auto' || o === 'scroll') return null;
      if(o !== 'visible') return e;
    }
    return null;
  }
  function isClipped(node){
    if(node.parentElement.closest('.fc')) return false;   // a flip clock draws each digit as two halves
    const el = node.parentElement, range = document.createRange(); range.selectNodeContents(node);
    const text = range.getBoundingClientRect(), slack = 2;
    if(!text.width) return false;
    const sides = cutter(el, 'X')?.getBoundingClientRect(), lines = cutter(el, 'Y')?.getBoundingClientRect();
    if(sides && sides.width > 1 && (text.right > sides.right + slack || text.left < sides.left - slack)) return true;
    if(lines && lines.height > 1 && (text.bottom > lines.bottom + text.height * 0.3 || text.top < lines.top - text.height * 0.3)) return true;
    const button = el.closest('button, .k-btn, .k-tag')?.getBoundingClientRect();   // a label that runs out of its own button
    return !!button && (text.right > button.right + slack || text.left < button.left - slack);
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node = walker.currentNode, el = node.parentElement, text = node.data.replace(/\s+/g, ' ').trim();
    if(!text || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(el.tagName) || !visible(el)) continue;
    if(isRussian(text)) add('russian', el, text);
    if(el.tagName !== 'OPTION' && isClipped(node)) add('clipped', el, text);
  }
  for(const el of document.querySelectorAll('[title], [placeholder], [aria-label]')) if(visible(el))
    for(const name of ['title', 'placeholder', 'aria-label']){ const text = el.getAttribute(name)?.trim(); if(text && isRussian(text)) add('russian', el, text); }
  return found;
}

const findFlags = (page, lang) => page.evaluate(scan, lang);
// What makes two flags the same between runs
const flagKey = f => [f.kind, f.window, f.lang, f.text].join('|');

module.exports = { findFlags, flagKey };
