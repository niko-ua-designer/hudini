// The Host window, the OBS dock and the app screens: controls from the shared set only, one logo, no browser dialogs,
// nothing the browser of an older OBS cannot read, and the actions of the Host window that ask before they act.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep, ROOT } = T;
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const WINDOWS = ['server/ui.html', 'server/dock.html', 'web/app/start.html', 'web/app/start.js', 'web/app/index.html', 'web/app/updates.js'];

(async () => {
  await step('one logo: the shape of web/site/favicon.svg in every window, the old outline hat nowhere', async () => {
    const shapes = [...read('web/site/favicon.svg').matchAll(/<(?:path|rect) [^>]*\/>/g)].map(m => m[0]);
    eq(shapes.length, 4, 'the logo has its four shapes');
    for(const f of ['server/ui.html', 'server/dock.html', 'web/app/start.html', 'web/app/index.html', 'web/shared/i18n.js'])
      eq(shapes.filter(s => !read(f).includes(s)), [], f);
    for(const f of [...WINDOWS, 'web/shared/i18n.js', 'web/shared/icons.js', 'tools/icons.py']) check(!read(f).includes('M7 4h10l-1 11H8z'), f + ': no outline hat');
  });

  await step('no browser dialogs: questions are the dialog of the shared set', async () => {
    for(const f of WINDOWS) eq(read(f).match(/(?<![\w.])(?:confirm|alert|prompt)\(/g) || [], [], f);
  });

  await step('the dock reads in the browser of an older OBS', async () => {
    const dock = read('server/dock.html');
    const bad = { ':has(': /:has\(/, 'container query': /@container/, 'nesting': /^\s*&/m, 'color-mix': /color-mix\(/, 'dvh': /\ddvh\b/, 'structuredClone': /structuredClone\(/, '.at(': /\.at\(/, 'findLast': /findLast/, 'Object.hasOwn': /Object\.hasOwn/, 'radio segment': /type="radio"/ };
    eq(Object.keys(bad).filter(k => bad[k].test(dock.replace(/\/\*[\s\S]*?\*\//g, ''))), [], 'nothing newer than it knows');
  });

  const web = await T.webServer();
  const host = T.startHost({ OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: web.url }); await host.ready();
  await host.api('/api/ui', { tourDone: true });
  const mqtt = require('mqtt');
  const connect = async () => {
    const { pass } = await host.api('/api/code');
    const c = mqtt.connect(`wss://127.0.0.1:${host.modPort}/mqtt`, { username: 'mod', password: pass, rejectUnauthorized: false, reconnectPeriod: 0 });
    await new Promise((ok, no) => { c.on('connect', ok); c.on('error', no); });
    return c;
  };
  // buttons, fields, lists and checkboxes that are not of the shared set (a field inside a boxed one belongs to it)
  const own = p => p.evaluate(() => [...document.querySelectorAll('button, select, textarea, input:not([type=file]):not([type=radio])')]
    .filter(e => !/(^| )k-/.test(e.className) && !e.parentElement.closest('.k-inp, .k-seg')).map(e => e.id || e.outerHTML.slice(0, 80)));

  const ui = await T.newPage('ui', { app: false, w: 980, h: 760 });
  await ui.goto(`${host.admin}/auth?t=${host.token}`); await ui.waitForURL(u => new URL(u).pathname === '/');
  await ui.waitForFunction(() => document.getElementById('ver').textContent !== '—');
  const go = v => ui.click(`#nav [data-go="${v}"]`);
  const question = () => ui.evaluate(() => document.querySelector('dialog.k-dialog[open]')?.textContent || '');
  const answer = yes => ui.click(`dialog.k-dialog[open] .k-row .k-btn:${yes ? 'last' : 'first'}-child`);

  await step('Host window: every control is from the shared set, the window fits at its smallest size', async () => {
    eq(await own(ui), [], 'no controls of its own');
    for(const [w, h] of [[720, 520], [980, 760]]){
      await ui.setViewportSize({ width: w, height: h });
      const bad = [];
      for(const v of ['home', 'obs', 'code', 'rights', 'notify', 'app', 'log']){
        await ui.evaluate(v => { document.getElementById('navNotify').hidden = false; document.querySelector(`#nav [data-go="${v}"]`).click(); }, v);
        bad.push(...await ui.evaluate(v => [...document.querySelectorAll('.k-btn, .k-tag, .k-inp, .k-sw')].filter(e => e.getClientRects().length && (e.getBoundingClientRect().right > innerWidth + 1 || (e.matches('.k-btn') && e.scrollWidth > e.clientWidth + 2))).map(e => v + ': ' + (e.id || e.textContent.trim().slice(0, 30))), v));
      }
      eq(bad, [], `${w}×${h}: nothing sticks out`);
      eq(await ui.evaluate(() => { const n = document.getElementById('nav'); return n.scrollHeight - n.clientHeight; }), 0, `${w}×${h}: the whole menu is on screen`);
    }
    eq(await ui.textContent('#navRaffle .lbl'), 'Розыгрыш', 'one giveaway');
  });

  await step('long explanations are behind «?»', async () => {
    await go('home');
    check(!(await ui.isVisible('text=Показывай его только модератору')), 'not on the page');
    await ui.click('#codeCard .k-q');
    check((await ui.textContent('#tipPop')).includes('Показывай его только модератору'), 'in the hint');
    await ui.keyboard.press('Escape');
  });

  await step('a switch row with «?»: the caption works the switch, «?» only opens the hint', async () => {
    const ids = await ui.evaluate(() => [...document.querySelectorAll('label .k-q')].map(q => q.closest('label').querySelector('input').id));
    eq(ids, ['mediaOn', 'updAuto', 'autoStart'], 'the rows with a hint');
    for(const id of ids){
      // all in one go: the page's own poll cannot repaint the row in between, and its change handlers do not hear the clicks
      const r = await ui.evaluate(id => {
        const c = document.getElementById(id), row = c.closest('label'), q = row.querySelector('.k-q'), heard = [];
        const catchIt = e => { heard.push(e.target.id); e.stopImmediatePropagation(); };
        addEventListener('change', catchIt, true);
        const was = [c.checked, c.disabled]; c.disabled = false;
        row.querySelector('.k-tl').click();
        const caption = c.checked !== was[0], mid = c.checked;
        q.click();
        const hint = c.checked === mid && !!document.getElementById('tipPop');
        q.click();
        removeEventListener('change', catchIt, true); [c.checked, c.disabled] = was;
        return { control: row.control?.id, caption, hint, heard };
      }, id);
      eq(r, { control: id, caption: true, hint: true, heard: [id] }, id);
    }
  });

  await step('«New code» asks first: «Cancel» keeps the code, agreeing changes it', async () => {
    const before = (await host.api('/api/code')).pass;
    await go('code'); await ui.click('#codeLeak summary'); await ui.click('#newPass');
    check((await question()).includes('старый код перестанет работать'), 'the question says what happens', await question());
    await answer(false); await sleep(500);
    eq([(await host.api('/api/code')).pass === before, await question()], [true, ''], 'kept');
    await ui.click('#newPass'); await answer(true);
    check(await until(async () => (await host.api('/api/code')).pass !== before), 'changed');
  });

  await step('«On the line»: one moderator can be disconnected, the counts agree', async () => {
    const a = await connect(), b = await connect(); let gone = 0; a.on('close', () => gone++); b.on('close', () => gone++);
    await go('home');
    check(await until(async () => await ui.locator('#modBox button[data-kick]').count() === 2), 'a button in each row');
    eq([await ui.textContent('#modCnt'), await ui.textContent('#navMods')], ['2', '2'], 'the same number in the menu and in the card');
    await ui.locator('#modBox button[data-kick]').first().click();
    check(await until(async () => await ui.locator('#modBox button[data-kick]').count() === 1 && gone === 1), 'that one is gone, the other stays', gone);
    check(await until(async () => /Отключён на 10 минут/.test(await ui.textContent('#toast'))), 'the message says for how long: ' + await ui.textContent('#toast'));
    check(await until(async () => await ui.locator('#modBox button[data-allow]').count() === 1 && /Отключён до \d\d:\d\d/.test(await ui.textContent('#modBox'))), 'listed as not let in: ' + await ui.textContent('#modBox'));
    await ui.locator('#modBox button[data-allow]').click();
    check(await until(async () => await ui.locator('#modBox button[data-allow]').count() === 0 && !(await host.api('/api/status')).kicked.length), '«Let back in» removes the row');
    await ui.click('#kickAll'); await answer(false); await sleep(300);
    eq(gone, 1, '«Cancel» disconnects nobody');
    await ui.click('#kickAll'); await answer(true);
    check(await until(() => gone === 2), 'all disconnected');
    a.end(true); b.end(true);
  });

  await step('the main broadcast switch is the one of the dock', async () => {
    await go('rights');
    check(await until(() => ui.isChecked('#mediaOn')), 'on at first');
    await ui.click('#mediaOn');
    check(await until(async () => (await host.api('/api/status')).ctl.mediaOff === true), 'off in the program');
    check(await until(() => ui.isVisible('#stMedia')), 'the strip with a way back');
    await ui.click('#stMedia button');
    check(await until(async () => await ui.isChecked('#mediaOn') && (await host.api('/api/status')).ctl.mediaOff === false), 'restored, the switch follows');
  });

  await step('dock: every control is from the shared set', async () => {
    const dock = await T.newPage('dock', { app: false, w: 260, h: 640 });
    await dock.goto(host.base + '/dock'); await until(async () => await dock.locator('#togs .k-sw').count() === 6);
    eq(await own(dock), [], 'no controls of its own');
    eq(await dock.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'a narrow dock has no sideways scroll');
    await dock.click('#tabs [data-tab=els]'); await dock.click('.sec.on .k-q');
    check((await dock.textContent('#tipPop')).includes('только на стриме'), 'what the element button does is behind «?»');
    await dock.context().close();
  });

  await step('start screen: every control is from the shared set', async () => {
    const p = await T.newPage('start', { w: 720, h: 520 });
    await p.goto(web.url + '/app/start.html'); await p.waitForFunction(() => window.hudiniStartReady);
    eq(await own(p), [], 'no controls of its own');
    await p.context().close();
  });

  for(const lang of ['en', 'uk', 'de']) await step(`Host window and dock in ${lang}: no Russian left, hints and dialogs included`, async () => {
    // Ukrainian shares the alphabet: there the letters Ukrainian does not have give a Russian word away
    const russian = lang === 'uk' ? /[ыэъё]/i : /[а-яё]/i;
    const left = p => p.evaluate(() => {
      const out = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for(let n = walk.nextNode(); n; n = walk.nextNode()) if(!n.parentElement.closest('script, style, select, pre, #newsList, #nwBody')) out.push(n.data);
      for(const e of document.querySelectorAll('[title], [placeholder], [aria-label]')) if(!e.closest('select')) out.push(e.title || '', e.getAttribute('placeholder') || '', e.getAttribute('aria-label') || '');
      return out;
    }).then(t => t.filter(x => russian.test(x)));
    const h = await T.newPage('ui-' + lang, { app: false, w: 980, h: 760, lang });
    await h.goto(`${host.admin}/auth?t=${host.token}`); await h.waitForURL(u => new URL(u).pathname === '/');
    await h.waitForFunction(() => document.getElementById('ver').textContent !== '—'); await sleep(2500);
    eq(await left(h), [], 'Host window');
    await h.evaluate(() => document.querySelector('#nav [data-go="code"]').click());
    await h.evaluate(() => document.getElementById('newRoom').click());
    eq(await left(h), [], 'the question');
    await h.context().close();
    const d = await T.newPage('dock-' + lang, { app: false, w: 360, h: 640, lang });
    await d.goto(host.base + '/dock?lang=' + lang); await until(async () => await d.locator('#togs .k-sw').count() === 6);
    eq(await left(d), [], 'dock');
    await d.context().close();
  });

  await step('the greeting box of the console window is as wide as its longest line', async () => {
    const src = read('server/server.js'), part = src.slice(src.indexOf('function startBox('), src.indexOf('if(ROLE_MOD){\n'));
    const startBox = new Function(part + '; return startBox;')();
    for(const lines of [['Hudini 1.2.0', 'text'], ['Hudini 10.20.30-beta.100 with a very long tail of a version', 'text']]){
      const out = startBox(lines).split('\n');
      eq([...new Set(out.map(l => l.length))].length, 1, 'every row of one width: ' + lines[0]);
      check(out.length === 4 && lines.every((l, i) => out[i + 1].includes(l)), 'the lines are inside');
    }
  });

  await ui.context().close(); await host.stop(); await web.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
