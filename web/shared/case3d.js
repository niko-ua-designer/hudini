// Розыгрыш на стриме: одна машина, четыре вида (лента, кейс, колесо, капсулы) и карточка сбора. Рисунок и звуки.
// Люди и призы это цветные шарики, машина тёмно-фиолетовая, всё, что зритель должен прочесть, напечатано на бумаге.
// Кадр прокрутки считается от её начала (spinAt, openAt), поэтому пульт и OBS показывают одно и то же, а виджет, открытый
// посреди прокрутки, подхватывает её с нужного места. Размеры: --q это один пиксель макета 1920×1080, см. core.css.
// Имя файла осталось от прежнего 3D-кейса: выпущенные Hudini Host отдают виджету только известный им список файлов.
(function(){
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const span = (t, from, dur) => clamp((t - from) / dur);
  const easeOut = (p, k = 4) => 1 - Math.pow(1 - p, k);
  const smooth = p => p * p * (3 - 2 * p);
  const back = p => 1 + 2.4 * Math.pow(p - 1, 3) + 1.4 * Math.pow(p - 1, 2);   // чуть дальше цели и обратно
  const mod = (a, n) => ((a % n) + n) % n;

  // ================== ВРЕМЯ ==================
  // Капсулы: мс от начала прокрутки
  const CAPS_T = { shakeEnd:5586, drop:5586, open:6194, paper:6726 };
  // Прокрутка элемента: at — начало, paper — выезжает итог, fx — эффект победы, end — итог пора убрать (мс от начала)
  const SPIN = {
    raffle(el){ const paper = rafOpen(el) + RAFFLE_SPIN + 700; return { at:el.phase === 'spin' ? el.spinAt : 0, paper, fx:paper, end:Infinity }; },   // лента уходит с экрана целиком (ttl)
    case(el){ const paper = caseT(el).reveal; return { at:el.openAt, paper, fx:paper, end:el.hideAfter ? paper + el.hideAfter * 1000 + 1500 : Infinity }; },
    roulette(el){ const dur = rouDur(el); return { at:el.win >= 0 ? el.spinAt : 0, paper:el.view === 'wheel' ? dur : CAPS_T.paper, fx:dur, end:el.hideAfter ? dur + el.hideAfter * 1000 : Infinity }; },
  };
  // window[...] = мс от начала прокрутки: стоп-кадр для тестов и скриншотов
  const FREEZE = { raffle:'__rafFreeze', case:'__caseFreeze', roulette:'__rouFreeze' };
  function spinOf(el){
    const s = SPIN[el.type](el), frozen = window[FREEZE[el.type]];
    s.t = s.at ? frozen ?? nowMs() - s.at : 0;
    s.live = s.at > 0 && s.t < s.end;
    s.done = s.live && s.t >= s.paper;
    return s;
  }

  // Что под стрелкой ленты: номер карточки, дробная часть это путь к следующей. На целом номере карточка ровно посередине
  const rafPos = (el, t) => (RAFFLE_WIN + 0.5) * easeOut(span(t, rafOpen(el), RAFFLE_SPIN)) - 0.5;
  // Байтовая «недокрут»: долгое торможение на соседней карточке и медленный дотяг. «Перекрут»: проскок на следующую и откат
  function casePos(el, t){
    const p = span(t, CASE_T.reel, CASE_T.reelDur), run = CASE_WIN + 0.5;
    if(caseKind(el) !== 'bait') return run * easeOut(p, 3.7) - 0.5;
    const stop = run + (el.bmode === 'over' ? 0.62 + Math.abs(el.jit) * 0.4 : -(0.61 + el.jit));
    return (p < 0.8 ? stop * easeOut(p / 0.8, 3.2) : stop + (run - stop) * smooth((p - 0.8) / 0.2)) - 0.5;
  }
  const casePos2 = (el, t) => (CASE_WIN + 0.5) * easeOut(span(t, caseT(el).reel2, CASE_2.dur), 3.7) - 0.5;   // вторая лента «Перекрута»
  // Момент напряжения байтовой ленты: машина дрожит, на вывеске «УХХ!»
  const BAIT = [0.74, 0.93];
  const baitK = (el, t) => { const p = (t - CASE_T.reel) / CASE_T.reelDur; return caseKind(el) === 'bait' && p > BAIT[0] && p < BAIT[1] ? Math.sin(Math.PI * (p - BAIT[0]) / (BAIT[1] - BAIT[0])) : 0; };
  // Слова на вывеске кейса в свой момент: «Перекрут» и «УХХ!»
  function momentOf(el, t){ if(el.type !== 'case') return ''; const T = caseT(el); return T.up && t >= T.up && t < T.reel2 ? 'up' : baitK(el, t) ? 'bait' : ''; }
  const momentText = (el, moment) => moment === 'up' ? el.upText : moment === 'bait' ? el.uhhText : '';
  function wheelAngle(el, t){
    const to = rouTarget(el);
    return to.from + (to.to - to.from) * easeOut(span(t, 0, rouDur(el)));
  }

  // ================== ЧТО ПОКАЗАТЬ ==================
  // Поля элементов трёх типов сводятся к одному описанию, дальше его рисует одна машина:
  // view, title, logo; line { label, text, tag } — строка под вывеской; list — шарики и секторы { n, c, img, w };
  // win — выпавшее из list; reels — ленты; paper — что напечатать на бумаге
  const RESPIN_C = '#35d0ff';
  const nickColor = n => { let h = 0; for(const ch of n) h = (h * 31 + ch.codePointAt(0)) >>> 0; return ROU_COLORS[h % ROU_COLORS.length]; };   // у человека всегда один цвет
  const nick = (n, w = 1) => ({ n, w, c:nickColor(n) });
  const caseItem = x => ({ n:x.n, img:x.img, m:x.m, w:x.p, c:x.sp ? RESPIN_C : RARITY7[x.r], glyph:x.sp ? '↻' : '' });
  const percent = k => `${+(k * 100).toFixed(k < 0.1 ? 1 : 0)}%`;
  const chanceOf = (list, x) => { const total = list.reduce((a, y) => a + y.w, 0); return total > 0 ? x.w / total : 0; };

  function describe(el, spin){
    const d = { raffle:describeRaffle, case:describeCase, roulette:describeRoulette }[el.type](el, spin.live);
    d.title ||= st('РОЗЫГРЫШ');
    d.line ||= { text:d.names ? el.prize || st('Кто выиграет?') : st('Приз выберет случай'), tag:d.tag };
    return d;
  }
  const whoSpins = (n, tag) => ({ label:st('крутит'), text:n, tag });
  function describeRaffle(el, live){
    const prize = live ? rafPrizeSpin(el) : el.mode === 'prize', d = { names:!prize, title:el.title };
    if(!live) return { ...d, view:'entry', list:prize ? el.prizes.filter(x => !x.out) : [], paper:entryPaper(el, prize), slip:now => entrySlip(el, prize, now) };
    // Первый этап: выбрали только зрителя, приз разыгрывается следом
    if(el.st > 0 && el.st === el.spinAt){
      const win = nick(el.winner);
      return { ...d, view:'strip', names:true, win, reels:[reel(el.reel.map(([n]) => nick(n)), RAFFLE_WIN, win)], paper:() => [headline(win.n), p(st('сейчас узнаем приз'), 'low')], slip:() => ({ big:win.n, sub:st('сейчас узнаем приз') }) };
    }
    if(prize){
      const byName = new Map(el.segs.map(x => [x.n, x])), win = el.segs[el.win], who = el.who ? el.winner : '';
      return { ...d, view:'strip', line:who && whoSpins(who), win, reels:[reel(el.reel.map(([n]) => byName.get(n) || nick(n)), RAFFLE_WIN, win)],
        paper:prizePaper({ who, win, chance:el.odds && chanceOf(el.segs, win) }), slip:() => prizeSlip(el, who, win) };
    }
    const win = nick(el.winner);
    return { ...d, view:'strip', tag:el.subs && el.source === 'chat' && st('только подписчики'), win, reels:[reel(el.reel.map(([n]) => nick(n)), RAFFLE_WIN, win)],
      paper:nickPaper(el, win, el.winners.filter(n => n !== el.winner)), slip:now => { const slip = nickSlip(el, win.n); return { ...slip, top:askText(el, now) || slip.top }; } };
  }
  function describeCase(el){
    const names = el.mode === 'names', raw = caseItems(el), list = raw.map(x => names ? nick(x.n, x.p) : caseItem(x)), win = list[caseWinIdx(el)] || nick('?');
    const reels = [el.reel, el.reel2].map(r => { const row = r.map(i => list[i] || win); return reel(row, CASE_WIN, row[CASE_WIN] || win); });
    const d = { view:'case', names, title:el.name, logo:el.logo, win, reels };
    if(names) return { ...d, paper:nickPaper(el, win), slip:nickSlip(el, win.n) };
    const who = el.donor || st('Зритель'), rarity = raw[caseWinIdx(el)]?.r;
    return { slip:{ top:`${who} ${st('получает')}`, big:win.n || st('Без названия'), sub:st(RARITY_NAME[rarity] || ''), prize:win }, ...d, line:whoSpins(who, el.amount), paper:prizePaper({ who, win, rarity }) };
  }
  function describeRoulette(el, live){
    const names = el.mode === 'names', d = { view:el.view === 'wheel' ? 'wheel' : 'caps', names, title:el.title, odds:el.odds && !names };
    if(!live){
      // «Кто выиграет» до первой прокрутки: участники из списка
      const list = !names ? el.prizes.filter(x => !x.out) : el.source === 'list' ? el.people.map((p, i) => ({ ...p, c:ROU_COLORS[i % ROU_COLORS.length] })) : [];
      return { ...d, list, line:!names && !list.some(x => x.w > 0) && { text:st('Добавь призы') } };
    }
    const win = el.segs[el.win], who = el.who ? el.viewer : '';
    return { ...d, list:el.segs, win, line:!names && who && whoSpins(who), slip:names ? nickSlip(el, el.viewer || win.n) : prizeSlip(el, who, win),
      paper:names ? nickPaper(el, { ...win, n:el.viewer || win.n }) : prizePaper({ who, win, chance:el.odds && chanceOf(el.segs, win) }) };
  }
  // Лента: карточка по номеру. Старый пульт или испорченный экран могут прислать ленту короче: победитель всё равно на месте
  const reel = (row, at, win) => ({ at, item:k => k === at ? win : row[mod(k, row.length)] || win });

  // ================== БУМАГА ==================
  // Всё, что зритель должен прочесть: как войти, потом кто выиграл. Возвращают список узлов
  const mk = (cls, kids = [], tag = 'div') => { const n = document.createElement(tag); if(cls) n.className = cls; n.append(...[kids].flat().filter(x => x || x === 0)); return n; };
  const picture = src => { const u = src && resolveSrc(src); if(!u) return null; const im = mk('', [], 'img'); im.alt = ''; im.draggable = false; im.src = u; return im; };
  const p = (text, cls = '') => text ? mk(cls, text, 'p') : null;
  const headline = text => mk('gm-fit', text || st('Без названия'), 'h2');

  const entryPaper = (el, prize) => () => {
    const how = el.phase === 'closed' ? p(st('Сбор закрыт, сейчас крутим!')) : el.phase !== 'collect' ? p(st('Розыгрыш скоро начнётся'))
      : el.entry === 'word' ? mk('enter', [st('Пиши в чат'), mk('gm-fit', el.kw, 'kbd')]) : p(st('Пиши в чат что угодно, чтобы участвовать'));
    const chat = el.source === 'chat', x2 = el.subx2 && !prize && el.phase !== 'closed';
    return [!prize && picture(el.pimg), how, chat && p(el.subs ? st('только подписчики') : x2 && st('У подписчиков шанс x2'), 'low')];
  };
  const SHOWN_WINNERS = 6;   // длинный список прежних победителей сворачивается в «+N»
  const nickPaper = (el, win, before = []) => () => {
    const more = before.length - SHOWN_WINNERS;
    return [headline(win.n), mk('got', [picture(el.pimg), p(`${st('выигрывает')} ${el.prize}`)]), el.confirm ? mk('ask') : null,
      before.length > 0 && p(`${st('Победители')}: ${before.slice(-SHOWN_WINNERS).join(', ')}${more > 0 ? ` +${more}` : ''}`, 'low')];
  };
  const prizePaper = ({ who, win, chance, rarity }) => () => {
    const chip = rarity == null ? null : mk('rarity', st(RARITY_NAME[rarity]));
    chip?.style.setProperty('--c', RARITY7[rarity]);
    return [who && p(`${who} ${st('получает')}`), mk('got', [picture(win.img), headline(win.n)]), p(win.note, 'low'), chip, chance > 0 && p(`${st('шанс')} ${percent(chance)}`, 'low')];
  };
  // то же коротко: билет объёмного автомата и приз на его подставке
  const nickSlip = (el, name) => ({ top:st('Победитель'), big:name, sub:el.prize && `${st('выигрывает')} ${el.prize}`, prize:el.prize || el.pm || el.pimg ? { n:el.prize, m:el.pm, img:el.pimg } : null });
  function prizeSlip(el, who, win){ const chance = el.odds && chanceOf(el.segs, win); return { top:who && `${who} ${st('получает')}`, big:win.n || st('Без названия'), sub:win.note, label:st('шанс'), num:chance > 0 ? percent(chance) : '', prize:win }; }
  // сбор: как войти и сколько осталось
  function entrySlip(el, prize, now){
    const chat = el.source === 'chat', open = el.phase === 'collect', word = open && el.entry === 'word', left = open && el.closeAt ? mmss(el.closeAt - now) : '';
    const who = el.phase === 'closed' ? '' : el.subs ? st('только подписчики') : el.subx2 && !prize ? st('У подписчиков шанс x2') : '', sub = chat ? [el.n > 0 && `${el.n} ${peopleWord(el.n)}`, who].filter(Boolean).join(' · ') : '';
    return { top:word && st('Пиши в чат'), big:word ? el.kw : st(open ? 'Пиши в чат что угодно, чтобы участвовать' : el.phase === 'closed' ? 'Сбор закрыт, сейчас крутим!' : 'Розыгрыш скоро начнётся'), sub,
      label:left && st('осталось'), num:left, prize:!prize && (el.prize || el.pm || el.pimg) ? { n:el.prize, m:el.pm, img:el.pimg } : null };
  }
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  // Победитель ленты должен ответить в чат
  function askText(el, now){
    if(!el.confirm || !(el.ok || el.cUntil)) return '';
    return el.ok ? st('на связи') : el.cUntil > now ? `${st('Напиши в чат за')} ${mmss(el.cUntil - now)}` : st('Не ответил, перекручиваем…');
  }

  // ================== ДЕТАЛИ МАШИНЫ ==================
  // Меняем стиль и текст, только если они другие: в покое страница не перерисовывается
  const css = (n, k, v) => { const was = n._css ||= {}; if(was[k] !== v){ was[k] = v; n.style.setProperty(k, v); } };
  const say = (n, text) => { if(n.textContent !== text) n.textContent = text; };
  const Q = v => `calc(var(--q) * ${v})`;
  function ball(c, d, glyph){ const n = mk('gm-ball', [mk('', [], 'i'), glyph && mk('', glyph, 'b')], 'span'); n.style.setProperty('--c', c); n.style.setProperty('--d', Q(d)); return n; }
  // Самый крупный размер, с которым текст помещается в свою коробку (max-height в core.css). Меряем высоту строк без предела:
  // scrollHeight считает и запас шрифта над буквами, с ним любой текст казался бы слишком большим
  function fit(n, sizes){
    const room = parseFloat(getComputedStyle(n).maxHeight);
    n.style.maxHeight = 'none';
    for(const s of sizes){ n.style.fontSize = Q(s); if(n.offsetHeight <= room + 1 && n.scrollWidth <= n.clientWidth + 1) break; }
    n.style.maxHeight = '';
  }
  const FIT = { sign:[34, 30, 26, 22, 18, 15], line:[30, 26, 22, 18, 15], H2:[56, 44, 36, 30, 24], KBD:[48, 38, 30, 24] };

  const LAMPS = 22;
  const lamp = i => { const top = i < LAMPS / 2, n = mk('gm-lamp ' + (top ? 't' : 'b'), [], 'u'); n.style.left = ((top ? i : LAMPS - 1 - i) + 0.5) / (LAMPS / 2) * 100 + '%'; return n; };
  const sign = () => mk('gm-sign', [...Array.from({ length:LAMPS }, (_, i) => lamp(i)), mk('gm-name', mk('gm-fit', [], 'b'))]);
  const line = () => mk('gm-line');
  const peg = () => mk('gm-peg');

  // Шарики за стеклом: небольшая физика в пикселях макета, которая встаёт, когда всё улеглось
  class Tank{
    constructor(box, n, r){
      this.box = box; this.W = 636; this.H = 228; this.on = 0; this.still = false; this.calm = 0; this.debt = 0;
      this.balls = Array.from({ length:n }, (_, i) => {
        const size = r + (i * 7) % 9, node = ball('', size * 2); box.append(node);
        return { node, turn:node.firstChild, r:size, x:size + (i * 97) % (this.W - 2 * size), y:-size - 40, vx:(i % 5 - 2) * 40, vy:0, a:i * 50 };
      });
    }
    paint(colors){ this.balls.forEach((b, i) => css(b.node, '--c', colors[i % colors.length])); }
    // сколько шариков в баке: новые падают сверху
    fill(n){
      n = Math.min(n, this.balls.length); if(n === this.on) return;
      for(const b of this.balls.slice(n)) b.y = -b.r - 40;
      this.on = n; this.wake();
    }
    wake(){ this.still = false; this.calm = 0; }
    settle(){ for(let i = 0; i < 1500 && !this.still; i++) this.step(1 / 120, 0); }
    step(dt, shake){
      const { W, H } = this, on = this.balls.slice(0, this.on); let moved = 0;
      for(const b of on){
        b.vy += 1500 * dt;
        if(shake){ b.vx += (Math.random() - 0.5) * 260 * shake; if(b.y > H * 0.55 && Math.random() < 0.03) b.vy = -(350 + Math.random() * 420) * shake; }
        b.vx *= 0.992; b.x += b.vx * dt; b.y += b.vy * dt;
        if(b.y > H - b.r){ b.y = H - b.r; b.vy *= -0.3; b.vx *= 0.94; }
        if(shake && b.y < b.r && b.vy < 0){ b.y = b.r; b.vy *= -0.4; }
        if(b.x < b.r){ b.x = b.r; b.vx = Math.abs(b.vx) * 0.6; }
        if(b.x > W - b.r){ b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.6; }
        b.a += b.vx / b.r * dt * 57;
      }
      for(let k = 0; k < 2; k++) for(let i = 0; i < on.length; i++) for(let j = i + 1; j < on.length; j++) this.collide(on[i], on[j]);
      for(const b of on){
        b.y = Math.min(b.y, H - b.r); b.x = clamp(b.x, b.r, W - b.r);
        moved = Math.max(moved, Math.hypot(b.x - (b.px ?? 0), b.y - (b.py ?? 0))); b.px = b.x; b.py = b.y;
      }
      this.calm = moved < 0.22 ? this.calm + 1 : 0; this.still = !shake && this.calm > 20;
    }
    collide(a, b){
      const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r + 3, d = Math.hypot(dx, dy) || 1; if(d >= min) return;
      const nx = dx / d, ny = dy / d, half = (min - d) / 2;
      a.x -= nx * half; a.y -= ny * half; b.x += nx * half; b.y += ny * half;
      const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if(v >= 0) return;
      a.vx += v * 0.62 * nx; a.vy += v * 0.62 * ny; b.vx -= v * 0.62 * nx; b.vy -= v * 0.62 * ny;
    }
    frame(dt, shake, q){
      if(shake) this.wake();
      if(!this.still){ this.debt = Math.min(0.05, this.debt + dt); for(; this.debt > 1 / 120; this.debt -= 1 / 120) this.step(1 / 120, shake); }
      for(const b of this.balls){ css(b.node, 'transform', `translate(${((b.x - b.r) * q).toFixed(1)}px,${((b.y - b.r) * q).toFixed(1)}px)`); css(b.turn, 'transform', `rotate(${b.a.toFixed(0)}deg)`); }
    }
  }
  // n цветов на бак: у более вероятного цвета шариков больше (метод Д'Ондта), порядок у пульта и виджета один
  function tankColors(list, n, kinds = n){
    const by = new Map(); for(const x of list) if(x.w > 0) by.set(x.c, (by.get(x.c) || 0) + x.w);
    if(!by.size) return ROU_COLORS;
    const groups = [...by].sort((a, b) => b[1] - a[1]).slice(0, kinds).map(([c, w]) => ({ c, w, got:1 }));
    for(let left = n - groups.length; left > 0; left--) groups.reduce((best, g) => g.w / (g.got + 1) > best.w / (best.got + 1) ? g : best).got++;
    const out = groups.flatMap(g => Array(g.got).fill(g.c));
    return out.map((_, i) => out[i * 7 % out.length]);   // 7 взаимно просто с числом шариков (22, 26): вперемешку
  }

  // Ряд шариков, которые катятся под стрелкой: узлов ровно столько, сколько помещается за стеклом
  const CELLS = 6, GAP = 178, BALL = 110;
  class Row{
    constructor(win){
      this.peg = win.querySelector('.gm-peg'); this.row = win.querySelector('.gm-row');
      this.cells = Array.from({ length:CELLS }, () => mk('gm-it')); this.clear(); this.row.append(...this.cells);
    }
    clear(){ for(const n of this.cells) n._k = null; }
    // done 0…1: выигравший подрастает, остальные гаснут
    frame(reel, pos, done, q){
      if(this.reel !== reel){ this.reel = reel; this.clear(); }
      const first = Math.floor(pos) - 2, turn = `rotate(${((reel.at - pos) * GAP / (BALL / 2) / TAU * 360 % 360).toFixed(1)}deg)`;
      css(this.row, 'transform', `translateX(${(-pos * GAP * q).toFixed(1)}px)`);   // едет ряд целиком, шарики только крутятся
      for(let k = first; k < first + CELLS; k++){
        const n = this.cells[mod(k, CELLS)], win = k === reel.at;
        if(n._k !== k){
          n._k = k; const x = reel.item(k);
          n.className = 'gm-it' + (/ /.test(x.n) ? ' two' : '') + (win ? ' win' : '');
          n.replaceChildren(picture(x.img) || ball(x.c, BALL, x.glyph), mk('', x.n || st('Без названия'), 'b')); n._turn = n.querySelector('.gm-ball i');
        }
        n.classList.toggle('off', done > 0 && !win);
        css(n, 'transform', `translateX(${(k * GAP * q).toFixed(1)}px) scale(${(win && done ? 1 + 0.12 * back(done) : 1).toFixed(3)})`);
        if(n._turn) css(n._turn, 'transform', turn);
      }
      const passed = mod(pos + 0.5, 1);   // стрелка кивает, когда под ней проходит граница двух карточек
      css(this.peg, 'transform', `rotate(${passed < 0.22 && pos > 0 && !done ? (16 * (1 - passed / 0.22)).toFixed(1) : 0}deg)`);
    }
  }

  // Колесо рисуется один раз и дальше только поворачивается; второй раз — когда встало: проигравшие секторы темнеют
  const DISC = 1040;   // холст вдвое больше диска: повёрнутые надписи остаются чёткими
  function paintWheel(cv, d, win){
    const x = cv.getContext('2d'), R = DISC / 2, r = R - 48, face = getComputedStyle(cv).fontFamily;
    cv.width = cv.height = DISC; x.translate(R, R); x.lineJoin = 'round';
    for(const seg of rouSegs(d.list)){
      const dim = win && seg.item !== win, from = seg.start - TAU / 4;
      x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, r, from, from + seg.span); x.closePath();
      x.fillStyle = seg.item.c; x.fill(); if(dim){ x.fillStyle = '#120e20b8'; x.fill(); }
      if(seg.span < TAU - 0.01){ x.lineWidth = Math.min(8, seg.span * r * 0.12); x.strokeStyle = '#17122a'; x.stroke(); }
      const size = Math.min(58, seg.span * r * 0.42); if(size < 18) continue;   // мельче не прочесть; выпавшее назовёт бумага
      x.save(); x.rotate(seg.mid - TAU / 4); x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillStyle = dim ? '#fff6e066' : '#17122a';
      wheelLabel(x, seg, size, r, face, d.odds); x.restore();
    }
  }
  function wheelLabel(x, seg, size, r, face, odds){
    const name = seg.item.n.trim() || st('Без названия'), words = name.split(/\s+/), tall = seg.span * r * 0.5;
    // к центру сектор сужается: надпись не заходит туда, где он уже её букв
    let lines = [name], max;
    const font = s => { size = s; x.font = `800 ${s}px ${face}`; max = Math.min(r * 0.6, r - 58 - s * 0.9 / seg.span); }, wide = l => x.measureText(l).width;
    font(size);
    if(wide(name) > max && words.length > 1 && tall > 100){ const half = Math.ceil(words.length / 2); lines = [words.slice(0, half).join(' '), words.slice(half).join(' ')]; }
    while(size > 26 && lines.some(l => wide(l) > max)) font(size - 2);
    lines = lines.map(l => { if(wide(l) <= max) return l; while(l.length > 1 && wide(l + '…') > max) l = l.slice(0, -1); return l.trimEnd() + '…'; });
    const pct = odds && seg.span > 0.4 && tall > size * (lines.length + 0.7) ? percent(seg.chance) : '', step = size * 1.05, top = -(lines.length - 1 + (pct ? 0.8 : 0)) / 2 * step;
    lines.forEach((l, i) => x.fillText(l, r - 58, top + i * step));
    if(pct){ font(size * 0.62); x.fillText(pct, r - 58, top + (lines.length - 0.2) * step); }
  }

  // ================== ВИДЫ ==================
  // Вид собирает свою машину и рисует кадр. s: { el, d (описание), t, live, q, dt }. Кадр возвращает true, пока шарики не улеглись
  const glass = (...kids) => mk('gm-win', kids), row = () => mk('gm-row'), box = (...kids) => mk('gm-box', kids);
  const ENTRY_BALLS = 26, CAPS_BALLS = 22;

  function entryView(g){
    const count = mk('', [], 'b'), word = mk('', [], 'small'), left = mk('gm-num r'), people = mk('gm-num l', [count, word]), win = glass(people, left);
    g.append(box(sign(), line(), win));
    const tank = new Tank(win, ENTRY_BALLS, 24); let first = true;
    return {
      update(el, d){ const one = el.source === 'one'; people.hidden = one; tank.paint(d.names ? ROU_COLORS : tankColors(d.list, ENTRY_BALLS)); },
      frame({ el, now, q, dt }){
        const n = el.source === 'list' ? el.people.length : el.n;
        say(count, String(n)); say(word, peopleWord(n)); say(left, el.phase === 'collect' && el.closeAt > now ? mmss(el.closeAt - now) : '');
        tank.fill(el.source === 'one' ? ENTRY_BALLS : n); if(first){ first = false; tank.settle(); }
        tank.frame(dt, 0, q); return !tank.still;
      },
    };
  }

  function stripView(g){
    const win = glass(row(), peg()); g.append(box(sign(), line(), win));
    const cells = new Row(win);
    return { update(){ cells.clear(); }, frame({ el, d, t, q }){ cells.frame(d.reels[0], rafPos(el, t), span(t, rafOpen(el) + RAFFLE_SPIN + 200, 350), q); } };
  }

  // Кейс: машина это сам ящик, окно в его крышке
  const LID_FAR = 1500 / (1500 + 250);   // во столько раз открытая крышка меньше ящика: она дальше (perspective и translateZ)
  function caseView(g){
    const win = glass(row(), peg()), out = mk('out'), lip = mk('lip'), lid = mk('lid', [out, lip, mk('in', win)]), latches = [mk('latch a', [], 'u'), mk('latch z', [], 'u')];
    g.append(mk('deep', [mk('floor'), lid]), box(...latches, sign(), line()));
    const cells = new Row(win);
    return {
      update(){ cells.clear(); out.replaceChildren(mk('', st('КЕЙС'), 'b')); },
      frame({ el, d, t, q }){
        const T = caseT(el), second = T.reel2 != null && t >= T.reel2, two = T.reel2 != null;
        // первая лента «Второго шанса» заканчивается карточкой «Перекрут»: она горит до второй ленты
        const done = second || !two ? span(t, T.reveal - 200, 350) : span(t, T.up, 350);
        cells.frame(d.reels[second ? 1 : 0], second ? casePos2(el, t) : casePos(el, t), done, q);
        const fall = span(t, 0, 1250), y = (fall * fall - 1) * 760 - Math.sin(span(t, 1250, 300) * Math.PI) * 26, k = baitK(el, t);
        const nerves = t < T.open ? span(t, T.land, T.open - T.land) : 0;   // шарики просятся наружу
        css(g, 'transform', `translate(${(Math.sin(t * 0.11) * 5 * k * q).toFixed(1)}px,${((y + Math.cos(t * 0.17) * 4 * k) * q).toFixed(1)}px) rotate(${(Math.sin(t / 23) * nerves * 1.5).toFixed(2)}deg)`);
        latches.forEach((n, i) => css(n, 'transform', `rotateX(${(-170 * back(span(t, i ? T.lock2 : T.lock1, 180))).toFixed(1)}deg)`));
        const a = -90 * (1 - back(span(t, T.open, 520)));
        // открытая крышка стоит ровно: дальше она плоская, и шарики в её окне рисуются без перспективы, чётко
        const flat = t >= T.open + 520; lid.classList.toggle('flat', flat);
        css(lid, 'transform', flat ? `scale(${LID_FAR})` : `translateZ(${Q(-250)}) rotateX(${a.toFixed(1)}deg)`); css(lip, 'visibility', a > -20 ? 'hidden' : 'visible');
      },
    };
  }

  function wheelView(g){
    const cv = mk('', [], 'canvas'), hub = mk('hub', ball('var(--ra)', 82)), pointer = peg(), head = box(sign()); head.classList.add('head');
    g.append(mk('post'), head, mk('disc', [mk('rim'), cv, hub, pointer]), box(line()));
    let edges = [], drawn = '', painted = '';
    return {
      update(el, d, again){
        const key = JSON.stringify([d.list, d.odds, STREAM_LANG]); if(key === drawn && !again) return;
        drawn = key; painted = ''; edges = rouSegs(d.list).map(s => s.start);
      },
      frame({ el, d, t, live }){
        const spinning = live && t < rouDur(el), rot = live ? wheelAngle(el, t) : el.spinAt && el.win >= 0 ? rouTarget(el).rest : el.from;
        const look = live && !spinning ? 'won' : 'whole';
        if(painted !== look){ painted = look; paintWheel(cv, d, look === 'won' ? d.win : null); }
        const turn = `rotate(${rot.toFixed(4)}rad)`; css(cv, 'transform', turn); css(hub, 'transform', turn);
        const at = mod(-rot, TAU), hit = spinning && edges.some(e => mod(at - e, TAU) > TAU - 0.09);   // спица только что задела стрелку
        css(pointer, 'transform', `rotate(${hit ? -16 : 0}deg)`);
      },
    };
  }

  function capsView(g){
    const win = glass(), shell = mk('', [], 'i'), top = mk('', [], 'i'), drop = mk('drop gm-open', [shell, top]), body = box(sign(), line(), win, mk('tray', drop));
    g.append(body); drop.style.setProperty('--d', Q(112));
    const tank = new Tank(win, CAPS_BALLS, 27); tank.fill(CAPS_BALLS); tank.settle();
    return {
      update(el, d){ tank.paint(tankColors(d.list, CAPS_BALLS)); css(drop, '--c', d.win?.c || '#000'); },
      frame({ t, live, q, dt }){
        if(!live) t = 0;
        const shake = t > 0 && t < CAPS_T.shakeEnd ? Math.sqrt(span(t, 0, CAPS_T.shakeEnd)) * (1 - span(t, CAPS_T.shakeEnd - 300, 300)) : 0;
        tank.frame(dt, shake * 1.1, q);
        css(body, 'transform', `translate(${(Math.sin(t / 11) * shake * 5 * q).toFixed(1)}px,${(Math.cos(t / 9) * shake * 3 * q).toFixed(1)}px)`);
        const fall = span(t, CAPS_T.drop, 400), since = t - CAPS_T.drop - 400, hop = since > 0 ? Math.abs(Math.sin(since / 130)) * Math.exp(-since / 140) * 34 : 0;
        const open = span(t, CAPS_T.open, 420), k = back(open);
        css(drop, 'visibility', fall > 0 ? 'inherit' : 'hidden');
        css(drop, 'transform', `translate(${(-60 * k * q).toFixed(1)}px,${((-190 * (1 - fall * fall) - hop) * q).toFixed(1)}px)`);
        css(top, 'transform', `translate(${(124 * k * q).toFixed(1)}px,${((-Math.sin(open * Math.PI) * 46 + 54 * k) * q).toFixed(1)}px) rotate(${(12 * k).toFixed(1)}deg)`);
        return !tank.still;
      },
    };
  }

  // Машины в объёме (giveaway-3d.js и файл машины). Вид рисует машину целиком, с вывеской и билетом
  const KINDS_3D = 8, SCALE_3D = 0.75;   // разных цветов в колбе; доля от снимка 1920×1080 при обычном размере
  // data(el, d, ready): что у этой машины своё, остальное одинаково; ready зовут, когда пришла картинка. shake: как машина дрожит целиком
  const view3d = (name, data, { shake, scale = SCALE_3D, top = 88 } = {}) => g => {
    const cv = mk('', [], 'canvas'), [x, y, w, h] = Giveaway3D.boxOf(name), scene = new Giveaway3D.scenes[name](cv); let shown = null, moment = ''; g.append(cv);
    for(const [k, v] of Object.entries({ left:x - 940, top:y - top, width:w, height:h })) cv.style[k] = Q(v * scale);
    const show = (el, d, again) => {
      const ready = () => g.closest('.gm-host')?._gm.refresh(true), look = getComputedStyle(g), line = d.line, { prize, ...own3d } = data(el, d, ready), toy = prize?.m; shown = [el, d];
      scene.show({ id:el.id, spin:d.win ? SPIN[el.type](el).at : 0, win:d.win?.c || '', title:momentText(el, moment) || d.title, who:[line.label, line.text].filter(Boolean).join(' '), ...own3d,
        toy:prize && Giveaway3D.toyOf(toy, prize.n), picture:prize && !toy ? stored(prize.img, ready) : null,
        face:look.fontFamily, accent:own(el.accent || el.cc, el.type === 'roulette' ? '#a970ff' : '#7c5cff'), paper:own(el.color, '#ffffff'), again });
    };
    return { whole:true, scene, update:show, frame({ t, live, q }){
      const [el, d] = shown, now = live ? t : 0; const m = live ? momentOf(el, t) : ''; if(el.type === 'raffle' || m !== moment){ moment = m; show(el, d); } if(shake && el.type !== 'raffle') css(cv, 'transform', shake(el, now, q * scale));
      return scene.frame(now, q * scale * devicePixelRatio) || live && now < scene.end();
    } };
  };
  const caps3dView = view3d('caps', (el, d) => {
    if(el.type === 'raffle'){   // сбор участников под капсулы: по капсуле на каждого вошедшего
      const { prize, ...slip } = d.slip(nowMs());
      return { balls:Array.from({ length:Giveaway3D.COUNT }, (_, i) => ROU_COLORS[i % KINDS_3D]), fill:joined(el), slip, prize };
    }
    const colors = tankColors(d.list, Giveaway3D.COUNT, KINDS_3D), balls = Array.from({ length:Giveaway3D.COUNT }, (_, i) => colors[i % colors.length]), { prize, ...slip } = d.slip || {};
    if(d.win && !balls.includes(d.win.c)) balls[0] = d.win.c;   // редкий цвет мог не попасть в колбу, а выпасть должен он
    return { balls, slip, prize };
  });
  const reel3dView = view3d('reel', (el, d) => {
    const { prize, ...slip } = d.slip(nowMs()), [r] = d.reels || [], open = rafOpen(el), list = el.source === 'list' && el.people;
    // до прокрутки на барабане участники, а если их никто не собирает, призы
    const people = (list ? list.map(p => p.n) : el.last).map(n => nick(n)), last = d.names || !r && el.source === 'chat' ? people : d.list || [];
    return { slip, prize, stands:d.names && !!prize, last:last.slice(-12), n:list ? list.length : el.n || (last !== people ? last.length : 0), wanted:el.source === 'chat' ? st('твой ник') : '',
      ...(r && { at:r.at, item:r.item, pos:t => rafPos(el, t), open, stop:open + RAFFLE_SPIN }) };
  });
  // сколько вошло в сбор и цвета капсул, которые за них падают
  const joined = el => el.source === 'list' ? el.people.length : el.n;
  const case3dView = view3d('case', (el, d, ready) => {
    if(el.type === 'raffle'){ const { prize, ...slip } = d.slip(nowMs()); return { slip, prize, fill:joined(el), colors:ROU_COLORS.slice(0, KINDS_3D), logo:null, opens:0, locks:[0, 0], stop:0 }; }
    const { prize, ...slip } = d.slip, T = caseT(el), two = T.reel2 != null, [one, second] = d.reels, line = d.line, looks = new Map();
    // модельку или картинку приза ищем один раз на прокрутку
    const look = x => { if(!looks.has(x)) looks.set(x, { n:x.n || st('Без названия'), c:x.c, glyph:x.glyph, picture:d.names || x.m ? null : stored(x.img, ready), toy:d.names || x.glyph ? '' : Giveaway3D.toyOf(x.m, x.n) }); return looks.get(x); };
    // вторая лента «Второго шанса» продолжает первую: 52.5 карточки её пути ложатся на 52 места рельсов
    const pos = t => two && t >= T.reel2 ? CASE_WIN + (casePos2(el, t) + 0.5) * CASE_WIN / (CASE_WIN + 0.5) : casePos(el, t);
    return { slip, prize, logo:stored(el.logo, ready), who:d.names ? line.text : [line.label, line.text, line.tag].filter(Boolean).join(' '), pos, at:two ? CASE_WIN * 2 : CASE_WIN, item:k => look(two && k > CASE_WIN + 4 ? second.item(k - CASE_WIN) : one.item(k)),
      opens:T.open, locks:[T.lock1, T.lock2], stop:T.reveal - 200 };
  }, { shake:caseShake });
  // колесо выше других машин, поэтому чуть мельче
  const wheel3dView = view3d('wheel', (el, d, ready) => {
    if(el.type === 'raffle'){   // сбор под колесо: на нём призы того вида, что будет крутиться, а без них «твой ник»
      const { prize, ...slip } = d.slip(nowMs()), prizes = el.tl.length ? el.tl : Array.from({ length:8 }, (_, i) => ({ n:st('твой ник'), w:1, c:ROU_COLORS[i % KINDS_3D] }));
      const list = rouSegs(prizes).map(({ item:x, start, span, mid }) => ({ n:x.n.trim() || st('Без названия'), c:x.c, start, span, mid, chance:'', picture:null, toy:'' }));
      return { slip, prize, list, fill:joined(el), at:-1, stop:0, colors:ROU_COLORS.slice(0, KINDS_3D), angle:() => 0 };
    }
    const { prize, ...slip } = d.slip || {}, live = !!d.win, segs = rouSegs(d.list), rest = el.spinAt && el.win >= 0 ? rouTarget(el).rest : el.from;
    const list = segs.map(({ item:x, start, span, mid, chance }) => ({ n:x.n.trim() || st('Без названия'), c:x.c, start, span, mid, chance:d.odds ? percent(chance) : '', picture:d.names || x.m ? null : stored(x.img, ready), toy:d.names ? '' : Giveaway3D.toyOf(x.m, x.n) }));
    return { slip, prize, list, at:live ? segs.findIndex(s => s.item === d.win) : -1, stop:rouDur(el), colors:tankColors(d.list, 17, KINDS_3D),
      angle:t => live ? wheelAngle(el, t) : rest };
  }, { scale:0.68, top:-118 });
  // кейс падает сверху, дрожит, пока заперт, и на «почти выпало»
  function caseShake(el, t, px){
    const T = caseT(el), fall = span(t, 0, 1250), y = (fall * fall - 1) * 1150 - Math.sin(span(t, 1250, 300) * Math.PI) * 26, k = baitK(el, t), nerves = t < T.open ? span(t, T.land, T.open - T.land) : 0;
    return `translate(${(Math.sin(t * 0.11) * 5 * k * px).toFixed(1)}px,${((y + Math.cos(t * 0.17) * 4 * k) * px).toFixed(1)}px) rotate(${(Math.sin(t / 23) * nerves * 1.2).toFixed(2)}deg)`;
  }
  // картинка модератора для холста; пока не скачалась, на подставке стоит моделька
  function stored(src, ready){
    const url = src && resolveSrc(src); if(!url) return null; const im = pictures3d.get(url); if(im) return im.naturalWidth ? im : null;
    const next = new Image(); pictures3d.set(url, next); next.onload = ready; next.src = url; return null;
  }
  const pictures3d = new Map();
  const VIEWS = { entry:entryView, strip:stripView, case:caseView, wheel:wheelView, caps:capsView, caps3d:caps3dView, reel3d:reel3dView, case3d:case3dView, wheel3d:wheel3dView };
  const IN_3D = { caps:'caps', strip:'reel', entry:'reel', case:'case', wheel:'wheel' };   // вид → машина, которая рисует его в объёме

  // ================== ОБЪЁМНЫЙ ВИД ==================
  // Файлы берутся, только когда вид включили. Не пришли (старый Hudini Host их не отдаёт), сломались или ПК не успевает
  // рисовать: остаётся плоская машина
  const HERE = document.currentScript.src, SLOW_MS = 70;
  const solid3d = { asked:{}, ready:{}, off:false, slow:false };
  const addScript = name => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = new URL(name, HERE); s.onload = ok; s.onerror = () => bad(new Error(name + ' not loaded')); document.head.append(s); });
  // файлы машины: сначала снимки. Автомат с капсулами лежит вместе с общим кодом, поэтому он всегда первый
  const add3d = name => addScript(`${name}-art.js?v=1`).then(() => addScript(`${name}.js?v=1`));
  const files3d = name => name === 'caps' ? add3d('giveaway-3d') : load3d('caps').then(() => add3d('giveaway-3d-' + name));
  const load3d = name => solid3d.asked[name] ||= files3d(name).then(() => Giveaway3D.open(name)).then(() => { solid3d.ready[name] = true; redraw3d(); }, drop3d);
  const redraw3d = () => { for(const c of document.querySelectorAll('.gm-host')) if(c._gm.el?.d3) c._gm.refresh(); };
  function drop3d(e){ if(solid3d.off) return; solid3d.off = true; console.warn('[giveaway] 3D is off:', e?.message || e); redraw3d(); }

  // ================== МАШИНА ==================
  const LAMP_MS = 110, SLIDE_MS = 600;
  const SETTLE_MS = 900;   // после выезда бумаги кадр больше не меняется
  // Значение, которое никто не менял, уступает цвету и шрифту самой машины
  const own = (v, d) => v && v.toLowerCase() !== d ? v : null;
  const LOOK = {
    raffle: el => ({ '--ra':own(el.accent, '#7c5cff'), '--body':own(el.card, '#141824') }),
    case: el => ({ '--ra':own(el.cc, '#7c5cff'), '--body':own(el.cc, '#7c5cff') && `color-mix(in srgb,${el.cc} 26%,#1d1732)` }),
    roulette: el => ({ '--ra':own(el.accent, '#a970ff') }),
  };
  const FS_1PX = { raffle:3, case:4, roulette:4 };   // при таком размере элемента машина на экране 1080p один к одному

  // Машина живёт в элементе экрана (.raf, .case, .rou). Кадры идут, только пока что-то движется (c._loop)
  class Machine{
    constructor(c){ this.c = c; c.classList.add('gm-host'); }

    // Пришли новые данные элемента
    paint(el){
      this.el = el; loadFaces();
      for(const src of [el.vfx, el.wsnd, el.pimg, ...(typeof el.snd === 'object' ? Object.values(el.snd) : [el.snd])]) if(src) resolveSrc(src);   // скачать заранее, чтобы не опоздали
      const face = own(el.font, 'montserrat'), vars = { '--cream':own(el.color, '#ffffff'), '--q':`calc(var(--u) * ${(el.fs / FS_1PX[el.type] / 10.8).toFixed(5)})`, ...LOOK[el.type](el),
        '--face':face && fontCss(face), '--face-sign':face && fontCss(face) };
      for(const k of ['--ra', '--body', '--cream', '--q', '--face', '--face-sign']) if(vars[k]) css(this.c, k, vars[k]); else if(this.c._css?.[k]){ delete this.c._css[k]; this.c.style.removeProperty(k); }
      this.refresh();
    }
    // Описание изменилось: собрать вид, если он другой, и разложить тексты. again: пришёл шрифт, все надписи меряются заново
    refresh(again){
      const el = this.el, spin = spinOf(el), d = this.d = describe(el, spin);
      const solid = el.d3 && (d.view === 'entry' && el.to && el.tv || IN_3D[d.view]); if(solid && this.solid(spin, solid)) d.view = solid + '3d';   // tv: под какой вид идёт сбор
      this.live = spin.live; this.spinAt = spin.live ? spin.at : 0;
      if(this.view !== d.view) this.build(d.view);
      if(this.play.whole){ try{ this.play.update(el, d, again); this.wake(); }catch(e){ drop3d(e); } return; }
      if(again) this.title = this.lineHtml = null;
      this.printLine(d.line);
      const name = this.g.querySelector('.gm-name'), logo = picture(d.logo); name.querySelector('img')?.remove(); if(logo) name.prepend(logo);
      this.printPaper(d.paper?.() || [], again);
      css(this.c, '--re', d.win?.c || 'var(--ra)');
      this.play.update(el, d, again);
      this.wake();
    }
    // Рисовать ли в объёме. Начатая прокрутка доигрывает в том виде, в каком началась: файлы могли прийти посреди неё
    solid(spin, name){
      if(solid3d.off) return false; if(!solid3d.ready[name]) load3d(name);
      if(spin.live && this.spinAt === spin.at && (solid3d.slow || spin.t < spin.fx)) return this.view === name + '3d';
      return !!solid3d.ready[name] && !solid3d.slow;
    }
    // Прокрутка шла рывками (у OBS выключено ускорение или ПК слабый): следующая будет плоской
    watch(gaps){ gaps.sort((a, b) => a - b); if(gaps.length > 15 && gaps[gaps.length >> 1] > SLOW_MS && !document.hidden) solid3d.slow = true; }
    build(view){
      this.view = view; this.title = this.lineHtml = this.paperHtml = null;
      this.g = mk('gm v-' + view);
      if(view.endsWith('3d')){ this.g.classList.add('v-solid'); this.c.replaceChildren(this.g); css(this.c, '--lift', '0px'); this.play = VIEWS[view](this.g); return; }
      this.play = VIEWS[view](this.g);
      this.paper = mk('gm-paper'); this.g.append(mk('gm-slot', this.paper));
      this.lamps = [...this.g.querySelectorAll('.gm-lamp')]; this.c.replaceChildren(this.g);
    }
    printLine({ label, text, tag }){
      const next = mk('', [label && mk('', label, 'small'), mk('gm-fit', text, 'b'), tag && mk('gm-tag', tag, 'small')]);
      if(this.lineHtml === next.innerHTML) return;
      this.lineHtml = next.innerHTML; const n = this.g.querySelector('.gm-line'); n.replaceChildren(...next.childNodes); fit(n.querySelector('b'), FIT.line);
    }
    printPaper(kids, again){
      const next = mk('', kids), same = this.paperHtml === next.innerHTML; if(same && !again) return;
      if(!same) this.slidAt = performance.now();   // на сборе новая бумага выезжает заново
      this.paperHtml = next.innerHTML; this.paper.replaceChildren(...next.childNodes);
      for(const n of this.paper.querySelectorAll('.gm-fit')) fit(n, FIT[n.tagName]);
      this.liftFor = null;
    }

    // Десять раз в секунду: эффект победы, часы и проверка, не пора ли ожить
    tick(el){
      this.el = el;
      const spin = spinOf(el);
      if(spin.live && this.wonAt !== spin.at && spin.t >= spin.fx){ this.wonAt = spin.at; const half = el.type === 'raffle' && el.st > 0 && el.st === el.spinAt; if(spin.t < spin.fx + 4000 && !half) GiveFx.win(el); }
      if(!this.c._loop && this.rest !== this.restKey(spin)) this.wake();
    }
    // Всё, от чего зависит кадр покоя: пока это то же самое, рисовать незачем
    restKey(spin){
      const el = this.el, until = el.type !== 'raffle' ? 0 : el.phase === 'collect' ? el.closeAt : spin.live && !el.ok ? el.cUntil : 0, left = until - nowMs();
      return [spin.live, spin.done, spin.live && window[FREEZE[el.type]], until && Math.max(0, Math.ceil(left / 1000)), el.n, this.c.offsetWidth, STREAM_LANG].join('|');
    }
    wake(){
      if(this.c._loop || offAir(this.c)) return;   // спрятанную машину разбудит tick или paint, когда её покажут
      this.c._loop = true; this.rest = null; let last = 0; const gaps = [];
      const loop = ts => {
        if(!this.c.isConnected || offAir(this.c)){ this.c._loop = false; return; }
        const moving = this.draw(last ? Math.min(0.05, (ts - last) / 1000) : 0.016); if(last && this.play.whole) gaps.push(ts - last); last = ts;
        if(moving) return requestAnimationFrame(loop);
        this.watch(gaps);
        this.c._loop = false; this.g.classList.remove('run'); this.rest = this.restKey(spinOf(this.el));
      };
      requestAnimationFrame(loop);
    }

    // Один кадр. true: следующий будет другим
    draw(dt = 0){
      const el = this.el, spin = spinOf(el), now = nowMs(); if(spin.live !== this.live) this.refresh();
      const ph = !spin.live ? (el.type === 'case' ? 'gone' : this.view === 'entry' ? 'entry' : 'idle') : spin.done ? 'result' : 'spin';
      if(this.c.dataset.ph !== ph) this.c.dataset.ph = ph;
      if(ph === 'gone') return false;
      const q = this.g.offsetWidth / 680; if(!q) return false;
      const busy = spin.live && spin.t < spin.paper + SETTLE_MS && window[FREEZE[el.type]] == null;
      if(busy) this.g.classList.add('run');   // свои слои у движущихся деталей только на время движения
      this.heard = hear(el, spin, this.heard);
      if(this.play.whole){ let alive = false; try{ alive = this.play.frame({ t:spin.t, live:spin.live, q }); }catch(e){ drop3d(e); } return busy || alive; }
      const playing = this.play.frame({ el, d:this.d, t:spin.t, live:spin.live, now, q, dt });
      this.drawSign(el, spin, now); const sliding = this.drawPaper(el, spin, now, q);
      return busy || playing || sliding;
    }
    // Вывеска: название, а у кейса в свой момент «УХХ!» и «Перекрут». Лампочки: на сборе это часы, на прокрутке бегут, на итоге горят все
    drawSign(el, spin, now){
      const moment = spin.live ? momentOf(el, spin.t) : '';
      if((this.c.dataset.moment || '') !== moment) this.c.dataset.moment = moment;
      const title = momentText(el, moment) || this.d.title;
      if(this.title !== title){ this.title = title; const n = this.g.querySelector('.gm-sign b'); n.textContent = title; fit(n, FIT.sign); }
      const step = Math.floor(spin.t / LAMP_MS), left = el.phase === 'collect' && el.closeAt ? clamp((el.closeAt - now) / (el.secs * 1000)) : null;
      const lit = moment ? () => step % 2 === 0 : spin.done ? () => true : spin.live ? i => mod(i - step, 4) < 2 : left != null ? i => i < Math.ceil(left * LAMPS) : i => i % 2 === 0;
      this.lamps.forEach((n, i) => { const on = lit(i); if(n._on !== on){ n._on = on; n.classList.toggle('on', on); } });
    }
    // Бумага: на сборе выезжает из щели под машиной, итог ложится билетом поверх машины, а машина под ним сереет.
    // true, пока движется
    drawPaper(el, spin, now, q){
      const entry = this.view === 'entry', show = entry || spin.done;
      const p = !show ? 0 : entry ? span(performance.now(), this.slidAt, SLIDE_MS) : span(spin.t, spin.paper, SLIDE_MS);
      this.g.classList.toggle('over', show && !entry);
      css(this.g, '--dim', entry ? '0' : smooth(p).toFixed(3));
      css(this.paper, 'visibility', show ? 'inherit' : 'hidden');
      if(!show){ css(this.c, '--lift', '0px'); this.liftFor = null; return false; }
      const ask = this.paper.querySelector('.ask');
      if(ask){ const text = askText(el, now); ask.hidden = !text; say(ask, text); ask.classList.toggle('ok', !!el.ok); }
      const size = this.paper.offsetHeight + '|' + q + '|' + entry;
      if(this.liftFor !== size){ this.liftFor = size; css(this.c, '--lift', `${-this.liftNeeded(el, q, entry).toFixed(1)}px`); }
      css(this.paper, 'opacity', entry ? '1' : clamp(p * 3).toFixed(2));
      css(this.paper, 'transform', entry ? `translateY(${(-102 * (1 - easeOut(p))).toFixed(1)}%)` : `scale(${(0.7 + 0.3 * back(p)).toFixed(3)})`);
      return entry && p < 1;
    }
    // На сколько приподнять машину, чтобы бумага не ушла за край стрима (отрицательное: опустить)
    liftNeeded(el, q, below){
      const H = q * 1080 * FS_1PX[el.type] / el.fs, half = this.g.offsetHeight / 2, paper = this.paper.offsetHeight;
      const middle = (el.type === 'case' ? 50 : el.y) / 100 * H;
      if(below) return clamp(middle + half + paper - H, 0, Math.max(0, middle - half));
      return middle - clamp(middle, paper / 2, Math.max(paper / 2, H - paper / 2));
    }
  }

  // Шрифты машины: Onest и Unbounded. Берутся один раз, когда на экране появился первый розыгрыш; подпись не ждёт их, а
  // раскладывается заново, когда они придут (так же и свой шрифт из Hudini Host)
  let facesAsked = false;
  function loadFaces(){
    if(facesAsked) return; facesAsked = true;
    document.fonts.addEventListener('loadingdone', () => { for(const c of document.querySelectorAll('.gm-host')) c._gm.refresh(true); });
    if([...document.fonts].some(f => f.family.includes('Onest'))) return;   // страница привезла их сама
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'https://fonts.googleapis.com/css2?family=Onest:wght@600..900&family=Unbounded:wght@800&display=swap';
    document.head.append(link);
  }

  // ================== ЗВУК ==================
  // Синтез без сэмплов: металлические щелчки из резонансов, суб-удары, подъём на фильтре, реверберация свёрткой.
  // Свой звук на любой момент модератор ставит в пульте, тогда синтез для этого момента молчит.
  const A = { ctx:null, muted:false };
  const files = new Set();   // свои звуки кейса, чтобы «остановить звуки» их тоже глушила
  function ac(vol){
    if(!A.ctx){
      try{ A.ctx = new AudioContext(); }catch{ return null; }
      chain(A.ctx);
    }
    if(A.ctx.state === 'suspended') A.ctx.resume();
    A.out.gain.value = A.muted ? 0 : vol * masterVol() * 0.62;
    return A.ctx;
  }
  function chain(x){
      A.out = x.createGain(); A.comp = x.createDynamicsCompressor(); A.comp.threshold.value = -14; A.comp.ratio.value = 3.5; A.comp.attack.value = 0.004; A.comp.release.value = 0.18;
      // мягкий потолок (tanh), чтобы удары не хрипели в OBS: пик не выше −1.3 дБ
      A.lim = x.createWaveShaper(); const cv = new Float32Array(2049); for(let i = 0; i < cv.length; i++){ const v = i / 1024 - 1; cv[i] = Math.tanh(v * 1.4) / Math.tanh(1.4) * 0.86; } A.lim.curve = cv; A.lim.oversample = '2x';
      A.post = x.createGain(); A.post.gain.value = 0.6;   // компрессор сам добавляет громкости: снимаем её до лимитера
      A.out.connect(A.comp).connect(A.post).connect(A.lim).connect(x.destination);
      // стерео-импульс зала: шум с затуханием и потемнением хвоста
      const len = x.sampleRate * 2.6 | 0, ir = x.createBuffer(2, len, x.sampleRate);
      for(let ch = 0; ch < 2; ch++){ const d = ir.getChannelData(ch); let lp = 0; for(let i = 0; i < len; i++){ const k = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.9 - k * 0.75); d[i] = lp * Math.pow(1 - k, 3.2) * (i < 80 ? i / 80 : 1); } }
      A.rev = x.createConvolver(); A.rev.buffer = ir; A.revIn = x.createGain(); A.revIn.gain.value = 0.9; A.revIn.connect(A.rev).connect(A.out);
      const nb = x.createBuffer(1, x.sampleRate * 2, x.sampleRate), nd = nb.getChannelData(0); for(let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; A.noise = nb;
  }
  // Прослушка без стрима: schedule() расставляет звуки по времени, на выходе WAV
  async function offlineWav(dur, vol, schedule){
    const sr = 44100, x = new OfflineAudioContext(2, sr * dur | 0, sr), keep = A.ctx;
    A.ctx = x; chain(x); A.out.gain.value = vol * 0.62;
    schedule();
    const buf = await x.startRendering(); A.ctx = keep; if(keep) chain(keep); else { A.out = null; }
    const n = buf.length, out = new DataView(new ArrayBuffer(44 + n * 4)), L = buf.getChannelData(0), R = buf.getChannelData(1);
    const w = (o, str) => { for(let i = 0; i < str.length; i++) out.setUint8(o + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
    out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 4, true);
    for(let i = 0; i < n; i++){ out.setInt16(44 + i * 4, clamp(L[i], -1, 1) * 32767, true); out.setInt16(46 + i * 4, clamp(R[i], -1, 1) * 32767, true); }
    return new Blob([out.buffer], { type:'audio/wav' });
  }
  function voice(dest, send){ const x = A.ctx, g = x.createGain(); g.connect(dest || A.out); if(send){ const s = x.createGain(); s.gain.value = send; g.connect(s).connect(A.revIn); } return g; }
  function env(g, t0, a, peak, d, curve){ const p = g.gain; p.cancelScheduledValues(t0); p.setValueAtTime(0.0001, t0); p.linearRampToValueAtTime(peak, t0 + a); p.exponentialRampToValueAtTime(0.0001, t0 + a + d); }
  function noise(t0, dur, filt, out){ const x = A.ctx, s = x.createBufferSource(); s.buffer = A.noise; s.loop = true; s.loopStart = Math.random(); s.connect(filt); filt.connect(out); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05); return s; }
  function osc(type, f, t0, dur, out){ const o = A.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0); o.connect(out); o.start(t0); o.stop(t0 + dur + 0.05); return o; }
  function bp(f, q){ const b = A.ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; return b; }
  function lp(f, q){ const b = A.ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q || 0.7; return b; }
  function hp(f, q){ const b = A.ctx.createBiquadFilter(); b.type = 'highpass'; b.frequency.value = f; b.Q.value = q || 0.7; return b; }
  function pan(v){ const p = A.ctx.createStereoPanner(); p.pan.value = v; return p; }

  const SFX = {
    in(t0){   // свист подлёта, удар посадки и дребезг металла
      const x = A.ctx, land = t0 + 1.25;
      const g = voice(null, 0.35), pn = pan(-0.8); pn.connect(g); const f = bp(300, 1.3);
      f.frequency.setValueAtTime(260, t0); f.frequency.exponentialRampToValueAtTime(2200, t0 + 0.9); f.frequency.exponentialRampToValueAtTime(500, land);
      pn.pan.linearRampToValueAtTime(0.4, land);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.55, t0 + 0.85); g.gain.exponentialRampToValueAtTime(0.0001, land + 0.1);
      noise(t0, 1.4, f, pn);
      SFX.thud(land);
    },
    thud(t0){
      const g = voice(null, 0.2); env(g, t0, 0.004, 0.95, 0.5); const o = osc('sine', 95, t0, 0.6, g); o.frequency.exponentialRampToValueAtTime(36, t0 + 0.35);
      const g2 = voice(null, 0.15); env(g2, t0, 0.002, 0.6, 0.14); noise(t0, 0.2, lp(500), g2);
      [[2800, 0.03], [3650, 0.075], [5100, 0.12], [4300, 0.17]].forEach(([fq, d]) => { const gg = voice(null, 0.4); env(gg, t0 + d, 0.001, 0.14, 0.06); noise(t0 + d, 0.08, bp(fq, 14), gg); });
    },
    tense(t0, dur = 2.6){   // подъём: пилы под открывающимся фильтром, шипение и ускоряющееся сердцебиение
      const x = A.ctx, end = t0 + dur;
      const g = voice(null, 0.3); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.22, end - 0.05); g.gain.linearRampToValueAtTime(0.0001, end);
      const f = lp(180, 7); f.frequency.setValueAtTime(180, t0); f.frequency.exponentialRampToValueAtTime(3200, end); f.connect(g);
      for(const [fq, de] of [[55, 0], [55.4, 0.2], [82.5, -0.15], [110.6, 0.1]]){ const o = osc('sawtooth', fq, t0, dur, f); o.detune.value = de * 100; o.frequency.exponentialRampToValueAtTime(fq * 1.5, end); }
      const gn = voice(null, 0.4); gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(0.13, end - 0.03); gn.gain.linearRampToValueAtTime(0.0001, end);
      const h = hp(900, 1); h.frequency.setValueAtTime(900, t0); h.frequency.exponentialRampToValueAtTime(7000, end); noise(t0, dur, h, gn);
      let tt = t0 + 0.15, step = 0.62;
      while(tt < end - 0.1){ for(const [d, a] of [[0, 0.55], [0.13, 0.35]]){ const hb = voice(null, 0.05); env(hb, tt + d, 0.006, a, 0.16); const o = osc('sine', 62, tt + d, 0.2, hb); o.frequency.exponentialRampToValueAtTime(42, tt + d + 0.15); } tt += step; step = Math.max(0.24, step * 0.86); }
    },
    lock(t0, k = 1){   // защёлка: щелчок пружины, звон металла, глухой стук
      const g = voice(null, 0.3); env(g, t0, 0.0008, 0.7, 0.03); noise(t0, 0.05, bp(3300 * k, 6), g);
      [[1870, 0.11, 0.1], [2930, 0.08, 0.08], [4410, 0.05, 0.06], [6020, 0.03, 0.05]].forEach(([fq, d, a]) => { const gg = voice(null, 0.45); env(gg, t0, 0.001, a, d); osc('sine', fq * k, t0, d + 0.05, gg); });
      const gl = voice(null, 0.1); env(gl, t0 + 0.004, 0.002, 0.45, 0.07); osc('triangle', 150 * k, t0, 0.1, gl);
    },
    open(t0){   // крышка: суб-удар, взрыв воздуха и светлый аккорд в зале
      const g = voice(null, 0.25); env(g, t0, 0.005, 1, 1.25); const o = osc('sine', 64, t0, 1.4, g); o.frequency.exponentialRampToValueAtTime(27, t0 + 0.9);
      const gn = voice(null, 0.35); env(gn, t0, 0.003, 0.7, 0.8); const f = lp(2600, 1); f.frequency.setValueAtTime(2600, t0); f.frequency.exponentialRampToValueAtTime(260, t0 + 0.8); noise(t0, 0.9, f, gn);
      const ga = voice(null, 0.6); env(ga, t0 + 0.02, 0.05, 0.18, 1.6); noise(t0, 1.8, hp(4000), ga);
      [880, 1108.73, 1318.51, 1661.22, 2217.46].forEach((fq, i) => { const gg = voice(null, 1.1); env(gg, t0 + 0.04 + i * 0.03, 0.12, 0.045, 2.4); const oo = osc('sine', fq, t0, 2.8, gg); const l = A.ctx.createOscillator(), lg = A.ctx.createGain(); l.frequency.value = 5 + i; lg.gain.value = fq * 0.004; l.connect(lg).connect(oo.frequency); l.start(t0); l.stop(t0 + 2.8); });
    },
    tick(t0, p){   // щелчок ленты: короткий, чуть разный по высоте
      const g = voice(null, 0.06); env(g, t0, 0.0006, 0.2 + p * 0.05, 0.022);
      const f = hp(800); f.connect(g); osc('square', 1450 + Math.random() * 120, t0, 0.04, f);
      const gn = voice(null, 0); env(gn, t0, 0.0005, 0.12, 0.008); noise(t0, 0.02, hp(3000), gn);
    },
    creep(t0){   // «почти-почти»: тихое нарастание, пока лента ползёт
      const g = voice(null, 0.5); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.75);
      const f = bp(400, 3); f.frequency.setValueAtTime(400, t0); f.frequency.exponentialRampToValueAtTime(2400, t0 + 1.6); noise(t0, 1.8, f, g);
      const g2 = voice(null, 0.3); g2.gain.setValueAtTime(0.0001, t0); g2.gain.exponentialRampToValueAtTime(0.06, t0 + 1.4); g2.gain.linearRampToValueAtTime(0.0001, t0 + 1.7);
      osc('sine', 220, t0, 1.8, g2).frequency.exponentialRampToValueAtTime(440, t0 + 1.6);
    },
    bell(t0, f, a, d){   // FM-колокол
      const x = A.ctx, g = voice(null, 0.9); env(g, t0, 0.003, a, d);
      const c = osc('sine', f, t0, d + 0.1, g), m = x.createOscillator(), mg = x.createGain();
      m.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2.2, t0); mg.gain.exponentialRampToValueAtTime(f * 0.05, t0 + d * 0.6);
      m.connect(mg).connect(c.frequency); m.start(t0); m.stop(t0 + d + 0.1);
    },
    pad(t0, notes, dur, a, cut){   // подушка: расстроенные пилы под фильтром
      const g = voice(null, 0.8); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(a, t0 + 0.25); g.gain.setValueAtTime(a, t0 + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      const f = lp(cut, 1.2); f.frequency.setValueAtTime(cut * 0.4, t0); f.frequency.exponentialRampToValueAtTime(cut, t0 + 0.6); f.connect(g);
      for(const n of notes) for(const de of [-9, 0, 8]){ const o = osc('sawtooth', n, t0, dur, f); o.detune.value = de; }
    },
    up(t0){   // «перекрут»: короткий подъём, удар и колокольчики
      SFX.tense(t0, 1.1); SFX.thud(t0 + 1.1);
      SFX.bell(t0 + 1.1, 880, 0.14, 1.4); SFX.bell(t0 + 1.18, 1318.51, 0.12, 1.4); SFX.bell(t0 + 1.26, 1760, 0.1, 1.6);
    },
    win(t0, r){
      const big = r >= 5, gold = r === 6;
      if(big){ const g = voice(null, 0.3); env(g, t0, 0.004, 1, gold ? 2 : 1.4); const o = osc('sine', 70, t0, 2.2, g); o.frequency.exponentialRampToValueAtTime(30, t0 + 1.2);
        const gn = voice(null, 0.5); env(gn, t0, 0.002, 0.5, 1); noise(t0, 1.1, lp(1800), gn); }
      const base = gold ? [587.33, 739.99, 880, 1174.66] : big ? [523.25, 659.25, 783.99, 1046.5] : r >= 3 ? [493.88, 622.25, 739.99] : [440, 554.37, 659.25];
      base.forEach((f, i) => SFX.bell(t0 + i * (big ? 0.09 : 0.06), f, big ? 0.16 : 0.12, big ? 2.6 : 1.6));
      if(r >= 3) SFX.pad(t0 + 0.05, base.slice(0, 3).map(f => f / 2), gold ? 4.2 : big ? 3.2 : 2.2, gold ? 0.07 : 0.05, gold ? 2600 : 1900);
      if(gold) for(let i = 0; i < 26; i++){ const tt = t0 + 0.35 + i * 0.07 + Math.random() * 0.04; SFX.bell(tt, 2000 + Math.random() * 3200, 0.03, 0.5); }
      else if(big) for(let i = 0; i < 12; i++) SFX.bell(t0 + 0.3 + i * 0.08, 1800 + Math.random() * 2400, 0.025, 0.4);
    },
    // капсулы и колесо
    ticket(t0){   // билет снизу вверх и щелчок приёмника
      const g = voice(null, 0.3), pn = pan(0); pn.connect(g); const f = bp(300, 1.2);
      f.frequency.setValueAtTime(260, t0); f.frequency.exponentialRampToValueAtTime(2800, t0 + 0.7);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.85);
      noise(t0, 0.9, f, pn); SFX.lock(t0 + 0.8, 1.15);
    },
    shake(t0, dur){   // гул, который растёт, и частые стуки капсул друг о друга
      const end = t0 + dur, g = voice(null, 0.2); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.32, end - 0.2); g.gain.linearRampToValueAtTime(0.0001, end);
      const f = lp(120, 1.5); f.frequency.setValueAtTime(120, t0); f.frequency.exponentialRampToValueAtTime(900, end); noise(t0, dur, f, g);
      let tt = t0 + 0.1, gap = 0.16;
      while(tt < end - 0.05){
        const k = (tt - t0) / dur, gg = voice(null, 0.35); env(gg, tt, 0.0008, 0.1 + k * 0.12, 0.05);
        const o = osc('triangle', 900 + Math.random() * 1300, tt, 0.07, gg); o.frequency.exponentialRampToValueAtTime(500 + Math.random() * 300, tt + 0.05);
        const gn = voice(null, 0.2); env(gn, tt, 0.0005, 0.12, 0.03); noise(tt, 0.04, bp(2500 + Math.random() * 2000, 8), gn);
        gap = Math.max(0.03, gap * (0.965 + Math.random() * 0.02)); tt += gap * (0.6 + Math.random() * 0.8);
      }
    },
    drop(t0){   // капсула падает в лоток и пару раз подпрыгивает
      SFX.thud(t0);
      [[0.16, 0.45], [0.27, 0.25], [0.34, 0.12]].forEach(([d, a]) => { const gg = voice(null, 0.15); env(gg, t0 + d, 0.002, a, 0.12); osc('sine', 150, t0 + d, 0.15, gg).frequency.exponentialRampToValueAtTime(55, t0 + d + 0.1); });
    },
    pop(t0){   // капсула раскрывается: треск, хлопок воздуха и звон
      const g = voice(null, 0.3); env(g, t0, 0.002, 0.7, 0.3); const f = bp(2600, 1.3); f.frequency.setValueAtTime(2600, t0); f.frequency.exponentialRampToValueAtTime(280, t0 + 0.22); noise(t0, 0.34, f, g);
      const g2 = voice(null, 0.2); env(g2, t0, 0.003, 0.8, 0.3); osc('sine', 320, t0, 0.35, g2).frequency.exponentialRampToValueAtTime(90, t0 + 0.25);
      SFX.bell(t0 + 0.05, 1318.51, 0.1, 1.2); SFX.bell(t0 + 0.12, 1760, 0.08, 1.2);
    },
    paper(t0){   // бумажка выезжает
      const g = voice(null, 0.2); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.28, t0 + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      const f = hp(400, 0.7); f.frequency.setValueAtTime(400, t0); f.frequency.linearRampToValueAtTime(2600, t0 + 0.35); noise(t0, 0.55, f, g);
    },
    spin(t0, dur){   // колесо: свист, который затухает вместе с вращением
      const g = voice(null, 0.3); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      const f = bp(500, 1.4); f.frequency.setValueAtTime(700, t0); f.frequency.exponentialRampToValueAtTime(260, t0 + dur); noise(t0, dur, f, g);
      SFX.thud(t0);
    },
  };
  // Редкость приза колеса и капсул по его шансу: чем реже, тем торжественнее звук
  const rankOf = ch => ch >= 0.3 ? 2 : ch >= 0.15 ? 3 : ch >= 0.06 ? 4 : ch >= 0.02 ? 5 : 6;

  // Звуки прокрутки по времени: [имя, мс от начала, параметр]. У ленты только щелчки, фанфары победы играет виджет
  const TRACK = {
    raffle: () => [],
    case(el){
      const T = caseT(el), list = [['in', 0], ['tense', T.land + 150, (T.open - T.land - 150) / 1000], ['lock', T.lock1, 1], ['lock', T.lock2, 1.12], ['open', T.open]];
      if(caseKind(el) === 'bait') list.push(['tense', T.reel + T.reelDur * 0.66, T.reelDur * 0.2 / 1000], ['creep', T.reel + T.reelDur * 0.78]);
      if(T.up) list.push(['up', T.up]);
      return [...list, ['win', T.reveal, caseItems(el)[caseWinIdx(el)]?.r ?? 2]];
    },
    roulette(el){
      const dur = rouDur(el), rank = rankOf(rouChance(el)), win = at => el.wsnd ? [] : [['win', at, rank]];   // свой звук победы играет виджет
      if(el.view === 'wheel') return [['spin', 0, dur * 0.85 / 1000], ...win(dur)];
      return [['ticket', 0], ['shake', 1140, (CAPS_T.shakeEnd - 1140) / 1000], ['drop', CAPS_T.drop], ['pop', CAPS_T.open], ...win(CAPS_T.open + 120), ['paper', CAPS_T.paper]];
    },
  };
  // Что сейчас под стрелкой, пока лента или колесо идут: { i, p }, p — доля пути
  function passing(el, t){
    const during = (from, dur, i) => t >= from && t < from + dur ? { i:i(), p:(t - from) / dur } : null, at = pos => Math.floor(pos + 0.5);
    if(el.type === 'raffle') return during(rafOpen(el), RAFFLE_SPIN, () => at(rafPos(el, t)));
    if(el.type === 'case') return during(CASE_T.reel, CASE_T.reelDur, () => at(casePos(el, t))) || (el.reel2.length ? during(caseT(el).reel2, CASE_2.dur, () => at(casePos2(el, t))) : null);
    if(el.view !== 'wheel') return null;
    return during(0, rouDur(el), () => { const th = mod(-wheelAngle(el, t), TAU); return rouSegs(el.segs).findIndex(s => th >= s.start && th < s.start + s.span); });
  }
  // Что из прокрутки уже прозвучало; звуки прошлых моментов не догоняем. Возвращает память до следующего кадра
  function hear(el, spin, was){
    if(!spin.live) return null;
    const fresh = was?.at !== spin.at, m = fresh ? { at:spin.at, done:new Set(), under:null } : was, now = passing(el, spin.t);
    const step = now && m.under != null && now.i !== m.under; m.under = now ? now.i : null;
    if(step) GiveFx.tick(el);
    if(!GiveFx.hears(el) || el.type === 'raffle') return m;
    if(fresh) A.muted = false;   // новая прокрутка снова со звуком
    const x = ac(el.vol); if(!x) return m;
    if(step) sound(el, 'tick', x.currentTime, now.p);
    TRACK[el.type](el).forEach(([name, at, arg], i) => {
      if(spin.t < at - 30 || m.done.has(i)) return;
      m.done.add(i); if(spin.t - at < 350) sound(el, name, x.currentTime + Math.max(0, (at - spin.t) / 1000), arg);
    });
    return m;
  }
  // Свой звук на момент кейса заменяет встроенный
  function sound(el, name, t0, arg){ const file = el.snd?.[name]; if(file) playFile(file, el.vol); else SFX[name](t0, arg); }
  function playFile(src, vol){
    const u = resolveSrc(src); if(!u || A.muted) return;
    const a = new Audio(u); a.volume = Math.min(1, vol * masterVol()); files.add(a); a.addEventListener('ended', () => files.delete(a)); a.play().catch(() => {});
  }
  function silence(){ A.muted = true; if(A.out) A.out.gain.value = 0; for(const a of files) a.pause(); files.clear(); }
  function renderWav(el){
    const track = TRACK[el.type](el), end = Math.max(SPIN[el.type](el).fx, ...track.map(e => e[1]));
    return offlineWav((end + 5000) / 1000, el.vol ?? 0.8, () => {
      for(const [name, at, arg] of track) SFX[name](at / 1000, arg);
      for(let ms = 0, last = null; ms < end; ms += 4){ const now = passing(el, ms); if(now && last && now.i !== last.i) SFX.tick(ms / 1000, now.p); last = now; }
    });
  }

  const machine = c => c._gm ||= new Machine(c);
  window.Giveaway = { paint:(c, el) => machine(c).paint(el), tick:(c, el) => machine(c).tick(el), draw:c => machine(c).draw(), silence, renderWav,
    loadToys:(name = 'caps') => load3d(name), toysReady:() => !!solid3d.ready.caps };   // модельки призов для пульта
})();
