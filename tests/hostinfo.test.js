// What the Host and the panels tell each other: the Twitch channel set in the Host, the moderator's name, versions
// (window.HostInfo in the panel, topics info and me), and the Host window that shows them.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const web = await T.webServer();
  const host = T.startHost({ OVERLAY_SITE: 'off', HUDINI_TEST_OLD_MS: '2500', OVERLAY_PANEL_ORIGIN: web.url }); await host.ready();
  const VERSION = (await host.api('/api/status')).version;
  const status = () => host.api('/api/status');

  // a panel in the app, with its own app version; the room of the first one is shared by the second
  async function panelPage(name, ver, prepare){
    const p = await T.newPage(name);
    await p.context().addInitScript(v => {
      const core = window.__TAURI__.core, invoke = core.invoke.bind(core);
      core.invoke = async (cmd, args) => cmd === 'app_state' ? { version:v } : invoke(cmd, args);
    }, ver);
    if(prepare) await p.context().addInitScript(prepare);
    await p.goto(`${web.url}/panel/moderator.html`);
    await p.waitForFunction(() => window.hudiniReady);
    return p;
  }
  const info = p => p.evaluate(() => ({ ready:HostInfo.ready(), channel:HostInfo.channel(), host:HostInfo.hostVersion(), app:HostInfo.appVersion(), old:HostInfo.outdatedMods() }));
  const online = p => until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 15000);

  await host.api('/api/ui', { tourDone:true, sounds:false });
  // a moderator of the Host's own room: the invite made from the moderator code
  await until(async () => (await status()).room);   // the Host creates its room right after it starts
  const { data } = await host.code();
  const invite = `${web.url}/panel/moderator.html#invite=${Buffer.from(JSON.stringify({ code:data.room, name:'Test', k:data.k, p:data.p, s:data.s })).toString('base64url')}`;
  const join = async p => { await p.goto('about:blank'); await p.goto(invite);   // a change of the fragment alone would not reload the panel
    await p.waitForFunction(r => window.hudiniReady && room === r, data.room); };
  const a = await panelPage('mod-a', VERSION);

  await step('without a Host the panel says it knows nothing', async () => {
    eq(await info(a), { ready:false, channel:'', host:'', app:VERSION, old:[] }, 'not ready');
    await join(a);
  });

  await step('the channel a moderator\'s panel had is not taken', async () => {
    await a.evaluate(() => { curRoom().chat = 'modchannel'; saveRooms(); window.__changes = 0; HostInfo.onChange(() => window.__changes++); });
    await T.attach(a, host); await online(a);
    check(await until(async () => (await info(a)).ready, 8000), 'the Host tells the panel', await info(a));
    await a.evaluate(() => HostInfo.setName('Anna'));
    check(await until(async () => (await status()).modList.some(m => m.name === 'Anna')), 'the panel said who it is');
    eq([(await status()).channel, (await info(a)).channel, (await info(a)).host], ['', '', VERSION], 'no channel, Host version');
    check(await a.evaluate(() => window.__changes > 0), 'onChange was called');
  });

  await step('the channel the streamer\'s panel had is taken once, while the Host has none', async () => {
    const s = await T.newPage('streamer0');
    const opened = await host.api('/api/streamer/open', {});
    await s.goto(`${web.url}/panel/moderator.html?streamer=1#hk=${opened.key}&port=${opened.port}`);
    await s.waitForFunction(() => window.hudiniReady && HostInfo.ready());
    await s.evaluate(() => { curRoom().chat = 'oldchannel'; saveRooms(); HostInfo.setName('Streamer'); });
    check(await until(async () => (await info(a)).channel === 'oldchannel', 8000), 'the Host adopted it and tells the panels', await info(a));
    eq((await status()).channel, 'oldchannel', 'channel');
    await s.context().close();
  });

  await step('the channel: a name or a twitch.tv link, nothing else', async () => {
    const set = v => fetch(`${host.admin}/api/channel`, { method:'POST', headers:{ 'x-hudini-token':host.token, origin:host.admin, 'content-type':'application/json' }, body:JSON.stringify({ channel:v }) }).then(async r => r.ok ? (await r.json()).channel : r.status);
    const good = { 'EtsuitoKu':'etsuitoku', '  @Some_One ':'some_one', 'https://www.twitch.tv/EtsuitoKu':'etsuitoku', 'twitch.tv/abc_1/videos?x=1':'abc_1', 'http://m.twitch.tv/abc/':'abc', 'https://www.twitch.tv/popout/abc_2/chat?popout=':'abc_2', ['x'.repeat(25)]:'x'.repeat(25) };
    for(const [v, want] of Object.entries(good)) eq(await set(v), want, JSON.stringify(v));
    const bad = ['ab', 'x'.repeat(26), 'two words', 'канал', 'name!', 'https://youtube.com/someone', 'https://evil.example/twitch.tv/abc', 'twitch.tv.evil.example/abc', 'https://www.twitch.tv/videos/123', 'twitch.tv/directory', 'twitch.tv/', '<img src=x>', 'a'.repeat(300), 5, null, { a:1 }];
    for(const v of bad) eq(await set(v), 400, 'refused ' + JSON.stringify(v).slice(0, 40));
    check(await until(async () => (await info(a)).channel === 'x'.repeat(25)), 'the panel follows');
    eq(await set(''), '', 'empty removes it');
    check(await until(async () => (await info(a)).channel === ''), 'and the panel learns it');
    await a.evaluate(() => { dropHome(); reopenHome(); }); await online(a); await sleep(800);
    eq((await status()).channel, '', 'removed in the Host: the panel\'s old channel is not taken again');
    await set('https://twitch.tv/etsuitoku');
    eq((await fetch(`${host.admin}/api/channel`, { method:'POST', headers:{ origin:host.admin }, body:'{"channel":"abc"}' })).status, 403, 'only the Host window sets it');
  });

  const nameOf = async () => (await status()).modList.filter(m => !m.me).map(m => m.name).sort();

  await step('the moderator\'s name: saved, cleaned, shown to the Host', async () => {
    eq(await a.evaluate(() => HostInfo.getName()), 'Anna', 'the name set earlier');
    eq(await a.evaluate(() => HostInfo.setName('')), '', 'removed');
    eq(await a.evaluate(() => HostInfo.setName('  Den\u0000\n\t the\u202e mod\u200b  ')), 'Den the mod', 'control and direction characters removed');
    eq(await a.evaluate(() => [localStorage.getItem('overlay.modName'), HostInfo.getName(), HudiniStore.get('overlay.modName')]), ['Den the mod', 'Den the mod', 'Den the mod'], 'saved');
    check(await until(async () => (await nameOf())[0] === 'Den the mod'), 'the Host has it', await nameOf());
    eq(await a.evaluate(() => HostInfo.setName('🎩'.repeat(40))), '🎩'.repeat(24), '24 characters, emoji not cut in half');
    check(await until(async () => (await nameOf())[0] === '🎩'.repeat(24)), 'the Host too');
    eq(await a.evaluate(() => [HostInfo.setName('\u200b\u200d '), HostInfo.setName(null)]), ['', ''], 'nothing visible: no name');
    await a.evaluate(() => HostInfo.setName('Anna'));
    check(await until(async () => (await nameOf())[0] === 'Anna'), 'back');
    await a.reload(); await a.waitForFunction(() => window.hudiniReady && HostInfo.getName() === 'Anna');
    await T.attach(a, host); await online(a);
    check(await until(async () => (await nameOf()).join() === 'Anna'), 'sent again after a reconnect', await nameOf());
  });

  // a client that talks to the Host itself, with the room keys: what a modified panel could send
  const sendMe = (p, obj, sign = true, raw) => p.evaluate(async ([obj, sign, raw]) => {
    const body = raw ? new Uint8Array(raw) : await sealJSON(KEYS, obj, sign);
    await new Promise((ok, no) => client.publish(topics(room).base + '/me', body, { qos:1, retain:true }, e => e ? no(e) : ok()));
  }, [obj, sign, raw]);

  await step('the Host cleans what it is told and ignores unsigned or oversized messages', async () => {
    await sendMe(a, { name:'<img src=x onerror=alert(1)>\u0007\u2066' + 'z'.repeat(40), ver:'9.9.9"><b>' });
    check(await until(async () => (await nameOf())[0] === '<img src=x onerror=alert'), 'cut to 24 and kept as text', await nameOf());
    eq((await status()).modList.find(m => !m.me).ver, '', 'a malformed version is dropped');
    await sendMe(a, { name:'unsigned' }, false);
    await sendMe(a, { name:'x'.repeat(5000) });
    await sendMe(a, null, true, Array(200).fill(7));
    await sendMe(a, { name:{ toString:1 }, ver:5 });
    check(await until(async () => (await nameOf())[0] === ''), 'a name that is not text is no name');
    await sendMe(a, { name:'Anna', ver:VERSION });
    check(await until(async () => (await nameOf())[0] === 'Anna') && await a.evaluate(() => client.connected), 'still connected');
  });

  // the Host takes ten «me» messages of a connection at once and then one in two seconds: a new connection starts afresh
  const fresh = async p => { await p.evaluate(() => { dropHome(); reopenHome(); }); await online(p); await sleep(800); };
  await step('a name cannot pose as the streamer\'s own panel', async () => {
    const refused = [['Ты: пульт на этом компью', 'ты :пульт', 'Tы: пульт'], ['You: the panel on this', 'Ти: пульт', 'Du: das Panel'], ['Пульт стримера', 'пульт  стрімера 2', 'Streamer panel (this)', 'Ｓｔｒｅａｍｅｒ－ｐａｎｅｌ']];
    const fine = ['Тыква', 'Dubna', 'Стример Вася'];
    for(const [i, group] of refused.entries()){
      await fresh(a);
      for(const name of group){
        await sendMe(a, { name:fine[i], ver:VERSION });
        check(await until(async () => (await nameOf())[0] === fine[i], 4000), 'an ordinary name ' + fine[i], await nameOf());
        await sendMe(a, { name, ver:VERSION });
        check(await until(async () => (await nameOf())[0] === '', 4000), 'refused ' + name, await nameOf());
      }
    }
    await fresh(a);
    await sendMe(a, { name:'Anna', ver:VERSION });
    check(await until(async () => (await nameOf())[0] === 'Anna'), 'back', await nameOf());
  });

  let b;
  await step('versions: an older panel and a panel that says nothing are marked old', async () => {
    b = await panelPage('mod-b', '1.1.3');
    await join(b);
    await b.evaluate(() => HostInfo.setName('Boris'));
    await T.attach(b, host); await online(b);
    check(await until(async () => (await status()).modList.some(m => m.name === 'Boris' && m.old && m.ver === '1.1.3')), 'older than the Host', (await status()).modList);
    check((await status()).modList.some(m => m.name === 'Anna' && !m.old), 'the same version is fine');
    eq((await info(b)).old, [], 'a moderator\'s panel gets no list of outdated moderators');
    // a panel without this feature: connects and never says who it is
    const mqtt = require('mqtt'), code = await host.api('/api/code');
    const silent = mqtt.connect(`wss://127.0.0.1:${host.modPort}/mqtt`, { username:'mod', password:code.pass, rejectUnauthorized:false, reconnectPeriod:0 });
    await new Promise(r => silent.on('connect', r));
    await sleep(500);
    eq((await status()).modList.filter(m => !m.name && !m.me).map(m => m.old), [false], 'not yet');
    check(await until(async () => (await status()).modList.some(m => !m.name && !m.me && m.old), 6000), 'after a while: old');
    // the streamer's panel learns the list
    const s = await T.newPage('streamer');
    const opened = await host.api('/api/streamer/open', { tab:'raffle' });
    eq(opened.tab, 'raffle', 'the tab is passed on');
    await s.goto(`${web.url}/panel/moderator.html?streamer=1#hk=${opened.key}&port=${opened.port}`);
    await s.waitForFunction(() => window.hudiniReady && HostInfo.ready());
    check(await until(async () => (await info(s)).old.length === 2), 'the streamer sees who is outdated', await info(s));
    eq((await info(s)).old.map(m => m.name).sort(), ['', 'Boris'], 'by name');
    eq((await info(s)).channel, 'etsuitoku', 'and the channel');
    eq((await host.api('/api/streamer/open', { tab:'../x?y' })).tab, '', 'an odd tab name is dropped');
    silent.end(true); await s.context().close();
  });

  await step('the same name twice: the later one gets a number', async () => {
    const long = 'Anna the very long name!';
    await fresh(a); await sendMe(a, { name:'Anna', ver:VERSION }); await fresh(b);
    await sendMe(b, { name:'аnna', ver:VERSION });   // the first letter is Cyrillic: it looks the same
    check(await until(async () => (await nameOf()).join() === 'Anna,аnna (2)'), 'marked in the Host window', await nameOf());
    const dock = (await (await fetch(host.base + '/api/status')).json()).ppl.filter(p => !p.me).map(p => p.name).sort();
    eq(dock, ['Anna', 'аnna (2)'], 'and in the dock');
    await sendMe(a, { name:long, ver:VERSION }); await sendMe(b, { name:long, ver:VERSION });
    check(await until(async () => (await nameOf()).join('|') === 'Anna the very long (2)|' + long), 'a long one is cut to keep the number', await nameOf());
    await sendMe(a, { name:'Anna', ver:VERSION }); await sendMe(b, { name:'Boris', ver:'1.1.3' });
    check(await until(async () => (await nameOf()).join() === 'Anna,Boris'), 'different names have no number', await nameOf());
  });

  const ui = await T.newPage('ui', { app:false, w:1100, h:800 });
  await ui.goto(`${host.admin}/auth?t=${host.token}`); await ui.waitForURL(u => new URL(u).pathname === '/');
  await ui.waitForFunction(() => document.getElementById('ver').textContent !== '—');

  await step('the Host window: names in "online" with the address below, the old version marked, names stay text', async () => {
    await sendMe(a, { name:'<img src=x onerror="window.__pwned=1">', ver:VERSION });
    check(await until(async () => (await ui.textContent('#modBox')).includes('<img src=x'), 8000), 'shown as written', await ui.textContent('#modBox'));
    eq(await ui.evaluate(() => [window.__pwned || 0, document.querySelectorAll('#modBox img').length]), [0, 0], 'never markup');
    const rows = await ui.$$eval('#modBox tr', n => n.slice(1).map(r => ({ who:r.cells[0].firstChild.textContent, tag:r.querySelector('.k-tag')?.textContent || '', sub:r.querySelector('small').textContent, title:r.cells[0].title })));
    const boris = rows.find(r => r.who === 'Boris');
    check(boris && boris.tag === 'старая версия' && boris.sub.includes('127.0.0.1') && boris.title.startsWith('127.0.0.1'), 'name first, address in the second line and the hint', rows);
    eq(rows.filter(r => r.tag).length, 1, 'only the old one is marked (the silent client has left)');
  });

  await step('with a room that came as a link, the giveaways item waits like the panel button', async () => {
    const h = T.startHost({ OVERLAY_SITE:'off', OVERLAY_PORT:String(host.port + 20), OVERLAY_PANEL_ORIGIN:web.url }); await h.ready();
    await h.api('/api/link', { link:(await T.panelLink(a)).replace(/room=[a-z0-9]+/, 'room=linkroom1234') });
    const s = (await h.api('/api/status'));
    eq([s.ownRoom, s.panel], [false, true], 'not the Host\'s own room');
    const p = await T.newPage('ui2', { app:false, w:980, h:760 });
    await p.goto(`${h.admin}/auth?t=${h.token}`); await p.waitForFunction(() => document.getElementById('ver')?.textContent.startsWith('v'));
    check(await until(async () => await p.isVisible('#navRaffle') && await p.isDisabled('#navRaffle') && await p.isDisabled('#openPanel')), 'disabled');
    await p.context().close(); await h.stop();
  });

  await step('the Host window: channel field, sidebar, beta bar', async () => {
    eq(await ui.inputValue('#twChan'), 'etsuitoku', 'the channel is shown');
    await ui.fill('#twChan', 'not a channel!'); await ui.click('#twSave');
    check(await until(async () => /Twitch/.test(await ui.textContent('#toast'))), 'a refusal says why');
    await sleep(2500);
    eq(await ui.inputValue('#twChan'), 'not a channel!', 'what was typed stays through the status polls');
    await ui.fill('#twChan', 'https://www.twitch.tv/NewName'); await ui.press('#twChan', 'Enter');
    check(await until(async () => await ui.inputValue('#twChan') === 'newname' && (await status()).channel === 'newname'), 'saved as the name');
    check(await until(async () => (await info(a)).channel === 'newname'), 'the panels get it');
    eq(await ui.$$eval('.foot a', n => n.length), 0, 'no role button below');
    eq(await ui.evaluate(() => [roleLink.closest('.brand') !== null, roleLink.getAttribute('href'), roleLink.hidden, !!roleLink.title]), [true, '/__role', true, true], 'the exit button is next to the logo, shown in the app only');
    check(await ui.isVisible('#navRaffle'), 'giveaways in the sidebar');
    check(await ui.isVisible('#betaBar') === VERSION.includes('-'), 'the beta bar shows for a beta');
    if(!VERSION.includes('-')) return;
    await ui.click('#nav [data-go="log"]');
    check(await ui.isVisible('#betaBar'), 'in every section');
    await ui.click('#betaClose'); await sleep(2500); await ui.reload(); await ui.waitForFunction(() => document.getElementById('ver').textContent !== '—'); await sleep(500);
    check(await ui.isHidden('#betaBar'), '"Close" holds while the program runs');
  });

  await step('the beta bar: "close" ends with the program, "never again" lasts until the next version', async () => {
    if(!VERSION.includes('-')) return;
    const fs = require('fs'), path = require('path');
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'hudini-beta-'));
    const run = async () => { const h = T.startHost({ OVERLAY_SITE:'off', OVERLAY_HOST_DIR:dir, OVERLAY_PORT:String(host.port + 10) }); await h.ready(); return h; };
    let h = await run();
    await h.api('/api/ui', { betaClose:true }); eq((await h.api('/api/status')).beta, false, 'closed');
    await h.stop(); h = await run();
    eq((await h.api('/api/status')).beta, true, 'back after a restart');
    await h.api('/api/ui', { betaHide:true }); await h.stop(); h = await run();
    eq((await h.api('/api/status')).beta, false, 'hidden for this version');
    await h.stop();
    const f = path.join(dir, 'overlay-host.json'), cfg = JSON.parse(fs.readFileSync(f, 'utf8'));
    cfg.ui.betaHide = '0.0.1-rc.1'; fs.writeFileSync(f, JSON.stringify(cfg)); h = await run();
    eq((await h.api('/api/status')).beta, true, 'another version: shown again');
    await h.stop();
  });

  await step('the Host window: giveaways opens the streamer panel on that tab; manual emotes', async () => {
    check(await until(() => ui.isEnabled('#navRaffle'), 8000), 'enabled with the Host\'s own room');
    await ui.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); }; });
    await ui.click('#navRaffle');
    check(await until(() => ui.evaluate(() => window.__opened.length === 1)), 'a panel window is asked for');
    check(await ui.evaluate(() => /\?streamer=1&tab=raffle#hk=/.test(window.__opened[0])), 'on the giveaways tab', await ui.evaluate(() => window.__opened[0]?.replace(/#.*/, '')));
    await ui.click('#openPanel');
    check(await until(() => ui.evaluate(() => window.__opened.length === 2 && /\?streamer=1#hk=/.test(window.__opened[1]))), '"Open the panel" as before');
    await ui.click('#nav [data-go="home"]'); await ui.click('#emyOpen');
    check(await ui.isVisible('#emyModal') && await ui.evaluate(() => side.inert), 'the window opens over the program');
    const img = require('fs').readFileSync(require('path').join(__dirname, 'fixtures/img.png'));
    await ui.setInputFiles('#emyFiles', [{ name:'KEKW.png', mimeType:'image/png', buffer:img }, { name:'<b>x.png', mimeType:'image/png', buffer:Buffer.from('nope') }]);
    check(await until(async () => await ui.$$eval('#emyList .emy span', n => n.map(x => x.textContent).join()) === 'KEKW'), 'the list shows it', await ui.textContent('#emyList'));
    check(await until(() => ui.evaluate(() => { const i = document.querySelector('#emyList img'); return i && i.complete && i.naturalWidth > 0; })), 'with its picture');
    check((await ui.textContent('#emySkipped')).includes('<b>x.png: не PNG, GIF и не WebP'), 'a refused file is named with the reason', await ui.textContent('#emySkipped'));
    await sleep(2500);
    check(await ui.isVisible('#emyModal'), 'stays over the status polls');
    await ui.click('#emyList button[data-id]');
    check(await until(async () => await ui.locator('#emyList .emy').count() === 0), 'deleted');
    await ui.keyboard.press('Escape');
    check(await ui.isHidden('#emyModal') && await ui.evaluate(() => !side.inert), 'Escape closes it');
  });

  await host.stop(); await web.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
