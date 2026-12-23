// Third-party emotes through Hudini Host: only the six provider addresses (redirects too), size and type limits, a disk cache,
// access to /emotes, uploading emotes by hand (pictures and zip), and the panel and the widget when the providers are blocked.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), zlib = require('zlib');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

// ---------- pictures and archives ----------
const crc = b => zlib.crc32(b);
function png(w = 4, h = 4, pad = 0){
  const chunk = (type, data) => { const len = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); len.writeUInt32BE(data.length); c.writeUInt32BE(crc(body)); return Buffer.concat([len, body, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  const rows = w * h <= 4096 ? Buffer.alloc((w * 4 + 1) * h, 120) : Buffer.alloc(16);
  if(w * h <= 4096) for(let y = 0; y < h; y++) rows[y * (w * 4 + 1)] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), ...(pad ? [chunk('teXt', Buffer.alloc(pad, 65))] : []), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');
const WEBP = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
// entries: { name, data, usize? (what the directory claims) }
function zip(entries){
  const locals = [], central = []; let off = 0;
  for(const e of entries){
    const name = Buffer.from(e.name), comp = zlib.deflateRawSync(e.data), usize = e.usize ?? e.data.length;
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(crc(e.data), 14); l.writeUInt32LE(comp.length, 18); l.writeUInt32LE(usize, 22); l.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc(e.data), 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(usize, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    locals.push(l, name, comp); central.push(c, name); off += l.length + name.length + comp.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, dir, end]);
}

// ---------- the providers, played by a local server: GET /<host>/<path> ----------
const ID = { g:'01F6MQ33FG000FFJ97ZB8MWV52', ch:'60ae958e229664e8667aea38', big:'01F6MQ33FG000FFJ97ZB8MWV60', html:'01F6MQ33FG000FFJ97ZB8MWV61', away:'01F6MQ33FG000FFJ97ZB8MWV62', near:'01F6MQ33FG000FFJ97ZB8MWV63', plain:'01F6MQ33FG000FFJ97ZB8MWV64', loop:'01F6MQ33FG000FFJ97ZB8MWV65' };
const hits = [];
let down = false;
const upstream = http.createServer((req, res) => {
  hits.push(req.url);
  const send = (code, body, head = {}) => { res.writeHead(code, head); res.end(body); };
  if(down) return send(500, 'down');
  const u = req.url;
  if(u === '/7tv.io/v3/emote-sets/global') return send(200, JSON.stringify({ emotes:[{ id:ID.g, name:'catJAM' }, { id:'bad id!', name:'Broken' }, { id:ID.ch, name:'two words' }, { id:ID.ch, name:'x'.repeat(101) }] }));
  if(u === '/7tv.io/v3/users/twitch/12345') return send(200, JSON.stringify({ emote_set:{ emotes:[{ id:ID.ch, name:'peepoHey' }] } }));
  if(u === '/api.betterttv.net/3/cached/emotes/global') return send(200, JSON.stringify([{ id:'5590b223b344e2c42a9e28e3', code:'monkaS' }]));
  if(u === '/api.frankerfacez.com/v1/set/global') return send(200, JSON.stringify({ default_sets:[3], sets:{ 3:{ emoticons:[{ id:28136, name:'LilZ' }] } } }));
  if(u === '/api.frankerfacez.com/v1/room/id/666') return send(302, '', { location:'https://evil.example/set' });
  if(u === `/cdn.7tv.app/emote/${ID.big}/2x.webp`) return send(200, png(4, 4, 3 * 1048576));
  if(u === `/cdn.7tv.app/emote/${ID.html}/2x.webp`) return send(200, '<html>blocked</html>');
  if(u === `/cdn.7tv.app/emote/${ID.away}/2x.webp`) return send(302, '', { location:'https://evil.example/a.png' });
  if(u === `/cdn.7tv.app/emote/${ID.plain}/2x.webp`) return send(302, '', { location:`http://cdn.7tv.app/emote/${ID.g}/2x.webp` });
  if(u === `/cdn.7tv.app/emote/${ID.loop}/2x.webp`) return send(302, '', { location:`/emote/${ID.loop}/2x.webp` });
  if(u === `/cdn.7tv.app/emote/${ID.near}/2x.webp`) return send(301, '', { location:`https://cdn.betterttv.net/emote/5590b223b344e2c42a9e28e3/2x` });
  if(/^\/cdn\.(7tv\.app|betterttv\.net|frankerfacez\.com)\/emote\/[0-9A-Za-z]+\/2(x(\.webp)?)?$/.test(u)) return send(200, png());
  send(404, '{}');
});

(async () => {
  const UP = 18390 + Number(process.env.HUDINI_TEST_PORT_OFFSET || 0);
  await new Promise(r => upstream.listen(UP, '127.0.0.1', r));
  const S = await T.stack({ irc: true, hostEnv: { OVERLAY_SITE: 'off', HUDINI_TEST_EMOTES: `http://127.0.0.1:${UP}` } });
  const { panel, widget, host } = S;
  const local = `http://localhost:${host.port}`, mod = host.tunnel;
  const token = () => panel.evaluate(() => { const u = ThirdEmotes.hostUrl('x'); return u ? new URL(u).searchParams.get('t') : ''; });
  await until(token, 8000);
  const get = async (url, headers) => { const r = await fetch(url, { headers }); const b = Buffer.from(await r.arrayBuffer()); return { code:r.status, type:r.headers.get('content-type'), body:b, head:r.headers, json:() => JSON.parse(b.toString()) }; };
  // node's fetch does not let a script set sec-fetch-site: ask with plain http
  const raw = (p, headers) => new Promise((ok, no) => http.get({ host:'127.0.0.1', port:host.port, path:p, headers }, r => { r.resume(); ok(r.statusCode); }).on('error', no));

  await step('the panel gets a pass for /emotes from the Host; the moderators\' port needs it', async () => {
    const t = await token();
    check(/^[A-Za-z0-9_-]{32}$/.test(t), 'a token arrived in the info topic', t);
    eq((await get(`${mod}/emotes/set/stv/g`)).code, 401, 'no token on the moderators\' port: refused');
    eq((await get(`${mod}/emotes/set/stv/g?t=${t.slice(0, -1)}${t.endsWith('x') ? 'y' : 'x'}`)).code, 401, 'a wrong token: refused');
    eq((await get(`${mod}/emotes/img/stv/${ID.g}`)).code, 401, 'pictures too');
    const ok = await get(`${mod}/emotes/set/stv/g?t=${t}`);
    eq([ok.code, ok.json().emotes], [200, [['catJAM', ID.g]]], 'with the token: the set, junk names and ids left out');
    eq(ok.head.get('access-control-allow-origin'), '*', 'readable by the panel page');
  });

  await step('on this computer the widget needs no token, other sites are refused', async () => {
    eq((await get(`${local}/emotes/set/stv/12345`)).json().emotes, [['peepoHey', ID.ch]], 'a channel set');
    eq(await raw(`/emotes/set/stv/g`, { host:`localhost:${host.port}`, 'sec-fetch-site':'cross-site' }), 403, 'a picture or fetch from another site');
    eq(await raw(`/emotes/set/stv/g`, { host:`localhost:${host.port}`, 'sec-fetch-site':'same-site' }), 403, 'nor from a page of another port of this computer');
    for(const site of ['same-origin', 'none']) eq(await raw(`/emotes/set/stv/g`, { host:`localhost:${host.port}`, 'sec-fetch-site':site }), 200, 'its own page: ' + site);
    eq(await raw(`/emotes/set/stv/g`, { host:`localhost:${host.port}` }), 200, 'an engine that sends no such header');
    eq(await raw(`/emotes/set/stv/g`, { host:`localhost:${host.port}`, origin:'https://evil.example' }), 403, 'a foreign origin');
    eq(await raw(`/emotes/set/stv/g`, { host:'evil.example' }), 421, 'a foreign host name');
    eq(await raw(`/emotes/set/stv/g?t=${await token()}`, { host:`127.0.0.1:${host.port}`, 'sec-fetch-site':'cross-site' }), 200, 'the streamer panel, another origin with the token');
  });

  await step('sets of all three, from the cache the second time; unknown channel is an empty set', async () => {
    eq((await get(`${local}/emotes/set/bttv/g`)).json().emotes, [['monkaS', '5590b223b344e2c42a9e28e3']], 'BTTV');
    eq((await get(`${local}/emotes/set/ffz/g`)).json().emotes, [['LilZ', '28136']], 'FFZ');
    eq((await get(`${local}/emotes/set/bttv/12345`)).json().emotes, [], 'no set for this channel: empty, not an error');
    const before = hits.length;
    for(const p of ['stv/g', 'stv/12345', 'bttv/g', 'bttv/12345', 'ffz/g']) await get(`${local}/emotes/set/${p}`);
    eq(hits.length, before, 'cached: nothing is asked twice');
    check(fs.existsSync(path.join(host.dir, 'cache', 'emotes', 'set-stv-g.json')), 'the cache is on disk');
  });

  await step('pictures: downloaded once, only real pictures up to the limit, redirects only to the six addresses', async () => {
    const a = await get(`${local}/emotes/img/stv/${ID.g}`);
    eq([a.code, a.type, a.body.equals(png())], [200, 'image/png', true], 'served with the type read from its bytes');
    check(/sandbox/.test(a.head.get('content-security-policy') || '') && a.head.get('x-content-type-options') === 'nosniff', 'with protective headers');
    const before = hits.length;
    await get(`${local}/emotes/img/stv/${ID.g}`);
    eq(hits.length, before, 'cached');
    eq((await get(`${local}/emotes/img/stv/${ID.big}`)).code, 404, 'too large');
    eq((await get(`${local}/emotes/img/stv/${ID.html}`)).code, 404, 'not a picture');
    eq((await get(`${local}/emotes/img/stv/${ID.away}`)).code, 404, 'a redirect to a foreign address is not followed');
    eq((await get(`${local}/emotes/img/stv/${ID.plain}`)).code, 404, 'nor to plain http');
    eq((await get(`${local}/emotes/set/ffz/666`)).code, 502, 'the same for sets');
    eq((await get(`${local}/emotes/img/stv/${ID.loop}`)).code, 404, 'a redirect loop ends');
    check(hits.filter(u => u.includes(ID.loop)).length <= 4, 'after a few hops');
    eq((await get(`${local}/emotes/img/stv/${ID.near}`)).code, 200, 'a redirect between the allowed addresses works');
    check(!hits.some(u => u.includes('evil.example')), 'nothing was asked of the foreign address', hits.filter(u => u.includes('evil')));
    check(fs.readdirSync(path.join(host.dir, 'cache', 'emotes')).every(f => /^(set-(stv|bttv|ffz)-(g|\d+)\.json|img-(stv|bttv|ffz)-[0-9A-Za-z]+)$/.test(f)), 'only expected file names in the cache');
  });

  await step('a request cannot reach other files or other addresses', async () => {
    const before = hits.length;
    const bad = ['/emotes/img/stv/..%2f..%2foverlay-host.json', '/emotes/img/stv/../../../overlay-host.json', '/emotes/img/stv/short', '/emotes/img/bttv/' + ID.g, '/emotes/img/ffz/abc',
      '/emotes/set/stv/..', '/emotes/set/stv/12345x', '/emotes/set/evil/g', '/emotes/img/my/' + 'a'.repeat(24), '/emotes/img/my/..%2findex.json', '/emotes/set/my/12345', '/emotes/', '/emotes/img/stv/' + ID.g + '/x'];
    const got = [];
    for(const p of bad){ const code = await raw(p, { host:`localhost:${host.port}` }); if(code === 200) got.push(p); }
    eq(got, [], 'all refused');
    eq(hits.length, before, 'without asking any provider');
    eq((await fetch(`${local}/emotes/set/stv/g`, { method:'POST' })).status, 405, 'only GET');
  });

  await step('the providers stop answering: the saved copy is served, a new one fails politely', async () => {
    const f = path.join(host.dir, 'cache', 'emotes', 'set-stv-g.json'), old = new Date(Date.now() - 2 * 864e5);
    fs.utimesSync(f, old, old); down = true;
    const r = await get(`${local}/emotes/set/stv/g`);
    eq([r.code, r.json().emotes.length], [200, 1], 'yesterday\'s set is better than none');
    eq((await get(`${local}/emotes/set/stv/999`)).code, 502, 'nothing saved: an error');
    down = false;
  });

  const up = async (name, body, headers = {}) => { const r = await fetch(`${host.admin}/api/emotes/upload?name=${encodeURIComponent(name)}`, { method:'POST', headers:{ 'x-hudini-token':host.token, origin:host.admin, 'content-type':'application/octet-stream', ...headers }, body }); return { code:r.status, ...(await r.json().catch(() => ({}))) }; };

  await step('upload by hand: only the Host window, only pictures by their content', async () => {
    eq((await fetch(`${host.admin}/api/emotes/upload?name=a.png`, { method:'POST', headers:{ origin:host.admin }, body:png() })).status, 403, 'without the admin cookie');
    eq((await up('a.png', png(), { origin:'https://evil.example' })).code, 403, 'from another site');
    eq((await fetch(`${mod}/api/emotes/upload?name=a.png`, { method:'POST', body:png() })).status, 404, 'not on the moderators\' port');
    const ok = await up('KEKW.png', png());
    eq([ok.code, ok.added, ok.list.map(e => e.code)], [200, 1, ['KEKW']], 'a PNG: the file name is the code');
    eq((await up('catJAM.gif', GIF)).added, 1, 'GIF');
    eq((await up('Pog.webp', WEBP)).added, 1, 'WebP');
    eq((await up('KEKW.png', png(8, 8))).replaced, 1, 'the same code replaces');
    const why = async (name, body) => (await up(name, body)).skipped?.[0]?.why;
    eq(await why('x.png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')), 'type', 'SVG named .png');
    eq(await why('x.svg', Buffer.from('<svg/>')), 'type', 'SVG');
    eq(await why('x.png', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])), 'type', 'JPEG');
    eq(await why('big.png', png(4, 4, 1048576)), 'size', 'over 1 MB');
    eq(await why('huge.png', png(5000, 5000)), 'dims', 'too many pixels');
    eq(await why('two words.png', png()), 'name', 'a space in the name');
    eq(await why('.png', png()), 'name', 'no name');
    eq(await why('x'.repeat(101) + '.png', png()), 'name', 'too long a name');
    const p = await up('../../../evil.png', png());
    eq([p.added, p.list.some(e => e.code === 'evil')], [1, true], 'a path in the name is cut off');
    check(!fs.existsSync(path.join(host.dir, 'evil')) && !fs.existsSync(path.join(host.dir, '..', 'evil.png')), 'nothing written outside');
  });

  await step('a zip: limits on what it unpacks to, no paths out of it', async () => {
    const r = await up('pack.zip', zip([
      { name:'folder/PepeLa.png', data:png() }, { name:':D.gif', data:GIF }, { name:'../up.png', data:png() }, { name:'/abs.png', data:png() },
      { name:'__MACOSX/._PepeLa.png', data:Buffer.from('junk') }, { name:'notes.txt', data:Buffer.from('hi') },
      { name:'heavy.png', data:Buffer.alloc(2 * 1048576) },
      { name:'bomb.png', data:Buffer.alloc(8 * 1048576), usize:1000 } ]));
    eq([r.code, r.added, r.skipped.map(x => x.why).sort()], [200, 2, ['path', 'path', 'size', 'type', 'zip']], 'two taken, each refusal with its reason');
    eq(r.list.map(e => e.code).filter(c => ['PepeLa', ':D', 'up', 'abs', 'bomb', 'heavy'].includes(c)).sort(), [':D', 'PepeLa'], 'only the good ones');
    eq((await up('broken.zip', Buffer.from('PK\x03\x04 nonsense nonsense nonsense'))).skipped[0].why, 'zip', 'a damaged archive');
    eq((await up('many.zip', zip(Array.from({ length:1001 }, (_, i) => ({ name:`e${i}.gif`, data:GIF }))))).skipped[0].why, 'zip', 'too many entries');
    const full = await up('full.zip', zip(Array.from({ length:502 }, (_, i) => ({ name:`n${i}.gif`, data:GIF }))));
    eq([full.list.length, full.skipped.every(x => x.why === 'count')], [500, true], 'no more than 500 emotes');
    const dir = fs.readdirSync(path.join(host.dir, 'files', (await host.api('/api/status')).room, 'emotes'));
    check(dir.length === 501 && dir.every(f => f === 'index.json' || /^[0-9a-f]{24}$/.test(f)), 'on disk: names made from the code, in the room\'s folder', dir.length);
  });

  await step('uploaded emotes are served and deleted; they survive a file cleanup and a new room', async () => {
    const t = await token(), set = (await get(`${mod}/emotes/set/my/g?t=${t}`)).json().emotes;
    const kekw = set.find(e => e[0] === 'KEKW');
    eq(set.length, 500, 'the list of codes');
    const img = await get(`${local}/emotes/img/my/${kekw[1]}`);
    eq([img.code, img.type], [200, 'image/png'], 'the picture');
    eq((await get(`${mod}/emotes/img/my/${kekw[1]}`)).code, 401, 'not without the token');
    const onDisk = path.join(host.dir, 'files', (await host.api('/api/status')).room, 'emotes', kekw[1]), bytes = fs.readFileSync(onDisk);
    fs.rmSync(onDisk);
    eq([(await get(`${local}/emotes/img/my/${kekw[1]}`)).body.equals(bytes), fs.existsSync(onDisk)], [true, false], 'the second time it comes from memory, not from the disk');
    await up('KEKW.png', png(16, 16));
    check((await get(`${local}/emotes/img/my/${kekw[1]}`)).body.equals(png(16, 16)), 'a replaced one is served at once');
    await fetch(`${mod}/files/clean`, { method:'POST', headers:{ authorization:'Bearer ' + (await host.api('/api/code')).pass }, body:JSON.stringify({ keep:[] }) });
    eq((await host.api('/api/status')).emotes, 500, 'the file cleanup of the panel keeps them');
    const del = await host.api('/api/emotes/delete', { id:kekw[1] });
    eq([del.deleted, del.list.length], [1, 499], 'one deleted');
    eq((await get(`${local}/emotes/img/my/${kekw[1]}`)).code, 404, 'gone');
    eq((await host.api('/api/emotes/delete', { id:'../index.json' })).deleted, 0, 'an odd id deletes nothing');
    eq((await host.api('/api/emotes/delete', { all:true })).list, [], 'all deleted');
    await up('Mine.png', png());
    const room = (await host.api('/api/status')).room;
    await host.api('/api/room/new', {});
    const after = await host.api('/api/emotes');
    eq([after.list.map(e => e.code), (await host.api('/api/status')).room === room], [['Mine'], false], 'a new room keeps the uploads');
    await host.api('/api/link', { link:S.link }); await T.attach(panel, host);
    await until(async () => (await panel.getAttribute('#status', 'class')).includes('ok'), 12000);
    eq((await host.api('/api/emotes')).list.map(e => e.code), ['Mine'], 'and back');
  });

  await step('the providers are blocked in the browser: the panel and the stream get the pictures through the Host', async () => {
    const blocked = [];
    for(const p of [panel, widget]) await p.context().route(/^https:\/\/(7tv\.io|api\.betterttv\.net|api\.frankerfacez\.com|cdn\.7tv\.app|cdn\.betterttv\.net|cdn\.frankerfacez\.com)\//, r => { blocked.push(r.request().url()); return r.abort(); });
    await widget.reload();
    await until(async () => /OBS: виден/.test(await panel.textContent('#obsStatus')), 10000);
    await panel.evaluate(() => chatConnect('chan'));
    await sleep(200);
    await panel.click('[data-tab=chat]');
    await panel.evaluate(() => { beginChange(); state.emx = { stv:true, bttv:false, ffz:false }; commit(); });
    await panel.evaluate(x => window.__irc(x), '@emote-only=0;room-id=12345 :tmi.twitch.tv ROOMSTATE #chan');
    const line = (id, text) => `@badges=;color=#1E90FF;display-name=Anna;emotes=;id=${id};room-id=12345 :anna!anna@x.tmi.twitch.tv PRIVMSG #chan :${text}`;
    await panel.evaluate(x => window.__irc(x), line('e1', 'catJAM peepoHey Mine'));
    const row = p => p.evaluate(() => { const r = [...document.querySelectorAll('#chatFeed .cm')].pop(); return r ? [...r.querySelectorAll('img.m-emote')].map(i => ({ alt:i.alt, host:new URL(i.src).hostname, ok:i.complete && i.naturalWidth > 0 })) : []; });
    check(await until(async () => { const r = await row(panel); return r.length === 3 && r.every(i => i.ok); }, 15000), 'three emotes in the panel feed, loaded', await row(panel));
    eq((await row(panel)).map(i => [i.alt, i.host]), [['catJAM', '127.0.0.1'], ['peepoHey', '127.0.0.1'], ['Mine', '127.0.0.1']], 'all from the Host, the uploaded one too');
    await panel.click('[data-tab=add]'); await panel.click('#addChatFeed');
    await panel.evaluate(() => { const e = state.els.find(x => x.type === 'chat'); beginChange(); e.chan = 'chan'; commit(); });
    check(await until(() => widget.evaluate(() => !!window.__irc && !!document.querySelector('.chat'))), 'the stream has its chat');
    await sleep(500);
    await widget.evaluate(x => window.__irc(x), '@emote-only=0;room-id=12345 :tmi.twitch.tv ROOMSTATE #chan');
    check(await until(() => widget.evaluate(() => !!ThirdEmotes.sets.get('stv:12345')?.map && !!ThirdEmotes.mine)), 'the widget has the sets');
    const before = blocked.length;
    await widget.evaluate(x => window.__irc(x), line('e2', 'catJAM peepoHey Mine'));
    const chat = () => widget.evaluate(() => [...[...document.querySelectorAll('.chat .cl')].pop()?.querySelectorAll('img.m-emote') || []].map(i => [i.alt, new URL(i.src).hostname, i.complete && i.naturalWidth > 0]));
    check(await until(async () => { const r = await chat(); return r.length === 3 && r.every(i => i[2]); }, 10000), 'three emotes in the chat on stream', await chat());
    eq((await chat()).map(i => i[1]), ['localhost', 'localhost', 'localhost'], 'from the Host on this computer');
    eq(blocked.length, before, 'the widget did not even try the providers');
    // a message put on stream
    await panel.click('[data-tab=chat]');
    await panel.evaluate(() => [...document.querySelectorAll('#chatFeed .cm')].find(r => r.dataset.id === 'e1').click());
    const msg = () => widget.evaluate(() => [...document.querySelectorAll('.msg img.m-emote')].filter(i => i.complete && i.naturalWidth > 0).map(i => i.alt));
    check(await until(async () => (await msg()).length === 3, 10000), 'the message on stream shows them, the uploaded one included', await msg());
    // deleting the upload takes it away from both
    await host.api('/api/emotes/delete', { all:true });
    check(await until(() => widget.evaluate(() => !ThirdEmotes.mine)) && await until(() => panel.evaluate(() => !ThirdEmotes.mine)), 'deleted in the Host: both learn it at once');
  });

  await step('the moderators\' door closed: no emotes for outsiders; a new code changes the token', async () => {
    const t = await token() || (await (async () => { await until(token); return token(); })());
    await host.api('/api/code/new', {});
    eq((await get(`${mod}/emotes/set/stv/g?t=${t}`)).code, 401, 'the old token stops working with the old password');
    await host.api('/api/mods', { on:false });
    eq((await get(`${mod}/emotes/set/stv/g?t=${t}`)).code, 503, 'closed entrance');
    await host.api('/api/mods', { on:true });
  });

  await step('the moderators\' port: a flood of requests from one address is cut off', async () => {
    const { data, pass } = await host.code();   // the pass as the Host makes it: of the current room and moderator code
    const t = require('crypto').createHmac('sha256', pass).update('emotes:' + data.room).digest('base64url').slice(0, 32);
    const url = `${mod}/emotes/img/stv/${ID.g}?t=${t}`, codes = {};
    for(let i = 0; i < 40; i++) for(const r of await Promise.all(Array.from({ length:50 }, () => get(url)))) codes[r.code] = (codes[r.code] || 0) + 1;
    check(codes[200] >= 1400 && codes[429] > 0, 'the first 1500 go through, then «too many requests»', codes);
    eq((await get(`${local}/emotes/img/stv/${ID.g}`)).code, 200, 'the stream on this computer is not limited');
  });

  await S.close(); upstream.close(); await T.closeBrowser();
  // the blocked requests are the point of one step
  for(let i = T.pageErrors.length - 1; i >= 0; i--) if(/ERR_|blocked|Failed to load/i.test(T.pageErrors[i])) T.pageErrors.splice(i, 1);
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
