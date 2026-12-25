// Кейс в объёме: защёлки, крышка откидывается, призы в капсулах едут по рельсам, а та, что встала у стрелки, вылетает
// и раскрывается. Общее для всех машин в giveaway-3d.js.
(function(){
  'use strict';
  const { Scene, clamp, span, mix, smooth, easeOut, back, hump, sheet, isLight, project, turn, lit, fitFont, clip, unfold, PAPER, INK, TRAY, R } = Giveaway3D.parts;
  const mod = (a, n) => ((a % n) + n) % n;
  // Кейс: ширина, глубина, середина по глубине, край нижней половины, петля крышки, насколько она откидывается
  const BW = 7.1, BD = 4.5, BZ = -0.25, RIM = 3.15, HZ = BZ - BD / 2 - 0.07, OPEN = 1.72;
  // Рельсы: капсул на них, половина прямой, радиус поворота, шаг, размер и высота капсулы, на сколько площадка поднимается
  const N = 8, LONG = 1.65, BEND = 0.98, LOOP = 4 * LONG + 2 * Math.PI * BEND, GAP = LOOP / N, SIZE = 1.15, CAPY = 3.81, LOW = 1.36;
  const LID_MS = 620, RISE = 240, RISE_MS = 520;
  // После остановки: капсула вылетает, раскрывается, половинки улетают, билет раскрывается
  const LIFT = 80, OPENS = 620, HALVES = 620, PAPER_AT = 960, REST = PAPER_AT + 1000;
  const OUT = [0, CAPY + 1.35, BZ + BEND + 1.5];   // где капсула раскрывается

  // место на рельсах: u капсул от стрелки, ближняя сторона едет влево
  function rail(u){
    let s = mod(-u * GAP + LONG, LOOP); const half = Math.PI * BEND;
    if(s < 2 * LONG) return [s - LONG, CAPY, BZ + BEND]; s -= 2 * LONG;
    if(s < half) return [LONG + Math.sin(s / BEND) * BEND, CAPY, BZ + Math.cos(s / BEND) * BEND]; s -= half;
    if(s < 2 * LONG) return [LONG - s, CAPY, BZ - BEND]; s -= 2 * LONG;
    return [-LONG - Math.sin(s / BEND) * BEND, CAPY, BZ - Math.cos(s / BEND) * BEND];
  }
  // куда ложатся капсулы участников при сборе: слоями на площадке, задние раньше передних
  const PILE = [[6, 2, 0.88, 0], [5, 2, 0.95, 0.66], [4, 1, 1, 1.3], [3, 1, 1, 1.9]].flatMap(([cols, rows, step, up], layer) => Array.from({ length:cols * rows }, (_, i) =>
    [(i % cols - (cols - 1) / 2) * step + Math.sin(i * 7 + layer) * 0.08, CAPY - 0.12 + up, BZ + (rows - 1 ? (i / cols | 0) * 1.3 - 0.45 : 0.2) + Math.cos(i * 5) * 0.1]));
  // точка крышки, откинутой на угол a: y и z от петли
  const onLid = (x, y, z, a) => { const p = turn([x, y, z], -a, 0, 0); return [p[0], p[1] + RIM, p[2] + HZ]; };
  const lifted = t => { const k = span(t, LIFT, OPENS - LIFT - 80); return [0, mix(CAPY, OUT[1], back(k, 1.4)), mix(BZ + BEND, OUT[2], smooth(k))]; };
  // половинки разлетаются вверх и вниз, потом в стороны за край картинки
  function halves(t){
    const o = span(t, OPENS, HALVES), k = easeOut(clamp((o - 0.08) / 0.92)), apart = smooth(clamp(o / 0.12)) * (1 - smooth(clamp((o - 0.12) / 0.28))), y = mix(OUT[1], -1, o * o), z = mix(OUT[2], 4.6, smooth(clamp((o - 0.4) / 0.6)));
    return { o, cup:[-6.5 * k, y + hump(o) * 1.1 - apart * 0.95, z], dome:[6.5 * k, y + hump(o) * 1.4 + apart * 0.95, z] };
  }
  const paperAt = p => unfold(p, [0, OUT[1] - TRAY - 1.6, OUT[2] + 0.6]);

  // s: общее из giveaway-3d.js и item(k) приз на рельсах { n, c, toy, picture, glyph }, pos(t) сколько их проехало, opens когда
  // откидывается крышка, locks защёлки, stop остановка, at номер выпавшего, logo картинка на табличке
  class Case extends Scene{
    constructor(canvas){ super(canvas, 'case'); }
    end(){ return this.s.stop + REST; }
    renew(){ this.names = new Map(); this.cards = null; this.gatherDrops(PILE.length); }
    resized(k){ const [, , w, h] = this.map.box; this.ride = sheet(w * k, h * k); this.cards = null; }

    // ---------- бумага на кейсе ----------
    // надпись по трём углам: левый верхний, правый верхний, левый нижний
    paste(x, print, [A, B, C]){ const { width:w, height:h } = print; x.save(); x.transform((B[0] - A[0]) / w, (B[1] - A[1]) / w, (C[0] - A[0]) / h, (C[1] - A[1]) / h, A[0], A[1]); x.drawImage(print, 0, 0); x.restore(); }
    // название приза под стрелкой на крышке изнутри: печать ложится на белую карточку снимка
    nameCard(item, dim){
      const key = item.n + item.c + dim; if(this.names.has(key)) return this.names.get(key);
      const c = sheet(1100, 300), x = c.getContext('2d'), { face } = this.s, paper = this.s.paper || PAPER, soft = v => this.soft(v, dim);
      x.fillStyle = soft(paper); x.fillRect(0, 0, 1100, 300); x.fillStyle = soft(item.c); x.fillRect(0, 0, 60, 300); x.fillRect(1040, 0, 60, 300); x.fillStyle = isLight(paper) ? INK : soft(PAPER); x.textAlign = 'center'; x.textBaseline = 'middle';
      fitFont(x, item.n, face, 850, 176, 900, 80); x.fillText(clip(x, item.n, 900), 550, 158); this.names.set(key, c); return c;
    }
    drawName(x, angle, item, dim){
      if(!item) return; const at = [[-2.5, 0.68], [2.5, 0.68], [-2.5, -0.68]].map(([a, z]) => project(...onLid(a, 0.67, BZ + 0.72 + z - HZ, angle))), [A, B, C] = at;
      if((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 2000) return;   // крышка ещё не повернулась лицом
      x.save(); x.globalCompositeOperation = 'multiply'; this.paste(x, this.nameCard(item, dim), at); x.restore();
    }
    // табличка сидит в зажимах на крышке, перелетает вперёд и встаёт на край открытой крышки
    drawCard(x, t, dim){
      this.cards ||= [[0, 0], [0, 1], [1, 0], [1, 1]].map(([d, held]) => this.printCard(d, held, this.s.logo));
      const j = span(t, this.s.opens - 40, 820), e = smooth(j), q = 1 - e, a = [0, RIM + 1.32, BZ + 1.62], far = [0, 8.6, 4.6], b = onLid(0, 0.66, BZ + BD / 2 + 0.02 - HZ, OPEN);
      const at = a.map((v, i) => v * q * q + 2 * q * e * far[i] + b[i] * e * e), lean = mix(-0.05, Math.PI / 2 - OPEN - 0.05, e), spin = Math.sin(j * Math.PI * 2) * 0.22 * (1 - j);
      const corner = ([u, v]) => { const p = turn([u, v + 0.69, 0.026], lean, 0, spin); return project(p[0] + at[0], p[1] + at[1], p[2] + at[2]); }, light = Math.min(1, lit(turn([0, 0, 1], lean, 0, 0)) / lit([0, 0, 1]));
      this.paste(x, this.cards[(dim ? 2 : 0) + (j <= 0 || j >= 1 ? 1 : 0)], [[-2.05, 0.675], [2.05, 0.675], [-2.05, -0.675]].map(corner)); return light;
    }

    // ---------- капсулы ----------
    // приз стоит в чашке: снизу его закрывает её передний край, сверху крышка
    prizeIn(x, item, [px, py, r], grow = 1){
      const rim = py - r * 0.08, top = () => { x.beginPath(); x.moveTo(px - r * 3, py - r * 4); x.lineTo(px + r * 3, py - r * 4); x.lineTo(px + r * 3, rim); x.lineTo(px + r * 0.95, rim); x.ellipse(px, rim, r * 0.95, r * 0.2, 0, 0, Math.PI); x.lineTo(px - r * 3, rim); x.closePath(); };
      x.save(); if(grow === 1){ top(); x.clip(); } this.drawSmall(x, item, px, py + r * 0.4, r * 1.62 * grow, r * 1.26 * grow); x.restore();
    }
    // полная капсула с призом (в «Кто выиграет» внутри сложенный билет)
    ball(x, item, p, size = SIZE){
      const up = [0, 1, 0], { caps } = this; if(!item.toy && !item.picture && !item.glyph) return this.capsule(x, caps.capsules('whole', item.c), p, up, size);
      const at = this.capsule(x, caps.capsules('cup', item.c), p, up, size), r = at[2] * size; this.prizeIn(x, item, [at[0], at[1], r]); this.capsule(x, caps.capsules('dome', '#000000'), p, up, size); return at;
    }
    // площадка с рельсами и капсулами: выезжает снизу, стенка кейса закрывает то, что ниже края
    drawRide(x, t, dim){
      const { s, map } = this, filling = s.fill != null, up = filling ? 1 : back(span(t, s.opens + RISE, RISE_MS), 1.1), down = LOW * (1 - up); if(!filling && t < s.opens + RISE) return;
      const c = this.ride, y = c.getContext('2d'), { k } = this.kit, [ox, oy] = map.box, pos = filling ? 0 : s.pos(t), first = filling ? 0 : Math.floor(pos) - N / 2 + 1, jump = Math.abs(Math.sin(span(t, s.stop, 420) * Math.PI * 2)) * 0.05 * (1 - span(t, s.stop, 420));
      y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, c.width, c.height); y.setTransform(k, 0, 0, k, -ox * k, -oy * k); y.imageSmoothingQuality = 'medium';
      y.save(); y.beginPath(); const edge = frontEdge(); y.moveTo(edge[0][0], 0); edge.forEach(q => y.lineTo(...q)); y.lineTo(edge.at(-1)[0], 0); y.clip();
      const shift = project(0, 3 - down, BZ)[1] - project(0, 3, BZ)[1], [rx, ry, rw, rh] = map.rail; y.drawImage(this.kit.layer('rail' + dim), rx, ry + shift, rw, rh);
      const balls = filling ? [] : Array.from({ length:N }, (_, i) => first + i).filter(i => !(i === s.at && t >= s.stop + LIFT)).map(i => ({ i, p:rail(i - pos) })).sort((a, b) => a.p[2] - b.p[2]);
      for(const { i, p } of balls){ p[1] += jump - down; this.shadowOn(y, p); this.ball(y, s.item(i), p); }
      y.restore();
      if(filling) this.fell.map((_, i) => i).sort((a, b) => PILE[a][2] - PILE[b][2] || PILE[a][1] - PILE[b][1]).forEach(i => { const [px, py, pz] = PILE[i], a = i * 2.4, b = i * 1.3;
        this.capsule(y, this.caps.capsules('whole', s.colors[i % s.colors.length]), [px, py + this.above(i, 3), pz], [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)], 0.95); });
      if(dim) this.greyOut(c, 0.86, 0.12);
      x.drawImage(c, ox, oy, map.box[2], map.box[3]);
    }
    shadowOn(x, [px, py, pz]){ const [a, b, s] = project(px + 0.12, py - R * SIZE - 0.14, pz - 0.1); x.save(); x.globalAlpha *= 0.4; x.translate(a, b); x.scale(s * R * 1.25, s * R * 0.32); x.drawImage(this.spot(), -1, -1, 2, 2); x.restore(); }

    // ---------- машина ----------
    drawMachine(x, t, dim){
      const { s, map } = this; if(s.fill != null) t = s.opens + 5000;   // при сборе кейс уже открыт
      const last = map.lidFrames - 2, a = smooth(span(t, s.opens, LID_MS)), i = Math.round(a * last), angle = i / last * OPEN;
      this.layer(x, this.kit.layer('back' + dim), map.back); this.strip(x, 'lid', dim ? last + 1 : i, map.lid);
      if(angle > 1 && s.fill == null) this.drawName(x, angle, s.item(Math.round(s.pos(t))), dim);
      this.drawRide(x, t, dim);
      ['latchL', 'latchR'].forEach((name, n) => { const l = map[name + 'Frames'] - 1; this.strip(x, name, dim ? l : Math.round(clamp(back(span(t, s.locks[n], 240), 1.2)) * (l - 1)), map[name]); });
      this.drawCard(x, t, dim);
    }
    // выпавшая капсула: вылетает, раскрывается, приз остаётся в воздухе, пока не встанет на подставку
    drawWon(x, t){
      const { s, caps } = this, item = s.item(s.at); if(t < OPENS) return void this.ball(x, item, lifted(t), mix(SIZE, 1.3, smooth(span(t, LIFT, 400))));
      const h = halves(t), fade = 1 - span(h.o, 0.6, 0.35), up = [0, 1, 0], [px, py, k] = project(...OUT), r = k * R * 1.3;
      if(h.o < 1){
        const half = (what, color, p, tilt) => { const [a, b] = project(...p); x.save(); x.globalAlpha = fade; x.translate(a, b); x.rotate(tilt); x.translate(-a, -b); this.capsule(x, caps.capsules(what, color), p, up, mix(1.3, 1, h.o)); x.restore(); };
        half('cup', item.c, h.cup, -h.o * 1.9); half('dome', '#000000', h.dome, h.o * 2.2);
      }
      if((item.toy || item.picture) && t < PAPER_AT + 60) this.prizeIn(x, item, [px, py - r * 0.35 * smooth(span(t, OPENS, 300)), r], mix(1.001, 1.3, back(span(t, OPENS, 300), 1.7)));
    }
    pose(t){
      const { s, ctx:x } = this, after = t - s.stop;
      if(s.fill != null){ this.drawLights(t, 0); return void this.drawSlip(x, this.print, paperAt(1)); }
      this.drawLights(t, smooth(span(after, PAPER_AT, 500)), s.stop + PAPER_AT);
      if(after >= LIFT) this.drawWon(x, after);
      if(after >= PAPER_AT){ this.drawSlip(x, this.print, paperAt(span(after, PAPER_AT, 780))); const r = project(...OUT); this.drawPrize(x, after, PAPER_AT, [r[0], r[1]]); }
    }
  }
  // передний внутренний край нижней половины, слева направо: ниже него содержимое не видно
  let edgeLine = null;
  function frontEdge(){
    if(edgeLine) return edgeLine; const w = (BW - 0.3) / 2, d = (BD - 0.3) / 2, r = 0.56, arc = Array.from({ length:9 }, (_, i) => i / 8 * Math.PI / 2);
    const points = [[-w, 0], ...arc.map(a => [-w + r - Math.cos(a) * r, d - r + Math.sin(a) * r]), ...arc.map(a => [w - r + Math.sin(a) * r, d - r + Math.cos(a) * r]), [w, 0]];
    return edgeLine = points.map(([px, z]) => project(px, RIM, BZ + z).slice(0, 2));
  }
  Giveaway3D.scenes.case = Case;
  // для проверки «ничего не проходит насквозь» (tests/giveaway3d.test.js)
  Object.assign(Giveaway3D.motion, { case:{ BW, BD, BZ, RIM, HZ, OPEN, N, SIZE, CAPY, LIFT, OPENS, HALVES, PAPER_AT, OUT, rail, onLid, lifted, halves, paperAt } });
})();
