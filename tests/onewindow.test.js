// One window: the streamer's panel controls Hudini Host itself («Эфир», «Комната», the menu «Кто на связи»), and nobody else can.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const web = await T.webServer(), PORT = T.PORTS.host + 60;
  const host = T.startHost({ OVERLAY_PORT: String(PORT), OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: web.url });
  await host.ready();
  const code = (await host.code()).data, base = `http://127.0.0.1:${PORT}`;
  const newKey = () => host.api('/api/streamer/open', {});
  const status = () => host.api('/api/status');
  const online = p => until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 15000);

  const mod = await T.newPage('mod');
  await mod.addInitScript(sess => { const s = JSON.parse(localStorage.getItem('fake.store') || '{}'); if(!s['app.sessions']){ s['app.sessions'] = [sess]; localStorage.setItem('fake.store', JSON.stringify(s)); } },
    { id: code.room, name: 'etsuitoku', pass: code.pass, fp: code.fp, addrs: [{ h: '127.0.0.1', port: host.modPort, net: 'lan' }], k: code.k, p: code.p, s: code.s, pinned: false, added: Date.now(), last: 0, lastNet: '' });
  await mod.goto(`${web.url}/panel/moderator.html?session=${code.room}`);
  await online(mod); await mod.evaluate(() => HostInfo.setName('Alex'));

  await step('only a session of the streamer panel opens the program\'s API', async () => {
    const { key } = await newKey();
    const pass = (await (await fetch(base + '/api/streamer/session', { method: 'POST', headers: { origin: web.url, 'content-type': 'application/json' }, body: JSON.stringify({ key }) })).json()).pass;
    const ask = (path, headers, body, at = base) => fetch(at + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
    const own = { origin: web.url, authorization: 'Bearer ' + pass };
    const good = await ask('/api/status', own);
    eq([good.status, good.headers.get('access-control-allow-origin'), !!(await good.json()).obsLink], [200, web.url, true], 'the panel with its session reads the status');
    eq((await ask('/api/status', { origin: web.url })).status, 403, 'the panel page without a session → 403');
    eq((await ask('/api/status', { ...own, authorization: 'Bearer ' + 'A'.repeat(43) })).status, 403, 'a made-up session → 403');
    eq((await ask('/api/status', { ...own, authorization: 'Bearer ' + code.pass })).status, 403, 'the moderators\' password → 403');
    for(const p of ['/api/code', '/api/link', '/api/streamer/open']) eq((await ask(p, own, p === '/api/code' ? undefined : {})).status, 403, `${p} is not for the panel`);
    for(const origin of ['https://evil.example', 'null', `http://localhost:${PORT}`]){
      const r = await ask('/api/perms', { ...own, origin }, { perms: { draw: false } });
      check(r.status === 403 && r.headers.get('access-control-allow-origin') === null, `${origin} with a stolen session → ${r.status}`);
    }
    const widget = await (await ask('/api/status', own, null, `http://localhost:${PORT}`)).json();
    check(!widget.obsLink && !widget.code, 'the address of the OBS widget shows no secrets even with a session');
    const outside = await ask('/api/status', own, null, host.tunnel);
    check(outside.status === 404 && !(await outside.text()).includes('obsLink'), 'the moderators\' port has no API: ' + outside.status);
    check((await status()).perms.draw !== false, 'nothing was changed by the refused requests');
  });

  const sp = await T.newPage('streamer', { app: false });
  await sp.addInitScript(() => { if(location.protocol === 'about:') return; if(!sessionStorage.getItem('first')){ sessionStorage.setItem('first', '1'); localStorage.setItem('hudini.ui', JSON.stringify({ v: 1, tour: 3 })); } });
  const open = async () => { const k = await newKey(); await sp.goto('about:blank'); await sp.goto(`${k.url}?streamer=1#hk=${k.key}&port=${k.port}`); return online(sp); };
  const tab = async name => { if(await sp.getAttribute(`[data-tab=${name}]`, 'aria-current') !== 'page') await sp.click(`[data-tab=${name}]`); };

  await step('«Эфир» opens first and the canvas is a choice', async () => {
    check(await open(), 'the panel is online');
    check(await until(() => sp.isVisible('#liveHide')), '«Эфир» is on screen');
    eq([await sp.isVisible('#stage'), await sp.isVisible('#panes')], [false, false], 'no canvas and no open page');
    await sp.click('#viewSeg [data-view=canvas]');
    check(await until(() => sp.isVisible('#stage')), 'the canvas opens');   // it gets its size on the next frame
    const size = await sp.evaluate(() => $('stage').getBoundingClientRect().width);
    check(size > 300, 'the canvas has its size: ' + size);
    await sleep(600); await open();
    check(await until(() => sp.isVisible('#stage')), 'the choice is remembered');
  });

  await step('hidden canvas: keys do not change what is not seen', async () => {
    await sp.evaluate(() => { addText('KEEP'); select(state.els[0].id); });
    await sp.click('#viewSeg [data-view=live]');
    await sp.evaluate(() => document.activeElement?.blur());
    await sp.keyboard.press('Delete'); await sp.keyboard.press('Control+d');
    eq(await sp.evaluate(() => state.els.map(e => e.text)), ['KEEP'], 'Delete and Ctrl+D do nothing in «Эфир»');
    await sp.setViewportSize({ width: 1300, height: 800 }); await sleep(200);
    await sp.click('#viewSeg [data-view=canvas]'); await sleep(300);
    check(await sp.evaluate(() => { const s = $('stage').getBoundingClientRect(), b = $('stageBox').getBoundingClientRect(); return s.width > 300 && s.width <= b.width; }), 'the canvas fits the window that was resized while it was hidden');
    await sp.click('#viewSeg [data-view=live]');
  });

  await step('«Добавить» goes from «Эфир» to the canvas', async () => {
    const seen = () => sp.evaluate(() => [HudiniUI.isLive(), !!$('stage').offsetParent, !!$('newText').offsetParent]);
    await tab('chat'); eq((await seen())[0], true, 'another tab opens over «Эфир»');
    await sp.click('[data-tab=add]'); eq(await seen(), [false, true, true], 'the canvas with the page «Добавить» beside it');
    await sp.click('#viewSeg [data-view=live]'); await sp.click('#hideLBtn');
    eq(await seen(), [false, true, true], 'the same by the button of the left panel');
    await sp.click('#viewSeg [data-view=live]'); await tab('chat');
    await sp.evaluate(() => addText('FROM LIVE')); eq((await seen()).slice(0, 2), [false, true], 'anything added from another tab is shown on the canvas');
    await sp.evaluate(() => removeIds([state.els.at(-1).id], true)); await sp.click('#viewSeg [data-view=live]');
  });

  await step('the buttons of «Эфир» control the program', async () => {
    await sp.click('#liveHide');
    check(await until(async () => (await status()).ctl.hidden), 'the overlay is hidden');
    check(await until(async () => /Вернуть оверлей/.test(await sp.textContent('#liveHide'))), 'the same button takes it back');
    await sp.click('#liveHide'); check(await until(async () => !(await status()).ctl.hidden), 'and it is back');
    await sp.click('#livePause'); check(await until(async () => (await status()).ctl.paused), 'moderators are paused');
    await sp.click('#livePause'); check(await until(async () => !(await status()).ctl.paused), 'the pause is over');
    check(await until(async () => (await status()).mods === 1, 30000), 'the moderator is back');
    await sp.click('#live >> text=Рисунки'); check(await until(async () => (await status()).ctl.off.draw), 'a quick switch works');
    await sp.click('#live >> text=Рисунки'); await until(async () => !(await status()).ctl.off.draw);
  });

  await step('«Кто на связи» for the streamer and the moderators', async () => {
    check(await until(async () => await sp.textContent('#peopleCnt') === '2' && await mod.textContent('#peopleCnt') === '2', 20000), 'both buttons count two people');
    await mod.click('#peopleBtn');
    const m = await until(() => mod.evaluate(() => /Alex/.test($('peopleMenu').textContent) && $('peopleMenu').textContent));
    check(/Alex\s*это ты/.test(m) && /[Сс]тример/.test(m), 'the moderator sees himself and the streamer: ' + m);
    eq(await mod.evaluate(() => [$('peopleMenu').querySelectorAll('button').length, /127\.0\.0\.1|мс/.test($('peopleMenu').textContent)]), [0, false], 'no buttons, networks or delays for a moderator');
    await mod.keyboard.press('Escape'); check(await mod.isHidden('#peopleMenu'), 'Escape closes it');
    await sp.click('#peopleBtn');
    check(await until(async () => /\d+ мс/.test(await sp.textContent('#peopleMenu .net'))), 'the streamer sees the network and the delay: ' + await sp.textContent('#peopleMenu'));
    await sp.click('#peopleMenu >> text=Отключить');
    check(await until(() => sp.isVisible('#peopleMenu >> text=Пустить снова')), 'a disconnected moderator can be let in again');
    eq((await status()).mods, 0, 'he is out');
    await sp.click('#peopleMenu >> text=Пустить снова');
    check(await until(async () => (await status()).mods === 1, 20000), 'and comes back');
    await sp.keyboard.press('Escape');
  });

  await step('«Отключить всех» is there for several moderators and holds for 10 minutes', async () => {
    const link = await mod.evaluate(() => inviteLink(curRoom())), second = await T.newPage('second');
    await second.goto(link); await second.waitForFunction(() => typeof curRoom === 'function' && curRoom()); await T.attach(second, host); await online(second);
    check(await until(async () => (await status()).mods === 2, 20000), 'two moderators');
    await sp.click('#peopleBtn'); await sp.click('#peopleMenu >> text=Отключить всех'); await sp.click('dialog[open] .k-danger');
    check(await until(async () => { const s = await status(); return s.mods === 0 && s.kicked.length === 2; }), 'both are out and not let in');
    await second.context().close();
    await host.api('/api/mods/allow', { id: (await status()).kicked[0].id }); for(const k of (await status()).kicked) await host.api('/api/mods/allow', { id: k.id });
    check(await until(async () => (await status()).mods === 1, 20000), 'the first one comes back');
    await sp.keyboard.press('Escape');
  });

  await step('the note about a beta is answered once for the program', async () => {
    if(!(await status()).beta) return;
    check(await sp.isVisible('#betaStrip'), 'shown'); await sp.click('#betaNever');
    check(await until(async () => await sp.isHidden('#betaStrip') && !(await status()).beta), 'the program remembers the answer');
  });

  await step('the tour shows the streamer what to give a moderator', async () => {
    await sp.click('#viewSeg [data-view=live]'); await sp.evaluate(() => HudiniUI.tour(0));
    const seen = [];
    for(let i = 0; i < 40 && await sp.$('#tour'); i++){
      await sleep(800);   // the frame moves to its place
      seen.push(await sp.evaluate(() => { const h = $('tourHole').getBoundingClientRect(), hit = f => { const c = document.querySelector(`[data-fold="${f}"]`)?.getBoundingClientRect(); return !!c?.width && Math.abs(c.left - h.left - 6) < 2 && Math.abs(c.top - h.top - 6) < 2 && c.top >= 0 && c.top < innerHeight; };
        return ['host.code', 'host.obs', 'host.perms'].find(hit) || ''; }));
      await sp.click(await sp.isVisible('#tourNext') ? '#tourNext' : '#tourMute');
    }
    eq(seen.filter(Boolean), ['host.code', 'host.obs', 'host.perms'], 'the code, the link for OBS and the permissions, each in its frame');
    check(await sp.isVisible('#liveHide'), 'and ends in «Эфир», where it started');
  });

  await step('a moderator cannot show markup in his name', async () => {
    await mod.evaluate(() => HostInfo.setName('<img src=x onerror=window.__bad=1>'));
    await sp.click('#peopleBtn');
    check(await until(async () => (await sp.textContent('#peopleMenu')).includes('<img')), 'the name is plain text');
    eq(await sp.evaluate(() => [!!window.__bad, $('peopleMenu').querySelectorAll('img').length]), [false, 0], 'and nothing else');
    await sp.keyboard.press('Escape'); await mod.evaluate(() => HostInfo.setName('Alex'));
  });

  await step('«Комната» and «Настройки» hold what was in the Host window', async () => {
    await tab('host');
    const text = await sp.evaluate(() => document.body.textContent), s = await status();
    check(!text.includes(s.code) && !text.includes(s.obsLink), 'the code and the link are not shown');
    await sp.evaluate(() => { navigator.clipboard.writeText = async t => { window.__copied = t; }; });
    await sp.click('#roomCopyCode'); eq(await sp.evaluate(() => __copied), s.code, 'the code is copied');
    await sp.click('#roomCopyObs'); eq(await sp.evaluate(() => __copied), s.obsLink, 'the link is copied');
    await sp.click('[data-pane=host] >> text=Микрофон'); check(await until(async () => (await status()).perms.mic === true), 'a permission is saved');
    await sp.click('[data-fold="host.files"] summary');
    const limit = sp.locator('[data-limit=files]'); await limit.fill('123'); await limit.blur();
    check(await until(async () => { const x = await status(); return x.limits.files === 123 && x.storage.limitsSet; }), 'a limit is saved');
    await tab('chat'); await sp.fill('#chatChan', 'https://twitch.tv/Etsuitoku'); await sp.press('#chatChan', 'Enter');
    check(await until(async () => (await status()).channel === 'etsuitoku'), 'the channel is saved for everybody');
    check(await until(async () => await mod.inputValue('#chatChan') === 'etsuitoku' && await mod.evaluate(() => $('chatChan').readOnly)), 'the moderator gets it');
    await tab('room'); eq(await sp.textContent('#aboutVer'), s.version, '«О программе» names the version');
    await sp.click('#uiSounds + *, label:has(#uiSounds)');
    check(await until(async () => (await status()).ui.sounds === true), 'the sounds switch is the program\'s own');
    await sp.click('#uiUpdates');
    check(await until(() => sp.isVisible('#auModal')) && await until(async () => /git pull/.test(await sp.textContent('#auStateTxt'))), 'the window about updates asks the program: ' + await sp.textContent('#auStateTxt'));
    await sp.click('#auClose');
  });

  await step('a new room: the panel enters it by itself, the old session is dead', async () => {
    await tab('host'); await sp.evaluate(() => { document.querySelector('[data-fold="host.code"] .k-more').open = true; });
    const before = (await status()).room;
    await sp.click('#roomNewRoom'); await sp.click('dialog[open] .k-danger');
    check(await until(async () => (await status()).room !== before), 'the room is new');
    const now = (await status()).room;
    check(await until(() => sp.evaluate(r => window.hudiniReady && room === r && !location.hash.includes('hk'), now), 15000) && await online(sp), 'the panel is in it and the key is gone from the address');
    check(await until(() => sp.evaluate(() => !!HostApi.get()?.obsLink)), 'and it controls the program');
  });

  await step('«Сменить роль» asks and then tells the program itself', async () => {
    const p = await T.newPage('streamer in the program', { view: 'live' }), k = await newKey();
    await p.goto(`${k.url}?streamer=1#hk=${k.key}&port=${k.port}`); check(await online(p), 'the panel is online');
    const at = p.url(), asked = () => p.evaluate(() => __calls.some(([cmd]) => cmd === 'change_role'));
    await p.click('#moreBtn'); await p.click('#roleBtn'); await p.waitForSelector('dialog[open] .k-danger');
    eq(await asked(), false, 'not before the answer');
    await p.click('dialog[open] .k-danger');
    check(await until(asked), 'a command of the program, not an address that a site on the canvas could open too');
    eq(p.url(), at, 'the page stays until the program takes it away');
    await p.context().close();
  });

  await step('a new poll is signed in the language of this panel at once', async () => {
    const foot = await sp.evaluate(() => { STREAM_LANG = 'en'; addPoll(); return state.els.find(e => e.type === 'poll') && nodes.get(state.els.find(e => e.type === 'poll').id).textContent; });
    check(/голос/i.test(foot) && !/vote/i.test(foot), 'the caption is Russian, not of the last moderator: ' + foot);
  });

  await step('the program is silent: the panel says so', async () => {
    await host.stop();
    check(await until(async () => /не отвечает/.test(await sp.textContent('#notices')), 10000), 'a notice');
  });

  await step('the old window opens by its own one-time key', async () => {
    const h = T.startHost({ OVERLAY_PORT: String(PORT + 10), OVERLAY_SITE: 'off', OVERLAY_APP: '1', OVERLAY_APP_TOKEN: 'apptok', OVERLAY_ADMIN_TOKEN: '' });
    try{
      await until(() => /apptok READY/.test(h.log()), 15000);
      h.proc.stdin.write('HOST\nPANEL\n');
      const [, key] = await until(() => /apptok HOST ([\w-]{43}) \d+/.exec(h.log())), [, panelKey] = await until(() => /apptok PANEL ([\w-]{43}) \d+/.exec(h.log()));
      const enter = t => fetch(`http://127.0.0.1:${PORT + 10}/auth?t=${t}`, { redirect: 'manual' });
      eq((await enter(panelKey)).status, 403, 'a key of the panel does not open it');
      const r = await enter(key);
      check(/hudini_admin=/.test(r.headers.get('set-cookie') || ''), 'the key opens it: ' + r.status);
      eq((await enter(key)).status, 403, 'only once');
    }finally{ await h.stop(); }
  });

  await step('settings of a version with Cloudflare: the panel asks once to send the new code', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudini-old-')), file = path.join(dir, 'overlay-host.json');
    const start = () => T.startHost({ OVERLAY_HOST_DIR: dir, OVERLAY_PORT: String(PORT + 20), OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: web.url });
    // opens the panel, presses «Готово» in the notice with this text; returns what the program still wants to say
    const answer = async (h, text) => {
      await h.ready(); await until(async () => (await h.api('/api/status')).ownRoom);
      await h.api('/api/ui', { seenWhatsNew: true });   // the window «Что нового» after an update is not the subject here
      const p = await T.newPage('streamer after an update', { app: false, view: 'live' }), k = await h.api('/api/streamer/open', {});
      await p.goto(`${k.url}?streamer=1#hk=${k.key}&port=${k.port}`);
      const notice = p.locator('#notices .k-banner', { has: p.getByRole('button', { name: 'Готово' }) });
      check(await until(async () => await notice.count() === 1 && (await notice.textContent()).includes(text), 15000), 'one notice: ' + text);
      await notice.getByRole('button', { name: 'Готово' }).click();
      check(await until(async () => await notice.count() === 0), 'and it goes away');
      await p.context().close();
      const s = await h.api('/api/status'); return [s.cfNotice, s.roomNotice];
    };
    fs.writeFileSync(file, JSON.stringify({ link: 'https://old.trycloudflare.com/widget' }));
    let h = start();
    try{
      eq(await answer(h, 'Комната обновлена'), [false, false], 'a room without moderator keys: its notice says it all');
      await h.stop();
      const cfg = JSON.parse(fs.readFileSync(file, 'utf8')); delete cfg.direct; fs.writeFileSync(file, JSON.stringify(cfg));
      h = start();
      eq(await answer(h, 'старые ссылки перестали работать'), [false, false], 'a room with keys: only the address of the moderators has changed');
    }finally{ await h.stop(); }
  });

  eq(T.pageErrors, [], 'no errors in the pages');
  await T.closeBrowser(); await web.close();
  process.exit(T.finish());
})();
