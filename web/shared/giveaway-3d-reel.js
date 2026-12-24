// Лента в объёме: барабан с бумажными билетами. На сборе билеты прилетают по одному, вместе со зрителями, потом рычаг
// запускает барабан, а билет, который встал под стрелки, снимается и раскрывается. Общее для всех машин в giveaway-3d.js.
(function(){
  'use strict';
  const { Scene, clamp, span, mix, smooth, easeOut, back, hump, sheet, isLight, project, turn, lit, fitFont, clip, unfold, PAPER, INK, TRAY } = Giveaway3D.parts;
  // Барабан: билетов по кругу, угол одного, радиус, высота и глубина оси; размер билета
  const N = 12, STEP = Math.PI * 2 / N, A = 1.9, CY = 5.62, CZ = 0.1, W = 4.9, H = 2 * A * Math.tan(STEP / 2) - 0.1, SPLIT = 5;
  const DARK = '#1c1226', EMPTY_INK = '#a98fd0', RED = '#d63a26', TW = 1024, TH = Math.round(TW * H / W);
  const mod = (a, n) => ((a % n) + n) % n;
  // После остановки: билет выдвигается, переворачивается и становится бумагой, которая раскрывается на поддоне
  const PULL = 160, TURN = 380, PAPER_AT = 700, REST = PAPER_AT + 1000;
  // Сбор: полёт билета, поворот барабана на один билет до посадки, пауза между билетами и сколько их летит из одной пачки
  const FLY = 560, LEAD = 330, STEP_MS = 180, GAP = 230, BURST = 8, SHAKE = 260;

  // место на барабане: u билетов выше стрелок, lift от барабана
  const onDrum = (u, lift = 0) => ({ at:[0, CY + Math.sin(u * STEP) * (A + lift), CZ + Math.cos(u * STEP) * (A + lift)], turn:[-u * STEP, 0, 0], size:1 });
  const pointOf = ({ at, turn:a, size }) => (x, y) => { const p = turn([x * W / 2 * size, y * H / 2 * size, 0], ...a); return project(p[0] + at[0], p[1] + at[1], p[2] + at[2]); };

  // свет на билете в воздухе: какой стороной он повёрнут к лампе
  const FRONT = lit([0, 0, 1]);
  function lamp({ turn:a }){ const n = turn([0, 0, 1], ...a), l = Math.min(1, lit(n[2] < 0 ? n.map(v => -v) : n) / FRONT); return `rgb(${[253, 241, 226].map(v => Math.round(v * (0.4 + 0.6 * l)))})`; }

  // билет зрителя летит сбоку и прижимается к барабану. f 0…1, side: с какой стороны
  function flying(f, side){
    const near = smooth(span(f, 0.1, 0.72)), away = 1 - near, place = onDrum(0, 0.02 + 0.85 * (1 - span(f, 0.8, 0.2) ** 2));
    place.at[0] = side * 4 * (1 - easeOut(span(f, 0, 0.7))); place.at[1] += hump(f) * 0.9 * away - 1.1 * away; place.at[2] += 5.2 * away;
    place.turn = [-0.45 * hump(near), side * 0.7 * away, side * -0.5 * away]; place.size = mix(0.5, 1, near); return { place, near };
  }
  // билет победителя через t мс после остановки, потом он же раскрытой бумагой
  function pulled(t){
    const out = back(span(t, PULL, TURN - PULL), 2), over = span(t, TURN, PAPER_AT - TURN);
    return { over, place:{ at:[0, mix(CY, 5, over), CZ + A + 0.02 + out * 1.2 + over * 1.3], turn:[smooth(over) * Math.PI * 1.5, 0, 0], size:mix(1, 0.62, over * over) } };
  }
  const paperAt = p => unfold(p, [0, 5 - TRAY, CZ + A + 2.5]);

  // s: общее из giveaway-3d.js и item(k) билет ленты { n, c }, pos(t) место барабана, open и stop начало и конец прокрутки,
  // last ники последних участников, n сколько их, wanted надпись пустого места, stands приз стоит с самого начала
  class Reel extends Scene{
    constructor(canvas){ super(canvas, 'reel'); this.flights = []; this.prints = new Map(); }
    end(){ return this.s.stop + REST; }
    resized(k){ const [, , w, h] = this.map.light; this.drum = sheet(w * k, h * k); this.moment = sheet(w * k, h * k); }
    renew(){
      const { s } = this, look = s.face + s.paper; if(this.look !== look){ this.look = look; this.prints.clear(); }
      if(this.id !== s.id || s.spin || s.n < this.n) this.flights = []; else if(s.n > this.n) this.arrive(s.n - this.n);
      this.id = s.id; this.n = s.n;
      this.counter = null;
    }
    // новые участники: билеты летят друг за другом, при наплыве только последние
    arrive(count){
      const now = performance.now(), busy = this.flights.filter(f => now < f + FLY), start = Math.max(now, (busy.at(-1) ?? -Infinity) + GAP);
      this.flights = [...busy, ...Array.from({ length:count }, (_, i) => start + i * GAP)].slice(-BURST);
    }
    alive(){ if(this.flights.length && performance.now() > this.flights.at(-1) + FLY + SHAKE) this.flights = []; return this.flights.length > 0; }

    // ---------- билеты ----------
    // билет под номером k во время сбора: seated уже на барабане; он лежит поверх того, что был здесь круг назад
    waiting(k, seated){ while(k >= seated) k -= N; return k < 0 ? null : this.s.last[this.s.last.length - this.n + k] || null; }
    ticketPrint(item){
      const key = item ? item.n + item.c : ''; if(this.prints.has(key)) return this.prints.get(key);
      const c = sheet(TW, TH), x = c.getContext('2d'), paper = this.s.paper || PAPER; x.textBaseline = 'middle';
      if(item){
        x.fillStyle = paper; x.fillRect(0, 0, TW, TH); x.fillStyle = item.c; x.fillRect(TW * 0.86, 0, TW * 0.14, TH); x.fillStyle = isLight(paper) ? INK : PAPER;
        fitFont(x, item.n, this.s.face, 850, 126, TW * 0.77, 60); x.fillText(clip(x, item.n, TW * 0.77), 44, TH * 0.54);
      }else{
        x.fillStyle = DARK; x.fillRect(0, 0, TW, TH); x.strokeStyle = x.fillStyle = EMPTY_INK; x.lineWidth = 6; x.setLineDash([26, 18]); x.beginPath(); x.roundRect(24, 20, TW - 48, TH - 40, 18); x.stroke();
        if(this.s.wanted){ x.textAlign = 'center'; fitFont(x, this.s.wanted, this.s.face, 750, 92, TW * 0.8); x.fillText(this.s.wanted, TW / 2, TH * 0.54); }
      }
      if(this.prints.size > 90) this.prints.delete(this.prints.keys().next().value);
      this.prints.set(key, c); return c;
    }
    // билет полосками: у дальнего края он уже, одной картинкой был бы виден перекос
    // light: свет для билета в воздухе; на барабане его даёт снимок
    ticket(x, item, place, { blank, light } = {}){
      const point = pointOf(place), print = blank ? null : this.ticketPrint(item), w = TW / SPLIT;
      for(let i = 0; i < SPLIT; i++){
        const a = i / SPLIT * 2 - 1, b = (i + 1) / SPLIT * 2 - 1, P = point(a, 1), Q = point(b, 1), S = point(a, -1), more = i < SPLIT - 1 ? 14 : 0;
        x.save(); x.transform((Q[0] - P[0]) / w, (Q[1] - P[1]) / w, (S[0] - P[0]) / TH, (S[1] - P[1]) / TH, P[0], P[1]);
        if(print) x.drawImage(print, i * w, 0, w + more, TH, 0, 0, w + more, TH); else{ x.fillStyle = this.s.paper || PAPER; x.fillRect(0, 0, w + more, TH); }
        if(light){ x.globalCompositeOperation = 'multiply'; x.fillStyle = light; x.fillRect(0, 0, w, TH); } x.restore();
      }
    }
    // видимая часть барабана в положении pos; name(k): билет, null пустое место, undefined голый барабан
    drawTickets(x, pos, name){
      x.fillStyle = DARK; x.fillRect(...this.map.light); const near = Math.round(pos);
      for(let k = near - 3; k <= near + 3; k++){ const item = name(k); if(item !== undefined) this.ticket(x, item, onDrum(k - pos)); }
      for(let k = near - 4; k <= near + 3; k++){   // прутья между билетами
        const a = (k + 0.5 - pos) * STEP, r = A / Math.cos(STEP / 2); if(Math.cos(a) < 0.05) continue; const p = [-2.65, 2.65].map(v => project(v, CY + Math.sin(a) * r, CZ + Math.cos(a) * r));
        for(const [dy, width, color] of [[1.2, 6.4, '#3d3a40'], [-0.2, 4.4, '#8d8a8c'], [-1.2, 1.8, '#e9e4dc']]){ x.strokeStyle = color; x.lineWidth = width; x.beginPath(); x.moveTo(p[0][0], p[0][1] + dy); x.lineTo(p[1][0], p[1][1] + dy); x.stroke(); }
      }
    }
    // барабан: билеты, на них свет со снимка белого барабана, он же обрезает то, что закрыто щёками. На ходу кадр смазан
    drawDrum(x, dim, places, name){
      const c = this.drum, y = c.getContext('2d'), m = this.moment.getContext('2d'), { k } = this.kit, box = this.map.light, light = this.kit.layer('light' + dim);
      m.imageSmoothingQuality = 'medium'; m.setTransform(k, 0, 0, k, -box[0] * k, -box[1] * k); y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, c.width, c.height);
      places.forEach((pos, i) => { this.drawTickets(m, pos, name); y.globalAlpha = 1 / (i + 1); y.drawImage(this.moment, 0, 0); }); y.globalAlpha = 1;
      if(dim){ y.globalCompositeOperation = 'saturation'; y.globalAlpha = 0.86; y.fillStyle = '#808080'; y.fillRect(0, 0, c.width, c.height); y.globalAlpha = 1; }
      y.globalCompositeOperation = 'multiply'; y.drawImage(light, 0, 0, c.width, c.height); y.globalCompositeOperation = 'destination-in'; y.drawImage(light, 0, 0, c.width, c.height);
      this.layer(x, c, box);
    }

    // ---------- машина ----------
    // где барабан и какие на нём билеты в этот момент
    drumAt(t){
      const { s } = this;
      if(!s.spin){
        const now = performance.now(), first = this.n - this.flights.length, seated = first + this.flights.filter(f => now >= f + FLY).length;
        return { places:[first - 1 + this.flights.reduce((a, f) => a + smooth(span(now, f + FLY - LEAD, STEP_MS)), 0)], name:k => this.waiting(k, seated) };
      }
      const from = this.n - 1, count = Math.min(6, 1 + Math.round(Math.abs(s.pos(t) - s.pos(t - 16)) * 12)), pulled = t >= s.stop + PULL;
      // начинает с того, что лежало на барабане в конце сбора
      return { places:Array.from({ length:count }, (_, i) => t < s.open ? mix(0, s.pos(0), smooth(t / s.open)) : s.pos(t - i / count * 9)),
        name:k => pulled && k === s.at ? undefined : k <= 3 && this.n && s.last.length ? this.waiting(from + k, this.n) : s.item(k) };
    }
    writeCounter(){
      const text = String(this.n).padStart(4, '0'), size = 512 / text.length, c = this.counter = sheet(512, 160), x = c.getContext('2d'); x.fillStyle = '#120b18'; x.fillRect(0, 0, 512, 160); x.textAlign = 'center'; x.textBaseline = 'middle';
      [...text].forEach((d, i) => { const last = i === text.length - 1; x.fillStyle = last ? RED : PAPER; x.fillRect(i * size + 6, 8, size - 10, 144); x.fillStyle = last ? PAPER : INK; x.font = `850 ${Math.min(128, size * 1.25)}px ${this.s.face}`; x.fillText(d, (i + 0.5) * size, 86); });
    }
    drawCounter(x, dim){
      if(!this.counter) this.writeCounter(); const [P, Q, S] = this.map.counter;
      x.save(); x.transform((Q[0] - P[0]) / 512, (Q[1] - P[1]) / 512, (S[0] - P[0]) / 160, (S[1] - P[1]) / 160, ...P); x.drawImage(this.counter, 0, 0); if(dim){ x.fillStyle = 'rgba(24,20,30,.5)'; x.fillRect(0, 0, 512, 160); } x.restore();
    }
    drawMachine(x, t, dim){
      const { map, s } = this, { places, name } = this.drumAt(t);
      this.layer(x, this.signs[dim], map.back); this.drawCounter(x, dim); this.drawDrum(x, dim, places, name);
      // стрелки вздрагивают на каждом билете
      const speed = places.length > 1 || s.spin && t > s.open && t < s.stop ? Math.min(1, Math.abs(s.pos(t) - s.pos(t - 16)) * 8) : 0, flick = speed * Math.max(0, 0.5 - mod(places[0] + 0.5, 1)) * 1.1;
      ['left', 'right'].forEach((side, i) => { const [px, py] = map.hands[i]; x.save(); x.translate(px, py); x.rotate((i ? -1 : 1) * flick); x.translate(-px, -py); this.layer(x, this.kit.layer(side + dim), map[side]); x.restore(); });
      const last = map.armFrames - 1; this.strip(x, 'arm', dim ? last : Math.round(clamp(!s.spin ? 0 : t < 420 ? smooth(span(t, 60, 330)) : 1 - back(span(t, 420, 520), 1.6)) * (last - 1)), map.arm);
    }
    // тень билета на барабане, пока он близко
    shade(x, place, near){
      if(near < 0.6) return; const p = pointOf(place), lift = Math.hypot(place.at[1] - CY, place.at[2] - CZ) - A, q = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(c => p(...c));
      x.save(); x.globalAlpha *= 0.55 * span(near, 0.6, 0.4) * clamp(1.6 - lift); x.filter = `blur(${(3 + lift * 9) * this.kit.k}px)`; x.fillStyle = '#0b0416'; x.beginPath(); q.forEach(([a, b]) => x.lineTo(a + 6 + lift * 16, b + 6 + lift * 34)); x.fill(); x.restore();
    }
    // билеты в воздухе: с двух сторон по очереди, у барабана прижимаются к нему
    drawFlights(x){
      const now = performance.now(), first = this.n - this.flights.length;
      this.flights.forEach((at, i) => {
        const f = span(now, at, FLY); if(f <= 0 || f >= 1) return;
        const k = first + i, { place, near } = flying(f, k % 2 ? 1 : -1);
        x.save(); x.globalAlpha = span(f, 0.06, 0.14); this.shade(x, place, near); this.ticket(x, this.s.last[this.s.last.length - this.n + k] || null, place, { light:lamp(place) }); x.restore();
      });
    }
    // билет победителя: выдвинулся, перевернулся и ушёл вниз
    drawPulled(x, t){
      const { place, over } = pulled(t), angle = place.turn[0];
      this.shade(x, place, 1 - over); this.ticket(x, this.s.item(this.s.at), place, { blank:angle > Math.PI / 2 && angle < Math.PI * 1.5, light:lamp(place) });
    }
    pose(t){
      const { s, ctx:x } = this, after = s.spin ? t - s.stop : -1; if(!this.signs) this.writeSigns('back', this.map.back, this.map.sign);
      this.drawLights(t, s.spin ? smooth(span(after, PAPER_AT, 500)) : 0, s.stop + PAPER_AT);
      if(!s.spin) this.drawFlights(x);
      if(after >= PULL && after < PAPER_AT) this.drawPulled(x, after);
      const paper = !s.spin ? 1 : span(after, PAPER_AT, 780); if(this.print && paper > 0) this.drawSlip(x, this.print, paperAt(paper));
      if(s.stands || after >= PAPER_AT) this.drawPrize(x, s.stands ? 1e6 : after, PAPER_AT);
    }
  }
  Giveaway3D.scenes.reel = Reel;
  // для проверки «ничего не проходит насквозь» (tests/giveaway3d.test.js)
  Object.assign(Giveaway3D.motion, { reel:{ A, CY, CZ, W, H, PULL, PAPER_AT, FLY, LEAD, STEP_MS, GAP, onDrum, flying, pulled, paperAt } });
})();
