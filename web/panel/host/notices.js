// What needs the streamer now. One strip above the middle of the panel, the same in «Эфир» and on the canvas: requests of the
// moderators first, then what is broken, what is switched off and advice. At most two at once, the others are under «ещё N».
window.HudiniNotices = (() => {
  'use strict';
  const { el, raw, say, btn, same, copy } = window.HudiniDom;
  const MAX = 2, ASK = { cam:['📷', 'хочет показать камеру'], screen:['🖥', 'хочет показать экран'], mic:['🎙', 'хочет включить микрофон'] };
  let all = false, crash = null;
  const control = (...a) => () => HostApi.control(...a);

  function goRoom(card){
    showTab('host'); HudiniUI.openPage(true);
    const c = document.querySelector(`[data-fold="${card}"]`); c.open = true; c.scrollIntoView({ block:'start' });
  }
  const requests = s => s.media.pending.map(q => ({ cls:'info', icon:ASK[q.kind][0], name:q.name, text:ASK[q.kind][1],
    acts:[['Разрешить', control('mediaallow', { key:q.key }), true], ['Отклонить', control('mediadeny', { key:q.key })]] }));
  const problems = s => [
    s.modErr && { cls:'bad', icon:'⚠', text:'Порт модераторов не открылся: они не смогут подключиться.', acts:[] },
    s.roomNotice && { cls:'warn', icon:'🔑', text:'Комната обновлена: старая не пускала модераторов. Вставь в OBS новую ссылку и отправь модераторам новый код.', acts:[
      ['📋 Ссылка для OBS', () => copy(HostApi.get().obsLink, 'Скопировано: вставь в OBS')], ['📋 Код для модератора', () => copy(HostApi.get().code, 'Код скопирован ✓')], ['Готово', () => HostApi.send('/api/notice', { id:'room' }), true]] },
    s.cfNotice && !s.roomNotice && { cls:'warn', icon:'🔑', text:'Модераторы подключаются напрямую. Скопируй новый код и отправь его модератору: старые ссылки перестали работать.', acts:[
      ['📋 Код для модератора', () => copy(HostApi.get().code, 'Код скопирован ✓')], ['Готово', () => HostApi.send('/api/notice', { id:'cf' }), true]] },
    s.room && !s.obsOnline && { cls:'warn', icon:'📺', text:'OBS не видит оверлей.', acts:[['📋 Ссылка для OBS', () => copy(HostApi.get().obsLink, 'Скопировано: вставь в OBS'), true]] },
  ];
  // in «Эфир» the button of the switch is right below, so there the notice has none of its own
  const switched = (s, live) => [
    s.ctl.hidden && { cls:'warn', icon:'🙈', text:'Оверлей спрятан: зрители его не видят.', acts:[['👁 Вернуть оверлей', control('show'), true]] },
    s.ctl.paused && { cls:'warn', icon:'⏸', text:'Модераторы на паузе: никто не может войти.', acts:[['▶ Снять паузу модераторов', control('resume'), true]] },
    s.ctl.mediaOff && { cls:'warn', icon:'📡', text:'Трансляции модераторов выключены.', acts:[['Включить', control('mediaon'), true]] },
  ].map(n => n && live ? { ...n, acts:[] } : n);
  const advice = s => [
    !s.storage.limitsSet && { cls:'info', icon:'📁', text:'Сколько места дать файлам модераторов? Настрой один раз.', acts:[['Настроить', () => goRoom('host.files'), true]] },
    crash && { cls:'warn', icon:'⚠', text:'Прошлый запуск завершился ошибкой. Если это повторяется, скопируй отчёт и пришли разработчику.', acts:[
      ['📋 Скопировать отчёт', () => copy(crash.name + '\n\n' + crash.text)], ['Скрыть', hideCrash]] },
  ];
  function hideCrash(){ window.__TAURI__?.core.invoke('crash_dismiss', { name:crash.name }).catch(() => {}); crash = null; render(); }

  const silent = [{ cls:'bad', icon:'⚠', text:'Hudini Host на этом компьютере не отвечает.', acts:[] }];
  const list = (s, live) => !s ? silent : [...requests(s), ...problems(s), ...switched(s, live), ...advice(s)].filter(Boolean);

  function banner(n){
    const text = el('p', 'k-txt', n.name ? raw('b', '', n.name) : n.cls === 'info' && n.acts.length === 2 ? el('b', '', 'Модератор') : null, ' ', el('span', '', n.text));
    return el('div', 'k-banner k-' + n.cls, el('span', 'k-hic', n.icon), text, ...n.acts.map(([label, act, main]) => btn(label, main ? 'k-primary' : '', act)));
  }
  function render(){
    if(!HostApi.on()) return;
    const box = $('notices'), now = list(HostApi.get(), HudiniUI.isLive());
    if(now.length <= MAX) all = false;
    if(same(box, [now, all])) return;
    box.replaceChildren(...(all ? now : now.slice(0, MAX)).map(banner));
    if(now.length > MAX){ const more = btn(all ? 'Свернуть' : say('Ещё {n}', { n:now.length - MAX }), 'k-sm', () => { all = !all; render(); }); box.append(more); }
  }
  // «Всё готово к стриму»: nothing is broken and nothing is switched off
  const fine = s => !!s && list(s, true).every(n => n.cls === 'info');
  return { render, fine, crash:report => { crash = report; render(); } };
})();
