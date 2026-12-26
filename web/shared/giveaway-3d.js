// Розыгрыш в объёме («3D (бета)»): готовые снимки машины, живые капсулы и живой текст на обычном 2D-холсте.
// Здесь общее для всех машин (камера, билет, подставка с призом, снимки) и автомат с капсулами. Другие машины в своих файлах:
// giveaway-3d-reel.js, giveaway-3d-case.js и giveaway-3d-wheel.js. Грузится из case3d.js, только когда переключатель включён; снимки лежат рядом, в файлах *-art.js.
// Кадр зависит только от времени прокрутки и её начального числа, поэтому пульт и OBS показывают одно и то же.
// Размеры сцены в условных единицах (капсула 1.12), размеры на снимке в пикселях 1920×1080.
(function(){
  'use strict';
  // Моменты прокрутки, мс: дверца, капсула и билет те же, что у плоских капсул (CAPS_T и ROU_T в case3d.js и core.js).
  // Зовём выигравшую задолго до люка: редкая может быть одна на всю колбу и лежать в дальнем углу
  const AT = { call:2000, hold:3600, fall:4750, stirred:5086, drop:5586, open:6194, still:6690, paper:6726, end:7600 };
  const R = 0.56, RIM = 0.035, COUNT = 52, TRAY = 0.34, HATCH = { x:0, z:0.55, r:0.66, y:3.29 };
  const STAND = { x:3.87, y:3.34, z:2.78 };   // подставка с призом справа от билета
  const PAPER = '#f8f3e8', CARD = '#e5a823', INK = '#2a1738', DIM_INK = '#110c18';

  const clamp = x => Math.min(1, Math.max(0, x)), span = (t, from, dur) => clamp((t - from) / dur), mix = (a, b, k) => a + (b - a) * k;
  const easeOut = k => 1 - (1 - k) ** 3, smooth = k => k * k * (3 - 2 * k), hump = k => Math.sin(k * Math.PI), back = (k, s) => 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2;
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const isLight = hex => { const [r, g, b] = channels(hex).map(v => v ** 2.2); return r * 0.21 + g * 0.72 + b * 0.07 > 0.3; };
  const seeded = seed => { let s = Math.abs(seed | 0) % 2147483646 + 1; const next = () => (s = s * 16807 % 2147483647) / 2147483647; next(); next(); next(); return next; };
  const hash = text => { let h = 7; for(const ch of String(text)) h = (h * 31 + ch.codePointAt(0)) | 0; return h; };

  // ================== КАМЕРА ==================
  // Та же, которой сделаны снимки: где точка сцены на картинке и какой стороной к зрителю повёрнута капсула
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const l = Math.sqrt(dot(v, v)); return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const EYE = [4.6, 8.7, 29.4], LOOK = [0.08, 4.22, 0.6], FOCUS = 540 / Math.tan(22.5 / 2 * Math.PI / 180);
  const TO = unit(EYE.map((v, i) => v - LOOK[i])), RIGHT = unit([TO[2], 0, -TO[0]]), UP = cross(TO, RIGHT);
  // [x, y, сколько пикселей в единице на этой глубине]
  function project(x, y, z){ const d = [x - EYE[0], y - EYE[1], z - EYE[2]], s = -FOCUS / dot(d, TO); return [960 + dot(d, RIGHT) * s, 540 - dot(d, UP) * s, s]; }
  // [наклон от зрителя, поворот на экране]
  function facing([x, y, z], axis){
    const to = unit([EYE[0] - x, EYE[1] - y, EYE[2] - z]), right = unit([to[2], 0, -to[0]]), up = cross(to, right);
    return [Math.acos(Math.max(-1, Math.min(1, dot(axis, to)))), Math.atan2(dot(axis, up), dot(axis, right))];
  }
  // точка после поворотов вокруг осей z, y, x
  function turn([x, y, z], a, b, c){
    let t = x * Math.cos(c) - y * Math.sin(c); y = x * Math.sin(c) + y * Math.cos(c); x = t;
    t = x * Math.cos(b) + z * Math.sin(b); z = -x * Math.sin(b) + z * Math.cos(b); x = t;
    t = y * Math.cos(a) - z * Math.sin(a); z = y * Math.sin(a) + z * Math.cos(a); return [x, t, z];
  }

  // ================== КАПСУЛЫ В КОЛБЕ ==================
  // Шары, которые расталкивают друг друга и катятся. Одинаковые числа дают одно движение в любом браузере: шаг постоянный,
  // а считают только + - * / и Math.sqrt (они везде точны, Math.sin и Math.hypot нет).
  const STEP = 1000 / 120, H = 1 / 120, TAU = 6.283185307179586;
  function wave(x){   // синус многочленом
    x = x / TAU; x = (x - Math.floor(x + 0.5)) * TAU;
    if(x > TAU / 4) x = TAU / 2 - x; else if(x < -TAU / 4) x = -TAU / 2 - x;
    const q = x * x; return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110)))));
  }
  const BOTTOM = 3.34 + R, TOP = 7 - R, CORNER = 0.35, FASTEST = 9, SLOW = 0.014, SKIN = 0.04;   // зазор между капсулами: на ходу они не заходят друг в друга
  const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'ax', 'ay', 'az'];   // место, скорость, ось от чашки к крышке
  class Pile{
    // layout: как капсулы лежат до прокрутки
    constructor(layout){
      const r = seeded(layout);
      for(const k of [...FIELDS, 'ox', 'oy', 'oz']) this[k] = new Float64Array(COUNT);
      this.on = COUNT; this.closed = false; this.spin(1);   // on: сколько капсул в колбе
      for(let i = 0; i < COUNT; i++){
        this.x[i] = (r() - 0.5) * 4.4; this.y[i] = 4.3 + i * 0.16; this.z[i] = (r() - 0.5) * 3;
        let a, b, c, l; do{ a = r() * 2 - 1; b = r() * 2 - 1; c = r() * 2 - 1; l = a * a + b * b + c * c; }while(l > 1 || l < 0.01);
        l = Math.sqrt(l); this.ax[i] = a / l; this.ay[i] = b / l; this.az[i] = c / l;
      }
      for(let i = 0; i < 1200; i++){ this.closed = i > 700; this.step(0); }   // насыпались, потом сверху легла крышка
      this.rest = FIELDS.map(k => this[k].slice());
    }
    // снова как до прокрутки; seed: как их будет крутить в этот раз
    spin(seed){
      const s = seeded(seed);
      this.whirl = (s() < 0.5 ? -1 : 1) * (5.5 + s() * 4.5); this.sway = 7 + s() * 6; this.phase = s() * TAU; this.phase2 = s() * TAU;
      this.pace = 4.6 + s() * 1.3; this.tilt = 0.9 + s() * 0.8; this.skew = (s() - 0.5) * 1.6;
      this.t = 0; this.called = this.held = this.gone = -1; this.falls = false; this.sink = 0;
      if(this.rest) FIELDS.forEach((k, i) => this[k].set(this.rest[i]));
    }
    walls(i){
      const low = Math.max(0, 4.5 - this.y[i]), hx = 3.02 - RIM - low * low * 0.5 - R, hz = 2.33 - RIM - low * low * 0.4 - R;
      if(this.y[i] < BOTTOM) this.y[i] = BOTTOM; if(this.closed && this.y[i] > TOP) this.y[i] = TOP;
      const x = this.x[i], z = this.z[i], dx = Math.max(0, Math.abs(x) - hx + CORNER), dz = Math.max(0, Math.abs(z) - hz + CORNER), l = Math.sqrt(dx * dx + dz * dz);
      if(l <= CORNER) return;
      if(dx) this.x[i] = (x < 0 ? -1 : 1) * (hx - CORNER + dx * CORNER / l); if(dz) this.z[i] = (z < 0 ? -1 : 1) * (hz - CORNER + dz * CORNER / l);
    }
    // капсула, которую уже ведёт к люку, никому не уступает
    apart(){
      const { x, y, z, gone, held, on } = this, D = 2 * R + SKIN;
      for(let i = 0; i < on; i++) if(i !== gone) for(let j = i + 1; j < on; j++){
        if(j === gone) continue;
        const dx = x[i] - x[j]; if(dx > D || dx < -D) continue; const dy = y[i] - y[j]; if(dy > D || dy < -D) continue;
        const dz = z[i] - z[j], q = dx * dx + dy * dy + dz * dz; if(q >= D * D || q === 0) continue;
        const l = Math.sqrt(q), k = (D - l) / l, a = i === held ? 0 : j === held ? k : k * 0.5, b = k - a;
        x[i] += dx * a; y[i] += dy * a; z[i] += dz * a; x[j] -= dx * b; y[j] -= dy * b; z[j] -= dz * b;
      }
    }
    stir(i, power){
      const x = this.x[i], y = this.y[i], z = this.z[i], a = this.t * this.pace + this.phase, k = power * Math.max(0, 1 - (y - 3.9) / 2.6) * H;
      this.vx[i] += (-z * this.whirl + wave(a + y) * this.sway) * k; this.vz[i] += (x * this.whirl * 0.66 + this.skew * wave(a * 0.7) * 4) * k;
      this.vy[i] += (19 + 24 * Math.max(0, wave(a * 1.7 + this.phase2 + x * this.tilt + z * this.skew))) * k;
    }
    // выигравшую тянет к люку
    call(i){
      this.vx[i] += (HATCH.x - this.x[i]) * 60 * H - this.vx[i] * 6 * H; this.vz[i] += (HATCH.z - this.z[i]) * 60 * H - this.vz[i] * 6 * H; this.vy[i] -= 12 * H;
    }
    // ровно над люком, а когда он открыт, вниз
    lead(i){
      const near = v => Math.max(-SLOW, Math.min(SLOW, v)); this.x[i] += near(HATCH.x - this.x[i]); this.z[i] += near(HATCH.z - this.z[i]); const there = Math.abs(HATCH.x - this.x[i]) + Math.abs(HATCH.z - this.z[i]) < 1e-6;
      if(this.falls && there && this.y[i] <= BOTTOM + 1e-9){ this.sink += 16 * H; this.y[i] -= this.sink * H; } else this.y[i] = Math.max(BOTTOM, this.y[i] - SLOW);
      if(this.y[i] < 2.4) this.gone = i;
    }
    // power: сила вращения; calm 0…1: капсулы укладываются
    step(power, calm = 0){
      const { x, y, z, vx, vy, vz, ox, oy, oz, held } = this, keep = power ? 0.996 : 0.975 - calm * 0.3, pull = 16 * (1 - calm * 0.8);
      for(let i = 0; i < this.on; i++){
        ox[i] = x[i]; oy[i] = y[i]; oz[i] = z[i]; if(i === this.gone) continue; if(i === held){ this.lead(i); continue; }
        vy[i] -= pull * H; if(i === this.called) this.call(i); else if(power > 0) this.stir(i, power); x[i] += vx[i] * H; y[i] += vy[i] * H; z[i] += vz[i] * H;
      }
      for(let k = 0; k < 6; k++){ this.apart(); for(let i = 0; i < this.on; i++) if(i !== this.gone && i !== held) this.walls(i); }
      for(let i = 0; i < this.on; i++){
        if(i === this.gone) continue;
        const dx = x[i] - ox[i], dz = z[i] - oz[i]; let a = dx / H * keep, b = (y[i] - oy[i]) / H * keep, c = dz / H * keep;
        const v = Math.sqrt(a * a + b * b + c * c); if(v > FASTEST){ const k = FASTEST / v; a *= k; b *= k; c *= k; }
        vx[i] = a; vy[i] = b; vz[i] = c; const l = Math.sqrt(dx * dx + dz * dz); if(l > 2e-4) this.roll(i, dz / l, -dx / l, l / R * 0.8);
      }
      this.t += H;
    }
    // повернуть ось вокруг лежачей линии (kx, 0, kz)
    roll(i, kx, kz, angle){
      const s = wave(angle), c = wave(angle + TAU / 4), a = this.ax[i], b = this.ay[i], d = this.az[i], along = (kx * a + kz * d) * (1 - c);
      const u = a * c - kz * b * s + kx * along, v = b * c + (kz * a - kx * d) * s, w = d * c + kx * b * s + kz * along, l = Math.sqrt(u * u + v * v + w * w);
      this.ax[i] = u / l; this.ay[i] = v / l; this.az[i] = w / l;
    }
    // ещё одна капсула падает сверху; seed: где и как
    add(seed){
      const i = this.on++, r = seeded(seed + i * 977);
      this.x[i] = (r() - 0.5) * 3.8; this.y[i] = TOP; this.z[i] = (r() - 0.5) * 2.4; this.vx[i] = (r() - 0.5) * 3; this.vy[i] = -5; this.vz[i] = (r() - 0.5) * 2;
    }
    // выигравшая: ближайшая к люку среди тех, что подходят по цвету
    choose(fits){
      let best = -1, least = 1e9;
      for(let i = 0; i < COUNT; i++){ if(!fits(i)) continue; const dx = this.x[i] - HATCH.x, dz = this.z[i] - HATCH.z, far = Math.sqrt(dx * dx + dz * dz) + this.y[i]; if(far < least){ least = far; best = i; } }
      return best;
    }
  }
  const stirring = t => t > 150 && t < AT.stirred ? Math.min(1, (t - 150) / 500) * clamp((AT.stirred - t) / 700) : 0;
  // один шаг прокрутки в момент t: кого позвать, когда открыть люк
  function advance(pile, t, fits){
    if(pile.called < 0 && t >= AT.call) pile.called = pile.choose(fits);
    if(t >= AT.hold) pile.held = pile.called; pile.falls = t >= AT.fall;
    pile.step(stirring(t), span(t, 5700, 900));
  }

  // ================== ВЫПАВШАЯ КАПСУЛА ==================
  // way: куда в этот раз выкатится капсула и лягут её половинки
  function wayOf(seed){
    const r = seeded(seed + 7919), some = a => (r() - 0.5) * 2 * a;
    return { x:some(0.25), yaw:some(0.7), roll:-4 - some(1), cup:[-3.55 + some(0.07), 1.0 + some(0.6), 0.5 + some(0.6), some(0.6), 0.42 + some(0.5)], dome:[3.46 + some(0.1), 1.35 + some(0.3), -(Math.PI - 0.85) + some(0.6), some(0.4), -0.5 + some(0.5)] };
  }
  // пока капсула целая. size: в дверце она чуть меньше
  function wonAt(t, way){
    const go = span(t, AT.drop, 520), roll = easeOut(go), size = mix(0.84, 1, smooth(span(roll, 0.35, 0.5)));
    const hop = Math.abs(Math.sin(go * Math.PI * 1.5)) * 0.16 * (1 - go) * roll;
    return { x:way.x * roll, y:TRAY + R * size + mix(0.12, 0, clamp(go * 3)) + hop, z:mix(1.4, 3.55, roll), spin:(1 - roll) * way.roll, size };
  }
  // половинки: сначала вверх и в стороны, потом вдоль боков автомата назад
  function halvesAt(t, way){
    const w = wonAt(t, way), o = span(t, AT.open, 620), k = easeOut(o), aside = smooth(span(o, 0.45, 0.55)), y = mix(w.y, TRAY + R + RIM, smooth(o));
    const place = ([x, z], lift) => [mix(w.x, x, k), y + hump(o) * lift, mix(w.z, z, aside)];
    const [, , ca, cb, cc] = way.cup, [, , da, db, dc] = way.dome;
    return { k, cup:place(way.cup, 1.1), dome:place(way.dome, 1.4), cupAxis:axisOf(way, 1, w.spin + ca * k, cb * k, cc * k, k), domeAxis:axisOf(way, -1, Math.PI + w.spin + da * k, db * k, dc * k, k) };
  }
  // ось от чашки к крышке (side -1: наоборот) после поворотов; k: насколько половинки уже разошлись
  function axisOf(way, side, a, b, c, k = 0){ const v = turn([0, side, 0], a, b, c), s = Math.sin(way.yaw * (1 - k)), q = Math.cos(way.yaw * (1 - k)); return [v[0] * q + v[2] * s, v[1], v[2] * q - v[0] * s]; }
  const flapAngle = t => clamp(span(t, AT.drop, 520) * 6) * 1.5 * (1 - smooth(span(t, AT.open + 140, 380))) + Math.max(0, Math.sin(t / 45)) * 0.1 * span(t, AT.open + 440, 80) * (1 - span(t, AT.open + 590, 350));
  // билет: место и поворот
  const LEAN = [-0.13, 0.1, 0], SLIP = 1.13;
  const slipAt = (t, way) => unfold(span(t, AT.paper, 780), [way.x, 0, 3.4]);
  // p 0…1: билет раскрывается и садится на поддон; from: откуда, высота от поддона
  function unfold(p, from){
    const e = smooth(p);
    return { p, open:1 - (1 - p) ** 2.4, at:[mix(from[0], 0.16, e), TRAY + 0.02 + mix(from[1], 0, e) + Math.sin(clamp(p * 1.15) * Math.PI) * 0.5 + (1 - p) * 0.25, mix(from[2], 2.86, e)], lean:[LEAN[0] * e, LEAN[1], 0] };
  }
  // подставка: rise высота тарелки, size рост модельки
  const standAt = (t, paper = AT.paper) => { const rise = back(span(t, paper + 120, 400), 1.2); return { shown:t > paper + 120, y:mix(TRAY + 0.1, STAND.y, rise), size:mix(0.22, 1, back(span(t, paper + 420, 440), 1.5)) }; };

  // ================== ЦВЕТ КАПСУЛ ==================
  // Сняты капсулы из чёрного и из белого пластика: любой цвет лежит между ними. Смешиваем в линейном свете, как 3D
  const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, curve = v => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  const LINEAR = Float32Array.from({ length:256 }, (_, i) => 2 * lin(i / 255)), CURVE = Uint8ClampedArray.from({ length:4097 }, (_, i) => Math.round(255 * curve(i / 4096)));
  function plastic(black, white, hex){
    const b = black.data, w = white.data, out = new ImageData(black.width, black.height), d = out.data, [cr, cg, cb] = channels(hex).map(lin);
    for(let i = 0; i < b.length; i += 4){
      if(!b[i + 3]) continue;
      let r = LINEAR[b[i]], g = LINEAR[b[i + 1]], l = LINEAR[b[i + 2]]; r += (LINEAR[w[i]] - r) * cr; g += (LINEAR[w[i + 1]] - g) * cg; l += (LINEAR[w[i + 2]] - l) * cb;
      const low = Math.min(r, g, l), off = low < 0.08 ? low - 6.25 * low * low : 0.04; r -= off; g -= off; l -= off;
      const top = Math.max(r, g, l); if(top > 0.76){ const q = 1 - 0.0576 / (top - 0.52), k = q / top, m = 1 - 1 / (0.15 * (top - q) + 1); r = r * k * (1 - m) + q * m; g = g * k * (1 - m) + q * m; l = l * k * (1 - m) + q * m; }
      d[i] = CURVE[Math.max(0, r) * 4096 | 0]; d[i + 1] = CURVE[Math.max(0, g) * 4096 | 0]; d[i + 2] = CURVE[Math.max(0, l) * 4096 | 0]; d[i + 3] = b[i + 3];
    }
    const c = sheet(out.width, out.height); c.getContext('2d').putImageData(out, 0, 0); return c;
  }
  function nearest(hex, list){
    const a = channels(hex); let best = list[0], least = 9;
    for(const c of list){ const d = channels(c).reduce((n, v, i) => n + (v - a[i]) ** 2, 0); if(d < least){ least = d; best = c; } } return best;
  }

  // ================== СНИМКИ ==================
  let art = null;   // общие снимки: { map, pictures: имя → Image }
  const arts = {};   // то же у каждой машины: caps, reel…
  // Капсула снята 170 раз под разными углами: номер самого близкого снимка и остаток поворота на экране
  function snapshotOf(p, axis, { tilts, count }){
    const [tilt, spin] = facing(p, axis), row = Math.round(tilt / Math.PI * (tilts.length - 1)), from = tilts[row], n = (tilts[row + 1] ?? count) - from, step = spin / (2 * Math.PI) * n, near = Math.round(step);
    return { i:from + (near % n + n) % n, rest:n > 1 ? (step - near) / n * 2 * Math.PI : 0 };
  }
  async function decoded({ map, pictures }){
    const out = {}; await Promise.all(Object.entries(pictures).map(async ([name, src]) => { const i = new Image(); i.src = src; await i.decode(); out[name] = i; })); return { map, pictures:out };
  }
  // name: машина, чьи снимки нужны; её файл уже загружен
  async function open(name = 'caps'){ art ||= arts.caps = await decoded(window.GiveawayArt); arts[name] ||= await decoded(window.GiveawayArt[name]); }
  const SIZES = [0.25, 0.4, 0.55, 0.8];   // рабочие размеры: при небольшом изменении машины снимки не готовятся заново
  const kits = new Map();   // машина и размер → WeakRef: снимки живут, пока их держит хоть одна машина
  // Снимки одной машины в одном рабочем размере, общие для всех машин на странице
  class Kit{
    constructor(name, k){ this.k = k; this.art = arts[name]; this.cell = Math.ceil(art.map.sprite * k); this.paints = new Map(); this.layers = new Map(); }
    layer(name){
      if(!this.layers.has(name)){ const i = this.art.pictures[name], c = sheet(i.width / art.map.scale * this.k, i.height / art.map.scale * this.k), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); this.layers.set(name, c); }
      return this.layers.get(name);
    }
    // каждая клетка листа уменьшается отдельно, чтобы соседние не затекали друг в друга
    pixels(name, count){
      const { cols, cell:from } = art.map, to = this.cell, c = sheet(cols * to, Math.ceil(count / cols) * to), x = c.getContext('2d', { willReadFrequently:true }); x.imageSmoothingQuality = 'high';
      for(let i = 0; i < count; i++){ const a = i % cols, b = i / cols | 0; x.drawImage(art.pictures[name], a * from, b * from, from, from, a * to, b * to, to, to); }
      return x.getImageData(0, 0, c.width, c.height);
    }
    // лист капсул одного цвета: { canvas, cells: номер снимка → клетка }. what: whole, cup или dome
    capsules(what, hex){
      const key = what + hex; if(this.paints.has(key)) return this.paints.get(key);
      const cells = art.map[what + 'Cells'], count = cells ? cells.length : art.map.count, white = what === 'dome' ? 'dome0' : what + '1';
      const pair = this[what] ||= [this.pixels(what + '0', count), white === 'dome0' ? null : this.pixels(white, count)];
      const made = { canvas:plastic(pair[0], pair[1] || pair[0], hex), at:cells ? i => { const n = cells.indexOf(i); return n < 0 ? cells.reduce((a, c, j) => Math.abs(c - i) < Math.abs(cells[a] - i) ? j : a, 0) : n; } : i => i };
      if(this.paints.size > 24) this.paints.delete(this.paints.keys().next().value);
      this.paints.set(key, made); return made;
    }
  }
  function kitOf(name, k){ const key = name + k; let kit = kits.get(key)?.deref(); if(!kit) kits.set(key, new WeakRef(kit = new Kit(name, k))); return kit; }

  // ================== БИЛЕТ ==================
  // Живой текст на бумаге, сложенной гармошкой из шести полос; рисуется полосками в перспективе автомата
  const LAMP = [253, 245, 234], W = 5.9, SH = 2.2, PANELS = 6, SEG = 8, NX = PANELS * SEG, PX = 200, TW = PX * PANELS, TH = PX * SH;
  function fitFont(x, text, face, weight, max, width, min = 30){ let s = max; do{ x.font = `${weight} ${s}px ${face}`; s -= 2; }while(x.measureText(text).width > width && s > min); return s + 2; }
  function clip(x, text, width){ if(x.measureText(text).width <= width) return text; while(text.length > 1 && x.measureText(text + '…').width > width) text = text.slice(0, -1); return text.trimEnd() + '…'; }
  function twoLines(x, text){
    const w = text.match(/[^ _-]*[ _-]|[^ _-]+/g) || []; if(w.length < 2) return [text]; let best = null;   // после пробела, а в нике после _ и -
    for(let i = 1; i < w.length; i++){ const l = [w.slice(0, i).join('').trimEnd(), w.slice(i).join('')], m = Math.max(...l.map(s => x.measureText(s).width)); if(!best || m < best.m) best = { m, l }; } return best.l;
  }
  // цвет краски под тёплой лампой, поделённый на свет, который добавит drawSlip
  function printed(hex){ const c = channels(hex).map(v => lin(v) * 0.83 + 0.0094), low = Math.min(...c), off = low < 0.08 ? low - 6.25 * low * low : 0.04; return `rgb(${c.map((v, i) => Math.min(255, Math.round(curve(v - off) * 255 * 255 / LAMP[i])))})`; }
  // d: { top, big, sub, label, num, color }
  function printSlip(d, face, paper){
    const c = sheet(TW, TH), x = c.getContext('2d'), r = seeded(77), left = 98, width = PX * 5 - left - 30, ink = isLight(paper) ? INK : PAPER, base = d.sub ? TH - 130 : TH - 75;
    x.fillStyle = paper; x.fillRect(0, 0, TW, TH); x.fillStyle = printed(d.color); x.fillRect(PX * 5 + 3, 0, PX, TH); x.fillStyle = ink;
    if(d.top){ fitFont(x, d.top, face, 600, 66, width); x.fillText(clip(x, d.top, width), left, 113); }
    let size = fitFont(x, d.big, face, 850, 150, width), lines = [d.big];
    if(size < 95){ x.font = `850 95px ${face}`; lines = twoLines(x, d.big); size = Math.min(...lines.map(l => fitFont(x, l, face, 850, 107, width, 46))); }
    x.font = `850 ${size}px ${face}`; lines.forEach((l, i) => x.fillText(clip(x, l, width), left - size * 0.05, base - (lines.length - 1 - i) * size * 1.02));
    if(d.sub){ fitFont(x, d.sub, face, 600, 52, width); x.fillText(clip(x, d.sub, width), left, TH - 52); }
    if(d.num){
      const middle = PX * 5.5 + 2; x.fillStyle = isLight(d.color) ? INK : PAPER; x.textAlign = 'center';
      fitFont(x, d.label, face, 600, 46, 160); x.fillText(d.label, middle, 113); fitFont(x, d.num, face, 850, 88, 146); x.fillText(d.num, middle, base);
    }
    // волокна бумаги и потёртые сгибы
    for(let i = 0; i < 2600; i++){ x.globalAlpha = 0.04 + r() * 0.05; x.strokeStyle = r() < 0.5 ? '#7a6850' : '#fffaf0'; const a = r() * 6.3, l = 3 + r() * 8, px = r() * TW, py = r() * TH; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
    x.fillStyle = '#fbf5e8'; for(let k = 1; k < PANELS; k++) for(let y = 0; y < TH; y += 3){ x.globalAlpha = 0.05 + r() * 0.2; x.fillRect(k * PX - 0.5, y, 1.2, 3); }
    c.paper = paper; return c;
  }
  const SPOT = unit([-10, 12.4, 16.1]), KEY = unit([-8, 13, 16]);
  const lit = n => 0.28 + 0.2 * (0.5 + n[1] * 0.5) + 0.17 * Math.max(0, dot(n, KEY)) + 0.5 * Math.max(0, dot(n, SPOT)), FLAT = lit(turn([0, 0, 1], ...LEAN));
  // точки бумаги: open 0 сложена в капсуле, 1 раскрыта. point(полоска, высота) → точка сцены
  function slipShape({ open, at, lean }){
    const step = (x, a, b) => smooth(clamp((x - a) / (b - a))), fold = mix(1.5, 0.27, Math.min(1, open * 1.25)), half = mix(Math.PI, 0.05, step(open, 0.45, 1)), xs = [0], zs = [0];
    for(let i = 1; i <= NX; i++){ const u = (i - 0.5) / NX * PANELS % 1, bend = fold * (Math.floor((i - 0.5) / SEG) % 2 ? -1 : 1) * (1 - 0.22 * Math.cos(u * Math.PI * 2)); xs.push(xs[i - 1] + Math.cos(bend) * W / NX); zs.push(zs[i - 1] + Math.sin(bend) * W / NX); }
    const mid = xs[NX] / 2, bulge = 0.07 * step(half, 0.3, 1.5);
    return (i, y) => { const up = Math.max(0, y - SH / 2), p = turn([(xs[i] - mid) * SLIP, (Math.min(y, SH / 2) + up * Math.cos(half)) * SLIP, (zs[i] + up * Math.sin(half) + (up ? bulge : 0)) * SLIP], ...lean); return [p[0] + at[0], p[1] + at[1], p[2] + at[2]]; };
  }
  let shaded = null, blank = null;
  function drawSlip(ctx, print, shape){
    const point = slipShape(shape), faces = [];
    for(const [low, high] of [[0, SH / 2], [SH / 2 + 1e-6, SH]]){
      const row = [];
      for(let i = 0; i < NX; i++){ const p = [point(i, high), point(i + 1, high), point(i, low), point(i + 1, low)], n = unit(cross(p[1].map((v, k) => v - p[0][k]), p[0].map((v, k) => v - p[2][k]))); row.push({ i, low, p, n, z:p[0][2] + p[3][2] }); }
      faces.push(...row.sort((a, b) => a.z - b.z));
    }
    // свет ложится на копию печати целиком: по полоскам были бы видны швы
    const tone = l => `rgb(${LAMP.map(v => v * l | 0)})`, px = ctx.getTransform().a, sw = TW / NX, sh = TH / 2; shaded ||= sheet(TW, TH); blank ||= sheet(TW, 4);
    for(const f of faces){
      f.at = f.p.map(q => project(...q)); const [A, B, C] = f.at; f.front = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
      f.light = 1 - (1 - Math.min(1, lit(f.front ? f.n : f.n.map(v => -v)) / FLAT * 0.99)) * mix(0.7, 0.54, shape.open);
    }
    const shades = (x, upper) => { const g = x.createLinearGradient(0, 0, TW, 0); faces.filter(f => !!f.low === upper).sort((a, b) => a.i - b.i).forEach(f => g.addColorStop((f.i + 0.5) / NX, tone(f.light))); return g; };
    const x = shaded.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(print, 0, 0); x.globalCompositeOperation = 'multiply';
    for(const upper of [true, false]){ x.fillStyle = shades(x, upper); x.fillRect(0, upper ? 0 : sh, TW, sh); }
    const y = blank.getContext('2d'); y.globalCompositeOperation = 'copy'; y.fillStyle = print.paper; y.fillRect(0, 0, TW, 4); y.globalCompositeOperation = 'multiply'; y.fillStyle = shades(y, true); y.fillRect(0, 0, TW, 4);   // изнанка верхней половины
    for(const { i, low, front, at:[A, B, C] } of faces){
      const more = Math.min(sw, sw * 0.9 / px / Math.max(0.3, Math.abs(B[0] - A[0]))), w = i === NX - 1 ? sw : sw + more, h = low ? sh + 1.6 / px : sh;
      ctx.save(); ctx.transform((B[0] - A[0]) / sw, (B[1] - A[1]) / sw, (C[0] - A[0]) / sh, (C[1] - A[1]) / sh, A[0], A[1]);
      if(front) ctx.drawImage(shaded, i * sw, low ? 0 : sh, w, h, 0, 0, w, h); else ctx.drawImage(blank, i * sw, 0, w, 4, 0, 0, w, h);
      ctx.restore();
    }
    return [[0, 0], [0, SH], [SEG * 2, SH], [SEG * 2, 0]].map(([i, h]) => project(...point(i, h)));   // левая треть: на неё падает тень чашки
  }

  // ================== МОДЕЛЬКИ ПРИЗОВ ==================
  // Свои модельки; пока модератор не выбрал сам, подходящая угадывается по названию приза. Порядок важен: сначала точные слова
  const TOYS = {
    rifle:['Винтовка', /ak-?47|m4a|винтов|гвинтів|автомат|rifle|gewehr|galil|famas|\baug\b/i], sniper:['Снайперка', /\bawp\b|авп|ssg|scout|снайпер|sniper|scharfsch/i],
    pistol:['Пистолет', /glock|\busp|deagle|desert|p250|пистол|пістол|глок|дигл|pistol|tec-9|five-?seven/i], karambit:['Керамбит', /керамбит|karambit|коготь|кіготь|claw/i],
    knife:['Нож', /нож|ніж|knife|messer|bayonet|штык|\bm9\b/i], gloves:['Перчатки', /перчат|рукавич|gloves|handschuh|wraps|обмотк/i], sticker:['Наклейка', /наклей|наліп|стикер|стікер|sticker|aufkleber|патч|граффити/i],
    money:['Деньги', /деньг|грош|рубл|грив|доллар|долар|евро|євро|донат|donat|money|geld|cash|\$|€|₴|₽|баланс|steam/i], sub:['Сабка', /(^|\s)саб(к|\s|$)|подпис|підпис|\bsub|\babo\b|premium|прем|nitro|vip|вип|віп/i],
    box:['Сюрприз', /сюрприз|коробк|секрет|mystery|\bbox|подарок|подарун|кейс|\bcase|gift|geschenk/i], cup:['Кубок', /кубок|трофей|trophy|pokal|побед|перемог/i], headphones:['Наушники', /наушник|навушник|гарнитур|гарнітур|headphone|headset|kopfh/i],
    gamepad:['Геймпад', /геймпад|джойст|gamepad|controller|(^|\s)(игр|гра)|\bgame|spiel/i], key:['Ключ', /ключ|\bkey|schlüssel/i], ban:['Бан', /\bban\b|(^|\s)бан(\s|$)|таймаут|мут(\s|$)|timeout|mute/i], bubble:['Сообщение', /чат|привет|привіт|сообщ|повідом|chat|hello|hallo|nachricht|shout/i],
    mug:['Кружка', /кружк|чашк|горнят|\bmug|tasse|мерч|merch/i], note:['Песня', /песн|пісн|трек|музык|музик|song|music|musik|lied/i], star:['Звезда', /звезд|зірк|\bstar|stern|очк|балл|бал(и|ів)|point|punkt/i],
  };
  const guess = name => Object.keys(TOYS).find(k => TOYS[k][1].test(name || '')) || 'box';
  const toyOf = (key, name) => TOYS[key] ? key : guess(name);
  // своя картинка приза стоит в рамке: [A, B, C] углы проёма (левый верхний, правый верхний, левый нижний)
  function framed(x, image, [A, B, C]){
    const S = 100, k = Math.min((S - 6) / image.naturalWidth, (S - 6) / image.naturalHeight), w = image.naturalWidth * k, h = image.naturalHeight * k;
    x.save(); x.transform((B[0] - A[0]) / S, (B[1] - A[1]) / S, (C[0] - A[0]) / S, (C[1] - A[1]) / S, A[0], A[1]); x.beginPath(); x.rect(0, 0, S, S); x.clip(); x.imageSmoothingQuality = 'high';
    x.drawImage(image, (S - w) / 2, (S - h) / 2, w, h);
    // тень рамки и блик стекла
    for(const g of [x.createLinearGradient(0, 0, 0, 9), x.createLinearGradient(0, 0, 7, 0)]){ g.addColorStop(0, 'rgba(20,10,30,.45)'); g.addColorStop(1, 'rgba(20,10,30,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }
    x.fillStyle = 'rgba(255,255,255,.13)'; x.beginPath(); [[52, 0], [80, 0], [30, S], [2, S]].forEach(p => x.lineTo(...p)); x.fill(); x.restore();
  }
  const toyPicture = key => window.GiveawayArt.pictures['toy-' + key];

  // ================== МАШИНА ==================
  // Общее: холст, табличка, билет, подставка и гаснущий свет. show() говорит, что показать, frame() рисует момент прокрутки.
  // Машина сама решает: renew() новые данные, resized() холст другого размера, end() когда всё встало,
  // drawMachine(x, t, dim) то, что гаснет, и pose(t) весь кадр
  const CARD_W = 1640, CARD_H = 540;
  const DROP_MS = 110, FALL_MS = 520;   // между предметами, которые падают при сборе, и сколько летит один
  class Scene{
    constructor(canvas, name){ this.canvas = canvas; this.name = name; this.map = arts[name].map; this.ctx = canvas.getContext('2d'); this.version = 0; this.drawn = ''; }
    // s: { id, spin (начало прокрутки или 0), win (цвет выпавшего), title, who, slip, toy, picture, face, accent, paper } и своё у каждой машины
    show(s){
      const key = JSON.stringify(s, (_, v) => v instanceof Image ? v.src : v); if(key === this.shown && !s.again) return false; this.shown = key; this.s = s;
      this.print = s.slip.big ? printSlip({ ...s.slip, color:s.win || s.accent || CARD }, s.face, s.paper || PAPER) : null; this.signs = this.pair = null; this.renew(); this.version++; return true;
    }
    // px: сколько точек экрана в пикселе снимка
    size(px){
      const k = SIZES.find(v => v >= px - 0.02) || SIZES.at(-1); if(this.kit?.k === k) return;
      const [, , w, h] = this.map.box; this.kit = kitOf(this.name, k); this.caps = kitOf('caps', k); this.canvas.width = Math.round(w * k); this.canvas.height = Math.round(h * k);
      this.signs = this.pair = null; this.resized(k); this.version++;
    }
    // t: мс от начала прокрутки. Ничего не делает, если этот момент уже на холсте. true: следующий кадр будет другим и без прокрутки
    frame(t, px){
      this.size(px); t = this.s.spin ? Math.max(0, Math.min(t, this.end())) : 0;
      const alive = this.alive(), key = this.version + '|' + t; if(this.drawn === key && !alive) return false; this.drawn = key; this.pose(t); return !!alive;
    }
    resized(){}
    // сбор участников: по предмету на каждого вошедшего, не больше max. Кто вошёл раньше (страницу перезагрузили), уже лежит
    gatherDrops(max){
      const { id, fill } = this.s; if(fill == null){ this.fillId = null; return; }
      const want = Math.min(max, fill); if(this.fillId !== id || want < this.fell.length){ this.fillId = id; this.fell = Array(want).fill(-Infinity); }
      this.want = want;
    }
    // предметы падают в настоящем времени. true: нужен следующий кадр
    alive(){
      if(this.s?.fill == null) return false;
      const now = performance.now(); if(this.fell.length < this.want && !(now - this.fell.at(-1) < DROP_MS)) this.fell.push(now);
      if(this.fell.length < this.want || now - this.fell.at(-1) < FALL_MS) return (this.falling = true);
      const last = !!this.falling; this.falling = false; return last;   // ещё один кадр: всё легло
    }
    // на сколько i-й предмет ещё выше своего места: падает с высоты height и раз подпрыгивает
    above(i, height){
      const k = clamp((performance.now() - this.fell[i]) / FALL_MS); return k < 0.75 ? height * (1 - (k / 0.75) ** 2) : Math.sin((k - 0.75) / 0.25 * Math.PI) * 0.14;
    }
    // свет гаснет: точная смесь двух готовых картинок. dim 0…1; still: момент, на котором машина встала
    drawLights(t, dim, still){
      const { canvas, ctx:x } = this, { k } = this.kit, [ox, oy] = this.map.box, camera = c => { c.setTransform(k, 0, 0, k, -ox * k, -oy * k); };
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, canvas.width, canvas.height); x.imageSmoothingQuality = 'medium'; camera(x);
      if(!dim) return this.drawMachine(x, t, 0);
      this.pair ||= [0, 1].map(d => { const c = sheet(canvas.width, canvas.height), y = c.getContext('2d'); camera(y); this.drawMachine(y, still, d); return c; });
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'lighter'; this.pair.forEach((c, d) => { x.globalAlpha = d ? dim : 1 - dim; if(x.globalAlpha) x.drawImage(c, 0, 0); }); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; camera(x);
    }

    // цвет бумаги и краски при свете (dim 0) и без него (1)
    soft(hex, dim){ const [r, g, b] = channels(hex), grey = r * 0.3 + g * 0.6 + b * 0.1; return `rgb(${[r, g, b].map(v => Math.round(255 * (dim ? v * 0.14 + grey * 0.86 : v)))})`; }
    // табличка 1640×540: цвет, название и строка под ним, у кейса слева его картинка. held: сидит в двух зажимах, под ними пусто
    paintCard(x, dim, held, logo){
      const w = CARD_W, h = CARD_H, { face, title, who } = this.s, tint = this.s.accent || CARD, clips = held ? [[1522, h + 5], [1522, h - 74], [1318, h - 74], [1318, h + 5], [322, h + 5], [322, h - 74], [118, h - 74], [118, h + 5]] : [];
      x.fillStyle = this.soft(tint, dim); x.beginPath(); [[0, 0], [w + 5, 0], [w + 5, h + 5], ...clips, [0, h + 5]].forEach(q => x.lineTo(...q)); x.fill();
      x.globalCompositeOperation = 'source-over'; x.fillStyle = isLight(tint) ? dim ? DIM_INK : INK : dim ? '#8b8590' : PAPER;
      let left = 100; if(logo){ const k = Math.min(400 / logo.naturalWidth, 360 / logo.naturalHeight), lw = logo.naturalWidth * k, lh = logo.naturalHeight * k; x.globalAlpha = dim ? 0.5 : 1; x.drawImage(logo, 80, 230 - lh / 2, lw, lh); x.globalAlpha = 1; left = 120 + lw; }
      const room = 1520 - left; fitFont(x, title, face, 850, 260, room, 60); x.fillText(clip(x, title, room), left, who ? 258 : 330); if(who){ fitFont(x, who, face, 600, 104, room, 60); x.fillText(clip(x, who, room), left + 8, 392); }
    }
    printCard(dim, held, logo){ const c = sheet(CARD_W, CARD_H); this.paintCard(c.getContext('2d'), dim, held, logo); return c; }
    // то же в копии снимка с пустой табличкой, один раз. corners: левый верхний угол, правый верхний, левый нижний
    writeSigns(name, box, [A, B, C]){
      this.signs = [0, 1].map(dim => {
        const from = this.kit.layer(name + dim), c = sheet(from.width, from.height), x = c.getContext('2d'); x.drawImage(from, 0, 0); x.scale(this.kit.k, this.kit.k); x.translate(-box[0], -box[1]);
        x.transform((B[0] - A[0]) / CARD_W, (B[1] - A[1]) / CARD_W, (C[0] - A[0]) / CARD_H, (C[1] - A[1]) / CARD_H, A[0], A[1]); x.globalCompositeOperation = 'multiply'; this.paintCard(x, dim, true); return c;
      });
    }

    // ---------- части кадра ----------
    layer(x, canvas, [bx, by, w, h]){ x.drawImage(canvas, bx, by, w, h); }
    // кадр i с листа, без крайнего пикселя: иначе по краю видна полоска соседнего кадра
    strip(x, name, i, [bx, by, w, h]){ const s = this.kit.layer(name), cols = this.map[name + 'Cols'], sw = s.width / cols, sh = s.height / Math.ceil(this.map[name + 'Frames'] / cols), e = 1 / this.kit.k; x.drawImage(s, i % cols * sw + 1, (i / cols | 0) * sh + 1, sw - 2, sh - 2, bx + e, by + e, w - e * 2, h - e * 2); }
    capsule(x, sheetOf, p, axis, size = 1){
      const [px, py, s] = project(...p), { map } = art, { cols } = map, z = this.kit.cell, half = s * map.units / 2 * size, shot = snapshotOf(p, axis, map), i = sheetOf.at(shot.i), c = Math.cos(shot.rest), q = Math.sin(shot.rest);
      x.save(); x.transform(c, -q, q, c, px, py); x.drawImage(sheetOf.canvas, i % cols * z, (i / cols | 0) * z, z, z, -half, -half, half * 2, half * 2); x.restore();
      return [px, py, s * R];
    }
    shadow(x, [px, py, pz], size, alpha, deep = size){
      const h = py - TRAY, a = [px + h * 0.5, TRAY, pz - h * 0.8], o = project(...a), u = project(a[0] + size, a[1], a[2]), v = project(a[0], a[1], a[2] + deep);
      x.save(); x.globalAlpha *= alpha; x.transform(u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]); x.drawImage(blob(), -1, -1, 2, 2); x.restore();
    }
    // билет с тенью; shape: см. unfold. Возвращает его левую треть
    drawSlip(x, print, shape){ x.save(); x.globalAlpha = shape.p; this.shadow(x, [0.55, TRAY, 2.35], 3.5, 0.5, 0.8); x.restore(); return drawSlip(x, print, shape); }
    // подставка поднимается из поддона, приз на ней вырастает; from [x, y]: он прилетает оттуда
    drawPrize(x, t, paper, from){
      const { toy, picture } = this.s, { shown, y, size } = standAt(t, paper); if(!toy && !picture || !shown && !from) return;
      const { map } = art, [px, top] = project(STAND.x, STAND.y, STAND.z), down = project(STAND.x, y, STAND.z)[1] - top, floor = project(STAND.x, TRAY, STAND.z)[1] + 4, [bx, by, w, h] = map.stand;
      if(shown){ this.shadow(x, [STAND.x, TRAY, STAND.z], 0.42, 0.5); x.save(); x.beginPath(); x.rect(bx, 0, w, floor); x.clip(); x.drawImage(this.caps.layer('stand'), bx, by + down, w, h); x.restore(); }
      const go = from ? smooth(span(t, paper + 60, 640)) : 1; x.save();
      if(from) x.translate(mix(from[0], px, go), mix(from[1], top + (go < 1 ? 0 : down), go) - hump(go) * 90); else x.translate(px, top + down);
      const k = from ? mix(0.75, 1, go) : size; x.scale(k, k); this.drawModel(x, picture ? 'frame' : toy, picture, -px, -top); x.restore();
    }
    drawModel(x, key, picture, dx, dy){ drawToy(x, key, dx, dy); if(picture) framed(x, picture, art.map.frame.map(([a, b]) => [a + dx, b + dy])); }
    // моделька приза внутри чего-то: стоит на точке (cx, bottom) и помещается в w×h
    drawSmall(x, { toy, picture, glyph }, cx, bottom, w, h){
      if(glyph){ x.fillStyle = PAPER; x.beginPath(); x.arc(cx, bottom - h / 2, h * 0.46, 0, 7); x.fill(); x.fillStyle = INK; x.font = `850 ${h * 0.8}px ${this.s.face}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(glyph, cx, bottom - h * 0.47); return; }
      const key = picture ? 'frame' : toy, [tx, ty, tw, th] = art.map.toys[key], [a, b, c, d] = seenOf(key), k = Math.min(w / c, h / d); x.save(); x.translate(cx, bottom); x.scale(k, k); this.drawModel(x, key, picture, -tx - a - c / 2, -ty - b - d); x.restore();
    }
    spot(){ return blob(); }
    // гасит цвет готовой картинки: grey 0…1, dark сколько света убрать
    greyOut(c, grey, dark){
      const x = c.getContext('2d'), m = this.mask ||= sheet(c.width, c.height); if(m.width !== c.width || m.height !== c.height){ m.width = c.width; m.height = c.height; } const y = m.getContext('2d'); y.globalCompositeOperation = 'copy'; y.drawImage(c, 0, 0);
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'saturation'; x.globalAlpha = grey; x.fillStyle = '#808080'; x.fillRect(0, 0, c.width, c.height); x.globalAlpha = 1;
      if(dark){ x.globalCompositeOperation = 'source-over'; x.fillStyle = `rgba(14,10,20,${dark})`; x.fillRect(0, 0, c.width, c.height); } x.globalCompositeOperation = 'destination-in'; x.drawImage(m, 0, 0); x.restore();
    }
  }
  // где на снимке модельки что-то нарисовано: [x, y, ширина, высота] в пикселях снимка 1920×1080
  const seen = {};
  function seenOf(key){
    if(seen[key]) return seen[key]; const i = art.pictures['toy-' + key], c = sheet(i.width, i.height), x = c.getContext('2d', { willReadFrequently:true }); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let l = c.width, t = c.height, r = 0, b = 0;
    for(let y = 0; y < c.height; y++) for(let q = 0; q < c.width; q++) if(d[(y * c.width + q) * 4 + 3] > 60){ l = Math.min(l, q); r = Math.max(r, q + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
    const k = art.map.toys[key][2] / i.width; return seen[key] = [l * k, t * k, (r - l) * k, (b - t) * k];
  }
  function drawToy(x, key, dx, dy){ const [tx, ty, w, h] = art.map.toys[key]; x.drawImage(art.pictures['toy-' + key], tx + dx, ty + dy, w, h); }

  // ================== АВТОМАТ С КАПСУЛАМИ ==================
  const SETTLE_AFTER = 900, REST_AFTER = 2400;   // между капсулами; когда начинают и когда кончают укладываться
  // Сбор участников: капсулы очередью залетают в щель под крышкой. Пауза между ними, полёт, сколько крышка ещё ждёт
  const BURST_MS = 85, FLY_MS = 240, HOLD_MS = 220, LIFT_MS = 90, SHUT_MS = 170;
  // нижний край крышки на снимке, от левого верхнего угла; она поднимается правой стороной на TILT вокруг левого угла
  const LID_EDGE = [[0, 200], [20, 203], [40, 204], [100, 206], [337, 208], [450, 209], [620, 210], [675, 205]], HINGE = [15, 203], TILT = 0.19;
  const HEADROOM = 130;   // место на холсте над табличкой для поднятой крышки
  const roomy = ([x, y, w, h]) => [x, y - HEADROOM, w, h + HEADROOM];
  // s.balls: цвета капсул в колбе. s.fill: идёт сбор участников, в колбе по капсуле на каждого
  class Caps extends Scene{
    constructor(canvas){ super(canvas, 'caps'); this.map = { ...this.map, box:roomy(this.map.box) }; }
    end(){ return AT.end; }
    renew(){
      if(this.s.fill != null) return this.gather();
      this.flights = []; this.lid = 0;
      const { s } = this; this.colors = [...new Set(s.balls)]; this.fits = nearest(s.win || this.colors[0], this.colors);
      const layout = hash(s.id); if(this.layout !== layout){ this.layout = layout; this.pile = new Pile(layout); this.seed = null; }
      if(this.seed !== s.spin){ this.seed = s.spin; this.rewind(); }
      this.way = wayOf(hash(s.spin)); this.pileFor = null; this.dimmed = false;
    }
    gather(){
      const id = 'fill' + hash(this.s.id), want = Math.min(COUNT, this.s.fill), fresh = this.layout !== id || want < this.pile.on;
      this.layout = id; this.want = want; this.way = wayOf(hash(this.s.id));
      if(!fresh) return;
      this.pileFor = null; this.dimmed = false; this.flights = []; this.lid = 0;
      // кто уже вошёл (пульт или OBS перезагрузили), тот сразу лежит
      const p = this.pile = new Pile(hash(this.s.id)); p.on = 0; this.last = 0; this.wait = BURST_MS; this.idle = REST_AFTER;
      while(p.on < want){ p.add(hash(this.s.id)); for(let i = 0; i < 24; i++) p.step(0); }
      for(let i = 0; i < 360; i++) p.step(0, span(i, 120, 240));
    }
    // капсулы летят и падают в настоящем времени. true: ещё не всё улеглось или крышка открыта
    alive(){
      if(this.s.fill == null) return false;
      const p = this.pile, now = performance.now(); let left = this.last ? Math.min(100, now - this.last) : STEP; this.last = now;
      if(p.on >= this.want && this.idle >= REST_AFTER && !this.lid){ this.last = 0; return false; }
      let moved = false;
      for(; left > 0; left -= STEP){
        this.wait += STEP; this.idle += STEP;
        const coming = p.on + this.flights.length;
        if(coming < this.want && this.wait >= BURST_MS){ this.flights.push(this.flightOf(coming)); this.wait = 0; }
        for(const f of this.flights) f.age += STEP;
        while(this.flights[0]?.age >= FLY_MS){ this.land(this.flights.shift()); this.idle = 0; }
        const open = this.flights.length || p.on < this.want || this.idle < HOLD_MS;
        this.lid = clamp(this.lid + (open ? STEP / LIFT_MS : -STEP / SHUT_MS));
        if(p.on && this.idle < REST_AFTER){ p.step(0, span(this.idle, SETTLE_AFTER, REST_AFTER - SETTLE_AFTER)); moved = true; }
      }
      if(moved) this.pileFor = null; return true;
    }
    // i-я капсула: откуда-то справа сверху в щель и на своё место под крышкой
    flightOf(i){
      const r = seeded(hash(this.s.id) + i * 977), to = [0.3 + r() * 1.5, TOP, (r() - 0.5) * 2.4];
      return { age:0, color:this.s.balls[i], from:[5.3 + r() * 0.5, TOP + 0.5 + r() * 0.8, to[2]], via:[3.4, TOP + 1.5, to[2]], to };
    }
    spotOf({ age, from, via, to }){ const k = clamp(age / FLY_MS), q = 1 - k; return from.map((v, n) => v * q * q + via[n] * 2 * q * k + to[n] * k * k); }
    land({ to:[x, y, z] }){ const p = this.pile, i = p.on; p.add(hash(this.s.id)); p.x[i] = x; p.y[i] = y; p.z[i] = z; p.vx[i] = -7; p.vy[i] = -12; this.pileFor = null; }
    drawFlights(x){ for(const f of this.flights) this.capsule(x, this.kit.capsules('whole', f.color), this.spotOf(f), [Math.sin(f.age / 40), Math.cos(f.age / 40), 0]); }
    // снимок спереди: при сборе крышка с табличкой приподнята, а летящие капсулы проходят под ней
    drawFront(x, dim){
      const [bx, by, bw, bh] = art.map.front, front = () => this.layer(x, this.signs[dim], art.map.front);
      if(!this.lid){ front(); return void this.drawFlights(x); }
      const part = edge => { x.beginPath(); x.moveTo(bx, edge); LID_EDGE.forEach(([a, b]) => x.lineTo(bx + a, by + b)); x.lineTo(bx + bw, edge); x.clip(); };
      x.save(); part(by + bh); front(); x.restore(); this.drawFlights(x);
      x.save(); x.translate(bx + HINGE[0], by + HINGE[1]); x.rotate(-TILT * smooth(this.lid)); x.translate(-bx - HINGE[0], -by - HINGE[1]); part(by); front(); x.restore();
    }
    rewind(){ this.pile.spin(hash(this.seed)); this.simmed = 0; this.pileFor = null; this.dimmed = false; }
    resized(k){ const [, , w, h] = this.map.bowl; this.pileSheet = sheet(w * k, h * k); this.pileDim = sheet(w * k, h * k); this.pileFor = null; this.dimmed = false; }

    sim(t){
      const until = Math.min(t, AT.still); if(until < this.simmed - STEP) this.rewind();
      while(this.simmed < until){ advance(this.pile, this.simmed, i => this.s.balls[i] === this.fits); this.simmed += STEP; this.pileFor = null; }
    }
    // тень на капсуле: крышка сверху, передние капсулы и круглые тени соседей между ней и лампой
    shade(x, i, [px, py, r], power){
      const p = this.pile, X = p.x[i], Y = p.y[i], Z = p.z[i], beyond = Z - 1.231 * Y + 5.9, deep = power * 0.2 * clamp((1.5 - Z) / 3.4), top = clamp(0.5 - (beyond - 0.62) / 1.1), bottom = clamp(0.5 - (beyond + 0.75) / 1.1), dark = a => `rgba(11,4,22,${a})`;
      x.beginPath(); x.arc(px, py, r + 1.5, 0, 7);
      const g = x.createLinearGradient(px + r * 0.2, py - r, px - r * 0.2, py + r); g.addColorStop(0, dark(deep + top * 0.27 * power)); g.addColorStop(1, dark(deep + bottom * 0.27 * power)); x.fillStyle = g; x.fill();
      if(top + bottom > 1.7) return;
      for(let j = 0; j < p.on; j++){
        if(j === i || j === p.gone) continue; const dx = p.x[j] - X, dy = p.y[j] - Y, dz = p.z[j] - Z, along = -dx * 0.362 + dy * 0.588 + dz * 0.724; if(along < 0.3 || along > 3) continue;
        const ox = dx + along * 0.362, oy = dy - along * 0.588, oz = dz - along * 0.724, q = ox * ox + oy * oy + oz * oz; if(q > 3.2 * R * R) continue;
        const lift = Math.sqrt(Math.max(0, R * R - q)), [sx, sy, ss] = project(X + ox - lift * 0.362, Y + oy + lift * 0.588, Z + oz + lift * 0.724), soft = ss * R * (1.02 + along * 0.1), f = x.createRadialGradient(sx, sy, soft * 0.55, sx, sy, soft * 1.12), a = 0.5 * power * (1 - top * 0.6) / (1 + along * 0.12);
        f.addColorStop(0, dark(a)); f.addColorStop(0.6, dark(a * 0.55)); f.addColorStop(1, dark(0)); x.fillStyle = f; x.fill();
      }
    }
    // всё, что ниже края люка, уходит внутрь автомата
    clipHatch(x){
      x.beginPath(); for(let a = 0; a <= 24; a++){ const q = Math.PI * a / 24, p = project(HATCH.x - HATCH.r * Math.cos(q), HATCH.y, HATCH.z + HATCH.r * Math.sin(q)); if(!a) x.moveTo(p[0], 0); x.lineTo(p[0], p[1]); if(a === 24) x.lineTo(p[0], 0); } x.clip();
    }
    drawCapsules(target, power){
      const x = target.getContext('2d'), p = this.pile, { k } = this.kit, [bx, by] = art.map.bowl;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, target.width, target.height); x.setTransform(k, 0, 0, k, -bx * k, -by * k); x.imageSmoothingQuality = 'medium';
      const near = i => p.x[i] * 0.15 + p.y[i] * 0.15 + p.z[i], order = Array.from({ length:p.on }, (_, i) => i).sort((a, b) => near(a) - near(b));
      for(const i of order){
        if(i === p.gone) continue; x.save(); if(i === p.held && p.y[i] < BOTTOM) this.clipHatch(x);
        const at = this.capsule(x, this.kit.capsules('whole', this.s.balls[i]), [p.x[i], p.y[i], p.z[i]], [p.ax[i], p.ay[i], p.az[i]]); x.globalCompositeOperation = 'source-atop'; this.shade(x, i, at, power); x.restore();
      }
    }
    // капсулы без света: один раз, когда они уже лежат
    dimPile(){
      if(this.dimmed) return; this.dimmed = true; const c = this.pileDim, x = c.getContext('2d', { willReadFrequently:true }), light = 1905; this.drawCapsules(c, 0.55);
      const px = x.getImageData(0, 0, c.width, c.height), d = px.data;
      for(let i = 0; i < d.length; i += 4){
        if(!d[i + 3]) continue; const r = LINEAR[d[i]], g = LINEAR[d[i + 1]], b = LINEAR[d[i + 2]], l = (r * 0.2126 + g * 0.7152 + b * 0.0722) * 0.86;
        d[i] = CURVE[Math.min(4096, (r * 0.14 + l * 0.94) * light | 0)]; d[i + 1] = CURVE[Math.min(4096, (g * 0.14 + l * 0.96) * light | 0)]; d[i + 2] = CURVE[Math.min(4096, (b * 0.14 + l * 1.06) * light * 1.03 | 0)];
      }
      x.putImageData(px, 0, 0);
    }

    // то, что потом гаснет. dim: 0 свет горит, 1 погас
    drawMachine(x, t, dim){
      const { map } = this, h = clamp((t - 200) / 4900) * 6, turned = Math.floor(h) + smooth(clamp(h % 1 / 0.8)), f = dim ? 0 : Math.round(turned * map.handleFrames) % map.handleFrames, { handle } = map;
      this.layer(x, this.kit.layer('back' + dim), map.back);
      if(f) this.strip(x, 'handle', f, handle);   // на снимке ручки есть и полоска дна колбы: капсулы лягут поверх неё
      x.drawImage(dim ? this.pileDim : this.pileSheet, ...map.bowl);
      const passing = this.inDoor(t); if(passing) this.drawInDoor(x, t);
      this.strip(x, 'flap', dim ? map.flapFrames - 1 : Math.round(clamp(flapAngle(t) / map.flapOpen) * (map.flapFrames - 2)), map.flap);
      if(f){ x.save(); x.beginPath(); x.rect(handle[0], 640, handle[2], handle[3]); x.clip(); this.strip(x, 'handle', f, handle); x.restore(); }   // сама ручка поверх капсул
      this.drawFront(x, dim);
    }
    inDoor(t){ return t >= AT.drop && t < AT.open && wonAt(t, this.way).z < 3.1; }
    drawInDoor(x, t){   // видно только через проём и перед ним
      const p = [[-0.8, 1.42], [0.8, 1.42], [0.8, TRAY]].map(([a, b]) => project(a, b, 2.12)), left = project(-0.8, TRAY, 2.12);
      x.save(); x.beginPath(); p.forEach(q => x.lineTo(q[0], q[1])); x.lineTo(p[2][0] + 60, p[2][1] + 200); x.lineTo(left[0] - 60, left[1] + 200); x.lineTo(left[0], left[1]); x.clip(); this.drawWon(x, t); x.restore();
    }
    drawWon(x, t){
      const { way, kit } = this, w = wonAt(t, way), color = this.s.win;
      if(t <= AT.open){ this.shadow(x, [w.x, w.y, w.z], R * 1.25, 0.55); this.capsule(x, kit.capsules('whole', color), [w.x, w.y, w.z], axisOf(way, 1, w.spin, 0, 0), w.size); return; }
      const h = halvesAt(t, way), { k } = h, glow = smooth(span(t, AT.paper, 500));
      this.shadow(x, h.dome, R * 1.2, 0.28); if(glow) this.warm(x, h.dome, glow); this.capsule(x, kit.capsules('dome', '#000000'), h.dome, h.domeAxis);
      if(glow){ x.globalAlpha = glow * 0.8; this.capsule(x, kit.capsules('dome', '#000000'), h.dome, h.domeAxis); x.globalAlpha = 1; }
      if(t < AT.paper){ const [px, py, s] = project(w.x, w.y + 0.5 * k, w.z), r = s * art.map.units / 2; x.drawImage(kit.layer('slip'), px - r, py - r, r * 2, r * 2); }
      this.shadow(x, h.cup, R * 1.25, 0.55); this.capsule(x, kit.capsules('cup', color), h.cup, h.cupAxis);
    }
    // узкая лампа светит на прозрачную половинку
    warm(x, at, glow){ const [px, py, s] = project(...at), r = s * R * 0.97, g = x.createRadialGradient(px - r * 0.25, py - r * 0.35, r * 0.1, px, py, r); [[0, 0.08], [0.6, 0.14], [0.88, 0.3], [1, 0.5]].forEach(([p, a]) => g.addColorStop(p, `rgba(205,194,180,${a * glow})`)); x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }
    drawPaper(x, t){
      const shape = slipAt(t, this.way), { p } = shape, edge = this.drawSlip(x, this.print, shape), [cx, cz] = this.way.cup, z = shape.at[2], far = (cz - z) / 16.1; if(far <= 0) return;
      const [px, py, s] = project(cx + far * 10, TRAY + R - far * 12.4, z), r = s * R * 1.04, g = x.createRadialGradient(px, py, r * 0.88, px, py, r * 1.04); g.addColorStop(0, `rgba(40,30,34,${0.5 * span(p, 0.6, 0.4)})`); g.addColorStop(1, 'rgba(40,30,34,0)');
      x.save(); x.beginPath(); edge.forEach(q => x.lineTo(q[0], q[1])); x.clip(); x.fillStyle = g; x.fillRect(px - r * 1.1, py - r * 1.1, r * 2.2, r * 2.2); x.restore();
    }
    pose(t){
      const filling = this.s.fill != null; if(!filling) this.sim(t); if(!this.pileFor){ this.pileFor = true; this.drawCapsules(this.pileSheet, 1); }
      if(!this.signs) this.writeSigns('front', this.map.front, [[-2.05, 0.675], [2.05, 0.675], [-2.05, -0.675]].map(([a, b]) => { const p = turn([a, b, 0.026], -0.05, 0, 0); return project(p[0], p[1] + 8.33, p[2] + 0.5); }));
      if(t >= AT.still) this.dimPile();   // чуть раньше, чем понадобится, отдельным кадром
      const x = this.ctx; this.drawLights(t, smooth(span(t, AT.paper, 500)), AT.paper);
      if(t >= AT.drop && !this.inDoor(t)) this.drawWon(x, t);
      // во время сбора билет и приз стоят всё время
      const at = filling ? AT.end : t;
      if(at >= AT.paper){ this.drawPaper(x, at); this.drawPrize(x, at, AT.paper); }
      if(t >= AT.end) this.pair = null;
    }
  }
  let blobSheet = null;
  function blob(){   // мягкое пятно тени
    if(blobSheet) return blobSheet; const c = blobSheet = sheet(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    [[0, 1], [0.45, 0.85], [0.7, 0.45], [0.88, 0.1], [1, 0]].forEach(([p, a]) => g.addColorStop(p, `rgba(6,2,14,${a})`)); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c;
  }

  window.Giveaway3D = { open, scenes:{ caps:Caps }, COUNT, TOYS, toyOf, toyPicture, boxOf:name => name === 'caps' ? roomy(arts.caps.map.box) : arts[name].map.box,
    // из чего собраны другие машины
    parts:{ Scene, clamp, span, mix, smooth, easeOut, back, hump, sheet, seeded, hash, isLight, project, turn, unit, cross, lit, fitFont, clip, unfold, drawToy, PAPER, INK, TRAY, R },
    // для проверки «ничего не проходит насквозь» (tests/giveaway3d.test.js) и сборки снимков
    motion:{ AT, R, RIM, TRAY, HATCH, STAND, STEP, BOTTOM, TOP, Pile, advance, wayOf, wonAt, halvesAt, flapAngle, slipAt, slipShape, standAt, snapshotOf, hash, NX, SH } };
})();
