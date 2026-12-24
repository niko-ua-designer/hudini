// The Host's data folder across versions: a real folder made by the Host of an older release, opened by the current Host, then
// by the older one again, then by the current one once more. Nothing in it may be lost on the way.
// The older sources lie in temp/compat/host-<tag>/ (git archive <tag> + npm ci in server/); without them the test is skipped.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), https = require('https'), crypto = require('crypto');
const mqtt = require('mqtt');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

const PORT = T.PORTS.host + 60, NOW = T.ROOT + '/server';
const oldServer = tag => path.join(T.ROOT, 'temp/compat', 'host-' + tag, 'server');
const PNG = fs.readFileSync(path.join(__dirname, 'fixtures/img.png'));
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const dirOf = (dir, f) => path.join(dir, f);

async function start(dir, server){
  process.env.HUDINI_TEST_SERVER_DIR = server;
  const host = T.startHost({ OVERLAY_HOST_DIR: dir, OVERLAY_PORT: String(PORT), OVERLAY_SITE: 'off' });
  if(!await host.ready()) throw new Error('no start: ' + host.log().slice(-800));
  await until(async () => (await host.api('/api/status')).room, 5000);
  return host;
}
const request = (host, pass, method, p, body) => new Promise((ok, no) => {
  const r = https.request({ host: '127.0.0.1', port: host.modPort, path: p, method, rejectUnauthorized: false, headers: { authorization: 'Bearer ' + pass } },
    res => { const b = []; res.on('data', d => b.push(d)); res.on('end', () => ok({ status: res.statusCode, body: Buffer.concat(b) })); });
  r.on('error', no); r.end(body);
});
// A moderator who joined with the code `code`: signs with the room key and pins the certificate, like the panel
async function moderator(host, code){
  const key = await crypto.subtle.importKey('raw', Buffer.from(code.k, 'base64url'), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const sign = await crypto.subtle.importKey('jwk', code.s, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const base = 'stream-overlay/v1/' + code.room, got = {};
  const c = mqtt.connect(`wss://127.0.0.1:${host.modPort}/mqtt`, { username: 'mod', password: code.pass, rejectUnauthorized: false, reconnectPeriod: 0, clientId: 'compat' + crypto.randomBytes(4).toString('hex') });
  await new Promise((ok, no) => { c.once('connect', ok); c.once('error', no); c.once('close', () => no(new Error('closed'))); });
  c.on('message', async (topic, b) => {
    const off = b[1] === 1 ? 78 : 14;
    try{ got[topic.slice(base.length + 1)] = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(2, 14) }, key, b.subarray(off)))); }catch{}
  });
  await new Promise(ok => c.subscribe(base + '/#', ok)); await new Promise(ok => c.subscribe(['state', 'host', 'perms', 'cs2series', 'info'].map(x => base + '/' + x), ok));
  return { got, close: () => new Promise(ok => c.end(true, {}, ok)), async send(kind, obj, retain){
    const iv = crypto.randomBytes(12), ct = Buffer.from(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, Buffer.from(JSON.stringify(obj))));
    const sig = Buffer.from(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, sign, Buffer.concat([iv, ct])));
    await new Promise((ok, no) => c.publish(`${base}/${kind}`, Buffer.concat([Buffer.from([1, 1]), iv, sig, ct]), { qos: 1, retain: !!retain }, e => e ? no(e) : ok()));
  } };
}
const gsi = (host, dir, round, phase, score, dmg, kills) => fetch(`http://127.0.0.1:${host.port}/gsi`, { method: 'POST', body: JSON.stringify({ auth: { token: json(dirOf(dir, 'overlay-host.json')).gsiToken },
  provider: { steamid: '111' }, map: { name: 'de_dust2', mode: 'competitive', round, phase: 'live', team_ct: { score: score[0] }, team_t: { score: score[1] } }, round: { phase },
  player: { steamid: '111', name: 'me', team: 'CT', state: { health: 100, round_kills: kills, round_killhs: kills, round_totaldmg: dmg }, match_stats: { kills: 0, deaths: 0, assists: 0 } } }) });
