// Main flow of Hudini 1.0: panel ↔ Hudini Host ↔ OBS widget, files on disk, limits, attacks, recovery.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const mqtt = require('mqtt');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;
const IMG = path.join(__dirname, 'fixtures/img.png'), GIF = path.join(__dirname, 'fixtures/anim.gif');

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel, widget, host } = S;
  const texts = p => p.$$eval('.el .txt', n => n.map(x => x.textContent));
  const room = await panel.evaluate(() => room);
  const P = 'stream-overlay/v1/' + room;

  await step('panel connects to Hudini Host directly (TLS)', async () => {
    check(S.online, 'panel status is online via Hudini Host');
    check(/OBS: виден · 1920×1080/.test(await panel.textContent('#obsStatus')), 'panel sees the OBS widget');
    check(!S.obsLink.includes('broker.emqx') && S.obsLink.startsWith(host.base + '/widget/widget.html'), 'OBS link points to the Host');
  });

  await step('widget files are served from /widget and /shared, the old OBS link redirects', async () => {
    const old = await fetch(host.base + '/widget.html?room=abc&v=9', { redirect: 'manual' });
    eq([old.status, old.headers.get('location')], [302, '/widget/widget.html?room=abc&v=9'], 'old /widget.html redirects and keeps the query');
    for(const f of ['/widget/widget.html', '/shared/core.js', '/shared/core.css', '/shared/case3d.js', '/shared/media.js', '/shared/vendor/three.module.min.js', '/shared/i18n.js', '/shared/icons.js', '/mqtt.min.js'])
      eq((await fetch(host.base + f)).status, 200, f + ' is served');
    const html = await (await fetch(host.base + '/widget/widget.html')).text();
    check(html.includes('src="../shared/core.js') && html.includes('src="../mqtt.min.js"'), 'widget page points at ../shared and the local mqtt');
    eq((await fetch(host.base + '/core.js')).status, 404, 'old root paths are gone');
  });

  await step('text reaches the widget', async () => {
    await panel.fill('#newText', 'ПРИВЕТ'); await panel.click('#addText');
    eq(await until(async () => (await texts(widget)).includes('ПРИВЕТ') && await texts(widget)), ['ПРИВЕТ'], 'widget shows the text');
  });

  await step('hostile screen data: one bad element is dropped, ids are unique', async () => {
    const r = await widget.evaluate(() => {
      const vals = [null, undefined, 1e308, -1e308, 'x', '', [], {}, ['#ffffff'], ['asset:abcdef12'], { toString: 1 }, { valueOf: 1 }, '__proto__', true, 'javascript:alert(1)', 'https://a.b/x'];
      const keys = ['prizes', 'people', 'segs', 'used', 'view', 'id', 'x', 'y', 'text', 'src', 'url', 'fs', 'color', 'font', 'emotes', 'items', 'reel', 'av', 'snd', 'votes', 'opts', 'kf', 'g', 'gn', 'chan', 'win', 'kind', 'theme', 'max', 'mode', 'tz', 'value', 'endSound', 'logo', 'pimg', 'vfx', 'kc', 'card', 'bc', 'ttl'];
      const TY = ['text', 'image', 'video', 'timer', 'counter', 'web', 'poll', 'cs2', 'msg', 'chat', 'raffle', 'case', 'roulette'];
      let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
      let thrown = 0; const bad = new Set();
      for(let i = 0; i < 3000; i++){
        const e = {}; for(const k of keys) if(rnd() < 0.4) e[k] = vals[rnd() * vals.length | 0];
        e.type = TY[i % TY.length]; e.id = 'e' + i;
        try{
          const s = sanitizeState({ els: [e, { id: 'ok', type: 'text', text: 'ok' }], raffle: rnd() < 0.2 ? { ...e } : undefined, fonts: [{ id: { toString: 1 } }] });
          if(!s.els.some(x => x.id === 'ok')) bad.add('good element lost');
          for(const x of drawList(s)) for(const k of ['color', 'src', 'card', 'kc', 'bc', 'url', 'text', 'logo', 'chan']) if(k in x && typeof x[k] !== 'string') bad.add(x.type + '.' + k);
        }catch{ thrown++; }
      }
      const dup = sanitizeState({ els: [{ id: 'a', type: 'text', text: '1' }, { id: 'a', type: 'web', url: 'https://example.com/' }, { id: 'raffle1', type: 'text' }], raffle: { id: 'a', phase: 'idle' } });
      return { thrown, bad: [...bad], ids: drawList(dup).map(x => x.id + ':' + x.type) };
    });
    eq(r, { thrown: 0, bad: [], ids: ['a:text', 'raffle1:text', 'raffle2:raffle'] }, 'fuzzed elements never break the screen; duplicate ids keep the first, a colliding raffle is renamed');
  });

  await step('pictures, video and sounds from the local network are not taken, the Host\'s own files are', async () => {
    const local = ['http://192.168.1.1/a.png', 'http://10.0.0.2:8080/cgi?x=1', 'http://127.0.0.1:9/a.png', 'http://localhost:3000/a.png', 'http://2130706433/a.png', 'http://[::1]:9/a.png', 'http://[::ffff:192.168.1.1]/a.png', 'http://100.101.102.103/a.png', 'http://router/a.png', 'http://nas.local/a.mp4', 'http://192.168.1.1.nip.io/a.png', 'http://127.0.0.1:9/emotes/../api', 'http://127.0.0.1:9/emotes/set/stv/g', 'http://169.254.169.254/latest'];
    const fine = ['https://example.com/a.png', 'http://93.184.216.34/a.png', 'asset:abcdef12', host.base + '/emotes/img/stv/abc', `http://127.0.0.1:${host.port}/emotes/img/my/abc`, host.base + '/shared/icons/x.png'];
    // every field that holds the address of a picture, a video or a sound
    const run = urls => urls.map(u => {
      const got = [
        sanitizeEl({ id: 'a', type: 'image', src: u })?.src, sanitizeEl({ id: 'a', type: 'video', src: u })?.src,
        ...(c => [c.logo, c.items[0].img, c.snd.win, c.vfx])(sanitizeEl({ id: 'c', type: 'case', logo: u, items: [{ n: 'x', img: u }], snd: { win: u }, vfx: u })),
        ...(r => [r.prizes[0].img, r.segs[0].img, r.wsnd, r.vfx])(sanitizeEl({ id: 'r', type: 'roulette', prizes: [{ n: 'x', img: u }], segs: [{ n: 'x', img: u }], wsnd: u, vfx: u })),
        ...(r => [r.pimg, r.keep.pimg, r.snd, r.vfx])(sanitizeEl({ id: 'raffle', type: 'raffle', pimg: u, keep: { pimg: u }, snd: u, vfx: u })),
        ...(c => [c.av.nick, c.lgCT, c.lgT])(sanitizeEl({ id: 's', type: 'cs2', av: { nick: u }, lgCT: u, lgT: u })),
        safeSrc(u),
      ];
      if(!u.startsWith('asset:')) got.push(sanitizeEl({ id: 't', type: 'timer', endSound: u }).endSound);
      return [u, got.filter(Boolean).length, got.length];
    });
    for(const [name, page] of [['widget', widget], ['panel', panel]]){
      eq((await page.evaluate(run, local)).filter(r => r[1]).map(r => r[0]), [], name + ': nothing local gets through, in any field');
      eq((await page.evaluate(run, fine)).filter(r => r[1] !== r[2]).map(r => r[0]), [], name + ': public addresses, own files and the Host\'s pictures pass');
    }
    // a hostile panel sends them as they are: the OBS browser asks for none of them
    const asked = []; const watch = r => { if(/192\.168\.77\.|:9\/lan/.test(r.url())) asked.push(r.url()); };
    widget.on('request', watch);
    await panel.evaluate(async () => {
      beginChange();
      state.els.push({ id: 'lan1', type: 'image', src: 'http://192.168.77.1/a.png', x: 50, y: 50, w: 10, rot: 0, op: 1 }, { id: 'lan2', type: 'video', src: 'http://127.0.0.1:9/lan.mp4', x: 50, y: 50, w: 10, rot: 0, op: 1 });
      commit(); sendFx({ type: 'sound', src: 'http://192.168.77.1/s.mp3', vol: 1 });
    });
    await sleep(1500);
    widget.off('request', watch);
    eq(asked, [], 'no request leaves OBS for the local network');
    await panel.evaluate(() => { beginChange(); state.els = state.els.filter(e => !e.id.startsWith('lan')); commit(); });
    await panel.fill('#newUrl', 'http://192.168.77.1/a.png'); await panel.click('#addUrl');
    check(await until(async () => (await panel.textContent('#toast')).includes('локальной сети')), 'a moderator who types such a link is told why: ' + await panel.textContent('#toast'));
  });

  await step('files are stored encrypted on disk and shown in OBS', async () => {
    await panel.setInputFiles('#fileInput', IMG);
    const img = await until(() => widget.$$eval('img.content', n => n.filter(i => i.src.startsWith('blob:') && i.naturalWidth > 0).length), 10000);
    check(img === 1, 'widget shows the uploaded picture');
    const dir = path.join(host.dir, 'files', room), files = fs.readdirSync(dir);
    eq(files.length, 1, 'one file on disk');
    const raw = fs.readFileSync(path.join(dir, files[0])), png = fs.readFileSync(IMG);
    check(!raw.includes(png.subarray(0, 8)) && !raw.includes(Buffer.from('image/png')), 'file on disk is ciphertext (no PNG header, no mime)');
    const info = await until(async () => { const t = await panel.textContent('#storageInfo'); return /файлов: 1 \/ 300/.test(t) && t; });
    check(info, 'panel shows storage: ' + info);
  });

  await step('GIF stays animated (original bytes, image/gif)', async () => {
    await panel.setInputFiles('#fileInput', GIF);
    const types = await until(async () => { const t = await widget.evaluate(async () => Promise.all([...document.querySelectorAll('img.content')].map(async i => (await (await fetch(i.src)).blob()).type))); return t.includes('image/gif') && t; }, 10000);
    check(types && types.includes('image/gif'), 'widget got image/gif');
  });

  await step('a second moderator panel loads files from the Host', async () => {
    const inv = await panel.evaluate(() => inviteLink(curRoom()));
    const mod2 = await T.newPage('mod2');
    await mod2.goto(inv);
    await mod2.waitForFunction(() => typeof curRoom === 'function' && curRoom());
    await T.attach(mod2, host);
    check(await until(async () => (await mod2.getAttribute('#status', 'class')).includes('ok'), 12000), 'mod2 online');
    check(await until(() => mod2.$$eval('#elLayer img.content', n => n.filter(i => i.naturalWidth > 0).length === 2), 10000), 'mod2 preview shows both files');
    await mod2.fill('#newText', 'ОТ ВТОРОГО'); await mod2.click('#addText');
    check(await until(async () => (await texts(widget)).includes('ОТ ВТОРОГО')), 'widget got text from mod2');
    await mod2.context().close();
  });

  await step('invites never replace the keys of a saved room', async () => {
    await T.autoKit(panel);
    const r = await panel.evaluate(async () => {
      const me = curRoom(), k0 = me.k, n0 = rooms.length;
      const evil = { ...me, ...(await newRoomKeys()), name: 'Чужая', manual: { url: 'wss://evil.example/mqtt', pass: 'x' } };
      const refused = await acceptInvite(inviteLink(evil));
      const kept = curRoom().k === k0 && rooms.length === n0 && curRoom().name !== 'Чужая';
      const same = await acceptInvite(inviteLink(me));
      const other = { ...(await makeRoom('Гость')), manual: { url: 'wss://evil.example/mqtt', pass: 'x' }, home: { url: 'wss://evil.example/mqtt', pass: 'x' } };
      await acceptInvite(inviteLink(other));
      const added = rooms.find(x => x.code === other.code);
      const res = { refused, kept, same, count: rooms.length - n0, manual: !!added?.manual, home: !!added?.home };
      rooms = rooms.filter(x => x.code !== other.code); await switchRoom(me.code); saveRooms(); renderRooms();
      return res;
    });
    eq(r, { refused: false, kept: true, same: true, count: 1, manual: false, home: false }, 'different keys refused, same keys switch, broker addresses from a link are not taken');
    // a room with the same code appears while the question is open
    const late = await panel.evaluate(async () => {
      const me = curRoom().code, guest = await makeRoom('Гость'), twin = { ...guest, ...(await newRoomKeys()), name: 'Раньше' };
      rooms = rooms.filter(x => x.code !== guest.code);
      const ask = window.kitConfirm, n0 = rooms.length;
      window.kitConfirm = (text, o) => { if(/Принять приглашение/.test(text)) rooms.push(twin); return ask(text, o); };
      const accepted = await acceptInvite(inviteLink(guest));
      window.kitConfirm = ask;
      const res = { accepted, added: rooms.length - n0, kept: rooms.find(x => x.code === guest.code)?.k === twin.k, stayed: curRoom().code === me };
      rooms = rooms.filter(x => x.code !== guest.code); saveRooms(); renderRooms();
      return res;
    });
    eq(late, { accepted: false, added: 1, kept: true, stayed: true }, 'the keys are checked again after the answer: no second room with that code');
    eq(await panel.evaluate(() => ['__proto__', 'constructor', 'prototype'].map(validCode)), [false, false, false], 'room codes cannot be prototype names');
    check(await until(async () => (await panel.getAttribute('#status', 'class')).includes('ok') && (await panel.evaluate(() => state.els.length)) > 0, 15000), 'panel back in its room with the screen');
  });

  await step('files API: password, lockout, local rules', async () => {
    const tun = host.tunnel;
    eq((await fetch(tun + '/files')).status, 401, 'tunnel without password → 401');
    const ids = fs.readdirSync(path.join(host.dir, 'files', room));
    eq((await fetch(`${host.base}/files/${ids[0]}`)).status, 200, 'widget on this PC reads a file without password');
    eq((await fetch(`${host.base}/files`)).status, 401, 'listing on this PC needs the password');
    const rebound = await new Promise(r => require('http').get({ host: '127.0.0.1', port: host.port, path: '/files/' + ids[0], headers: { host: 'evil.example:' + host.port } }, res => { res.resume(); r(res.statusCode); }).on('error', () => r(0)));
    eq(rebound, 421, 'wrong Host header (DNS rebinding) → 421');
    const r = await fetch(`${host.admin}/api/link`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' });
    eq(r.status, 403, 'control API from another site → 403');
    eq((await fetch(`${host.base}/api/code`)).status, 403, 'widget origin (localhost) cannot read the moderator code');
    const dockSt = await (await fetch(`${host.base}/api/status`)).json();
    check(dockSt.ctl && !('logs' in dockSt) && !('obsLink' in dockSt) && !('addrs' in dockSt), 'widget origin gets only the short dock status');
    eq((await fetch(`${host.base}/`, { redirect: 'manual' })).headers.get('location'), `${host.admin}/`, 'management page moves to 127.0.0.1');
    eq((await fetch(`${host.base}/files`, { headers: { origin: 'https://evil.example' } })).status, 403, 'another site cannot hit the files API on this PC');
    const wsFrom = origin => new Promise(res => { const w = new (require('ws'))(`ws://localhost:${host.port}/mqtt`, 'mqtt', { origin }); w.on('open', () => { w.close(); res('open'); }); w.on('error', () => res('refused')); });
    eq(await wsFrom('https://evil.example'), 'refused', 'local MQTT refuses a WebSocket from another site');
    eq(await wsFrom(`http://localhost:${host.port}`), 'open', 'local MQTT accepts the widget origin');
    const codes = [];
    for(let i = 0; i < 6; i++) codes.push((await fetch(tun + '/files', { headers: { authorization: 'Bearer wrong' + i } })).status);
    eq(codes, [401, 401, 401, 401, 429, 429], 'five wrong passwords a minute (the probe above counts as one) → 429');
    const ok = await panel.evaluate(async () => (await fetch(homeHttp().base + '/files', { headers: { authorization: homeHttp().auth } })).status);
    eq(ok, 200, 'the panel with the real password still works');
  });

  await step('limits: full storage is refused with a clear message and cleanup frees space', async () => {
    await host.api('/api/limits', { fileMB: 1, totalMB: 10, files: 2 });
    await panel.setInputFiles('#fileInput', IMG);
    check(await until(() => panel.isVisible('#hostTip')), 'dialog shown when the file limit is reached');
    check(await panel.isVisible('#hostTipClean'), 'dialog offers 🧹 cleanup');
    check(/файлов уже столько/.test(await panel.textContent('#hostTipWhy')), 'message says why: ' + await panel.textContent('#hostTipWhy'));
    await panel.click('#hostTipOk');
    // remove the GIF from the screen, then clean
    await panel.evaluate(() => { beginChange(); state.els = state.els.filter(e => !(e.type === 'image' && Assets.meta.get(assetId(e.src))?.mime === 'image/gif')); commit(); });
    await panel.click('#hostTipOk').catch(() => {});
    await T.autoKit(panel);
    await panel.click('#tabs [data-tab=room]'); await panel.click('#cleanFiles2'); await panel.click('#tabs [data-tab=add]');
    check(await until(() => fs.readdirSync(path.join(host.dir, 'files', room)).length === 1), 'unused GIF deleted, used picture kept');
    check(await until(async () => /файлов: 1 \/ 2/.test(await panel.textContent('#storageInfo'))), 'storage indicator updated');
    await host.api('/api/limits', { fileMB: 100, totalMB: 2048, files: 300 });
  });

  await step('attacks on the Host broker are ignored by the widget', async () => {
    const atk = mqtt.connect(`ws://localhost:${host.port}/mqtt`); await new Promise(r => atk.on('connect', r));
    const cap = {};
    atk.subscribe(P + '/#'); atk.on('message', (t, p) => { if(p.length) cap[t] = Buffer.from(p); });
    await until(() => cap[P + '/state'], 3000);
    const before = await texts(widget);
    check(cap[P + '/state'] && !cap[P + '/state'].includes(Buffer.from('ПРИВЕТ')), 'local snooper sees ciphertext only', Object.keys(cap));
    atk.publish(P + '/state', JSON.stringify({ visible: true, els: [{ id: 'evil', type: 'text', text: 'ВЗЛОМ', x: 50, y: 50 }] }), { retain: true });
    const fake = Buffer.alloc(140); fake[0] = 1; fake[1] = 1; crypto.randomFillSync(fake, 2); atk.publish(P + '/state', fake);
    atk.publish(P + '/state', '', { retain: true });
    await sleep(700);
    eq(await texts(widget), before, 'forged, garbage and wipe messages change nothing');
    const old = cap[P + '/state'];
    await panel.fill('#newText', 'НОВЫЙ'); await panel.click('#addText'); await sleep(600);
    atk.publish(P + '/state', old); await sleep(600);
    check((await texts(widget)).includes('НОВЫЙ'), 'replayed old state is ignored');
    await widget.evaluate(() => { window.__conf = 0; const o = confetti; confetti = () => { window.__conf++; o(); }; });
    await panel.click('#confetti'); await sleep(600);
    const fx = cap[P + '/fx']; atk.publish(P + '/fx', fx); await sleep(500);
    eq(await widget.evaluate(() => window.__conf), 1, 'replayed effect fires only once');
    let leaked = 0;
    atk.subscribe('stream-overlay/v1/otherroom/#'); atk.on('message', t => { if(t.includes('otherroom')) leaked++; });
    const atk2 = mqtt.connect(`ws://localhost:${host.port}/mqtt`); await new Promise(r => atk2.on('connect', r));
    let kicked = false; atk2.on('close', () => { kicked = true; });
    atk2.publish('stream-overlay/v1/otherroom/state', 'x'); await sleep(700);
    check(leaked === 0, 'other rooms are off-limits (ACL): nothing delivered'); check(kicked, 'publisher to another room is dropped');
    atk2.end(true); atk.end(true);
    // экран другого типа и экран «из будущего» виджет не принимает
    await panel.evaluate(() => {
      const st = topics(room).state, fx = topics(room).fx;
      sealedPublish(st, { v: 2, from: 'x', t: Date.now() + 10 * 60 * 1000, visible: true, els: [{ id: 'fut', type: 'text', text: 'БУДУЩЕЕ', x: 50, y: 50 }] }, { qos: 1 });
      sealedPublish(st, { type: 'confetti', from: 'x', t: Date.now(), n: 'abc' }, { qos: 1 });
      sealedPublish(fx, { v: 2, from: 'x', t: Date.now(), n: 'def', visible: true, els: [] }, { qos: 1 });
    });
    await sleep(800);
    check((await texts(widget)).includes('НОВЫЙ') && !(await texts(widget)).includes('БУДУЩЕЕ'), 'state from the future and wrong-shaped messages are ignored');
    check(await widget.evaluate(r => Number(localStorage.getItem('hudini.stateT.' + r)) > 0, room), 'widget remembers the time of the last screen across restarts');
    // widget reload restores the real screen
    await panel.evaluate(() => publishNow(1)); await widget.reload();
    check(await until(async () => (await texts(widget)).includes('НОВЫЙ'), 8000), 'widget restores the real screen after reload');
  });

  await step('asset format: no swapping, no tampering', async () => {
    const r = await panel.evaluate(async () => {
      const blob = new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/png' });
      const box = await packAsset(KEYS, blob, 'aaaa1111bbbb', 'x.png');
      const good = !!(await openAsset(KEYS, box, 'aaaa1111bbbb'));
      const swapped = await openAsset(KEYS, box, 'cccc2222dddd');
      const t = box.slice(); t[t.length - 1] ^= 1; const tampered = await openAsset(KEYS, t, 'aaaa1111bbbb');
      const other = await importRoomKeys(await newRoomKeys()); const foreign = await openAsset(other, box, 'aaaa1111bbbb');
      return { good, swapped, tampered, foreign };
    });
    eq(r, { good: true, swapped: null, tampered: null, foreign: null }, 'only the right id, untouched bytes and the room key open a file');
    const svg = await panel.evaluate(async () => {
      const box = await packAsset(KEYS, new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], { type: 'image/svg+xml' }), 'svg111222333', 'x.svg');
      return await openAsset(KEYS, box, 'svg111222333');
    });
    eq(svg, null, 'SVG files are not opened');
    const before = fs.readdirSync(path.join(host.dir, 'files', room)).length;
    await panel.setInputFiles('#fileInput', { name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') });
    check(await until(async () => /формат/.test(await panel.textContent('#toast'))), 'SVG upload is refused with a message');
    eq(fs.readdirSync(path.join(host.dir, 'files', room)).length, before, 'nothing stored for SVG');
    const web = await panel.evaluate(() => ['http://localhost:7790/widget.html', 'http://127.0.0.1:7791/', 'http://[::1]/', location.origin + '/moderator.html', 'https://niko-ua-designer.github.io/hudini/', 'https://example.com/']
      .map(url => !!sanitizeEl({ id: 'w1', type: 'web', url })));
    eq(web, [false, false, false, false, false, true], 'web elements cannot embed the panel, Hudini pages or this PC');
  });

  await step('a PC clock more than 5 minutes off is reported, not silently ignored', async () => {
    await widget.evaluate(() => { window.__now = Date.now.bind(Date); Date.now = () => window.__now() - 6 * 60000; });
    await panel.evaluate(() => { beginChange(); state.els.push(sanitizeEl({ id: 'late1', type: 'text', text: 'LATE' })); commit(); });
    const told = () => panel.evaluate(() => [...document.querySelectorAll('.k-toast, #toast')].map(n => n.textContent).join(' '));
    check(await until(async () => /Часы расходятся/.test(await told())), 'the panel says the clocks differ', await told());
    check(await until(async () => /Часы расходятся/.test(await panel.getAttribute('#obsStatus', 'title'))), 'and the OBS indicator explains it');
    await widget.evaluate(() => { Date.now = window.__now; });
    await panel.evaluate(() => publishNow(1));
    check(await until(async () => !/Часы расходятся/.test(await panel.getAttribute('#obsStatus', 'title')), 12000), 'the clocks agree again: the warning goes away');
    await panel.evaluate(() => { beginChange(); state.els = state.els.filter(e => e.id !== 'late1'); commit(); });
    // CS2 series commands carry the Host's time, which is what it checks them against
    const off = await panel.evaluate(() => { const real = sealedPublish, was = CS2; let t = 0; window.sealedPublish = (topic, data) => { t = data.t; return Promise.resolve(); };
      CS2 = { _skew: 600000 }; serCmd({ op: 'bo', bo: 3 }); window.sealedPublish = real; CS2 = was; return Math.round((Date.now() - t) / 1000); });
    eq(off, 600, 'corrected by the difference measured from the CS2 data');
  });

  await step('refused by the Host: code 3 is a disconnect by the streamer, code 5 a pause', async () => {
    const p = await T.newPage('refused', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const refuse = (code, text) => p.evaluate(([code, text]) => { dropHome(); openHome({ url: 'ws://127.0.0.1:1/mqtt', pass: 'x' });
      homeClient.emit('error', Object.assign(new Error('Connection refused: ' + text), { code })); return document.getElementById('status').textContent; }, [code, text]);
    check(/Стример отключил тебя или закрыл вход/.test(await refuse(3, 'Server unavailable')), 'code 3 says the streamer disconnected you or closed the entrance');
    check(/паузу/.test(await refuse(5, 'Not authorized')), 'code 5 is still the pause');
    await p.context().close();
  });

  await step('elements with local links that are left out are counted and said', async () => {
    const p = await T.newPage('local', { app: false });
    await p.addInitScript(() => { window.__toasts = []; document.addEventListener('DOMContentLoaded', () => { const t = document.getElementById('toast'); if(t) new MutationObserver(() => __toasts.push(t.textContent)).observe(t, { childList: true }); }); });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const local = n => p.evaluate(n => __toasts.filter(t => t.includes('домашнюю сеть: ' + n)).length, n);
    const els = [{ id: 'l1', type: 'image', src: 'http://192.168.0.5/a.png' }, { id: 'l2', type: 'web', url: 'http://10.0.0.1/' }, { id: 'ok', type: 'text', text: 'kept' }];
    await p.evaluate(async els => {
      const msg = { v: 2, from: 'mod_x', t: Date.now(), els };
      for(let i = 0; i < 2; i++) await onMessage(topics(room).state, await sealJSON(KEYS, msg, true), { retain: true });
    }, els);
    eq([await local(2), await p.evaluate(() => state.els.map(e => e.id))], [1, ['ok']], 'a received screen: said once, the rule stays');
    await T.autoKit(p);
    await p.setInputFiles('#roomFile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ overlayBackup: 1,
      library: [{ name: 'x', room: await p.evaluate(() => room), el: els[0] }], scenes: { [await p.evaluate(() => room)]: [{ name: 's', els }] } })) });
    check(await until(async () => (await local(3)) === 1), 'a backup: three left out', await p.evaluate(() => __toasts));
    await p.evaluate(els => HudiniStore.set('overlay.scenes', { [room]: [{ name: 'old', els }] }), els);
    await p.reload(); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    check(await until(async () => (await local(2)) >= 1), 'a scene stored by an older version: said when the panel loads it', await p.evaluate(() => __toasts));
    await p.context().close();
  });

  await step('widget size check', async () => {
    const small = await T.newPage('widget-800', { w: 800, h: 600 });
    await small.goto(S.obsLink);
    check(await until(() => small.isVisible('#sizeWarn')), 'widget at 800×600 shows a warning');
    check(/800×600/.test(await small.textContent('#sizeWarn')), 'warning names the size');
    check(await until(async () => /не 16:9/.test(await panel.textContent('#obsStatus'))), 'panel OBS pill says "не 16:9"');
    await small.context().close();
    check(!(await widget.isVisible('#sizeWarn')), '1920×1080 widget has no warning');
  });

  await step('widget without Hudini Host explains what to do', async () => {
    const w = await T.newPage('widget-pages');
    await w.goto(S.obsLink.replace(host.base, S.web.url).replace(/&broker=[^&#]+/, ''));
    check(await until(() => w.isVisible('#need')), 'old link shows "Нужна программа Hudini Host"');
    await w.context().close();
  });

  await step('OBS dock: hide overlay, stop sounds, pause moderators', async () => {
    const dock = await T.newPage('dock', { w: 320, h: 500 });
    await dock.goto(host.base + '/dock');
    check(await until(async () => /OBS видит оверлей/.test(await dock.textContent('#pills'))), 'dock shows the OBS widget status');
    await dock.click('#hide');
    check(await until(() => widget.evaluate(() => document.body.classList.contains('host-hidden'))), 'widget hides the overlay');
    check(await until(async () => /спрятано стримером/.test(await panel.textContent('#obsStatus'))), 'panel says the streamer hid it');
    await dock.click('#hide');
    check(await until(() => widget.evaluate(() => !document.body.classList.contains('host-hidden'))), 'overlay back');
    const atk = mqtt.connect(`ws://localhost:${host.port}/mqtt`); await new Promise(r => atk.on('connect', r));
    let dropped = false; atk.on('close', () => { dropped = true; });
    atk.publish(P + '/host', 'x'); await sleep(500); atk.end(true);
    check(dropped, 'nobody but the app may publish dock commands');
    await dock.click('#pause');
    check(await until(async () => /паузу/.test(await panel.textContent('#status')), 10000), 'panel shows the pause: ' + await panel.textContent('#status'));
    await until(async () => /Снять паузу/.test(await dock.textContent('#pause')));   // the panel knows before the dock has refreshed
    await dock.click('#pause');
    check(await until(async () => (await panel.getAttribute('#status', 'class')).includes('ok'), 25000), 'panel reconnects after the pause');
    await dock.context().close();
  });

  await step('OBS dock opened on 127.0.0.1 moves to localhost and shows the real status', async () => {
    const dock = await T.newPage('dock-127', { w: 320, h: 500 });
    await dock.goto(host.admin + '/dock');
    check(await until(() => new URL(dock.url()).hostname === 'localhost'), 'the dock moved to localhost: ' + dock.url());
    check(await until(async () => /OBS видит оверлей/.test(await dock.textContent('#pills'))), 'the dock shows the OBS status, not "вставь ссылку": ' + await dock.textContent('#pills'));
    await dock.context().close();
  });

  await step('rekey: Host rotates the password and drops old moderators', async () => {
    const before = JSON.parse(fs.readFileSync(path.join(host.dir, 'overlay-host.json'), 'utf8')).modPass;
    // a panel-made room with new keys takes over the screen (the Host window makes its own rooms; this goes through /api/link)
    await panel.evaluate(async () => { const keep = JSON.parse(JSON.stringify(state)); const r = await makeRoom('New'); rooms.push(r); await switchRoom(r.code); saveRooms(); state = keep; commit(); });
    const link = await T.panelLink(panel);
    check(link !== S.link, 'the new room has another link');
    const set = await host.api('/api/link', { link });
    await T.attach(panel, host);   // a new room needs the new code (the saved session of the old keys is gone)
    const after = JSON.parse(fs.readFileSync(path.join(host.dir, 'overlay-host.json'), 'utf8')).modPass;
    check(set.ok && before !== after, 'moderator password changed');
    check(await until(async () => (await panel.getAttribute('#status', 'class')).includes('ok'), 12000), 'panel reconnects with the new keys');
    await widget.goto(set.obsLink);
    check(await until(async () => (await texts(widget)).includes('НОВЫЙ'), 8000), 'screen moved to the new room');
    S.link = link; S.obsLink = set.obsLink;
  });

  await step('panel reload: it reconnects through the saved session', async () => {
    await panel.reload();
    check(await until(async () => (await panel.getAttribute('#status', 'class')).includes('ok'), 12000), 'panel online after reload');
  });

  await step('Host stopped: panel says so', async () => {
    await host.stop();
    check(await until(async () => !(await panel.getAttribute('#status', 'class')).includes('ok'), 12000), 'panel is no longer online: ' + await panel.textContent('#status'));
  });

  await T.closeBrowser(); await S.web.close();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
