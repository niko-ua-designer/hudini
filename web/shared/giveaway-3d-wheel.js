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
  const FLIP_MS = 1000, FULL_MS = 650;   // кружок переворачивается; сколько он перед этим постоит полным
  // Кружок, который переворачивается: барабан с перегородкой посередине и стеклом с обеих сторон. Он считается лучом на каждую
  // точку, а краску берёт со снимков, поэтому в начале и в конце переворота совпадает с неподвижным колесом.
  // Середина и радиус на снимке; дальше в долях радиуса: полутолщина барабана, стенка, выпуклость и радиус стекла
  const DRUM = [946.9, 404.4], DRUM_R = 95.3, DEEP = 0.3, WALL = 0.06, BULGE = 0.17;
  const SIDE = 200, VIEW = 1.2, NEAR = 0.1, SOFT = 0.012;   // холст переворота: точек, сколько радиусов видно от середины, сила перспективы, ширина мягкого края
  // середина стенки (чуть меньше единицы: передний край ближе к зрителю и выглядит крупнее), радиус кривизны стекла и где её центр
  const MID = 1 - NEAR * (DEEP - WALL) - WALL, LENS = (MID * MID + BULGE * BULGE) / 2 / BULGE, BEHIND = DEEP + BULGE - LENS;
  const cell = v => clamp((v / VIEW + 1) / 2) * (SIDE - 1) + 0.5 | 0;
  // точка неподвижного барабана → номер в снимке
  const pixel = (a, b, c) => { const k = 1 / (1 - NEAR * c); return (cell(-b * k) * SIDE + cell(a * k)) * 4; };
  const wallGap = (r, c) => { const over = Math.max(Math.abs(c) - DEEP + WALL, 0); return Math.sqrt((r - MID) ** 2 + over * over) - WALL; };
  const ENAMEL = [1.18, 0.82, 0.1];   // жёлтый поясок снаружи барабана: доли от серебра
  // серебро: свет сверху слева, под серединой тёмный горизонт, ниже отсвет от пола
  const silver = (nx, ny) => {
    const up = ny * 0.95 - nx * 0.3, near = (at, wide) => Math.exp(-((up - at) ** 2) * wide);
    return Math.max(42, 126 + 85 * up + 62 * near(0.62, 16) - 38 * near(-0.22, 30) + 26 * near(-0.62, 30));
  };
  function drumPixels(picture, [bx, by, w, h]){
    const x = sheet(SIDE, SIDE).getContext('2d', { willReadFrequently:true }), k = SIDE / 2 / VIEW / DRUM_R; x.imageSmoothingQuality = 'high';
    x.drawImage(picture, SIDE / 2 + (bx - DRUM[0]) * k, SIDE / 2 + (by - DRUM[1]) * k, w * k, h * k); return x.getImageData(0, 0, SIDE, SIDE).data;
  }
  // 1, пока барабан стоит прямо, и 0, когда он уже повёрнут; чем больше fast, тем раньше
  const upright = (cos, fast) => clamp(1 - (1 - Math.abs(cos)) * fast);
  // Луч через точку экрана (u, v) в осях барабана: точка на глубине z равна a + z·da, b + z·db, c + z·dc
  function rayAt(u, v, cos, sin){ return { a:u * cos, b:v, c:u * sin, da:-u * NEAR * cos - sin, db:-v * NEAR, dc:cos - u * NEAR * sin }; }
  // Глубина, на которой луч встречает стенку, и какую часть точки она закрывает: у самого края меньше единицы. floor: дальше перегородка
  function hitWall({ a, b, c, da, db, dc }, floor){
    const long = Math.sqrt(da * da + db * db + dc * dc); let least = SOFT, at = -9;
    for(let z = 1.15, n = 0; z > floor && n < 48; n++){
      const p = a + z * da, q = b + z * db, gap = wallGap(Math.sqrt(p * p + q * q), c + z * dc);
      if(gap < 0.001) return [z, 1]; if(gap < least){ least = gap; at = z; } z -= gap / long;
    }
    return [at, 1 - least / SOFT];
  }
  // краска поверх того, что уже есть в точке n
  function lay(out, n, r, g, b, alpha){
    const under = out[n + 3] / 255 * (1 - alpha), all = alpha + under; if(!all) return;
    out[n] = (r * alpha + out[n] * under) / all; out[n + 1] = (g * alpha + out[n + 1] * under) / all; out[n + 2] = (b * alpha + out[n + 2] * under) / all; out[n + 3] = all * 255;
  }
  function hitDivider({ a, b, c, da, db, dc }){ const z = -c / dc, p = a + z * da, q = b + z * db; return p * p + q * q < MID * MID ? z : -9; }
  // ближняя точка стекла со стороны side
  function hitGlass({ a, b, c, da, db, dc }, side){
    const from = c - side * BEHIND, A = da * da + db * db + dc * dc, B = a * da + b * db + from * dc;
    const D = B * B - A * (a * a + b * b + from * from - LENS * LENS); if(D < 0) return -9;
    for(const z of [(-B + Math.sqrt(D)) / A, (-B - Math.sqrt(D)) / A]) if((c + z * dc) * side > DEEP) return z;
    return -9;
  }
  const paperAt = p => unfold(p, [0, CY + 0.9 - TRAY, CZ + 2.1]);

  // s: общее из giveaway-3d.js и list секторы { n, c, toy, picture, start, span, mid, chance }, at номер выпавшего,
  // angle(t) поворот колеса по часовой, stop остановка, colors цвета капсул ступицы
  class Wheel extends Scene{
    constructor(canvas){ super(canvas, 'wheel'); this.boxes = this.map.white; }
    end(){ return this.s.stop + REST; }
    renew(){ this.faces = null; this.gather(); }
    // сбор участников: заполненное окошко переворачивается пустой стороной, и капсулы сыплются дальше. base: сколько ушло
    gather(){
      const { id, fill } = this.s, max = HEAP.length; if(fill == null){ this.round = null; this.flip = 0; return void this.gatherDrops(max); }
      if(this.round !== id || fill < this.total){ this.round = id; this.base = Math.floor(Math.max(0, fill - 1) / max) * max; this.flip = 0; this.fillId = id; this.fell = Array(fill - this.base).fill(-Infinity); }
      this.total = fill; this.want = Math.min(max, fill - this.base);
    }
    alive(){
      if(this.s?.fill == null) return false;
      const max = HEAP.length, now = performance.now(), full = this.fell.length === max && this.total - this.base > max;
      if(full && !this.flip && !(now - this.fell.at(-1) < FULL_MS)) this.flip = now;
      if(!this.flip) return super.alive() || full;
      const k = (now - this.flip) / FLIP_MS;
      if(k >= 0.5 && full){ this.base = Math.max(this.base + max, (Math.floor((this.total - 1) / max) - 1) * max); this.fell = []; this.want = Math.min(max, this.total - this.base); }   // большая толпа: не больше двух переворотов
      if(k >= 1) this.flip = 0; return (this.falling = true);
    }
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
      if(dim) this.greyOut(c, 0.86, 0.15);
      x.drawImage(c, bx, by, w, h); this.layer(x, this.kit.layer('cover' + dim), this.map.cover);
      if(this.s.fill != null) this.fell.forEach((_, i) => { const up = this.above(i, 3.4), [px, py] = HEAP[i]; if(up > 0.45) this.capsule(x, this.caps.capsules('whole', colors[i % colors.length]), [px, CY + py + up, CZ + 0.6], [0, 1, 0], MINI * 1.6); });
    }
    // Середина колеса с ободком крутится на месте вокруг вертикальной оси. Сзади окошко пустое
    drawFlip(x){
      const angle = Math.PI * smooth(clamp((performance.now() - this.flip) / FLIP_MS)), cos = Math.cos(angle), sin = Math.sin(angle), [cx, cy] = DRUM, half = VIEW * DRUM_R;
      this.shootDrum(cos, sin); const { solid, front } = this.drum, put = c => x.drawImage(c, cx - half, cy - half, half * 2, half * 2);
      const hole = x.createRadialGradient(cx, cy - DRUM_R * 0.22, DRUM_R * 0.55, cx, cy, DRUM_R * 1.03); hole.addColorStop(0, '#070109'); hole.addColorStop(0.8, '#24122b'); hole.addColorStop(1, '#110410');
      x.fillStyle = hole; x.beginPath(); x.arc(cx, cy, DRUM_R * 1.03, 0, 7); x.fill();   // гнездо
      put(solid); if(cos > 0) this.drawTurned(x, cos, sin); put(front);
    }
    // капсулы кучки едут вместе с барабаном: при нулевом угле лежат ровно там же, где их рисует drawHub
    drawTurned(x, cos, sin){
      const { colors } = this.s, turn = (a, c) => [a * cos + c * sin, c * cos - a * sin];
      HEAP.map(([px, py], i) => {
        const at = [px, CY + py, CZ + 0.3], [sx, sy] = project(...at), [u, z] = turn((sx - DRUM[0]) / DRUM_R, 0.16 + i % 3 * 0.015), depth = 1 / (1 - NEAR * (z - 0.16 * cos));
        return { i, at, sx, sy, z, depth, tx:DRUM[0] + u * DRUM_R * depth, ty:DRUM[1] + (sy - DRUM[1]) * depth };
      }).sort((a, b) => a.z - b.z).forEach(({ i, at, sx, sy, depth, tx, ty }) => {
        const a = i * 2.4, b = i * 1.3, [ax, az] = turn(Math.cos(a) * Math.cos(b), Math.sin(b));
        x.save(); x.translate(tx, ty); x.scale(depth, depth); x.translate(-sx, -sy); this.capsule(x, this.caps.capsules('whole', colors[i % colors.length]), at, [ax, Math.sin(a) * Math.cos(b), az], MINI); x.restore();
      });
    }
    // solid: всё непрозрачное; front: то, что ближе капсул, то есть передняя стенка и стекло
    shootDrum(cos, sin){
      const d = this.drum ||= { solid:sheet(SIDE, SIDE), front:sheet(SIDE, SIDE), paint:drumPixels(this.kit.art.pictures.back0, this.map.back), glass:drumPixels(this.kit.art.pictures.cover0, this.map.cover) };
      const solid = new ImageData(SIDE, SIDE), front = new ImageData(SIDE, SIDE), face = cos < 0 ? -1 : 1;
      for(let j = 0, n = 0; j < SIDE; j++) for(let i = 0; i < SIDE; i++, n += 4){
        const u = ((i + 0.5) / SIDE * 2 - 1) * VIEW, v = (1 - (j + 0.5) / SIDE * 2) * VIEW; if(u * u + v * v > 1.3) continue;
        const ray = rayAt(u, v, cos, sin), divider = hitDivider(ray), [wall, cover] = hitWall(ray, Math.max(divider, -1.15)), z = cover > 0.5 ? wall : divider;
        if(divider > -9 && cover < 1) this.paintDivider(ray, divider, face, cos, sin, solid.data, n);
        if(wall > -9){ const paint = this.wallPaint(ray, wall, cos, sin); lay(solid.data, n, ...paint, cover); if((ray.a + wall * ray.da) * sin < -0.05 && (cover === 1 || divider > -9)) lay(front.data, n, ...paint, cover); }
        for(const side of [face, -face]){ const glass = hitGlass(ray, side); if(glass > z){ this.paintGlass(ray, glass, side, cos, sin, front.data, n); break; } }
      }
      d.solid.getContext('2d').putImageData(solid, 0, 0); d.front.getContext('2d').putImageData(front, 0, 0);
    }
    wallPaint({ a, b, c, da, db, dc }, z, cos, sin){
      const p = a + z * da, q = b + z * db, s = c + z * dc, r = Math.sqrt(p * p + q * q), over = Math.sign(s) * Math.max(Math.abs(s) - DEEP + WALL, 0), side = (r - MID) / WALL, na = p / r * side, nc = over / WALL;
      const inside = side < 0 ? 0.5 + 0.5 * clamp(Math.abs(s) / DEEP) : 1, band = side > 0 ? clamp((0.13 - Math.abs(s)) / 0.02) : 0;   // внутри темнее, снаружи цветной поясок
      const tone = silver(na * cos + nc * sin, q / r * side) * inside, still = s * cos > 0 ? upright(cos, 9) * (side > 0 ? Math.max(upright(cos, 40), clamp(Math.abs(nc) * 5 - 1)) : 1) : 0, from = pixel(p * Math.sign(cos), q, Math.abs(s)), { paint } = this.drum;
      return ENAMEL.map((v, i) => mix(tone * mix(1 - i * 0.02, v, band), paint[from + i], still));
    }
    paintDivider({ a, b, da, db }, z, face, cos, sin, out, n){
      const p = a + z * da, q = b + z * db, from = pixel(p * face, q, 0), corner = smooth(clamp((Math.sqrt(p * p + q * q) - 0.6) / 0.34)), light = 0.72 + 0.28 * Math.abs(cos) - face * sin * 0.12 - corner * sin * 0.3;
      for(let i = 0; i < 3; i++) out[n + i] = this.drum.paint[from + i] * light; out[n + 3] = 255;
    }
    // блики стоят на месте относительно комнаты, поэтому скользят по стеклу, пока оно поворачивается
    paintGlass({ a, b, c, da, db, dc }, z, side, cos, sin, out, n){
      const na = (a + z * da) / LENS, ny = (b + z * db) / LENS, nc = (c + z * dc - side * BEHIND) / LENS, nx = na * cos + nc * sin, nz = nc * cos - na * sin, { glass } = this.drum;
      const white = Math.min(0.75, 0.5 * (1 - Math.abs(nz)) ** 2.5 + 0.4 * Math.exp(-((Math.abs(nx) - 0.68) ** 2) * 90 - (ny - 0.1) ** 2 * 30)), away = Math.sqrt(nx * nx + ny * ny) * LENS, from = pixel(nx * LENS, ny * LENS, BEHIND + LENS * Math.abs(nz));
      const edge = clamp((0.88 - away) / 0.25), still = upright(cos, 40);   // ободок блика виден, только пока стекло стоит прямо
      lay(out, n, glass[from], glass[from + 1], glass[from + 2], glass[from + 3] / 255 * Math.max(edge, still)); lay(out, n, 255, 255, 255, white * clamp(Math.abs(nz) / 0.14));
    }
    drawMachine(x, t, dim){
      const { s, map } = this, turned = s.angle(t), speed = s.spin ? Math.abs(s.angle(t + 8) - s.angle(t - 8)) / 0.016 : 0, cranks = map.handleFrames - 1;
      this.layer(x, this.signs[dim], map.back); this.strip(x, 'handle', dim ? cranks : Math.round(smooth(span(t, 0, CRANK_MS)) * cranks * 2) % cranks, map.handle);
      this.drawDisc(x, t, dim); this.drawPegs(x, turned, dim); this.drawHub(x, turned, speed, dim);
      const [ax, ay] = map.axle, bent = speed > 7 ? BENT * (0.8 + 0.12 * Math.sin(t * 0.9)) : flipper(turned, speed); x.save(); x.translate(ax, ay); x.rotate(-bent); x.translate(-ax, -ay); this.layer(x, this.kit.layer('flipper' + dim), map.flipper); x.restore(); this.layer(x, this.kit.layer('front' + dim), map.front);
      if(this.flip && !dim) this.drawFlip(x);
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
