// The shared components (web/shared/kit.css, kit.js): every window loads them, the Host serves them, the site and app builds
// carry them, the stylesheet touches nothing but its own classes, and the components behave next to a window's tag rules.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const T = require('./lib');
const { step, check, eq, ROOT } = T;
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
// window → [stylesheet href, script src, the window's own styles that must come after the kit]
const WINDOWS = {
  'web/panel/moderator.html': ['../shared/kit.css', '../shared/kit.js', 'panel.css'],
  'server/ui.html': ['/shared/kit.css', '/shared/kit.js', '<style'],
  'server/dock.html': ['/shared/kit.css', '/shared/kit.js', '<style'],
  'web/app/start.html': ['../shared/kit.css', '../shared/kit.js', 'start.css'],
  'web/app/index.html': ['../shared/kit.css', '../shared/kit.js', 'loading.css'],
};

(async () => {
  await step('every window loads kit.css before its own styles, and kit.js', async () => {
    for(const [f, [css, js, own]] of Object.entries(WINDOWS)){
      const h = read(f), at = h.indexOf(`href="${css}`);
      check(at > 0 && at < h.indexOf(own), f + ': kit.css, then ' + own);
      check(h.includes(`src="${js}`), f + ': kit.js');
    }
    check(!/kit\.(css|js)/.test(read('web/widget/widget.html')), 'the widget does not load the kit: it stays out of the signed files');
  });

  await step('the site build and the app build carry the kit', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudini-kit-'));
    try{
      for(const d of ['web', 'tools']) fs.cpSync(path.join(ROOT, d), path.join(dir, d), { recursive: true });
      fs.mkdirSync(path.join(dir, 'server'));
      for(const f of ['CHANGELOG.md', 'server/package.json']) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
      for(const [script, out] of [['build-site.sh', '_site/shared'], ['build-app.sh', 'app/dist/shared']]){
        execFileSync('sh', [path.join(dir, 'tools', script)], { cwd: dir, stdio: 'pipe' });
        for(const f of ['kit.css', 'kit.js']) check(fs.readFileSync(path.join(dir, out, f), 'utf8') === read('web/shared/' + f), `${script}: ${out}/${f}`);
      }
    }finally{ fs.rmSync(dir, { recursive: true, force: true }); }
  });

  const host = T.startHost({ OVERLAY_SITE: 'off' });
  try{
    await step('the Host serves the kit to the Host window and to the dock', async () => {
      check(await host.ready(), 'the Host started');
      // 127.0.0.1 is the origin of the Host window, localhost the one of the dock
      for(const base of [host.admin, host.base]) for(const [f, type] of [['kit.css', 'text/css'], ['kit.js', 'application/javascript']]){
        const r = await fetch(`${base}/shared/${f}`);
        eq([r.status, r.headers.get('content-type'), await r.text() === read('web/shared/' + f)], [200, type + '; charset=utf-8', true], `${base}/shared/${f}`);
      }
      eq((await fetch(`${host.tunnel}/shared/kit.css`)).status, 404, 'the moderators’ port serves no pages and no styles: their panel takes them from the app');
    });
  }finally{ await host.stop(); }

  const web = await T.webServer();
  await step('only k- classes and --k- variables: loading the stylesheet changes nothing by itself', async () => {
    const p = await T.newPage('kit-rules', { app: false });
    await p.goto(web.url + '/app/index.html');   // an HTML page of the same origin to write into
    await p.setContent(`<link rel="stylesheet" href="${web.url}/shared/kit.css">`);
    const r = await p.evaluate(() => {
      const bad = [], all = [];
      const walk = rules => { for(const rule of rules){
        if(!rule.selectorText){ if(rule.cssRules) walk(rule.cssRules); continue; }
        all.push(rule.selectorText);
        if(rule.selectorText === ':root'){ for(const n of rule.style) if(!n.startsWith('--k-')) bad.push(':root ' + n); continue; }
        // split the selector list at the top level only
        let depth = 0, cur = ''; const parts = [];
        for(const c of rule.selectorText){ if(c === '(' || c === '[') depth++; if(c === ')' || c === ']') depth--; if(c === ',' && !depth){ parts.push(cur); cur = ''; } else cur += c; }
        parts.push(cur);
        for(const s of parts) if(!/\.k-|\[class\^="k-"\]/.test(s)) bad.push(s.trim());
      } };
      walk(document.styleSheets[0].cssRules);
      return { bad, n: all.length };
    });
    check(r.n > 150, 'the stylesheet is parsed', r.n);
    eq(r.bad, [], 'every selector names a k- class');
    await p.context().close();
  });

  await step('components next to a window’s tag rules', async () => {
    const p = await T.newPage('kit-parts', { app: false, w: 600, h: 800 });
    await p.goto(web.url + '/app/index.html');   // an HTML page of the same origin to write into
    await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${web.url}/shared/kit.css">
      <style>button{padding:20px;border-radius:0}button:hover{border-color:red}input[type=text],select{height:90px;width:11px}h3{font-size:40px;margin:30px}</style>
      <script src="${web.url}/shared/kit.js"></script></head><body class="k-root">
      <div id="box" style="width:300px">
        <details class="k-card" id="card"><summary class="k-ch"><span class="k-chw"><h3 class="k-h">Раздел</h3><span class="k-sum" id="sum">сводка</span></span></summary><div class="k-cb">
          <div class="k-fld" id="f1"><div class="k-fl">Слово</div><div class="k-fc"><input class="k-inp" type="text" id="i1"></div></div>
          <div class="k-fld" id="f2"><div class="k-fl">Очень длинная подпись настройки, которой нужна вся строка</div><div class="k-fc"><select class="k-inp"><option>Один</option></select></div></div>
          <div class="k-fld k-num"><div class="k-fl">Время</div><div class="k-fc"><label class="k-inp" id="num"><input type="text" value="120"><em class="k-suf">сек</em></label></div></div>
          <label class="k-tg"><span class="k-tl">Звук</span><input type="checkbox" class="k-sw" id="sw"></label>
          <div class="k-row"><button class="k-btn k-grow" id="b1">▶ Тест</button><button class="k-btn" id="off" hidden>x</button></div>
          <input type="range" class="k-rng" id="rng" min="0" max="200" value="50">
          <span data-tip class="k-help"><b>Заголовок</b><span>Пояснение</span></span>
        </div></details>
        <dialog class="k-dialog" id="dlg"><h2 class="k-title">Вопрос</h2><p>Текст <span data-tip class="k-help">Внутри окна</span></p></dialog>
      </div></body></html>`, { waitUntil: 'load' });
    await p.addScriptTag({ url: web.url + '/shared/icons.js' });
    await p.evaluate(() => { helpTips(); HudiniKit.fill(); });
    const css = (sel, prop) => p.$eval(sel, (n, prop) => getComputedStyle(n)[prop], prop);
    const box = sel => p.$eval(sel, n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; });
    check((await box('#sum')).w > 0, 'a closed section shows its summary');
    await p.click('#card summary');
    eq([await p.$eval('#card', n => n.open), await css('#sum', 'display')], [true, 'none'], 'an open one hides it');
    eq([(await box('#i1')).h, await css('.k-fld select', 'height'), await css('.k-h', 'fontSize'), await css('#num>input', 'height') !== '90px'], [32, '32px', '14px', true], 'tag rules do not resize the components');
    await p.hover('#b1'); await T.sleep(250);
    eq([await css('#b1', 'borderTopColor'), await css('#b1', 'paddingLeft'), (await box('#b1')).h], ['rgb(124, 92, 255)', '12px', 32], 'the button keeps its look on hover');
    check(await p.$eval('#b1', n => !!n.querySelector('svg.ic')), 'the emoji became an icon');
    eq(await css('#off', 'display'), 'none', 'hidden hides a component');
    const l1 = await box('#f1 .k-fl'), c1 = await box('#f1 .k-fc'), f1 = await box('#f1');
    check(c1.y < l1.b && Math.abs(c1.r - f1.r) < 1 && c1.x > l1.x, 'a short row: the value at the right edge', { l1, c1 });
    const l2 = await box('#f2 .k-fl'), c2 = await box('#f2 .k-fc'), f2 = await box('#f2');
    check(c2.y >= l2.b && Math.abs(c2.w - f2.w) < 1, 'a long label: the value takes its own full row', { l2, c2 });
    eq((await box('#num')).w, 90, 'a number field');
    const knob = await css('#sw', 'backgroundPositionX');
    await p.click('#sw'); await T.sleep(250);
    eq([knob, await p.isChecked('#sw'), await css('#sw', 'backgroundPositionX'), await css('#sw', 'backgroundColor')], ['3px', true, '19px', 'rgb(124, 92, 255)'], 'the switch moves');
    const filled = () => p.$eval('#rng', n => n.style.getPropertyValue('--k-fill'));
    eq(await filled(), '25%', 'slider filled up to its value');
    await p.fill('#rng', '150');
    eq(await filled(), '75%', 'and follows it');
    await p.click('#card .k-q');
    eq(await p.evaluate(() => [tipPop.className, tipPop.querySelectorAll(':scope>*').length, getComputedStyle(tipPop).position, document.getElementById('card').open]), ['k-pop', 2, 'fixed', true], 'the kit hint');
    await p.keyboard.press('Escape');
    check(!(await p.$('#tipPop')), 'Escape closes it');
    eq(await css('#dlg', 'display'), 'none', 'a closed dialog is not shown');
    await p.evaluate(() => dlg.showModal());
    await p.click('#dlg .k-q');
    check(await p.evaluate(() => tipPop.parentElement === dlg), 'a hint inside a modal dialog is above it');
    const r = await box('#tipPop');
    check(await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('#tipPop'), [r.x + r.w / 2, r.y + r.h / 2]), 'and visible');
    await p.keyboard.press('Escape');
    eq(await p.evaluate(() => [!!document.getElementById('tipPop'), dlg.open]), [false, true], 'Escape closes the hint, not the dialog');
    await p.context().close();
  });

  await step('without <dialog> and :has (WebKit before 15.4) the questions still work', async () => {
    const has = ['server/ui.html', 'server/dock.html', 'web/shared/kit.js', 'web/panel/ui.js', 'web/panel/moderator.js', 'web/app/updates.js', 'web/app/start.js']
      .filter(f => /(querySelector(All)?|matches|closest)\(\s*[`'"][^`'"\n]*:has\(/.test(fs.readFileSync(path.join(T.ROOT, f), 'utf8')));
    eq(has, [], 'no script asks for :has');
    const p = await T.newPage('kit-old', { app: false, w: 600, h: 500 });
    await p.goto(web.url + '/app/index.html');
    await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${web.url}/shared/kit.css">
      <script src="${web.url}/shared/kit.js"></script></head><body class="k-root"></body></html>`, { waitUntil: 'load' });
    await p.evaluate(() => { for (const k of ['showModal', 'close', 'returnValue']) delete HTMLDialogElement.prototype[k]; });
    const ask = () => p.evaluate(() => { window.said = null; kitConfirm('Текст', { title: 'Вопрос', ok: 'Да' }).then(v => { window.said = v; }); });
    const said = async what => { check(await T.until(() => p.evaluate(() => window.said !== null)), what + ': answered'); return p.evaluate(() => [window.said, document.querySelectorAll('.k-dialog, .k-oldback').length]); };
    await ask();
    const r = await p.$eval('.k-dialog', n => { const b = n.getBoundingClientRect(); return [Math.abs(b.x + b.width / 2 - innerWidth / 2) < 2, Math.abs(b.y + b.height / 2 - innerHeight / 2) < 2, b.height < innerHeight / 2]; });
    eq(r, [true, true, true], 'the box stands in the middle');
    await p.click('.k-dialog .k-primary'); eq(await said('yes'), [true, 0], 'yes');
    await ask(); await p.keyboard.press('Escape'); eq(await said('Escape'), [false, 0], 'Escape answers no');
    await ask(); await p.mouse.click(5, 5); eq(await said('outside'), [false, 0], 'so does a press outside');
    await ask(); await p.click('.k-dialog>p'); await p.keyboard.press('Escape'); eq(await said('text'), [false, 0], 'also after a press on its text');
    await p.context().close();
  });

  await T.closeBrowser(); await web.close();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
