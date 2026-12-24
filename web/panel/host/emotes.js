// «Эмоуты вручную»: the streamer uploads pictures when 7TV, BTTV or FFZ do not open. They are kept by the program and reach every panel.
window.HudiniEmotes = (() => {
  'use strict';
  const { el, raw, tr, say, btn } = window.HudiniDom;
  const WHY = { type:'не PNG, GIF и не WebP', size:'больше 1 МБ', dims:'картинка больше 1024×1024', name:'в названии не должно быть пробелов', count:'уже 500 эмоутов', path:'странный путь внутри архива', zip:'архив повреждён или слишком большой', write:'не записалось на диск' };
  const MB = 1048576;
  let list = [], box, status, skippedBox, removeAll;

  function picture(e){
    const from = ThirdEmotes.host?.(), img = el('img'), title = say('Удалить {n}', { n:e.code });
    img.alt = ''; img.loading = 'lazy'; if(from) img.src = `${from.base}/emotes/img/my/${encodeURIComponent(e.id)}?s=${e.size}&t=${encodeURIComponent(from.token)}`;
    const x = el('button', 'k-x k-del', '✕'); x.type = 'button'; x.title = title; x.setAttribute('aria-label', title); x.setAttribute('data-i18n-skip', ''); x.onclick = () => remove({ id:e.id });
    return el('div', 'emy', img, raw('span', '', e.code), x);
  }
  function show(next){
    list = next || list; removeAll.hidden = !list.length;
    box.replaceChildren(...(list.length ? [...list].sort((a, b) => a.code.localeCompare(b.code)).map(picture) : [el('p', 'k-hint', 'Пока ничего не загружено.')]));
  }
  async function remove(what){ const r = await HostApi.send('/api/emotes/delete', what); if(r) show(r.list); }
  async function upload(files){
    let added = 0, replaced = 0; const skipped = [];
    for(const [i, f] of files.entries()){
      status.textContent = say('Загружаю {n} из {m}…', { n:i + 1, m:files.length });
      const zip = /\.zip$/i.test(f.name);
      if(f.size > (zip ? 64 : 1) * MB){ skipped.push({ name:f.name, why:zip ? 'zip' : 'size' }); continue; }
      const r = await HostApi.send('/api/emotes/upload?name=' + encodeURIComponent(f.name), f); if(!r) break;
      added += r.added; replaced += r.replaced; skipped.push(...r.skipped || []); show(r.list);
    }
    status.textContent = say('Добавлено: {n}, заменено: {m}', { n:added, m:replaced });
    skippedBox.hidden = !skipped.length;
    skippedBox.replaceChildren(el('b', '', say('Не взяты: {n}', { n:skipped.length })), ...skipped.slice(0, 50).map(x => el('div', '', x.name + ': ' + tr(WHY[x.why] || x.why))));
  }
  async function open(){
    const d = el('dialog', 'k-dialog emybox'), files = el('input');
    Object.assign(files, { type:'file', accept:'.png,.gif,.webp,.zip', multiple:true, hidden:true });
    const pick = btn('📤 Выбрать файлы', 'k-primary', () => files.click());
    files.onchange = async () => { const chosen = [...files.files]; files.value = ''; pick.disabled = true; await upload(chosen); pick.disabled = false; };
    status = raw('span', 'k-hint', ''); skippedBox = raw('div', 'k-banner k-warn skipped', ''); skippedBox.hidden = true; box = el('div', 'emylist');
    removeAll = btn('Удалить все', 'k-danger', async () => { if(await kitConfirm('', { title:'Удалить все загруженные эмоуты?', ok:'Удалить все', danger:true })) remove({ all:true }); });
    d.append(el('h2', 'k-title', 'Эмоуты вручную'), el('p', '', 'Если 7TV, BTTV или FFZ не открываются, скачай эмоуты сам и загрузи сюда. Загруженные важнее скачанных с тем же названием.'),
      el('p', 'k-hint', 'Назови каждый файл точно как эмоут. Большие и маленькие буквы различаются.'), el('p', 'k-hint', 'PNG, GIF или WebP до 1 МБ и 1024×1024, всего до 500. Можно сразу много файлов или один ZIP-архив.'),
      el('div', 'k-row k-wrap', files, pick, status), skippedBox, box, el('div', 'k-row k-wrap k-end', removeAll, btn('Готово', 'k-primary', () => d.close())));
    d.onclose = () => d.remove();
    show([]); HudiniKit.dialog(d);
    const r = await HostApi.call('/api/emotes').catch(e => { toast('⚠ ' + tr(e.message), 6000); }); if(r) show(r.list);
  }
  return { button:() => btn('📥 Загрузить эмоуты вручную', 'k-multi', open) };
})();
