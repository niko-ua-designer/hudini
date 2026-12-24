// The menu «Кто на связи» in the header: who is in the room and what they are showing, the same for the streamer and the moderators.
// Names come from the encrypted room topic (HostInfo). Networks, delays and «Отключить» exist only in the streamer's panel (HostApi).
window.HudiniPeople = (() => {
  'use strict';
  const { el, raw, tr, say, btn, same } = window.HudiniDom;
  const LIVE = { cam:['📷', 'Показывает камеру'], screen:['🖥', 'Показывает экран'], mic:['🎙', 'Говорит в микрофон'] };
  const NET = { tailscale:'Tailscale', radmin:'Radmin VPN', hamachi:'Hamachi', zerotier:'ZeroTier', lan:'Локальная сеть', inet:'Интернет', porthole:'Porthole' };
  const menu = $('peopleMenu'), button = $('peopleBtn');
  const own = () => document.body.classList.contains('streamer-panel');
  const program = () => own() ? window.HostApi?.get() : null;   // what the program tells only to the streamer

  // null: not known (no connection, or a Host that does not send the list)
  function people(){
    const mods = HostInfo.mods(), host = HostInfo.host();
    if(!mods || !client?.connected) return null;
    const facts = new Map((program()?.modList || []).map(m => [m.id, m])), me = client.options.clientId;
    return [
      { name:host.name, host:true, me:own(), live:host.live },
      ...mods.map(m => ({ id:m.id, name:m.name, live:m.live, old:m.old, me:!own() && !!m.id && m.id === me, facts:facts.get(m.id) })),
    ];
  }

  function person(p){
    const who = el('div', 'who', p.name ? raw('b', 'nm', p.name) : el('b', 'nm', p.host ? 'Стример' : 'Модератор'));
    if(p.name) who.firstChild.title = p.name;
    if(p.host && p.name) who.append(el('span', 'k-tag', 'стример'));
    if(p.me) who.append(el('span', 'k-tag', 'это ты'));
    if(p.old) who.append(el('span', 'k-tag k-warn', 'старая версия'));
    const row = el('div', 'person', el('div', 'info', who, ...p.live.map(k => el('div', 'onair', LIVE[k][0] + ' ', el('span', '', LIVE[k][1])))));
    if(own() && p.id){
      row.dataset.id = p.id;
      if(p.facts) row.firstChild.append(raw('div', 'k-hint net', ''));
      row.append(btn('Отключить', 'k-sm k-danger', () => kick(p), 'Не сможет зайти 10 минут. Чтобы убрать насовсем, выдай новый код.'));
    }
    return row;
  }
  const kick = p => HostApi.control('kick', { key:p.id }, 'Отключён на 10 минут. Чтобы убрать насовсем, выдай новый код.');
  async function kickAll(){
    if(await kitConfirm('Они не смогут зайти 10 минут. «Пустить снова» отменяет запрет.', { title:'Отключить всех модераторов?', ok:'Отключить всех', danger:true })) HostApi.send('/api/mods/kick', {}, 'Отключены на 10 минут');
  }
  const clock = t => new Date(t).toLocaleTimeString(uiLocale(), { hour:'2-digit', minute:'2-digit' });
  const kickedRow = k => el('div', 'person', el('div', 'info', el('div', 'who', k.name ? raw('b', 'nm', k.name) : el('b', 'nm', 'Модератор')), raw('div', 'k-hint', say('Отключён до {t}', { t:clock(k.until) }))),
    btn('Пустить снова', 'k-sm', () => HostApi.send('/api/mods/allow', { id:k.id })));

  // the delay changes every few seconds: it is written in place, the rows stay
  function writeDelays(list){
    for(const p of list || []) if(p.facts){
      const line = [...menu.querySelectorAll('.person')].find(r => r.dataset.id === p.id)?.querySelector('.net'); if(!line) continue;
      const text = tr(NET[p.facts.net] || p.facts.net) + ' · ' + (p.facts.rtt == null ? '…' : p.facts.rtt + ' ' + tr('мс'));
      if(line.textContent !== text) line.textContent = text;
      line.title = p.facts.ip;
    }
  }
  function render(){
    const list = people(), kicked = program()?.kicked || [];
    button.hidden = !list; if(!list && !menu.hidden) toggle(false);
    if(!list) return;
    $('peopleCnt').textContent = list.length;
    button.setAttribute('aria-label', say('Кто на связи: {n}', { n:list.length })); button.setAttribute('data-i18n-skip', ''); button.title = tr('Кто на связи');
    if(menu.hidden) return;
    const shape = list.map(({ facts, ...p }) => ({ ...p, known:!!facts }));
    if(!same(menu, [shape, kicked, own()])){
      menu.replaceChildren(...list.map(person), ...kicked.map(kickedRow));
      if(list.length === 1) menu.append(el('p', 'k-hint', 'Модераторов на связи нет'));
      if(own() && list.length > 2) menu.append(btn('⛔ Отключить всех', 'k-sm k-danger', kickAll));   // with one moderator his own button is enough
    }
    writeDelays(list);
  }
  function toggle(force){
    const open = force ?? menu.hidden;
    menu.hidden = !open; button.classList.toggle('k-on', open); button.setAttribute('aria-expanded', String(open));
    closeOnAway(menu, open, n => menu.contains(n) || button.contains(n), () => toggle(false));
    if(!open) return;
    render();
    const r = button.getBoundingClientRect(); menu.style.top = r.bottom + 6 + 'px'; menu.style.left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, r.left)) + 'px';
  }
  button.onclick = () => toggle();
  addEventListener('keydown', e => { if(e.key === 'Escape' && !menu.hidden){ e.stopPropagation(); toggle(false); button.focus(); } }, true);
  HostInfo.onChange(render); setInterval(render, 1000);   // the connection itself has no event
  return { render, people };
})();
