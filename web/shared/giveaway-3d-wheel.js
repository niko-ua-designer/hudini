// Колесо в объёме: толстые секторы в эмалевом ободе, штырьки отгибают красный язычок, за стеклом ступицы пересыпаются
// капсулы. Общее для всех машин в giveaway-3d.js.
(function(){
  'use strict';
  const { Scene, clamp, span, mix, smooth, hump, sheet, isLight, project, fitFont, clip, unfold, PAPER, INK, TRAY, R } = Giveaway3D.parts;
  const TAU = Math.PI * 2, mod = (a, n) => ((a % n) + n) % n;
  // Середина колеса; секторы от IN до OUT; штырьки; радиус ступицы и размер капсулы в ней
  const CY = 5.72, CZ = 0.75, IN = 1.14, OUT = 2.84, PEGS = 24, PEG_R = 3.08, HUB = 0.96, MINI = 0.26, DARK = '#120b18';
  // Язычок: как далеко его ось от середины колеса, длина, толщина кончика, штырёк и зазор
  const AXLE = 3.5, TONGUE = 0.4, TIP = 0.06, PEG = 0.055, SKIN = 0.012, NOTCH = TAU / PEGS;
  const CRANK_MS = 900, PAPER_AT = 460, REST = PAPER_AT + 1000;   // после остановки сектор загорается, потом билет
  const PRIZE = [0, CY + 2.3, CZ + 0.5];   // где моделька выпавшего приза, когда колесо встало

  // Язычок двигают только штырьки. phase: где колесо между двумя штырьками, speed: рад/с. Штырёк слева давит на язычок,
  // пока не соскочит с кончика, дальше язычок качается сам
  const pegAt = phase => { const a = phase * NOTCH; return [Math.sin(a) * PEG_R, AXLE - Math.cos(a) * PEG_R]; };   // вправо от оси и вниз
  const thick = along => mix(0.13, TIP, along / TONGUE), gapTo = ([x, y], a) => { const along = clamp((x * Math.sin(a) + y * Math.cos(a)) / TONGUE) * TONGUE; return Math.hypot(x - Math.sin(a) * along, y - Math.cos(a) * along) - PEG - thick(along); };
  const REACH = TONGUE + TIP + PEG + SKIN, SLIPS = (() => { let p = 0; while(Math.hypot(...pegAt(p)) < REACH) p += 0.002; return p; })();
  function lean(phase){ const peg = pegAt(phase); if(Math.hypot(...peg) > REACH) return 0; let a = Math.atan2(...peg); while(gapTo(peg, a) < SKIN && a < 2) a += 0.02; return Math.max(0, a); }
  const BENT = lean(SLIPS - 0.003);
  function flipper(turned, speed){
    const phase = mod(turned / NOTCH + 0.5, 1) - 0.5, since = mod(phase - SLIPS, 1) * NOTCH / Math.max(speed, 0.05);   // секунд с тех пор, как соскочил последний
    return Math.max(lean(phase), lean(phase - 1), BENT * Math.exp(-since / 0.07) * Math.max(-0.12, Math.cos(since * 30)));
  }
  // капсулы ступицы лежат кучкой; вращение тащит кучку вверх по стенке целиком, поэтому они не заходят друг в друга
  const HEAP = (() => { const r = MINI * R, max = HUB - r - 0.06, out = []; for(let row = 0; out.length < 17; row++) for(let i = -4; i <= 4; i++){ const x = (i + (row % 2) / 2) * r * 2.04, y = -max + 0.02 + row * r * 1.78; if(Math.hypot(x, y) <= max && out.length < 17) out.push([x, y]); } return out; })();
  const drag = speed => 1.25 * speed / (speed + 5);
  const heapAt = (i, speed, turned) => { const [x, y] = HEAP[i], a = -drag(speed) - Math.sin(turned * 5) * 0.12 * clamp(speed / 6); return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
  const paperAt = p => unfold(p, [0, CY + 0.9 - TRAY, CZ + 2.1]);

  // s: общее из giveaway-3d.js и list секторы { n, c, toy, picture, start, span, mid, chance }, at номер выпавшего,
  // angle(t) поворот колеса по часовой, stop остановка, colors цвета капсул ступицы
  class Wheel extends Scene{
    constructor(canvas){ super(canvas, 'wheel'); this.boxes = this.map.white; }
    end(){ return this.s.stop + REST; }
    renew(){ this.faces = null; this.gatherDrops(HEAP.length); }
    resized(k){ const [, , w, h] = this.map.white; this.disc = sheet(w * k, h * k); this.moment = sheet(w * k, h * k); this.faces = null; }

    // ---------- секторы ----------
    // контур сектора, inset: насколько внутрь от края. Углы от верха по часовой
    wedge(x, { start, span:wide }, inset = 0){
      const gap = 0.035 + inset, whole = wide > TAU - 0.01, from = start - TAU / 4, to = from + wide, a = whole ? 0 : Math.min(wide / 2, Math.asin(gap / OUT)), b = whole ? 0 : Math.min(wide / 2, Math.asin(gap / IN));
      x.beginPath(); x.arc(0, 0, OUT - inset, from + a, to - a); if(whole) x.moveTo(IN + inset, 0); x.arc(0, 0, IN + inset, to - b, from + b, true); x.closePath();
    }
    // колесо без света, один раз: краска, надписи и модельки. bare: у выпавшего моделька уже улетела
    face(bare){
      this.faces ||= {}; const key = bare ? 'bare' : 'full'; if(this.faces[key]) return this.faces[key];
      const u = 100 * this.kit.k, c = sheet(OUT * 2 * u, OUT * 2 * u), x = c.getContext('2d'); x.scale(u, u); x.translate(OUT, OUT);
      this.s.list.forEach((seg, i) => { this.wedge(x, seg); x.fillStyle = seg.c; x.fill(); if(seg.span > 0.07){ x.save(); this.wedge(x, seg); x.clip(); x.rotate(seg.mid); this.label(x, seg, bare && i === this.s.at); x.restore(); } });
      return this.faces[key] = c;
    }
    // Надпись сектора, который стоит вверху: у широкого поперёк под моделькой, у узкого вдоль
    label(x, seg, bare){
      const { face } = this.s, ink = isLight(seg.c) ? INK : PAPER, thing = seg.toy || seg.picture, across = seg.span > 0.85, chord = r => 2 * r * Math.tan(Math.min(seg.span, 2.3) / 2), size = thing ? Math.min(across ? 0.62 : 0.52, chord(2.45) * 0.72) : 0;
      if(size > 0.2 && !bare) this.drawSmall(x, seg, 0, -(OUT - 0.1 - size), size, size);
      const outer = OUT - 0.16 - (size > 0.2 ? size + 0.05 : 0), U = 0.01; x.save(); x.scale(U, U); x.fillStyle = ink; x.textBaseline = 'middle';   // шрифт меньше пикселя браузер не рисует
      if(across){
        x.textAlign = 'center'; const words = seg.n.split(' '), cut = words.map((_, i) => i).slice(1).sort((a, b) => Math.abs(words.slice(0, a).join(' ').length * 2 - seg.n.length) - Math.abs(words.slice(0, b).join(' ').length * 2 - seg.n.length))[0];
        const lines = cut ? [words.slice(0, cut).join(' '), words.slice(cut).join(' ')] : [seg.n], room = chord(outer - 0.35) * 0.8 / U; let s = Math.min(42, (outer - IN - 0.06) / U / (lines.length + (seg.chance ? 0.75 : 0))); for(const l of lines) s = Math.min(s, fitFont(x, l, face, 850, s, room, 20)); x.font = `850 ${s}px ${face}`;
        lines.forEach((l, i) => x.fillText(clip(x, l, room), 0, -outer / U + s * (0.55 + i * 1.02))); if(seg.chance){ x.font = `650 ${s * 0.68}px ${face}`; x.fillText(seg.chance, 0, -outer / U + s * (0.5 + lines.length * 1.02)); }
      }else{
        x.rotate(-TAU / 4); x.textAlign = 'right'; const room = (outer - IN - 0.12) / U, tall = Math.min(34, chord((outer + IN) / 2) * 0.62 / U); if(tall >= 9){ const s = fitFont(x, seg.n, face, 850, tall, room, 12); x.font = `850 ${s}px ${face}`; x.fillText(clip(x, seg.n, room), outer / U, 0); }
      }
      x.restore();
    }
    // грани: свет сверху слева, тень снизу справа
    bevel(x, seg, turned){
      const shine = v => v > 0 ? `rgba(255,255,255,${v * 0.42})` : `rgba(12,4,20,${-v * 0.5})`, side = a => Math.cos(a) * -0.6 + Math.sin(a) * -0.8, from = seg.start - TAU / 4 + turned, to = from + seg.span; x.lineWidth = 0.055; x.lineCap = 'butt';
      const across = flip => { const g = x.createLinearGradient(-0.6 * OUT * flip, -0.8 * OUT * flip, 0.6 * OUT * flip, 0.8 * OUT * flip); g.addColorStop(0, shine(1)); g.addColorStop(0.5, shine(0.001)); g.addColorStop(1, shine(-1)); return g; }, a = Math.asin(0.06 / OUT), b = Math.asin(0.06 / IN); if(seg.span < b * 2.2) return;
      x.strokeStyle = across(1); x.beginPath(); x.arc(0, 0, OUT - 0.03, from + a, to - a); x.stroke(); x.strokeStyle = across(-1); x.beginPath(); x.arc(0, 0, IN + 0.03, from + b, to - b); x.stroke(); if(seg.span > TAU - 0.01) return;
      for(const [angle, normal, s] of [[from, from - TAU / 4, 1], [to, to + TAU / 4, -1]]){ x.strokeStyle = shine(side(normal)); x.beginPath(); x.moveTo(Math.cos(angle + s * b) * (IN + 0.05), Math.sin(angle + s * b) * (IN + 0.05)); x.lineTo(Math.cos(angle + s * a) * (OUT - 0.05), Math.sin(angle + s * a) * (OUT - 0.05)); x.stroke(); }
    }
    // колесо на своём холсте. won 0…1: горит только выпавший сектор
    turnFace(x, turned, won, bare, only){
      const { k } = this.kit, [bx, by] = this.map.white, [O, X, Y] = this.map.disc; x.setTransform(k, 0, 0, k, -bx * k, -by * k); x.imageSmoothingQuality = 'medium'; x.transform(X[0] - O[0], X[1] - O[1], O[0] - Y[0], O[1] - Y[1], ...O);
      if(!only){ x.fillStyle = DARK; x.beginPath(); x.arc(0, 0, 3, 0, 7); x.fill(); }
      const { list, at } = this.s; x.save(); x.rotate(turned); if(only){ this.wedge(x, list[at], -0.02); x.clip(); } x.drawImage(this.face(bare), -OUT, -OUT, OUT * 2, OUT * 2);
      if(won && !only) list.forEach((seg, i) => { if(i === at) return; this.wedge(x, seg); x.fillStyle = `rgba(14,6,24,${won * 0.55})`; x.fill(); }); x.restore();
      list.forEach((seg, i) => { if(!only || i === at) this.bevel(x, seg, turned); });
    }
    drawDisc(x, t, dim){
      const { s } = this, c = this.disc, y = c.getContext('2d'), m = this.moment.getContext('2d'), after = s.spin ? t - s.stop : -1, won = s.spin ? smooth(span(after, 40, 260)) * (1 - dim) : 0, bare = after > PAPER_AT + 60 || !!dim, now = s.angle(t);
      const step = Math.abs(now - s.angle(t - 8)), count = Math.min(6, 1 + Math.round(step * 40)), light = d => { y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'multiply'; y.drawImage(this.kit.layer('white' + d), 0, 0, c.width, c.height); };
      y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, c.width, c.height);
      for(let i = 0; i < count; i++){ this.turnFace(m, s.angle(t - i / count * 8), won, bare); y.globalAlpha = 1 / (i + 1); y.drawImage(this.moment, 0, 0); } y.globalAlpha = 1;
      if(dim) this.greyOut(c, 0.86, 0); light(dim);
      if(dim && s.at >= 0){ y.globalCompositeOperation = 'source-over'; this.turnFace(y, now, 0, true, true); }   // выпавший сектор горит и без света
      y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'destination-in'; y.drawImage(this.kit.layer('white0'), 0, 0, c.width, c.height); this.layer(x, c, this.map.white);
    }

    // ---------- машина ----------
    drawPegs(x, turned, dim){
      for(let i = 0; i < PEGS; i++){
        const a = i * NOTCH + turned, [px, py, k] = project(Math.sin(a) * PEG_R, CY + Math.cos(a) * PEG_R, CZ + 0.5), r = k * PEG * 1.15; x.fillStyle = 'rgba(8,3,16,.5)'; x.beginPath(); x.ellipse(px + r * 0.7, py + r * 1.3, r * 1.1, r * 1.1, 0, 0, 7); x.fill();
        const g = x.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.1, px, py, r); (dim ? ['#c9c9d2', '#77767f', '#2c2a33'] : ['#fffdf6', '#c9c4ba', '#6a655f']).forEach((c, n) => g.addColorStop(n / 2, c)); x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
      }
    }
    drawHub(x, turned, speed, dim){
      const c = this.heap ||= sheet(1, 1), { k } = this.kit, [bx, by, w, h] = this.map.cover; if(c.width !== Math.ceil(w * k)){ c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); }
      const y = c.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, c.width, c.height); y.setTransform(k, 0, 0, k, -bx * k, -by * k); y.imageSmoothingQuality = 'high'; const { colors } = this.s;
      HEAP.slice(0, this.s.fill == null ? HEAP.length : this.fell.length).forEach((_, i) => { const [px, py] = heapAt(i, speed, turned), a = i * 2.4 + turned * 1.7, b = i * 1.3; if(this.s.fill != null && this.above(i, 1) > 0.15) return;   // летящая рисуется поверх крышки ступицы
        this.capsule(y, this.caps.capsules('whole', colors[i % colors.length]), [px, CY + py, CZ + 0.3], [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)], MINI); });
      if(dim) this.greyOut(c, 0.86, 0.15); x.drawImage(c, bx, by, w, h); this.layer(x, this.kit.layer('cover' + dim), this.map.cover);
      if(this.s.fill != null) this.fell.forEach((_, i) => { const up = this.above(i, 3.4), [px, py] = HEAP[i]; if(up > 0.45) this.capsule(x, this.caps.capsules('whole', colors[i % colors.length]), [px, CY + py + up, CZ + 0.6], [0, 1, 0], MINI * 1.6); });
    }
    drawMachine(x, t, dim){
      const { s, map } = this, turned = s.angle(t), speed = s.spin ? Math.abs(s.angle(t + 8) - s.angle(t - 8)) / 0.016 : 0, cranks = map.handleFrames - 1;
      this.layer(x, this.signs[dim], map.back); this.strip(x, 'handle', dim ? cranks : Math.round(smooth(span(t, 0, CRANK_MS)) * cranks * 2) % cranks, map.handle);
      this.drawDisc(x, t, dim); this.drawPegs(x, turned, dim); this.drawHub(x, turned, speed, dim);
      const [ax, ay] = map.axle, bent = speed > 7 ? BENT * (0.8 + 0.12 * Math.sin(t * 0.9)) : flipper(turned, speed); x.save(); x.translate(ax, ay); x.rotate(-bent); x.translate(-ax, -ay); this.layer(x, this.kit.layer('flipper' + dim), map.flipper); x.restore(); this.layer(x, this.kit.layer('front' + dim), map.front);
    }
    pose(t){
      const { s, ctx:x } = this, after = s.spin ? t - s.stop : -1; if(!this.signs) this.writeSigns('back', this.map.back, this.map.sign);
      if(s.fill != null){ this.drawLights(t, 0); return void this.drawSlip(x, this.print, paperAt(1)); }   // пока идёт сбор, билет висит всё время
      this.drawLights(t, s.spin ? smooth(span(after, PAPER_AT + 80, 500)) : 0, s.stop + PAPER_AT + 80);
      if(after >= PAPER_AT){ this.drawSlip(x, this.print, paperAt(span(after, PAPER_AT, 780))); if(after > PAPER_AT + 60) this.drawPrize(x, after, PAPER_AT, project(...PRIZE).slice(0, 2)); }
    }
  }
  Giveaway3D.scenes.wheel = Wheel;
  // для проверки «ничего не проходит насквозь» (tests/giveaway3d.test.js)
  Object.assign(Giveaway3D.motion, { wheel:{ CY, CZ, OUT, NOTCH, SLIPS, SKIN, HUB, MINI, PAPER_AT, HEAP, pegAt, gapTo, flipper, heapAt, paperAt } });
})();
