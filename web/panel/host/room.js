// «Комната» (streamer only): the code, the link for OBS, what moderators may do, room for files, addresses, the dock.
window.HudiniRoom = (() => {
  'use strict';
  const { el, raw, tr, say, btn, toggle, fold, same, copy } = window.HudiniDom;
  const PERMS = [['av', 'Звуки и видео'], ['web', 'Сайты и файлы'], ['fx', 'Чат, рисование, эффекты'], ['games', 'Кейсы, розыгрыши, опросы, CS2'],
    ['cam', 'Камера'], ['screen', 'Экран'], ['mic', 'Микрофон']];
  const NET = { tailscale:'Tailscale', radmin:'Radmin VPN', hamachi:'Hamachi', zerotier:'ZeroTier', lan:'Локальная сеть', inet:'Интернет', ext:'Свой адрес' };
  const NEED = { tailscale:'Tailscale у обоих', radmin:'Radmin VPN у обоих', hamachi:'Hamachi у обоих', zerotier:'ZeroTier у обоих', lan:'одна сеть с модератором', inet:'порт 7778 открыт из интернета', ext:'проброс порта на роутере' };
  const LIMITS = [['fileMB', 'Один файл до', 'МБ'], ['totalMB', 'Всего места', 'МБ'], ['files', 'Файлов не больше', '']];
  const entrance = el('div'), perms = el('div', 'k-togs'), limits = el('div', 'k-col'), addrs = el('div', 'k-col');
  const hint = text => el('p', 'k-hint', text), more = (title, ...body) => el('details', 'k-more', el('summary', '', el('span', '', el('b', '', title))), el('div', 'k-more-body', ...body));
  const steps = list => el('ol', 'steps', ...list.map(t => el('li', '', t)));

  // the window may be on stream: a secret is masked and copied without being shown
  function secret(id, read, done){
    const b = btn('📋 Скопировать', 'k-primary', () => copy(read(), done)); b.id = id;
    return el('div', 'k-row', raw('div', 'k-inp k-grow clip', '•'.repeat(12)), b);
  }
  const plain = (value, done) => el('div', 'k-row', raw('div', 'k-inp k-grow clip', value), btn('📋 Скопировать', '', () => copy(value, done)));

  async function newCode(){
    if(await kitConfirm('Все модераторы отключатся, старый код перестанет работать.', { title:'Выдать новый код?', ok:'Выдать новый код', danger:true })) HostApi.send('/api/code/new', {}, 'Новый код ✓');
  }
  // this panel was signed in to the old room: it enters the new one with a fresh one-time key
  async function newRoom(){
    if(!await kitConfirm('Появятся новые ключи и новая ссылка для OBS, модераторам нужен новый код.', { title:'Пересоздать комнату?', ok:'Пересоздать комнату', danger:true })) return;
    const r = await HostApi.send('/api/room/new', {}); if(!r) return;
    history.replaceState(null, '', `${location.pathname}?streamer=1&tab=host#hk=${encodeURIComponent(r.key)}&port=${r.port}`); location.reload();
  }
  const danger = (id, text, act) => { const b = btn(text, 'k-danger k-multi', act); b.id = id; return b; };

  function build(){
    const dock = () => `${HostApi.base().replace('127.0.0.1', 'localhost')}/dock?lang=${window.HudiniI18n?.lang || 'en'}`;   // the dock has no language switch
    document.querySelector('[data-pane="host"]').replaceChildren(el('div', 'phead', el('h2', 'k-title', 'Комната')),
      fold('host.code', 'Код для модератора', true, [secret('roomCopyCode', () => HostApi.get()?.code, 'Код скопирован ✓'), entrance,
        more('Если код утёк', danger('roomNewCode', '↻ Новый код', newCode), hint('Все модераторы отключатся, старый код перестанет работать. Ссылка для OBS не меняется.'),
          danger('roomNewRoom', '♻ Пересоздать комнату', newRoom), hint('Новые ключи: ссылку в OBS придётся вставить заново, модераторам нужен новый код.'))],
        'Модератор вставляет код в Hudini (вкладка «Модератор» → вставь код → «Добавить»). Показывай его только модератору.'),
      fold('host.obs', 'Ссылка для OBS', true, [secret('roomCopyObs', () => HostApi.get()?.obsLink, 'Скопировано: вставь в OBS'), more('Как вставить в OBS',
        steps(['OBS → Источники → + → Браузер', 'В поле URL вставь эту ссылку, размер 1920×1080', 'Выдели источник и нажми Ctrl+F, чтобы растянуть его на весь экран']))]),
      fold('host.perms', 'Что можно модераторам', true, [perms], 'Выключенное пропадает из пульта модераторов и не попадает на стрим, даже если его уже добавили.'),
      fold('host.files', 'Место для файлов модераторов', false, [limits], 'Модераторы загружают картинки, GIF и видео. Они хранятся на этом компьютере в папке программы, зашифрованными.'),
      fold('host.addr', 'Адреса, по которым тебя можно найти', false, [addrs]),
      fold('host.dock', 'Панель в OBS (по желанию)', false, [plain(dock(), 'Скопировано: вставь в OBS → Доки'), more('Как добавить панель',
        steps(['В OBS: меню Доки → Пользовательские доки браузера…', 'Имя любое, адрес отсюда → Применить', 'Перетащи появившуюся панель, куда удобно']))]));
  }

  function number([key, label, unit], s){
    const i = el('input'); i.type = 'number'; i.min = 1; i.value = s.limits[key]; i.dataset.limit = key; i.setAttribute('aria-label', label);
    i.onchange = () => saveLimits({ [key]:+i.value });
    return el('div', 'k-fld k-num', el('div', 'k-fl', el('span', '', label)), el('div', 'k-fc', el('label', 'k-inp', i, unit ? el('em', 'k-suf', unit) : null)));
  }
  async function saveLimits(change){ if(!await HostApi.send('/api/limits', { ...HostApi.get().limits, ...change }, 'Лимиты сохранены ✓')) limits._sig = ''; }   // refused: show the saved ones again
  function drawLimits(s){
    const used = say('Сейчас занято: {mb} МБ, файлов: {n}', { mb:Math.ceil(s.storage.used / 1048576), n:s.storage.files });
    if(limits.contains(document.activeElement) || same(limits, [s.limits, s.storage.limitsSet, used])) return;   // not while a number is being typed
    limits.replaceChildren(...LIMITS.map(l => number(l, s)), raw('p', 'k-hint', used), ...(s.storage.limitsSet ? [] : [btn('Оставить так', 'k-primary', () => saveLimits({}))]));
  }
  function drawAddresses(s){
    if(addrs.contains(document.activeElement) || same(addrs, [s.addrs, s.extAddr, s.mport])) return;
    const own = el('input', 'k-inp'); own.id = 'roomExt'; own.placeholder = 'my-pc.example.com:7778'; own.value = s.extAddr || ''; own.setAttribute('aria-label', NET.ext);
    own.onchange = () => HostApi.send('/api/extaddr', { addr:own.value }, 'Адрес сохранён ✓');
    addrs.replaceChildren(...s.addrs.filter(a => a.net !== 'porthole' && a.net !== 'ext').map(a => el('div', 'k-col', raw('p', 'k-hint', tr(NET[a.net] || a.net) + ' · ' + tr(NEED[a.net] || '')), plain(a.h + ':' + a.port))),
      el('div', 'k-col', raw('p', 'k-hint', tr(NET.ext) + ' · ' + tr(NEED.ext)), own),
      raw('p', 'k-hint', say('Делись только портом {n}. Порт {own} управляет Hudini: не раздавай его никогда.', { n:s.mport, own:new URL(HostApi.base()).port })));
  }
  function render(){
    const s = HostApi.get(); if(!s) return;
    if(!same(entrance, s.modsOn)) entrance.replaceChildren(toggle('Пускать модераторов', s.modsOn, on => HostApi.send('/api/mods', { on })));
    if(!same(perms, s.perms)) perms.replaceChildren(...PERMS.map(([key, name]) => toggle(name, s.perms[key], on => HostApi.send('/api/perms', { perms:{ [key]:on } }))));
    drawLimits(s); drawAddresses(s);
  }
  return { build, render };
})();
