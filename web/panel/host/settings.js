// The streamer's part of «Настройки», «CS2» and «Чат»: what was in the window of Hudini Host. Rare cards start folded.
window.HudiniSettings = (() => {
  'use strict';
  const { el, raw, btn, toggle, fold, same, copy } = window.HudiniDom;
  const TAURI = window.__TAURI__?.core;
  const NOTIFY = [
    ['moderators', 'Модераторы', [['join', 'Модератор подключился'], ['leave', 'Модератор отключился']]],
    ['obs', 'OBS', [['widgetUp', 'Виджет подключился'], ['widgetDown', 'Виджет отключился'], ['dock', 'Док подключился']]],
    ['cs2', 'CS2', [['appeared', 'Игра появилась']]],
    ['system', 'Обновления и ошибки', [['updateReady', 'Обновление готово'], ['updateError', 'Ошибка обновления'], ['modPort', 'Порт модераторов не открылся'], ['roomNew', 'Комната пересоздана']]],
  ];
  const hint = text => el('p', 'k-hint', text), notify = el('div', 'k-togs'), log = raw('pre', 'k-codebox loglines', ''), gsi = raw('p', 'k-hint', '');
  const failed = e => toast('⚠ ' + (e?.message || e), 6000);
  let onlyJoins = false;

  // the switch is the system's own: the tray has the same one, so it is read again when the window comes back
  function autostart(){
    const box = el('div'), ask = cmd => TAURI.invoke('plugin:autostart|' + cmd);
    const read = async () => { const on = await ask('is_enabled').catch(() => null); if(on !== null && !same(box, on)) box.replaceChildren(toggle('Запускать вместе с системой', on, async v => { await ask(v ? 'enable' : 'disable').catch(failed); box._sig = ''; read(); })); };
    read(); addEventListener('focus', read);
    return fold('room.start', 'Автозапуск', false, [box, hint('Программа запустится свёрнутой в трей, когда ты включишь компьютер.')]);
  }
  function journal(){
    log.tabIndex = 0;
    return fold('room.log', 'Журнал', false, [toggle('Только подключения', false, on => { onlyJoins = on; render(); }), log,
      el('div', 'pair', btn('📋 Скопировать', 'k-multi', () => copy(log.textContent, 'Журнал скопирован')), TAURI ? btn('📁 Открыть папку', 'k-multi', () => TAURI.invoke('open_logs').catch(failed)) : null)]);
  }
  function game(){
    const install = async () => { const r = await HostApi.send('/api/gsi/install', {}, 'Готово: перезапусти CS2'); if(r) gsi.textContent = r.file; };
    return fold('cs2.link', 'Связь с игрой', false, [btn('🎯 Подключить CS2', 'k-primary k-multi', install), btn('⬇ Скачать файл вручную', 'k-multi', download), gsi],
      'Чтобы на оверлее были твои K/D/A, HP, деньги, счёт и т.д. Нажми кнопку и перезапусти CS2.');
  }
  async function download(){
    const r = await HostApi.call('/api/gsi/cfg').catch(failed); if(!r) return;
    const a = el('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'gamestate_integration_streamoverlay.cfg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function build(){
    $('dataDir').closest('details').before(...[TAURI && autostart(), fold('room.notify', 'Уведомления', false, [notify, hint('Запросы камеры, экрана и микрофона приходят всегда. Остальные — когда окно свёрнуто или спрятано в трей.')])].filter(Boolean));
    document.querySelector('[data-pane="room"]').append(journal());
    document.querySelector('[data-pane="cs2"] .phead').after(game());
    document.querySelector('[data-fold="chat.emotes"] .k-cb').append(HudiniEmotes.button());
  }

  // one row for a group, its kinds appear under it while it is on
  function group([id, name, kinds], state){
    const set = (on, kind) => HostApi.send('/api/notify', { group:id, kind, on });
    const row = toggle(name, state.on, on => set(on)); row.dataset.group = id;
    if(!state.on || kinds.length < 2) return [row];
    return [row, el('div', 'k-togs kinds', ...kinds.map(([kind, label]) => toggle(label, state.kinds[kind], on => set(on, kind))))];
  }
  function render(){
    const s = HostApi.get(); if(!s) return;
    if(!same(notify, s.notify)) notify.replaceChildren(...NOTIFY.filter(([id]) => s.notify.groups[id]).flatMap(g => group(g, s.notify.groups[g[0]])));
    const text = (onlyJoins ? s.connLogs : s.logs).join('\n');
    if(log.textContent !== text){ const end = log.scrollTop + log.clientHeight >= log.scrollHeight - 8; log.textContent = text; if(end) log.scrollTop = log.scrollHeight; }
    if(!gsi.textContent && s.gsiPath) gsi.textContent = s.gsiPath;
  }
  return { build, render };
})();
