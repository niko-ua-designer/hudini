// «Эфир»: what the streamer needs during a stream, in the middle of the panel instead of the canvas.
window.HudiniLive = (() => {
  'use strict';
  const { el, raw, say, btn, toggle, card, same } = window.HudiniDom;
  const OFF = [['chat', 'Чат на стриме'], ['cs2', 'CS2-HUD'], ['sound', 'Звуки'], ['draw', 'Рисунки'], ['fx', 'Эффекты'], ['tab', 'Авто-таб CS2']];
  const SHOWS = { cam:['📷', 'Показывает камеру'], screen:['🖥', 'Показывает экран'], mic:['🎙', 'Говорит в микрофон'] };
  const control = (...a) => HostApi.control(...a);
  const status = el('div', 'live-status'), hide = btn('', 'k-multi', () => control(HostApi.get()?.ctl.hidden ? 'show' : 'hide')),
    stop = btn('⏹ Остановить звуки', 'k-multi', () => control('stopsounds', null, 'Звуки остановлены')), pause = btn('', 'k-multi', () => control(HostApi.get()?.ctl.paused ? 'resume' : 'pause'));
  hide.id = 'liveHide'; stop.id = 'liveStop'; pause.id = 'livePause';
  const onAir = el('div', 'live-rows'), allow = el('div'), quick = el('div', 'k-togs'), cs2 = el('div', 'cs2facts');
  const cs2Card = card('CS2', cs2), vol = el('input', 'k-rng'), volText = raw('em', 'k-val', '');

  function volume(){
    Object.assign(vol, { type:'range', min:0, max:100, step:1, id:'liveVol' }); vol.setAttribute('aria-label', 'Звук модераторов');
    vol.oninput = () => { volText.textContent = vol.value + '%'; };
    vol.onchange = () => { vol.dataset.v = ''; control('modvol', { value:+vol.value }); };
    return el('div', 'k-fld', el('div', 'k-fl', el('span', '', 'Звук модераторов')), el('div', 'k-fc', el('div', 'k-sl k-grow', vol, volText)));
  }
  function build(){
    $('viewSeg').before(status);   // the row above, where the canvas has its tools
    $('live').append(el('div', 'live-acts', hide, stop, pause), el('div', 'live-cards',
      el('section', 'k-card', el('div', 'k-ch', el('span', 'k-chw', el('h3', 'k-h', 'Камера, экран, микрофон'))), el('div', 'k-cb', allow, volume(), onAir)),
      card('Быстрые выключатели', quick), $('bcBack')));   // «Показать модераторам»: the streamer starts it before a stream
  }

  // a button that takes back what it did is highlighted
  function button(b, on, back, forward){ const text = on ? back : forward; if(b.dataset.text !== text){ b.dataset.text = text; b.textContent = text; } b.classList.toggle('k-primary', on); }
  function statusRow(s){
    const tag = (cls, node) => { const t = el('span', 'k-tag k-' + cls); t.append(node); return t; }, fine = HudiniNotices.fine(s);
    if(same(status, [s.room, s.obsOnline, s.modErr, s.mport, s.cs2Online, fine])) return;
    status.replaceChildren(el('h2', 'k-title', fine ? 'Всё готово к стриму' : 'Не всё готово'), el('div', 'lights',
      tag(s.room ? 'ok' : 'warn', 'Комната'), tag(s.obsOnline ? 'ok' : 'bad', raw('span', '', 'OBS')),
      tag(s.modErr ? 'bad' : 'ok', raw('span', '', say('Порт {n}', { n:s.mport }))), tag(s.cs2Online ? 'ok' : 'dot', raw('span', '', 'CS2'))));
  }
  const airRow = x => el('div', 'person', el('div', 'info', el('div', 'who', x.name ? raw('b', 'nm', x.name) : el('b', 'nm', 'Модератор')), el('div', 'onair', SHOWS[x.kind][0] + ' ', el('span', '', SHOWS[x.kind][1]))),
    btn('Выключить', 'k-sm k-danger', () => control('mediastop', { key:x.sid }), 'Выключить трансляцию'));
  function media(s){
    const live = s.media.live.filter(x => x.own === 'mod').map(({ sid, kind, name }) => ({ sid, kind, name }));
    if(vol.dataset.v !== String(s.ctl.modVol)){ vol.dataset.v = vol.value = s.ctl.modVol; volText.textContent = vol.value + '%'; HudiniKit.fill(vol); }
    if(!same(allow, s.ctl.mediaOff)) allow.replaceChildren(toggle('Трансляции модераторов', !s.ctl.mediaOff, on => control(on ? 'mediaon' : 'mediaoff'), 'Общий выключатель, тот же, что в панели OBS. Выключенный сразу останавливает все трансляции и не даёт начать новые.'));
    if(!same(onAir, live)) onAir.replaceChildren(...(live.length ? live.map(airRow) : [el('p', 'k-hint', 'Сейчас никто ничего не показывает.')]));
  }
  function game(s){
    const c = s.cs2Online && s.cs2;
    if(!c) return cs2Card.remove();
    if(!cs2Card.isConnected) $('live').querySelector('.live-cards').append(cs2Card);
    const facts = [['Карта', c.map], ['Счёт', `${c.ct ?? 0}:${c.tt ?? 0}`], ['K/D/A', `${c.k ?? 0}/${c.d ?? 0}/${c.a ?? 0}`], ['HP', c.hp], ['$', c.money], ['Оружие', c.weapon?.replace('weapon_', '')]];
    if(!same(cs2, facts)) cs2.replaceChildren(...facts.map(([name, value]) => el('div', 'fact', el('span', 'k-hint', name), raw('b', '', value ?? '—'))));
  }
  function render(){
    const s = HostApi.get(); if(!s) return;   // the program is silent: the notice says so, the last known state stays
    statusRow(s); media(s); game(s);
    button(hide, s.ctl.hidden, '👁 Вернуть оверлей', '🙈 Спрятать оверлей');
    button(pause, s.ctl.paused, '▶ Снять паузу модераторов', '⏸ Пауза модераторов');
    if(!same(quick, s.ctl.off)) quick.replaceChildren(...OFF.map(([key, name]) => toggle(name, !s.ctl.off[key], on => control('off', { key, on:!on }))));
  }

  // ---------- the switch «Эфир | Холст» ----------
  function view(){
    const live = HudiniUI.isLive();
    if(live){ $('dDone').click(); toggleView(false); }   // a drawing or a menu of the canvas does not stay open behind «Эфир»
    for(const b of $('viewSeg').children) b.setAttribute('aria-pressed', String(b.dataset.view === (live ? 'live' : 'canvas')));
  }
  $('viewSeg').onclick = e => { const v = e.target.closest('[data-view]')?.dataset.view; if(v) HudiniUI.setView(v); };

  function renderAll(){ render(); HudiniNotices.render(); HudiniRoom.render(); HudiniSettings.render(); HudiniPeople.render(); }
  function start(){
    build(); HudiniRoom.build(); HudiniSettings.build();
    helpTips(); view(); renderAll();
    HostApi.onChange(renderAll); addEventListener('hudini:view', () => { view(); HudiniNotices.render(); });
  }
  if(HostApi.on()) start(); else addEventListener('hudini:streamer', start, { once:true });
  return { render };
})();
