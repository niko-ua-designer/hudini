// Hudini: 3D-кейс. Сцена на three.js (shared/vendor/three.module.min.js, MIT), свой bloom, частицы и синтез звука.
// Всё считается от времени openAt, поэтому пульт и виджет показывают один и тот же кадр,
// а виджет, открытый посреди анимации, подхватывает её с нужного места (звуки прошлых моментов не догоняет).
(function(){
  'use strict';
  const SELF = document.currentScript ? document.currentScript.src : document.baseURI;   // three.js лежит рядом со скриптом, а не рядом со страницей
  let THREE = null, loading = null, failed = false, loadFailed = false, fails = 0;
  const MAX_FAILS = 3;   // сбой отрисовки может быть разовым (потеря контекста): сдаёмся только после трёх подряд
  const fail = () => { if(++fails >= MAX_FAILS) failed = true; };
  function load(){
    if(!loading) loading = import(new URL('vendor/three.module.min.js', SELF).href)
      .then(m => { THREE = m; }).catch(e => { failed = loadFailed = true; console.warn('3D недоступен:', e); });
    return loading;
  }
  const scenes = new Map();   // контейнер .case → сцена
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const sstep = (a, b, v) => { const x = clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const easeOutCubic = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeOutBack = x => { x = clamp(x, 0, 1); const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  // CASE_T, RARITY7, CaseFx объявлены в core.js (общая область видимости скриптов страницы)
  const T = el => typeof caseT === 'function' && el ? caseT(el) : typeof CASE_T !== 'undefined' ? CASE_T : { land:1300, lock1:3300, lock2:3650, open:4000, reel:4800, reelDur:8200, reveal:13200 };
  const winOf = el => (typeof caseItems === 'function' ? caseItems(el) : el.items)[typeof caseWinIdx === 'function' ? caseWinIdx(el) : el.win];
  const isBait = el => typeof caseKind === 'function' && caseKind(el) === 'bait';
  const FX = () => typeof CaseFx !== 'undefined' ? CaseFx : {};
  const RAR = () => typeof RARITY7 !== 'undefined' ? RARITY7 : ['#b0c3d9','#5e98d9','#4b69ff','#8847ff','#d32ce6','#eb4b4b','#e4ae39'];

  // ================== 3D ==================
  const FS_QUAD = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
  const FS_BRIGHT = `uniform sampler2D tex; uniform float th; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tex, vUv); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c.rgb * smoothstep(th, th + .6, l), 1.); }`;
  const FS_BLUR = `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
    void main(){ vec3 s = texture2D(tex, vUv).rgb * .227;
      s += (texture2D(tex, vUv + dir * 1.385).rgb + texture2D(tex, vUv - dir * 1.385).rgb) * .316;
      s += (texture2D(tex, vUv + dir * 3.231).rgb + texture2D(tex, vUv - dir * 3.231).rgb) * .07;
      gl_FragColor = vec4(s, 1.); }`;
  const FS_COMP = `uniform sampler2D scene; uniform sampler2D b1; uniform sampler2D b2; uniform float bloom; uniform float expo; uniform float flash; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
    void main(){ vec4 s = texture2D(scene, vUv); vec3 g = (texture2D(b1, vUv).rgb + texture2D(b2, vUv).rgb * 1.4) * bloom;
      vec3 col = aces((s.rgb + g) * expo) + flash;
      float a = clamp(max(s.a, max(col.r, max(col.g, col.b)) * (1. - s.a) * 1.15), 0., 1.);
      gl_FragColor = vec4(srgb(col), 1.) * a; }`;
  const VS_PTS = `attribute float size; attribute vec3 color; attribute float alpha; varying vec3 vC; varying float vA;
    void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * (300. / -mv.z); gl_Position = projectionMatrix * mv; }`;
  const FS_PTS = `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - .5; float r = length(d); float a = smoothstep(.5, 0., r); a *= a; gl_FragColor = vec4(vC * a * vA * 3., a * vA); }`;
  const VS_BEAM = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
  const FS_BEAM = `uniform vec3 col; uniform float k; uniform float time; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float h = pow(1. - vUv.y, 1.4) * smoothstep(0., .08, vUv.y);
      float streak = .75 + .25 * sin(vUv.x * 40. + time * 2.) * sin(vUv.x * 17. - time * 1.3);
      float a = edge * h * streak * k; gl_FragColor = vec4(col * a * 2.2, a * .6); }`;

  function roundedRect(THREE, w, d, r){
    const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  // Плита с фаской, лежит в плоскости XZ, высота по Y от 0 до h
  function slab(THREE, w, d, h, r, bevel){
    const g = new THREE.ExtrudeGeometry(roundedRect(THREE, w - bevel * 2, d - bevel * 2, Math.max(0.01, r - bevel)),
      { depth: Math.max(0.001, h - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10 });
    g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0); g.computeVertexNormals();
    return g;
  }
  // Карбон: плетение для цвета и шероховатости корпуса (блики «бегут» по волокнам)
  function carbon(THREE){
    const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n; const x = cv.getContext('2d');
    const cell = 16;
    for(let yy = 0; yy < n; yy += cell) for(let xx = 0; xx < n; xx += cell){
      const odd = ((xx + yy) / cell) % 2 === 0, g = odd ? x.createLinearGradient(xx, yy, xx + cell, yy) : x.createLinearGradient(xx, yy, xx, yy + cell);
      g.addColorStop(0, '#1a1c21'); g.addColorStop(0.5, '#2c2f36'); g.addColorStop(1, '#16181c');
      x.fillStyle = g; x.fillRect(xx, yy, cell, cell);
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(xx, yy, cell, 1); x.fillRect(xx, yy, 1, cell);
    }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  // Рамка с фаской: скруглённый прямоугольник с вырезом (для светящегося шва и окантовок)
  function ringSlab(THREE, w, d, h, r, t){
    const sh = roundedRect(THREE, w, d, r), hole = roundedRect(THREE, w - t * 2, d - t * 2, Math.max(0.01, r - t));
    sh.holes.push(new THREE.Path(hole.getPoints(24).reverse()));
    const g = new THREE.ExtrudeGeometry(sh, { depth:h, bevelEnabled:false, curveSegments:12 }); g.rotateX(-Math.PI / 2); g.computeVertexNormals(); return g;
  }
  function lidTexture(THREE, el, done){
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 640;
    const x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const gold = g => { g.addColorStop(0, '#fff4cf'); g.addColorStop(0.35, '#e9c46a'); g.addColorStop(0.6, '#a7772b'); g.addColorStop(1, '#f6dc94'); return g; };
    let last = null;   // последний логотип: перерисовка после загрузки шрифтов его не стирает
    const draw = img => {
      last = img;
      const W = cv.width, H = cv.height;
      const bg = x.createRadialGradient(W / 2, H * 0.4, 40, W / 2, H / 2, W * 0.7); bg.addColorStop(0, '#20232b'); bg.addColorStop(1, '#0b0c10');
      x.fillStyle = bg; x.fillRect(0, 0, W, H);
      // тонкая гильош-сетка
      x.strokeStyle = 'rgba(233,196,106,.07)'; x.lineWidth = 1.5;
      for(let r = 30; r < W; r += 26){ x.beginPath(); x.ellipse(W / 2, H / 2, r, r * 0.62, 0, 0, Math.PI * 2); x.stroke(); }
      // рамка с уголками
      x.lineWidth = 4; x.strokeStyle = gold(x.createLinearGradient(0, 0, W, H)); x.strokeRect(34, 34, W - 68, H - 68);
      x.lineWidth = 1.5; x.strokeRect(50, 50, W - 100, H - 100);
      for(const [cx, cy] of [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]]){ x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4); x.fillStyle = '#e9c46a'; x.fillRect(-9, -9, 18, 18); x.restore(); }
      if(img){ const k = Math.min(360 / img.width, 250 / img.height); const w = img.width * k, h = img.height * k; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 18; x.drawImage(img, (W - w) / 2, 105, w, h); x.shadowBlur = 0; }
      const name = el.name.toUpperCase(), ty = img ? 470 : H / 2 + 6;
      let fsz = img ? 70 : 104; x.font = `900 ${fsz}px Montserrat, Arial, sans-serif`;
      while(x.measureText(name).width > W - 160 && fsz > 30){ fsz -= 4; x.font = `900 ${fsz}px Montserrat, Arial, sans-serif`; }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = 'rgba(0,0,0,.65)'; x.fillText(name, W / 2 + 3, ty + 5);   // тиснение: тень, потом золото
      x.fillStyle = gold(x.createLinearGradient(0, ty - fsz / 2, 0, ty + fsz / 2)); x.fillText(name, W / 2, ty);
      x.font = `700 24px Montserrat, Arial, sans-serif`; x.fillStyle = 'rgba(233,196,106,.75)';
      x.fillText('— LIMITED EDITION —', W / 2, ty + fsz * 0.62 + 18);
      tex.needsUpdate = true;
    };
    draw(null);
    // логотип можно поставить и позже: файл мог ещё качаться, когда сцену собрали
    tex.setLogo = src => {
      if(src === tex.logoSrc) return; tex.logoSrc = src;
      if(!src){ draw(null); return; }
      const im = new Image(); im.onload = () => { if(tex.logoSrc === src){ draw(im); done?.(); } }; im.src = src;
    };
    tex.setLogo(logoSrc(el));
    if(document.fonts?.ready) document.fonts.ready.then(() => draw(last)).catch(() => {});
    return tex;
  }
  function logoSrc(el){ return el.logo ? (window.resolveSrc ? window.resolveSrc(el.logo) : el.logo) : ''; }
  function radialTex(THREE, inner, outer){
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d');
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(cv);
  }

  function build(c, el){
    const host = c._gl; if(!host) return null;
    let renderer;
    try{ renderer = new THREE.WebGLRenderer({ alpha:true, antialias:false, premultipliedAlpha:true, powerPreference:'high-performance' }); }
    catch(e){ fail(); return null; }
    const low = !!FX().low || el.q === 'low';
    renderer.setPixelRatio(low ? 0.6 : Math.min(1.5, window.devicePixelRatio || 1));
    renderer.setClearColor(0x000000, 0);
    host.replaceChildren(renderer.domElement);
    const S = { renderer, low, key:el.openAt, size:[0,0], shake:0, fired:new Set(), t:0, lastT:null };
    const scene = new THREE.Scene(); S.scene = scene;
    const cam = new THREE.PerspectiveCamera(26, 16 / 9, 0.1, 100); S.cam = cam;

    // отражения: тёмная студия с мягкими боксами — длинные чистые блики, как на дорогой технике
    const pm = new THREE.PMREMGenerator(renderer), env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color:0x040406, side:THREE.BackSide })));
    const box = (w, h, x, y, z, col, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color:new THREE.Color(col).multiplyScalar(k), side:THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    box(14, 1.4, 0, 10, 2, '#ffffff', 6); box(1.2, 10, -10, 3, 3, '#ffffff', 3); box(1.2, 10, 10, 3, 1, '#fff3dc', 3);
    box(10, 1, 0, 2, -11, el.cc, 1.1); box(8, 8, 0, 6, 11, '#d9e2ff', 0.6);
    scene.environment = pm.fromScene(env, 0.02).texture; pm.dispose();

    // ---- кейс: графитовый карбон, золотая фурнитура, тонкие неоновые линии ----
    const W = 3.6, D = 2.3, H = 0.78, LH = 0.4;
    const cTex = carbon(THREE); cTex.repeat.set(3, 2);
    const mBody = new THREE.MeshPhysicalMaterial({ color:new THREE.Color('#9aa0ab').lerp(new THREE.Color(el.cc), 0.12), map:cTex, metalness:0.7, roughness:0.34,
      clearcoat:1, clearcoatRoughness:0.06, sheen:0.12, sheenColor:new THREE.Color(el.cc) });
    const mGold = new THREE.MeshPhysicalMaterial({ color:'#d7ae5e', metalness:1, roughness:0.2, clearcoat:0.6, clearcoatRoughness:0.1 });
    const mChrome = new THREE.MeshStandardMaterial({ color:'#aeb3bd', metalness:1, roughness:0.2 });
    const mRubber = new THREE.MeshStandardMaterial({ color:'#0b0c0f', metalness:0, roughness:0.85 });
    const mSeam = new THREE.MeshStandardMaterial({ color:'#000000', emissive:new THREE.Color(el.cc), emissiveIntensity:1.2 });
    const mInner = new THREE.MeshStandardMaterial({ color:'#050506', emissive:new THREE.Color('#ffcf7a'), emissiveIntensity:0, roughness:1 });
    const mFoam = new THREE.MeshStandardMaterial({ color:'#08090b', roughness:1, metalness:0 });
    S.mSeam = mSeam; S.mInner = mInner;
    const root = new THREE.Group(); scene.add(root); S.root = root;
    // тень под кейсом и мягкое свечение за ним
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 5), new THREE.MeshBasicMaterial({ map:radialTex(THREE, 'rgba(0,0,0,.85)', 'rgba(0,0,0,0)'), transparent:true, depthWrite:false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.02; root.add(shadow); S.shadow = shadow;
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(22, 12), new THREE.MeshBasicMaterial({ map:radialTex(THREE, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)'), color:new THREE.Color(el.cc).multiplyScalar(0.18), transparent:true, depthWrite:false, blending:THREE.AdditiveBlending }));
    haze.position.set(0, 1.5, -6); root.add(haze); S.haze = haze;
    const caseG = new THREE.Group(); root.add(caseG); S.caseG = caseG;
    const body = new THREE.Mesh(slab(THREE, W, D, H, 0.3, 0.09), mBody); caseG.add(body);
    // утопленная полоса по периметру корпуса и неоновая нить в ней
    const band = new THREE.Mesh(slab(THREE, W + 0.012, D + 0.012, 0.09, 0.3, 0), new THREE.MeshStandardMaterial({ color:'#07080a', metalness:0.8, roughness:0.5 })); band.position.y = 0.3; caseG.add(band);
    // резиновые ножки
    for(const [xx, zz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]){ const f = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.06, 20), mRubber); f.position.set(xx * (W / 2 - 0.4), -0.02, zz * (D / 2 - 0.35)); caseG.add(f); }
    // золотые уголки: скруглённые колпачки сверху и снизу
    const capG = slab(THREE, 0.46, 0.46, 0.2, 0.2, 0.05);
    for(const [xx, zz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]){
      const cp = new THREE.Mesh(capG, mGold); cp.position.set(xx * (W / 2 - 0.22), -0.03, zz * (D / 2 - 0.22)); caseG.add(cp);
    }
    // светящийся шов между корпусом и крышкой
    const seam = new THREE.Mesh(ringSlab(THREE, W + 0.004, D + 0.004, 0.03, 0.3, 0.05), mSeam); seam.position.y = H - 0.015; caseG.add(seam);
    // внутри: поролон с прорезью, из которой бьёт свет
    const foam = new THREE.Mesh(slab(THREE, W - 0.3, D - 0.3, 0.06, 0.2, 0.02), mFoam); foam.position.y = H - 0.12; caseG.add(foam);
    const slot = new THREE.Mesh(slab(THREE, W * 0.42, D * 0.26, 0.02, 0.08, 0), mInner); slot.position.y = H - 0.065; caseG.add(slot);
    // крышка на петлях сзади
    const lidP = new THREE.Group(); lidP.position.set(0, H, -D / 2 + 0.02); caseG.add(lidP); S.lidP = lidP;
    const lid = new THREE.Mesh(slab(THREE, W, D, LH, 0.3, 0.1), mBody); lid.position.z = D / 2 - 0.02; lidP.add(lid);
    const lidIn = new THREE.Mesh(slab(THREE, W - 0.34, D - 0.34, 0.03, 0.2, 0), mFoam); lidIn.position.set(0, -0.01, D / 2 - 0.02); lidP.add(lidIn);
    // золотая окантовка по краю крышки: часть крышки, ничего не торчит наружу
    const lidTrim = new THREE.Mesh(ringSlab(THREE, W - 0.02, D - 0.02, 0.05, 0.29, 0.07), mGold); lidTrim.position.set(0, LH - 0.04, D / 2 - 0.02); lidP.add(lidTrim);
    // петли утоплены в заднюю стенку
    for(const xx of [-1.2, 1.2]){ const hg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 20), mGold); hg.rotation.z = Math.PI / 2; hg.position.set(xx, 0, 0.04); lidP.add(hg); }
    // утопленная табличка с тиснением
    const plateEdge = new THREE.Mesh(slab(THREE, 2.34, 1.5, 0.035, 0.12, 0.012), mGold); plateEdge.position.set(0, LH - 0.005, D / 2 - 0.02); lidP.add(plateEdge);
    const lt = lidTexture(THREE, el); S.lid = lt;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 1.4), new THREE.MeshPhysicalMaterial({ map:lt, metalness:0.5, roughness:0.32, clearcoat:1, clearcoatRoughness:0.05, emissive:new THREE.Color('#ffffff'), emissiveMap:lt, emissiveIntensity:0.12 }));
    plate.rotation.x = -Math.PI / 2; plate.position.set(0, LH + 0.032, D / 2 - 0.02); lidP.add(plate);
    // неоновая рамка на крышке вокруг таблички
    const ring = new THREE.Mesh(ringSlab(THREE, 2.56, 1.72, 0.012, 0.17, 0.05), mSeam); ring.position.set(0, LH - 0.004, D / 2 - 0.02); lidP.add(ring);
    // защёлки: хромированные пластины с золотым язычком
    S.latches = [];
    for(const xx of [-1.0, 1.0]){
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.05), mChrome); base.position.set(xx, H - 0.16, D / 2 + 0.02); caseG.add(base);
      const pv = new THREE.Group(); pv.position.set(xx, H + 0.2, D / 2 + 0.06); caseG.add(pv);
      const flap = new THREE.Mesh(slab(THREE, 0.42, 0.06, 0.44, 0.03, 0.015), mChrome); flap.position.set(0, -0.44, 0.03); pv.add(flap);
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.03), mGold); tongue.position.set(0, -0.4, 0.06); pv.add(tongue);
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.01), mSeam); dot.position.set(0, -0.2, 0.065); pv.add(dot);
      S.latches.push(pv);
    }
    // ---- свет: мягкий ключевой, два контровых по силуэту, тёплый снизу изнутри ----
    scene.add(new THREE.HemisphereLight(0x9aa6c0, 0x050507, 0.25));
    const key = new THREE.DirectionalLight(0xfff4e6, 1.6); key.position.set(3.5, 8, 6); scene.add(key);
    const rimA = new THREE.SpotLight(new THREE.Color(el.cc), 60, 25, 0.6, 0.7, 1.6); rimA.position.set(-6, 4, -5); rimA.target = caseG; scene.add(rimA);
    const rimB = new THREE.SpotLight(0xdfe8ff, 45, 25, 0.6, 0.7, 1.6); rimB.position.set(6, 3.5, -5); rimB.target = caseG; scene.add(rimB);
    const innerL = new THREE.PointLight(0xffcf7a, 0, 10, 2); innerL.position.set(0, H + 1.3, 0.3); caseG.add(innerL);
    S.rimA = rimA; S.innerL = innerL;
    // ---- луч из кейса ----
    const beamG = new THREE.CylinderGeometry(1.25, 0.7, 8, 64, 1, true); beamG.translate(0, 3.5, 0);
    const beamM = new THREE.ShaderMaterial({ vertexShader:VS_BEAM, fragmentShader:FS_BEAM, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
      uniforms:{ col:{ value:new THREE.Color('#ffd58a') }, k:{ value:0 }, time:{ value:0 } } });
    const beam = new THREE.Mesh(beamG, beamM); beam.position.y = H; caseG.add(beam); S.beamM = beamM;
    // ---- частицы ----
    const N = low ? 700 : 1800;
    const pg = new THREE.BufferGeometry();
    S.P = { n:N, pos:new Float32Array(N * 3), vel:new Float32Array(N * 3), col:new Float32Array(N * 3), size:new Float32Array(N), alpha:new Float32Array(N), life:new Float32Array(N), max:new Float32Array(N), drag:new Float32Array(N), grav:new Float32Array(N), i:0 };
    pg.setAttribute('position', new THREE.BufferAttribute(S.P.pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(S.P.col, 3));
    pg.setAttribute('size', new THREE.BufferAttribute(S.P.size, 1)); pg.setAttribute('alpha', new THREE.BufferAttribute(S.P.alpha, 1));
    const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ vertexShader:VS_PTS, fragmentShader:FS_PTS, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending }));
    pts.frustumCulled = false; scene.add(pts); S.pg = pg;
    // ---- пост: bloom ----
    const rtOpt = { type:THREE.HalfFloatType, colorSpace:THREE.LinearSRGBColorSpace };
    S.rtScene = new THREE.WebGLRenderTarget(4, 4, { ...rtOpt, samples: low ? 0 : 4 });
    S.rtA = new THREE.WebGLRenderTarget(4, 4, rtOpt); S.rtB = new THREE.WebGLRenderTarget(4, 4, rtOpt);
    S.rtC = new THREE.WebGLRenderTarget(4, 4, rtOpt); S.rtD = new THREE.WebGLRenderTarget(4, 4, rtOpt);
    const quad = (fs, u) => new THREE.ShaderMaterial({ vertexShader:FS_QUAD, fragmentShader:fs, uniforms:u, depthTest:false, depthWrite:false });
    S.mBright = quad(FS_BRIGHT, { tex:{ value:null }, th:{ value:1.1 } });
    S.mBlur = quad(FS_BLUR, { tex:{ value:null }, dir:{ value:new THREE.Vector2() } });
    S.mComp = quad(FS_COMP, { scene:{ value:null }, b1:{ value:null }, b2:{ value:null }, bloom:{ value:0.8 }, expo:{ value:1 }, flash:{ value:0 } });
    S.mComp.transparent = true; S.mComp.blending = THREE.NoBlending;
    S.fsScene = new THREE.Scene(); S.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    S.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), S.mBright); S.fsQuad.frustumCulled = false; S.fsScene.add(S.fsQuad);
    return S;
  }
  function pass(S, mat, target){ S.fsQuad.material = mat; S.renderer.setRenderTarget(target); S.renderer.clear(); S.renderer.render(S.fsScene, S.fsCam); }
  function resize(S, host){
    const w = host.clientWidth | 0, h = host.clientHeight | 0; if(!w || !h || (w === S.size[0] && h === S.size[1])) return;
    S.size = [w, h]; S.renderer.setSize(w, h, false); S.cam.aspect = w / h; S.cam.updateProjectionMatrix();
    const pr = S.renderer.getPixelRatio(), W = Math.max(2, w * pr | 0), H = Math.max(2, h * pr | 0);
    S.rtScene.setSize(W, H); S.rtA.setSize(W / 2 | 0, H / 2 | 0); S.rtB.setSize(W / 2 | 0, H / 2 | 0); S.rtC.setSize(W / 6 | 0, H / 6 | 0); S.rtD.setSize(W / 6 | 0, H / 6 | 0);
  }
  // ---- частицы: выпускаем пачкой, считаем на процессоре ----
  function emit(S, n, o){
    const P = S.P, col = new THREE.Color();
    for(let k = 0; k < n; k++){
      const i = P.i; P.i = (P.i + 1) % P.n;
      const a = Math.random() * Math.PI * 2, el = (o.cone ?? 1) * (Math.random() - 0.5) * Math.PI, sp = o.speed * (0.35 + Math.random() * 0.9);
      const dx = o.dir ? o.dir[0] : Math.cos(a) * Math.cos(el), dy = o.dir ? o.dir[1] : Math.sin(el) + (o.up || 0), dz = o.dir ? o.dir[2] : Math.sin(a) * Math.cos(el);
      const sx = (o.spread || 0) * (Math.random() - 0.5), sz = (o.spread || 0) * (Math.random() - 0.5);
      P.pos[i * 3] = o.at[0] + sx; P.pos[i * 3 + 1] = o.at[1]; P.pos[i * 3 + 2] = o.at[2] + sz;
      P.vel[i * 3] = dx * sp + (o.dir ? (Math.random() - 0.5) * sp * 0.6 : 0); P.vel[i * 3 + 1] = dy * sp; P.vel[i * 3 + 2] = dz * sp + (o.dir ? (Math.random() - 0.5) * sp * 0.6 : 0);
      col.set(Math.random() < (o.white ?? 0.2) ? '#ffffff' : o.color); P.col.set([col.r, col.g, col.b], i * 3);
      P.size[i] = o.size * (0.5 + Math.random()); P.max[i] = P.life[i] = o.life * (0.6 + Math.random() * 0.8);
      P.drag[i] = o.drag ?? 0.9; P.grav[i] = o.grav ?? -2.5; P.alpha[i] = 1;
    }
  }
  function stepParticles(S, dt){
    const P = S.P;
    for(let i = 0; i < P.n; i++){
      if(P.life[i] <= 0){ P.alpha[i] = 0; continue; }
      P.life[i] -= dt; const d = Math.pow(P.drag[i], dt * 6);
      P.vel[i * 3] *= d; P.vel[i * 3 + 1] = P.vel[i * 3 + 1] * d + P.grav[i] * dt; P.vel[i * 3 + 2] *= d;
      P.pos[i * 3] += P.vel[i * 3] * dt; P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
      const k = P.life[i] / P.max[i]; P.alpha[i] = k < 0.3 ? k / 0.3 : 1;
    }
    for(const a of ['position', 'alpha']) S.pg.attributes[a].needsUpdate = true;
    S.pg.attributes.color.needsUpdate = true; S.pg.attributes.size.needsUpdate = true;
  }
  // разовые события сцены (не повторяются, если виджет открыли позже)
  function once(S, key, t, at, fn){ if(t >= at && !S.fired.has(key)){ S.fired.add(key); if(t - at < 400) fn(); } }

  function render(S, c, el, t){
    resize(S, c._gl);
    const ct = T(el), now = performance.now(), dt = S.lastT == null ? 0 : Math.min(0.05, (now - S.lastT) / 1000); S.lastT = now;
    const win = winOf(el), rc = win ? RAR()[win.r] || '#4b69ff' : '#4b69ff', gold = win?.r === 6, top = win && win.r >= 5;
    const H = 0.78;
    // полёт и посадка
    const fly = clamp(t / ct.land, 0, 1), e = easeOutCubic(fly);
    const sx = (1 - e);
    S.caseG.position.set(Math.sin(fly * 3) * sx * 1.5, sx * 5.5, -16 * sx);
    S.caseG.rotation.set(sx * 0.9, sx * Math.PI * 3.2 + Math.sin(t / 1400) * 0.22 * sstep(ct.land, ct.land + 900, t), sx * 0.5);
    const sinceLand = (t - ct.land) / 1000; if(sinceLand > 0 && sinceLand < 0.6) S.caseG.position.y += Math.abs(Math.sin(sinceLand * 14)) * Math.exp(-sinceLand * 9) * 0.32;
    // напряжение: дрожь растёт, шов разгорается
    const tense = sstep(ct.land + 200, ct.open, t) * (t < ct.open + 200 ? 1 : 0);
    const tr = tense * tense * 0.035;
    S.caseG.rotation.x += Math.sin(t * 0.071) * tr + Math.sin(t * 0.113) * tr * 0.6;
    S.caseG.rotation.z += Math.sin(t * 0.093) * tr * 0.8;
    S.caseG.position.x += Math.sin(t * 0.13) * tr * 1.4;
    const pulse = 0.5 + 0.5 * Math.sin(t * (0.006 + tense * 0.018));
    S.mSeam.emissiveIntensity = 0.8 + tense * (1.5 + pulse * 4.5) + (t > ct.open ? 1.5 : 0);
    S.rimA.intensity = 60 + tense * 90 * pulse;
    // защёлки
    S.latches.forEach((l, i) => { const at = i ? ct.lock2 : ct.lock1; l.rotation.x = -easeOutBack((t - at) / 160) * 1.95; });
    // крышка
    const lidK = easeOutBack((t - ct.open) / 650);
    S.lidP.rotation.x = -lidK * 1.92;
    S.mInner.emissiveIntensity = t > ct.open ? 2.2 + 6 * Math.exp(-(t - ct.open) / 600) : tense * 0.3;
    S.innerL.intensity = t > ct.open ? 5 + 14 * Math.exp(-(t - ct.open) / 400) : 0;
    S.beamM.uniforms.time.value = t / 1000;
    const rev = t - ct.reveal;
    S.beamM.uniforms.k.value = t > ct.open ? Math.min(1, (t - ct.open) / 300) * (rev > 0 ? 1.1 + (top ? 0.8 : 0) : 0.55) : 0;
    if(rev > 0){ const k = clamp(rev / 500, 0, 1); S.beamM.uniforms.col.value.set('#ffe7b8').lerp(new THREE.Color(rc), k); S.innerL.color.set('#ffe2a8').lerp(new THREE.Color(rc), k); S.mInner.emissive.set('#ffe6b0').lerp(new THREE.Color(rc), k); }
    // события частиц и тряски
    once(S, 'land', t, ct.land, () => { emit(S, 120, { at:[0, 0.05, 0], speed:3.2, cone:0.15, color:'#9aa3b8', size:0.35, life:1.1, drag:0.82, grav:0.2, spread:3, white:0.1 }); S.shake = 0.12; });
    for(const [k, at, x] of [['l1', ct.lock1, -1.0], ['l2', ct.lock2, 1.0]]) once(S, k, t, at, () => { emit(S, 40, { at:[x, H + 0.1, 1.22], speed:3, color:'#ffd27a', size:0.12, life:0.5, drag:0.86, grav:-6, white:0.5 }); S.shake = 0.06; });
    once(S, 'open', t, ct.open, () => { emit(S, 420, { at:[0, H + 0.1, 0], speed:7, cone:0.5, up:1.6, color:'#ffd9a0', size:0.22, life:1.8, drag:0.9, grav:-3.5, spread:2.2, white:0.45 }); S.shake = 0.22; });
    once(S, 'rev', t, ct.reveal, () => {
      const n = gold ? 900 : top ? 650 : 380;
      emit(S, n, { at:[0, H + 0.2, 0], speed:gold ? 11 : 8, cone:1.2, up:0.8, color:rc, size:gold ? 0.3 : 0.24, life:gold ? 2.8 : 2.1, drag:0.92, grav:-2, spread:1.5, white:gold ? 0.35 : 0.2 });
      if(gold) emit(S, 300, { at:[0, 6, 0], speed:1.5, cone:2, color:'#ffe08a', size:0.2, life:3.5, drag:0.97, grav:-1.6, spread:9, white:0.3 });
      S.shake = gold ? 0.3 : 0.18;
    });
    if(rev > 0 && rev < 6000 && (top || gold) && Math.random() < (gold ? 0.7 : 0.35)) emit(S, gold ? 4 : 2, { at:[0, H + 0.3, 0], speed:4, cone:0.4, up:2.5, color:rc, size:0.18, life:1.6, drag:0.9, grav:-1.5, spread:1.6, white:0.3 });
    if(t > ct.open && rev < 0 && Math.random() < 0.5) emit(S, 1, { at:[0, H + 0.1, 0], speed:1.6, cone:0.2, up:3, color:'#ffe7b8', size:0.12, life:2.2, drag:0.95, grav:0.3, spread:2, white:0.5 });
    // байтовая лента в момент «почти» трясёт камеру; перекрут бьёт вспышкой и частицами
    const rp = (t - ct.reel) / T().reelDur;
    if(isBait(el) && rp > 0.74 && rp < 0.93){ S.shake = Math.max(S.shake, 0.2 * Math.sin(Math.PI * (rp - 0.74) / 0.19) + 0.05); once(S, 'bait', t, ct.reel + T().reelDur * 0.74, () => emit(S, 90, { at:[0, H + 0.1, 0], speed:5, cone:0.8, up:1.2, color:'#ffd27a', size:0.2, life:1.2, drag:0.9, grav:-1.5, spread:2, white:0.4 })); }
    if(ct.up != null) once(S, 'up', t, ct.up, () => { S.shake = 0.3; emit(S, 260, { at:[0, H + 0.2, 0], speed:8, cone:1.1, up:0.9, color:'#ffe08a', size:0.26, life:1.9, drag:0.92, grav:-2, spread:1.6, white:0.35 }); });
    stepParticles(S, dt);
    // камера: подлёт ближе при напряжении, отъезд на ленте, толчки
    S.shake *= Math.pow(0.02, dt);
    const near = sstep(ct.land, ct.open, t) * (1 - sstep(ct.open + 300, ct.reel + 300, t));
    const back = sstep(ct.reel - 200, ct.reel + 600, t);
    const cx = Math.sin(t / 2600) * 0.7 * (1 - near * 0.6), cy = 3.3 - near * 0.5 + back * 1.1, cz = 11 - near * 2.6 + back * 2.2;
    const sh = S.shake;
    S.cam.position.set(cx + (Math.random() - 0.5) * sh, cy + (Math.random() - 0.5) * sh, cz);
    S.cam.lookAt(0, 0.4 + back * 0.9, 0);
    // свет и вспышки
    const openFlash = t > ct.open ? Math.exp(-(t - ct.open) / 180) : 0, revFlash = rev > 0 ? Math.exp(-rev / (gold ? 320 : 220)) : 0;
    S.mComp.uniforms.bloom.value = 0.55 + tense * 0.5 + openFlash * 0.9 + revFlash * (gold ? 1.8 : 1.1);
    S.mComp.uniforms.expo.value = 0.95 - back * 0.5 * (rev > 0 ? 0.3 : 1);
    S.mComp.uniforms.flash.value = 0;   // вспышка только через bloom: заливка поверх кадра делала корпус серым
    // кадр: сцена → яркое → размытие в двух масштабах → сборка
    const r = S.renderer;
    r.setRenderTarget(S.rtScene); r.setClearColor(0x000000, 0); r.clear(); r.render(S.scene, S.cam);
    S.mBright.uniforms.tex.value = S.rtScene.texture; pass(S, S.mBright, S.rtA);
    const blur = (src, dst, x, y, rt) => { S.mBlur.uniforms.tex.value = src.texture; S.mBlur.uniforms.dir.value.set(x / rt.width, y / rt.height); pass(S, S.mBlur, dst); };
    blur(S.rtA, S.rtB, 1, 0, S.rtA); blur(S.rtB, S.rtA, 0, 1, S.rtA);
    S.mBlur.uniforms.tex.value = S.rtA.texture; S.mBlur.uniforms.dir.value.set(0, 0); pass(S, S.mBlur, S.rtC);
    blur(S.rtC, S.rtD, 1.5, 0, S.rtC); blur(S.rtD, S.rtC, 0, 1.5, S.rtC);
    S.mComp.uniforms.scene.value = S.rtScene.texture; S.mComp.uniforms.b1.value = S.rtA.texture; S.mComp.uniforms.b2.value = S.rtC.texture;
    r.setRenderTarget(null); r.setClearColor(0x000000, 0); r.clear(); S.fsQuad.material = S.mComp; r.render(S.fsScene, S.fsCam);
  }
  function dispose(c){
    const S = scenes.get(c); if(!S) return; scenes.delete(c);
    try{
      S.scene.traverse(o => { o.geometry?.dispose(); const m = o.material; if(m){ (Array.isArray(m) ? m : [m]).forEach(x => { x.map?.dispose(); x.dispose(); }); } });
      S.scene.environment?.dispose(); [S.rtScene, S.rtA, S.rtB, S.rtC, S.rtD].forEach(x => x.dispose());
      S.renderer.dispose(); S.renderer.forceContextLoss?.(); S.renderer.domElement.remove();
    }catch{}
  }

  // ================== ЗВУК ==================
  // Синтез без сэмплов: металлические щелчки из резонансов, суб-удары, подъём на фильтре, реверберация свёрткой.
  // Свой звук на любой момент модератор ставит в пульте, тогда синтез для этого момента молчит.
  const A = { ctx:null, muted:false };
  const MV = () => typeof masterVol === 'function' ? masterVol() : 1;   // общая громкость оверлея (core.js)
  const files = new Set();   // свои звуки кейса, чтобы «остановить звуки» их тоже глушила
  function ac(vol){
    if(!A.ctx){
      try{ A.ctx = new AudioContext(); }catch{ return null; }
      chain(A.ctx);
    }
    if(A.ctx.state === 'suspended') A.ctx.resume();
    A.out.gain.value = A.muted ? 0 : vol * MV() * 0.62;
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
  // Прослушка без стрима: вся звуковая дорожка открытия в WAV (для проверки и для пульта)
  // Выход офлайн-движка: schedule() расставляет звуки по времени, на выходе WAV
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
  async function renderWav(el){
    const ct = T(el), r = winOf(el)?.r ?? 2, bait = isBait(el);
    return offlineWav((ct.reveal + 5000) / 1000, el.vol ?? 0.8, () => {
      SFX.in(0); SFX.tense((ct.land + 150) / 1000, (ct.open - ct.land - 150) / 1000); SFX.lock(ct.lock1 / 1000, 1); SFX.lock(ct.lock2 / 1000, 1.12); SFX.open(ct.open / 1000);
      let last = -1; for(let ms = 0; ms < ct.reelDur; ms += 4){ const xx = caseReelX(el, ms), idx = Math.floor((xx + 0.4) / CASE_STEP); if(idx !== last){ if(last >= 0) SFX.tick((ct.reel + ms) / 1000, ms / ct.reelDur); last = idx; } }
      if(bait){ SFX.tense((ct.reel + ct.reelDur * 0.66) / 1000, ct.reelDur * 0.2 / 1000); SFX.creep((ct.reel + ct.reelDur * 0.78) / 1000); }
      if(ct.up != null){
        SFX.up(ct.up / 1000);
        let l2 = -1; for(let ms = 0; ms < CASE_2.dur; ms += 4){ const xx = caseReelX2(el, ms), idx = Math.floor((xx + 0.4) / CASE_STEP); if(idx !== l2){ if(l2 >= 0) SFX.tick((ct.reel2 + ms) / 1000, ms / CASE_2.dur); l2 = idx; } }
      }
      SFX.win(ct.reveal / 1000, r);
    });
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
  };
  function playFile(src, vol){ try{ const u = window.resolveSrc ? window.resolveSrc(src) : src; if(!u) return; if(A.muted) return; const a = new Audio(u); a.volume = Math.min(1, vol * MV()); files.add(a); a.addEventListener('ended', () => files.delete(a)); a.play().catch(() => {}); }catch{} }
  function sound(el, k, t0, extra){
    const own = el.snd?.[k === 'lock2' ? 'lock' : k];
    if(own){ if(k !== 'tick' || !sound.busy) playFile(own, el.vol); return; }
    const sfxKey = k === 'lock2' ? 'lock' : k;
    SFX[sfxKey]?.(t0, extra);
  }
  function audio(c, el, t){
    if(!FX().audio || el.hidden) return;
    if(!(c._snd && c._snd.key === el.openAt)) A.muted = false;   // новое открытие снова со звуком
    const ct = T(el), x = ac(el.vol); if(!x) return;
    const S = c._snd && c._snd.key === el.openAt ? c._snd : (c._snd = { key:el.openAt, done:new Set() });
    const win = winOf(el), bait = isBait(el);
    const events = [['in', 0], ['tense', ct.land + 150], ['lock', ct.lock1], ['lock2', ct.lock2], ['open', ct.open]];
    if(bait) events.push(['bait', ct.reel + ct.reelDur * 0.66], ['creep', ct.reel + ct.reelDur * 0.78]);
    if(ct.up != null) events.push(['up', ct.up]);
    events.push(['win', ct.reveal]);
    for(const [k, at] of events){
      if(t >= at - 30 && !S.done.has(k)){ S.done.add(k); if(t - at < 350){
        const t0 = x.currentTime + Math.max(0, (at - t) / 1000);
        if(k === 'tense') sound(el, 'tense', t0, (ct.open - ct.land - 150) / 1000);
        else if(k === 'bait') sound(el, 'tense', t0, ct.reelDur * 0.2 / 1000);
        else if(k === 'lock2') sound(el, 'lock2', t0, 1.12);
        else if(k === 'win') sound(el, 'win', t0, win ? win.r : 2);
        else sound(el, k, t0, 1);
      } }
    }
  }

  // ================== КОЛЕСО И КАПСУЛЫ ==================
  // Данные и время (spinAt, призы, победитель) приходят из core.js; тут разметка, физика капсул, колесо и звуки.
  // Кадр считается от spinAt, поэтому пульт и виджет показывают одно и то же, а открытый посреди прокрутки виджет подхватывает её с нужного места.
  // window.__rouFreeze = мс от начала прокрутки: стоп-кадр для скриншотов.
  const TAU = Math.PI * 2;
  const CAP_PH = { ticket:[0, 0.105], lock:[0.105, 0.15], shake:[0.15, 0.735], drop:[0.735, 0.815], burst:[0.815, 0.885], reveal:[0.885, 1] };
  const BALLS = 17, MAX_SPEED = 1500;
  const rNow = () => typeof nowMs === 'function' ? nowMs() : Date.now();
  const rTx = s => typeof st === 'function' ? st(s) : s;
  const rSpan = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
  const outQuad = x => 1 - (1 - x) * (1 - x);
  const outQuart = x => 1 - Math.pow(1 - clamp(x, 0, 1), 4);
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if(cls) n.className = cls; if(text != null) n.textContent = text; return n; };
  const rShade = (hexs, a) => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(String(hexs || '')); if(!m) return a > 0 ? '#333' : '#000';
    const f = v => { const n = parseInt(v, 16); return Math.round(a > 0 ? n + (255 - n) * a : n * (1 + a)); }; return `rgb(${f(m[1])},${f(m[2])},${f(m[3])})`; };
  const rRgba = (hexs, a) => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(String(hexs || '')); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : `rgba(255,255,255,${a})`; };

  // Что показывать сейчас: spinAt в будущем или давно прошёл = покой
  function rState(el){
    let now = rNow();
    if(window.__rouFreeze != null && el.spinAt) now = el.spinAt + window.__rouFreeze;
    const dur = rouDur(el), t = el.spinAt ? now - el.spinAt : -1;
    const live = el.spinAt > 0 && t >= 0 && (!el.hideAfter || now < el.spinAt + dur + el.hideAfter * 1000);
    const spinning = live && t < dur;
    return { now, dur, t, live, spinning, done: live && !spinning, p: live ? clamp(t / dur, 0, 1) : 0 };
  }
  // Цвет победителя и текст итога (по снимку призов на момент прокрутки)
  function rResult(el){
    const w = el.segs[el.win]; if(!w) return null;
    // «Кто выиграет»: крутились ники, главное на бумажке имя, под ним приз
    if(el.mode === 'names') return { n: el.viewer || w.n, c: w.c, note: rTx('выигрывает') + (el.prize ? ' ' + el.prize : ''), chance: rouChance(el), viewer: '', names: true, img: el.pimg };
    return { n: w.n, c: w.c, note: w.note, chance: rouChance(el), viewer: el.viewer };
  }
  // Что нарисовано на колесе. «Кто выиграет»: ники последней прокрутки, до первой — участники из списка, если крутят список
  function rList(el, live){
    if(el.mode !== 'names') return live ? el.segs : el.prizes;
    if(el.segs.length) return el.segs;
    const people = el.source === 'list' ? el.people : [];
    return people.map((p, i) => ({ n:p.n, w:p.w, c:ROU_COLORS[i % ROU_COLORS.length] }));
  }
  const R_STILL = 4000;   // столько итог ещё мигает, потом кадр не меняется

  // ---- колесо: геометрия ----
  const wheelSegs = rouSegs, wheelTarget = rouTarget;   // геометрия лежит в core.js: пульт считает по ней же, где колесо остановится
  function wheelAngle(el, p, spun){
    if(!el.spinAt || el.win < 0) return el.from || 0;
    const w = wheelTarget(el);
    if(!spun) return w.from;
    return w.from + (w.to - w.from) * outQuart(p);
  }

  function drawWheel(c, el, S, rot, litFn){
    const cv = c._cv; if(!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.max(120, cv.offsetWidth || 560);
    if(cv.width !== Math.round(W * dpr)){ cv.width = cv.height = Math.round(W * dpr); }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, W);
    const list = rList(el, S.live), segs = wheelSegs(list), accent = el.accent, font = typeof fontCss === 'function' ? fontCss(el.font) : 'sans-serif';
    const cx = W / 2, base = W / 2, rim = Math.max(6, base * 0.055), R = base - rim;
    const glow = ctx.createRadialGradient(cx, cx, R * 0.86, cx, cx, base); glow.addColorStop(0, rRgba(accent, 0)); glow.addColorStop(1, rRgba(accent, 0.35));
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cx, base, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(cx, cx);
    ctx.beginPath(); ctx.arc(0, 0, base - rim * 0.35, 0, TAU); ctx.fillStyle = '#14121d'; ctx.fill();
    if(!segs.length){
      ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.font = `700 ${Math.round(base * 0.09)}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(rTx(el.mode === 'names' ? 'Розыгрыш' : 'Добавь призы'), 0, 0); ctx.restore(); return;
    }
    ctx.rotate(rot);
    const win = S.done ? el.segs[el.win] : null;
    for(const seg of segs){
      const from = seg.start - Math.PI / 2, to = from + seg.span, isWin = win && seg.item === win;
      const grad = ctx.createRadialGradient(0, 0, R * 0.18, 0, 0, R);
      // когда колесо встало, остальные секторы темнеют; сам победитель своего цвета, чтобы белая надпись читалась
      const dim = win && !isWin ? 0.25 : 0;
      grad.addColorStop(0, rShade(seg.item.c, isWin ? -0.3 : -0.42 - dim)); grad.addColorStop(1, rShade(seg.item.c, isWin ? 0 : -0.12 - dim));
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, from, to); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
      ctx.lineWidth = Math.max(1, R * 0.006); ctx.strokeStyle = isWin ? 'rgba(255,255,255,.95)' : 'rgba(0,0,0,.35)'; ctx.stroke();
    }
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip();
    const ls = Math.max(10, Math.round(R * 0.07)), cs = Math.max(9, Math.round(R * 0.05));
    for(const seg of segs){
      if(seg.span < 0.05) continue;
      ctx.save(); ctx.rotate(seg.mid - Math.PI / 2); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = Math.max(2, R * 0.02); ctx.font = `800 ${ls}px ${font}`;
      // надпись победителя отодвинута от края, чтобы её не накрывала стрелка, и обведена
      const isWin = win && seg.item === win, end = R * (isWin ? 0.78 : 0.93);
      let name = String(seg.item.n || '').trim() || rTx('Без названия'), maxW = R * (isWin ? 0.49 : 0.62);
      if(ctx.measureText(name).width > maxW){ while(name.length > 1 && ctx.measureText(name + '…').width > maxW) name = name.slice(0, -1); name = name.trimEnd() + '…'; }
      const odds = el.odds && el.mode !== 'names' && seg.span > 0.3;
      const y = odds ? -ls * 0.55 : 0;
      if(isWin){ ctx.lineWidth = ls * 0.25; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(name, end, y); }
      ctx.fillText(name, end, y);
      if(odds){ ctx.font = `700 ${cs}px ${font}`; ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.fillText(`${(seg.chance * 100).toFixed(seg.chance < 0.1 ? 1 : 0)}%`, end, cs * 1.1); }
      ctx.restore();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.lineWidth = Math.max(2, R * 0.018); ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.stroke();
    ctx.restore();
    // лампочки на ободе
    const bulbs = 18;
    for(let i = 0; i < bulbs; i++){
      const a = i / bulbs * TAU - Math.PI / 2, lit = litFn(i, bulbs);
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (base - rim * 0.45), cx + Math.sin(a) * (base - rim * 0.45), rim * 0.22, 0, TAU);
      ctx.fillStyle = lit ? '#fff3c4' : 'rgba(255,255,255,.25)'; ctx.fill();
    }
    // ступица и название
    const hub = R * 0.26, hg = ctx.createRadialGradient(cx, cx - hub * 0.3, hub * 0.2, cx, cx, hub); hg.addColorStop(0, '#2b2740'); hg.addColorStop(1, '#100e18');
    ctx.beginPath(); ctx.arc(cx, cx, hub, 0, TAU); ctx.fillStyle = hg; ctx.fill(); ctx.lineWidth = Math.max(2, R * 0.012); ctx.strokeStyle = rRgba(accent, 0.8); ctx.stroke();
    const title = el.title || rTx('РОЗЫГРЫШ');
    let size = Math.max(10, Math.round(hub * 0.34)), lines = [];
    for(let k = 0; k < 14; k++){
      ctx.font = `800 ${size}px ${font}`; lines = []; let line = '';
      for(const word of title.split(/\s+/)){ const probe = line ? line + ' ' + word : word; if(ctx.measureText(probe).width > hub * 1.6 && line){ lines.push(line); line = word; } else line = probe; }
      if(line) lines.push(line);
      if(lines.length <= 2 && lines.every(l => ctx.measureText(l).width <= hub * 1.6)) break;
      size--; if(size <= 8) break;
    }
    ctx.font = `800 ${size}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    lines.slice(0, 3).forEach((tx, i, arr) => ctx.fillText(tx, cx, cx + (i - (arr.length - 1) / 2) * size * 1.1));
    // стрелка
    const tip = cx - R + R * 0.02, half = Math.max(6, R * 0.055), depth = Math.max(16, R * 0.17);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = R * 0.06;
    ctx.beginPath(); ctx.moveTo(cx, tip + depth); ctx.lineTo(cx - half, tip - depth * 0.35); ctx.lineTo(cx + half, tip - depth * 0.35); ctx.closePath();
    const pg = ctx.createLinearGradient(cx - half, tip - depth, cx + half, tip + depth); pg.addColorStop(0, '#fff'); pg.addColorStop(1, rShade(accent, 0.15)); ctx.fillStyle = pg; ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.arc(cx, tip - depth * 0.35, half * 0.42, 0, TAU); ctx.fillStyle = rShade(accent, -0.3); ctx.fill();
  }

  // ---- разметка ----
  function capMarkup(c){
    const bulbs = []; for(let i = 0; i < 9; i++){ const q = (i + 0.5) / 9 * 100; bulbs.push(`<i class="rm-bulb rm-bulb--t" style="left:${q}%"></i><i class="rm-bulb rm-bulb--b" style="left:${q}%"></i>`); }
    c.innerHTML = `<div class="rm-machine" data-ref="machine">
  <div class="rm-machine__marquee"><div class="rm-marquee__bulbs">${bulbs.join('')}</div><div class="rm-marquee__title" data-ref="title"></div></div>
  <div class="rm-machine__screen"><span data-ref="screen"></span></div>
  <div class="rm-machine__glass" data-ref="glass"><div class="rm-capsules" data-ref="capsules">${Array.from({ length:BALLS }, () => '<i class="rm-cap"></i>').join('')}</div><div class="rm-glass__tint"></div><div class="rm-glass__shine"></div><div class="rm-glass__rim"></div></div>
  <div class="rm-machine__tray" data-ref="tray"><div class="rm-tray__mouth"></div><div class="rm-tray__light" data-ref="trayLight"></div><i class="rm-spare rm-spare--1"></i><i class="rm-spare rm-spare--3"></i>
    <div class="rm-ticket" data-ref="ticket"><span class="rm-ticket__sheen"></span><span class="rm-ticket__perf"></span><b data-ref="ticketName"></b></div>
    <div class="rm-capsule" data-ref="capsule" hidden><span class="rm-capsule__shell"></span><span class="rm-capsule__lid" data-ref="capTop"></span></div><span class="rm-capsule__flash" data-ref="flash"></span></div>
  <div class="rm-machine__feet"><i></i><i></i></div>
  ${paperMarkup()}</div>`;
  }
  function paperMarkup(){ return '<div class="rm-paper" data-ref="paper" hidden><div class="rm-paper__inner"><img class="rm-paper__img" data-ref="pImg" alt="" hidden><div class="rm-paper__who" data-ref="pWho"></div><div class="rm-paper__what" data-ref="pWhat"></div><div class="rm-paper__note" data-ref="pNote"></div><div class="rm-paper__chance" data-ref="pChance"></div></div></div>'; }
  function wheelMarkup(c){
    c.innerHTML = `<div class="rm-wheel" data-ref="machine"><canvas data-ref="cv"></canvas><div class="rm-badge" data-ref="badge" hidden></div>${paperMarkup()}</div>`;
  }
  function refs(c){ c._r = {}; for(const n of c.querySelectorAll('[data-ref]')) c._r[n.dataset.ref] = n; c._cv = c._r.cv || null; }

  // ---- капсулы в стекле: свои цвета на каждый цвет приза (методом Д'Онта: у более вероятного цвета шариков больше) ----
  function paintCaps(c, list){
    const pool = list.filter(x => x.w > 0); if(!pool.length){ c._capKey = ''; return; }
    const by = new Map(); for(const x of pool){ const g = by.get(x.c); if(g) g.w += x.w; else by.set(x.c, { c:x.c, w:x.w }); }
    const groups = [...by.values()].sort((a, b) => b.w - a.w).slice(0, BALLS), count = new Array(groups.length).fill(1);
    for(let left = BALLS - groups.length; left > 0; left--){ let best = 0; for(let j = 1; j < groups.length; j++) if(groups[j].w / (count[j] + 1) > groups[best].w / (count[best] + 1)) best = j; count[best]++; }
    const cols = []; groups.forEach((g, i) => { for(let n = 0; n < count[i]; n++) cols.push(g.c); });
    const key = cols.join('|'); if(key === c._capKey) return; c._capKey = key;
    // перемешивание детерминированное: пульт и виджет рисуют одни и те же капсулы
    let seed = 7; for(let i = cols.length - 1; i > 0; i--){ seed = (seed * 1103515245 + 12345) & 0x7fffffff; const j = seed % (i + 1); [cols[i], cols[j]] = [cols[j], cols[i]]; }
    c._caps.forEach((n, i) => n.style.setProperty('--c', cols[i % cols.length]));
  }
  function initBalls(c){
    const w = c._r.glass.offsetWidth, h = c._r.glass.offsetHeight; if(!w || !h) return false;
    const k = w / 520, old = c._balls, ow = c._gw || w;
    c._gw = w; c._gh = h; c._k = k;
    c._balls = Array.from({ length:BALLS }, (_, i) => {
      const r = (15 + ((i * 7) % 13)) * k, o = old && old[i];
      return o ? { ...o, x:o.x * w / ow, y:o.y * w / ow, r } : { x:r + Math.random() * Math.max(1, w - r * 2), y:h * 0.35 + Math.random() * h * 0.6, vx:(Math.random() - 0.5) * 60 * k, vy:0, rot:Math.random() * 360, vr:(Math.random() - 0.5) * 4, r };
    });
    return true;
  }
  function stepBalls(c, dt, shake, swirl, ix, iy){
    const w = c._gw, h = c._gh, k = c._k, g = (shake > 0 ? 2100 : 1150) * k, list = c._balls;
    for(const b of list){
      b.vy += g * dt; b.vx += ix * dt; b.vy += iy * dt;
      if(shake > 0){
        const dx = b.x - w / 2, dy = b.y - h / 2; b.vx += -dy * swirl * dt; b.vy += dx * swirl * dt;
        b.vy += (Math.random() - 0.5) * 7 * shake * k; b.vr += (Math.random() - 0.5) * 18 * shake;
      }
      b.vx *= shake > 0 ? 0.994 : 0.985; b.vy *= 0.998; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; b.vr *= 0.96;
      const sp = Math.hypot(b.vx, b.vy), mx = MAX_SPEED * k; if(sp > mx){ b.vx = b.vx / sp * mx; b.vy = b.vy / sp * mx; }
    }
    for(const b of list){
      if(b.y + b.r > h){
        b.y = h - b.r;
        if(shake > 0){ b.vy = -Math.min(380 * k, Math.abs(b.vy) * 0.4 + (60 + 190 * shake) * k); b.vx += (Math.random() - 0.5) * 240 * shake * k; b.vr += (Math.random() - 0.5) * 10 * shake; }
        else { b.vy *= -0.26; b.vx *= 0.82; if(Math.abs(b.vy) < 14 * k) b.vy = 0; }
      }
      if(b.y - b.r < 0){ b.y = b.r; b.vy = Math.abs(b.vy) * 0.3; }
      if(b.x - b.r < 0){ b.x = b.r; b.vx = Math.abs(b.vx) * 0.7; }
      if(b.x + b.r > w){ b.x = w - b.r; b.vx = -Math.abs(b.vx) * 0.7; }
    }
    for(let i = 0; i < list.length; i++) for(let j = i + 1; j < list.length; j++){
      const a = list[i], b = list[j], dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
      if(d2 >= min * min || d2 < 0.001) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = (min - d) * 0.5;
      a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if(vn < 0){ const imp = -vn * 1.4; a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny; const spn = (b.vx - a.vx) * 0.05; a.vr -= spn; b.vr += spn; }
    }
  }
  const settled = c => c._balls.every(b => Math.abs(b.vx) <= 2 * c._k && Math.abs(b.vy) <= 2 * c._k);

  function fillPaper(c, el, res){
    const r = c._r, img = res.img && window.resolveSrc ? window.resolveSrc(res.img) : '', key = [res.n, res.c, res.note, res.viewer, res.chance, el.who, el.odds, img, STREAM_LANG].join('|');
    r.paper.style.setProperty('--re', res.c);
    if(c._paperKey === key) return; c._paperKey = key;
    r.pWhat.textContent = String(res.n || '').trim() || rTx('Без названия');
    r.pNote.textContent = res.note || ''; r.pNote.hidden = !res.note;
    r.pWho.textContent = el.who && res.viewer ? `${res.viewer} ${rTx('получает')}` : ''; r.pWho.hidden = !(el.who && res.viewer);
    if(img) r.pImg.src = img; r.pImg.hidden = !img;
    r.pChance.textContent = el.odds && !res.names ? `${rTx('шанс')} ${(res.chance * 100).toFixed(res.chance < 0.1 ? 1 : 0)}%` : ''; r.pChance.hidden = !el.odds || !!res.names;
  }

  // ---- кадр ----
  function capFrame(c, el, S, dt){
    const r = c._r, t = S.now / 1000, res = rResult(el), p = S.p;
    let phase = 'idle', lp = 0;
    if(S.spinning){ for(const k of Object.keys(CAP_PH)){ if(p < CAP_PH[k][1] || k === 'reveal'){ phase = k; lp = rSpan(p, CAP_PH[k][0], CAP_PH[k][1]); break; } } }
    else if(S.done) phase = 'result';
    if(c.dataset.ph !== phase) c.dataset.ph = phase;
    if(res) r.machine.style.setProperty('--re', res.c);
    r.title.textContent = el.title || rTx('РОЗЫГРЫШ');
    if(!c._balls || Math.abs(c._gw - r.glass.offsetWidth) > 1) if(!initBalls(c)) return;
    // корпус
    let mx = 0, my = 0, mr = 0, inten = 0;
    if(phase === 'shake'){ inten = Math.sqrt(lp); const f = 13 + lp * 17, amp = (4 + inten * 9) * c._k; mx = Math.sin(t * f * TAU) * amp; my = Math.cos(t * f * TAU * 1.31) * amp * 0.55; mr = Math.sin(t * f * TAU * 0.57) * inten * 1.2; }
    else if(phase === 'ticket') my = -Math.sin(lp * Math.PI) * 8 * c._k;
    else if(phase === 'drop' || phase === 'burst' || phase === 'reveal') my = Math.sin(t * 24) * 0.6 * (1 - lp) * c._k;
    r.machine.style.transform = `translate3d(${mx}px,${my}px,0) rotate(${mr}deg)`;
    // физика: капсулы отстают от корпуса и вьются вихрем
    const vmx = dt > 0 ? (mx - (c._pmx || 0)) / dt : 0, vmy = dt > 0 ? (my - (c._pmy || 0)) / dt : 0; c._pmx = mx; c._pmy = my;
    const ix = clamp(-vmx * 0.3, -700 * c._k, 700 * c._k), iy = clamp(-vmy * 0.3, -500 * c._k, 500 * c._k), swirl = (lp < 0.5 ? 1 : -1) * (1.6 + inten * 4);
    if(inten > 0 || !c._calm || !settled(c)){
      c._acc = (c._acc || 0) + Math.min(0.05, dt || 0); let guard = 0;
      while(c._acc >= 1 / 240 && guard < 20){ stepBalls(c, 1 / 240, inten, swirl, ix, iy); c._acc -= 1 / 240; guard++; }
      c._calm = inten === 0 && settled(c);
    }
    c._balls.forEach((b, i) => { const n = c._caps[i]; n.style.transform = `translate3d(${(b.x - b.r).toFixed(1)}px,${(b.y - b.r).toFixed(1)}px,0) rotate(${b.rot.toFixed(1)}deg)`; n.style.width = n.style.height = `${(b.r * 2).toFixed(1)}px`; });
    // билет: снизу вверх в приёмник
    const tk = r.ticket;
    if(phase === 'ticket' || phase === 'lock'){
      const tkName = el.mode === 'names' ? el.prize || rTx('Розыгрыш') : el.viewer || rTx('Зритель');   // имя победителя не выдаём раньше времени
      if(c._tkName !== tkName){ c._tkName = tkName; r.ticketName.textContent = tkName; }
      if(phase === 'ticket'){
        const k = 1 - Math.pow(1 - lp, 3), travel = 700 * c._k;
        tk.style.visibility = 'visible'; tk.style.opacity = String(clamp(lp * 5, 0, 1)); tk.style.setProperty('--sheen', String(k));
        tk.style.transform = `translate3d(0,${(1 - k) * travel}px,${(1 - k) * 80}px) rotateX(${(1 - k) * -70}deg) rotateY(${(1 - k) * -22}deg) rotateZ(${(1 - k) * 9}deg) scale(${0.74 + k * 0.26})`;
      } else {
        const k = clamp(lp * 1.5, 0, 1), sq = Math.max(0.04, 1 - Math.pow(1 - k, 3));
        tk.style.visibility = k < 0.96 ? 'visible' : 'hidden'; tk.style.opacity = String(clamp((0.96 - k) * 6, 0, 1));
        tk.style.transform = `translate3d(0,${-k * 8 * c._k}px,0) scale(${0.74 + 0.26 * sq}) scaleY(${sq})`;
      }
    } else tk.style.visibility = 'hidden';
    // лампочки и экранчик
    const chase = phase === 'shake' ? Math.floor(t * (5 + lp * 22)) : S.spinning ? Math.floor(t * 1.6) : 0, idle = phase === 'idle' || phase === 'reveal' || phase === 'result';
    c._bulbs.forEach((b, i) => b.classList.toggle('rm-is-lit', (chase + i) % 4 < 2 || (idle && i % 7 === 0)));
    const dots = '.'.repeat(1 + (Math.floor(t * 7) % 3));
    const scr = phase === 'shake' ? [rTx('РАЗДАЧА') + dots, 'busy'] : phase === 'drop' || phase === 'burst' || phase === 'reveal' || phase === 'result' ? [rTx('ПОЛУЧЕНО'), 'win']
      : S.spinning ? [rTx(phase === 'ticket' ? 'ПРИЁМ БИЛЕТА' : 'ЗАГРУЗКА…'), 'busy'] : [rTx('ВСТАВЬТЕ БИЛЕТ'), 'idle'];
    if(r.screen.textContent !== scr[0]) r.screen.textContent = scr[0]; if(r.screen.dataset.mode !== scr[1]) r.screen.dataset.mode = scr[1];
    // капсула в лотке
    const cp = r.capsule, lid = r.capTop;
    if(phase === 'drop' || phase === 'burst' || phase === 'reveal' || phase === 'result'){
      cp.hidden = false;
      if(phase === 'drop'){
        const fall = clamp(lp / 0.62, 0, 1), y = -152 + 152 * fall * fall, bounce = fall < 1 ? 0 : Math.sin((lp - 0.62) / 0.38 * Math.PI * 2) * (1 - lp) * 14;
        cp.style.transform = `translate3d(0,${(y + bounce) * c._k}px,0) scale(${0.45 + (1 - Math.pow(1 - fall, 3)) * 0.55})`; cp.style.opacity = String(clamp(lp * 6, 0, 1)); lid.style.transform = 'none';
      } else if(phase === 'burst'){
        const up = outQuad(lp); cp.style.transform = 'none'; cp.style.opacity = '1'; lid.style.transform = `translate3d(${up * 20 * c._k}px,${-up * 74 * c._k}px,0) rotate(${up * -30}deg)`;
      } else if(phase === 'reveal'){
        const k = 1 - Math.pow(1 - clamp(lp * 1.5, 0, 1), 3), rest = 1 - k; cp.style.transform = 'none'; cp.style.opacity = '1';
        lid.style.transform = `translate3d(${(20 * rest + 100 * k) * c._k}px,${(-70 * rest + 48 * k) * c._k}px,0) rotate(${-28 * rest + 6 * k}deg)`;
      } else { cp.style.transform = 'none'; cp.style.opacity = '1'; lid.style.transform = `translate3d(${100 * c._k}px,${48 * c._k}px,0) rotate(6deg)`; }
      r.flash.style.opacity = phase === 'burst' ? String(Math.sin(lp * Math.PI) * 0.9) : '0'; r.flash.style.transform = `scale(${1 + lp * 1.8})`;
      r.trayLight.classList.add('rm-is-on');
    } else { cp.hidden = true; r.trayLight.classList.remove('rm-is-on'); r.flash.style.opacity = '0'; }
    // бумажка с призом
    const showPaper = res && (phase === 'reveal' || phase === 'result');
    if(showPaper){
      fillPaper(c, el, res);
      const un = phase === 'reveal' ? clamp(1 + 2.9 * Math.pow(lp - 1, 3) + 1.9 * Math.pow(lp - 1, 2), 0, 1) : 1;
      r.paper.hidden = false; r.paper.style.opacity = String(phase === 'reveal' ? clamp(lp * 5, 0, 1) : 1);
      r.paper.style.transform = `translate3d(-50%,${(phase === 'reveal' ? (1 - un) * -44 : 0) * c._k}px,0) scaleY(${0.05 + un * 0.95})`;
      r.paper.style.setProperty('--text-on', String(phase === 'reveal' ? clamp((lp - 0.3) * 3, 0, 1) : 1));
    } else r.paper.hidden = true;
  }
  function wheelFrame(c, el, S){
    const r = c._r, res = rResult(el);
    const rot = wheelAngle(el, S.p, S.live || (el.spinAt > 0 && S.now >= el.spinAt));
    const blink = S.done && S.t - S.dur < R_STILL;
    const lit = (i, n) => S.spinning ? Math.floor(rot / TAU * n + i) % 2 === 0 : (S.done ? i % 2 === 0 && (!blink || Math.floor(S.now / 400) % 2 === 0) : false);
    const sig = [rot.toFixed(3), S.live, S.done, el.accent, el.title, el.odds, el.font, JSON.stringify(rList(el, S.live)), r.cv.offsetWidth, STREAM_LANG, el.mode, blink ? Math.floor(S.now / 400) : 0].join('|');
    if(c._wsig !== sig){ c._wsig = sig; drawWheel(c, el, S, rot, lit); }
    if(S.live && res){ const names = el.mode === 'names', bt = String((names ? el.prize : el.viewer) || ''); r.badge.hidden = !((names || el.who) && bt); if(c._bt !== bt){ c._bt = bt; r.badge.textContent = bt; } } else r.badge.hidden = true;
    const showPaper = res && S.done; const phase = S.spinning ? 'spin' : S.done ? 'result' : 'idle'; if(c.dataset.ph !== phase) c.dataset.ph = phase;
    if(showPaper){
      fillPaper(c, el, res); const age = S.t - S.dur, un = clamp(age / 500, 0, 1), e = 1 + 2.9 * Math.pow(un - 1, 3) + 1.9 * Math.pow(un - 1, 2);
      r.paper.hidden = false; r.paper.style.opacity = String(clamp(age / 120, 0, 1)); r.paper.style.transform = `translate3d(-50%,${(1 - clamp(e, 0, 1)) * -44}px,0) scaleY(${0.05 + clamp(e, 0, 1) * 0.95})`; r.paper.style.setProperty('--text-on', String(clamp((un - 0.3) * 3, 0, 1)));
      if(res) r.paper.style.setProperty('--re', res.c);
    } else r.paper.hidden = true;
    // щелчок на каждом секторе под стрелкой
    if(S.spinning){
      const segs = wheelSegs(el.segs), th = ((-rot % TAU) + TAU) % TAU, idx = segs.findIndex(s => th >= s.start && th < s.start + s.span);
      if(c._idx !== undefined && idx !== c._idx && idx >= 0) api.tick(el, S.p, true);
      c._idx = idx;
    } else c._idx = undefined;
  }

  // ---- звук ----
  const RS = {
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
    win(t0, r){ SFX.win(t0, r); },
  };
  // Редкость итога по шансу приза: чем реже, тем торжественнее выпадение
  const rRank = ch => ch >= 0.3 ? 2 : ch >= 0.15 ? 3 : ch >= 0.06 ? 4 : ch >= 0.02 ? 5 : 6;
  // Расписание звуков: [имя, мс от начала, параметр]
  function rEvents(el){
    const D = rouDur(el), rank = rRank(rouChance(el));
    if(el.view === 'wheel') return [['spin', 0, D * 0.85 / 1000], ['win', D, rank]];
    return [['ticket', 0], ['shake', CAP_PH.shake[0] * D, (CAP_PH.shake[1] - CAP_PH.shake[0]) * D / 1000], ['drop', CAP_PH.drop[0] * D], ['pop', CAP_PH.burst[0] * D],
      ['win', CAP_PH.burst[0] * D + 120, rank], ['paper', CAP_PH.reveal[0] * D]];
  }
  function rAudio(c, el, S){
    if(!FX().audio || el.hidden || !S.spinning) return;
    if(!(c._snd && c._snd.key === el.spinAt)) A.muted = false;
    const x = ac(el.vol); if(!x) return;
    const sn = c._snd && c._snd.key === el.spinAt ? c._snd : (c._snd = { key:el.spinAt, done:new Set() });
    for(const [k, at, extra] of rEvents(el)){
      if(k === 'win' && el.wsnd) continue;   // свой звук победы играет виджет вместо встроенного
      if(S.t >= at - 30 && !sn.done.has(k)){ sn.done.add(k); if(S.t - at < 350) RS[k](x.currentTime + Math.max(0, (at - S.t) / 1000), extra); }
    }
  }
  async function rouWav(el){
    const D = rouDur(el);
    return offlineWav((D + 4000) / 1000, el.vol ?? 0.8, () => {
      for(const [k, at, extra] of rEvents(el)) RS[k](at / 1000, extra);
      if(el.view === 'wheel'){   // щелчки по тем же секторам, что и на экране
        const segs = wheelSegs(el.segs); let last = -1;
        for(let ms = 0; ms < D; ms += 4){ const rot = wheelAngle(el, ms / D, true), th = ((-rot % TAU) + TAU) % TAU, idx = segs.findIndex(s => th >= s.start && th < s.start + s.span); if(last >= 0 && idx !== last && idx >= 0) SFX.tick(ms / 1000, ms / D); last = idx; }
      }
    });
  }

  // ---- сборка и цикл ----
  function rPaint(c, el){
    if(c._view !== el.view){
      c._view = el.view; c._balls = null; c._wsig = null; c._capKey = null; c._paperKey = null; c._tkName = null; c._snd = null;
      if(el.view === 'wheel') wheelMarkup(c); else capMarkup(c);
      c.dataset.view = el.view; refs(c);
      if(el.view !== 'wheel'){ c._caps = [...c.querySelectorAll('.rm-cap')]; c._bulbs = [...c.querySelectorAll('.rm-bulb')]; }
    }
    c.style.setProperty('--ra', el.accent);
    if(el.view !== 'wheel') paintCaps(c, el.mode === 'names' && el.segs.length ? el.segs : el.prizes);
    c._wsig = null; c._rest = null;
    api.kick(c, el);
  }
  // Всё, от чего зависит кадр покоя: пока это то же самое, будить цикл незачем
  const restKey = (c, e) => [e.spinAt, e.win, e.hideAfter, window.__rouFreeze, c.offsetWidth, STREAM_LANG].join('|');
  function rKick(c, el){
    c._el = el;
    if(c._loop || offAir(c) || (c._rest && c._rest === restKey(c, el))) return; c._loop = true; c._rest = null; c._last = 0;
    let waited = 0;   // сколько секунд капсулам уже дано улечься
    const loop = ts => {
      if(!c.isConnected || offAir(c)){ c._loop = false; return; }
      const e = c._el, dt = c._last ? Math.min(0.05, (ts - c._last) / 1000) : 0.016; c._last = ts;
      try{
        const S = rState(e);
        rAudio(c, e, S);
        if(e.view === 'wheel') wheelFrame(c, e, S); else capFrame(c, e, S, dt);
        // кадр больше не изменится: ждём прокрутку, или итог держат и он отмигал. Цикл встаёт, пока что-то не поменяют
        const quiet = (!S.live && !(e.spinAt > S.now)) || (S.done && !e.hideAfter && S.t - S.dur > R_STILL);
        waited = quiet ? waited + dt : 0;
        if(quiet && (e.view === 'wheel' || (c._balls ? c._calm || waited > 6 : !c.offsetWidth))){ c._loop = false; c._rest = restKey(c, e); return; }
      }catch(err){ console.warn('wheel', err); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  const api = {
    paint: rPaint, kick: rKick,
    tick(el, p, wheel){ if(!FX().audio || el.hidden) return; const x = ac(el.vol); if(!x) return; SFX.tick(x.currentTime, p); },
    renderWav: rouWav,
  };
  window.Rou = api;

  window.Case3D = {
    frame(c, el, t){
      audio(c, el, t);
      if(c._tryKey !== el.openAt){ c._tryKey = el.openAt; if(!loadFailed){ failed = false; fails = 0; } }   // новое открытие: пробуем снова
      if(failed) { c._gl?.classList.add('nogl'); return; }
      if(!THREE){ load(); return false; }
      let S = scenes.get(c);
      if(S && S.key !== el.openAt){ dispose(c); S = null; }
      if(!S){ S = build(c, el); if(!S){ c._gl?.classList.add('nogl'); return; } scenes.set(c, S); }
      // кейс пересобрал DOM посреди открытия (язык, правка, ...): переносим холст в новое место, а не рисуем в потерянный
      if(c._gl && S.renderer.domElement.parentNode !== c._gl){ c._gl.replaceChildren(S.renderer.domElement); S.size = [0, 0]; }
      S.lid?.setLogo(logoSrc(el));
      try{ render(S, c, el, t); fails = 0; }catch(e){ console.warn(e); fail(); dispose(c); }
    },
    tick(el, p){ if(!FX().audio || el.hidden) return; const x = ac(el.vol); if(!x) return; sound(el, 'tick', x.currentTime, p); },
    stop(c){ dispose(c); },
    // итог, который держат: последний кадр переносится в обычный холст, а сцена и её WebGL-контекст освобождаются
    still(c, el, t){
      const S = scenes.get(c); if(!S) return;
      try{
        render(S, c, el, t);
        const src = S.renderer.domElement, cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0);
        dispose(c); c._gl?.appendChild(cv);
      }catch(e){ console.warn(e); }
    },
    silence(){ A.muted = true; if(A.out) A.out.gain.value = 0; for(const a of files) a.pause(); files.clear(); },
    preload: load,
    renderWav,
  };
})();