const SERIES = { op: 'edit', bo: 5, names: { a: 'NAVI', b: 'G2' }, maps: [{ map: 'de_mirage', a: { name: 'NAVI', score: 13 }, b: { name: 'G2', score: 7 }, win: 'a' }] };
const screen = (vol, t = Date.now(), spinAt = 0) => ({ t, vol, els: [{ id: 'el1', type: 'text', text: 'hello' }, ...(spinAt ? [{ id: 'w1', type: 'roulette', view: 'wheel', mode: 'prizes', spinAt, viewer: 'lucky_one', win: 0, segs: [{ n: 'Knife' }] }] : [])] });

async function route(tag){
  const old = oldServer(tag), beta = tag.includes('-');
  if(!fs.existsSync(path.join(old, 'node_modules'))) return console.log('- skipped: no sources of ' + tag);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudini-compat-'));
  const cfg = () => json(dirOf(dir, 'overlay-host.json'));
  let host = null, code, before, link;
  const spun = Date.now() - 5 * 3600e3;

  // everything a moderator and the streamer had before must answer the same way
  const same = async who => {
    const c = await host.code(), st = await host.api('/api/status'), f = cfg();
    eq([c.data.room, c.data.k, c.data.p, c.data.s, c.data.pass, c.data.fp], [code.room, code.k, code.p, code.s, code.pass, code.fp], who + ': the same moderator code (room, keys, password, certificate)');
    eq(st.obsLink, link, who + ': the same OBS link');
    eq(st.limits, { fileMB: 55, totalMB: 777, files: 44 }, who + ': file limits');
    eq([st.extAddr, st.modsOn, st.perms.web, st.perms.cam, st.ctl.off, st.ctl.hideIds], [before.extAddr, true, false, true, before.ctl.off, ['el1']], who + ': address, permissions, switches, hidden elements');
    eq([f.gsiToken, f.autoUpdate, f.name], [before.cfg.gsiToken, false, before.cfg.name], who + ': CS2 token, automatic updates off, name');
    eq([!!st.roomNotice, !!st.cfNotice], [false, false], who + ': no notice about a new room');
    eq(st.storage.roomFiles, 2, who + ': two moderator files');
    const r = await request(host, code.pass, 'GET', '/files/abcdefgh0001');
    check(r.status === 200 && r.body.equals(PNG), who + ': a file opens with the old password', r.status);
    const w = await fetch(`http://localhost:${host.port}/files/abcdefgh0001?room=${code.room}`);
    eq(w.status, 200, who + ': and for the widget');
    const m = await moderator(host, code);
    try{
      check(await until(() => m.got.cs2series && m.got.perms, 5000), who + ': the moderator joins with the old code', Object.keys(m.got));
      eq([m.got.cs2series?.bo, m.got.cs2series?.a, m.got.cs2series?.maps?.length], [5, { name: 'NAVI', w: 1 }, 1], who + ': CS2 series');
    }finally{ await m.close(); }
    eq(json(dirOf(dir, 'cs2-stats.json')).stats['111'].dmg, before.stats.stats['111'].dmg, who + ': CS2 stats on disk');
    if(beta){
      eq(st.channel, 'etsuitoku', who + ': Twitch channel');
      eq([st.ui.sounds, st.ui.tourDone], [true, true], who + ': window state');
      eq((await host.api('/api/emotes')).list.map(e => e.code), ['myEmote'], who + ': uploaded emotes');
      eq(f.notify, before.cfg.notify, who + ': notifications');
      eq(json(dirOf(dir, 'files-keep.json')).panels, before.keep.panels, who + ': file lists of the panels');
    }
    check(!/damaged|cannot be read|created a new room|crash/i.test(host.log()), who + ': a clean log', host.log().slice(-600));
    return st;
  };

  try{
    await step(tag + ': a folder with real data', async () => {
      host = await start(dir, old);
      eq((await host.api('/api/status')).version, tag.slice(1), 'the older Host runs');
      await host.api('/api/limits', { fileMB: 55, totalMB: 777, files: 44 });
      await host.api('/api/extaddr', { addr: 'my.example.org:7778' });
      await host.api('/api/perms', { perms: { web: false, cam: true } });
      await host.api('/api/control', { action: 'hideel', key: 'el1', on: true });
      await host.api('/api/control', { action: 'off', key: 'sound', on: true });
      await host.api('/api/update/auto', { auto: false });
      if(beta){
        await host.api('/api/channel', { channel: 'https://twitch.tv/etsuitoku' });
        await host.api('/api/ui', { sounds: true, tourDone: true, seenWhatsNew: true });
        const up = await fetch(`${host.admin}/api/emotes/upload?name=myEmote.png`, { method: 'POST', headers: { 'x-hudini-token': host.token, origin: host.admin }, body: PNG });
        check(up.ok, 'emote uploaded', up.status);
      }
      code = (await host.code()).data;
      const { pass } = await host.api('/api/code'); code.pass ??= pass;
      for(const id of ['abcdefgh0001', 'abcdefgh0002']) eq((await request(host, code.pass, 'PUT', `/files/${id}?part=0&last=1`, PNG)).status, 200, 'file uploaded');
      if(beta) await request(host, code.pass, 'POST', '/files/keep', JSON.stringify({ id: 'panelpanel01', keep: ['abcdefgh0001', 'abcdefgh0002'] }));
      const m = await moderator(host, code);
      await m.send('cs2cmd', { ...SERIES, t: Date.now() });
      await m.send('state', screen(35, Date.now(), spun), true);
      await until(() => m.got.cs2series?.bo === 5, 4000);
      await m.close();
      await gsi(host, dir, 0, 'live', [0, 0], 80, 2); await gsi(host, dir, 0, 'over', [1, 0], 80, 2);
      await sleep(2600);
      before = { ...await host.api('/api/status'), cfg: cfg(), stats: json(dirOf(dir, 'cs2-stats.json')), keep: beta ? json(dirOf(dir, 'files-keep.json')) : null };
      link = before.obsLink;
      eq(before.stats.stats['111'].dmg, { 0: 80 }, 'CS2 stats are written');
      await host.stop();
    });
    await step(tag + ' → current', async () => {
      host = await start(dir, NOW);
      const st = await same('after the update');
      eq([st.ctl.hidden, st.ctl.paused, st.ctl.modVol], [false, false, 100], 'the new settings start neutral');
      await gsi(host, dir, 1, 'live', [1, 0], 0, 0); await gsi(host, dir, 1, 'over', [1, 1], 60, 1);
      eq((await host.api('/api/status')).cs2.adr, 70, 'ADR goes on in the middle of a match');
      before.stats.stats['111'].dmg = { 0: 80, 1: 60 };
      await sleep(2300);
    });
    await step(tag + ' → current: a giveaway spun 5 hours before the update', async () => {
      const m = await moderator(host, code);
      await m.send('state', screen(35, Date.now(), spun), true);   // the panel reconnects and sends its screen
      await sleep(4500);
      const f = dirOf(dir, 'winners.txt'), txt = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
      check(txt.includes(new Date(spun).toLocaleString('sv-SE') + '\tWheel\tlucky_one'), 'the old result is dated by its spin', txt);
      await host.api('/api/control', { action: 'hide' });
      await host.api('/api/control', { action: 'modvol', value: 40 });
      await m.close(); await sleep(1200); await host.stop();
      check(fs.existsSync(dirOf(dir, 'screen.bin')), 'the screen is kept');
    });
    await step('current → ' + tag, async () => {
      host = await start(dir, old);
      await same('back on the older version');
      // life goes on there: another screen, the overlay shown (it is not hidden in the older one)
      const m = await moderator(host, code);
      await m.send('state', screen(80), true); await m.close();
      console.log('  hidden in the older version: ' + (await host.api('/api/status')).ctl.hidden);
      await host.api('/api/control', { action: 'show' });
      await sleep(300); await host.stop();
    });
    await step(tag + ' → current again', async () => {
      host = await start(dir, NOW);
      const st = await same('the second update');
      const m = await moderator(host, code);
      await until(() => m.got.state, 3000);
      console.log('  FACT screen restored: vol ' + m.got.state?.vol + ' (last sent in the older version: 80); hidden: ' + st.ctl.hidden + '; modVol: ' + st.ctl.modVol);
      await m.close(); await host.stop();
      console.log('  files: ' + fs.readdirSync(dir).join(' '));
    });
  }finally{ await host?.stop(); fs.rmSync(dir, { recursive: true, force: true }); delete process.env.HUDINI_TEST_SERVER_DIR; }
}

(async () => {
  for(const tag of ['v1.1.3', 'v1.2.0-rc.2']) await route(tag);
  process.exit(T.finish());
})();
