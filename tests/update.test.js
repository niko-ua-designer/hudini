// Self-update of Hudini Host: a compiled rc build updates to the stable release from a fake GitHub,
// verifies SHA-256, ignores old host-v tags and v0.x betas, refuses a tampered download, and a stable build ignores rc releases.
// App mode (window and tray, OVERLAY_APP): picks the new Hudini-<os>-<ver>.zip, unpacks every file and relaunches the app.
// The program never restarts by itself: the button installs. Also: auto download off, update channels, rollback to the last stable.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync, spawn } = require('child_process');
const T = require('./lib');
const { step, check, eq, until } = T;
const HOST = path.join(T.ROOT, 'server');
const ASSET = { linux:'HudiniHost-linux', darwin: os.arch() === 'arm64' ? 'HudiniHost-mac-arm64' : 'HudiniHost-mac-intel', win32:'HudiniHost-windows.exe' }[process.platform];

// Test signing key: builds get its public half instead of the real one, the fake GitHub signs with the private half
const KEYS = crypto.generateKeyPairSync('ed25519');
const PUB = KEYS.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
const signFor = (ver, sums) => crypto.sign(null, Buffer.from(`hudini-update\n${ver}\n${sums}`), KEYS.privateKey).toString('base64');
// the builds also know a key for the site files: it must not sign updates
const SITE_KEYS = crypto.generateKeyPairSync('ed25519');
const SITE_PUB = SITE_KEYS.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
function build(version, out){
  const src = fs.readFileSync(path.join(HOST, 'server.js'), 'utf8').replace(/^const VERSION = '[^']+';/m, `const VERSION = '${version}';`)
    .replace(/^const UPDATE_KEY = '[^']*';/m, `const UPDATE_KEY = '${PUB}';`).replace(/^const SITE_KEY = '[^']*';/m, `const SITE_KEY = '${SITE_PUB}';`);
  if(!src.includes(PUB) || !src.includes(SITE_PUB)) throw new Error('signing keys not found in server.js');
  const tmp = path.join(HOST, `.update-test-${version}.js`);
  fs.writeFileSync(tmp, src);
  try{ execFileSync('bun', ['build', '--compile', tmp, '--outfile', out], { cwd: HOST, stdio: 'pipe' }); }
  finally{ fs.rmSync(tmp, { force: true }); }
}
function crc32(data){
  let x = 0xFFFFFFFF;
  for(const b of data){ x ^= b; for(let k = 0; k < 8; k++) x = x & 1 ? 0xEDB88320 ^ (x >>> 1) : x >>> 1; }
  return (x ^ 0xFFFFFFFF) >>> 0;
}
// Minimal stored zip. entries: [{ name, data?, mode? }]; a name ending in / is a folder; mode = unix permissions
function zipMany(entries){
  const loc = [], cen = []; let off = 0;
  for(const e of entries){
    const data = e.data || Buffer.alloc(0), nameB = Buffer.from(e.name), crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nameB.length, 26);
    const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(e.mode ? (3 << 8) | 20 : 20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(data.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(nameB.length, 28);
    if(e.mode) cd.writeUInt32LE(((e.name.endsWith('/') ? 0o040000 : 0o100000) | e.mode) * 65536 >>> 0, 38);
    cd.writeUInt32LE(off, 42);
    loc.push(lh, nameB, data); cen.push(cd, nameB); off += 30 + nameB.length + data.length;
  }
  const cdBuf = Buffer.concat(cen);
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10); eocd.writeUInt32LE(cdBuf.length, 12); eocd.writeUInt32LE(off, 16);
  return Buffer.concat([...loc, cdBuf, eocd]);
}
const zipOne = (file, name) => zipMany([{ name, data: fs.readFileSync(file) }]);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudini-upd-'));
  const rel = path.join(dir, 'rel'), app = path.join(dir, 'app'); fs.mkdirSync(rel); fs.mkdirSync(app);
  console.log('building two Host versions (takes a little while)…');
  build('1.0.0-rc.1', path.join(app, ASSET));
  build('1.0.0', path.join(rel, ASSET));
  const zip = zipOne(path.join(rel, ASSET), 'Hudini/' + ASSET);   // same layout as the portable release zip
  fs.writeFileSync(path.join(rel, ASSET + '.zip'), zip);
  // Release layout of the app (window and tray), as .github/workflows/host.yml builds it: HudiniHost-<os>-<version>.zip
  // (windows | linux | one universal mac archive), folder «HudiniHost/» with several files
  const APP_OS = { win32:'windows', linux:'linux', darwin:'mac' }[process.platform];   // real asset names: HudiniHost-{windows,linux,mac}-<ver>.zip
  const APP_ZIP = `HudiniHost-${APP_OS}-1.0.zip`;
  const newServer = fs.readFileSync(path.join(rel, ASSET));
  const fakeApp = '#!/bin/sh\necho "$@" > "$(dirname "$0")/launched.txt"\n';   // the new «app»: records how it was started
  const appZip = zipMany([
    { name: 'HudiniHost/', mode: 0o755 },
    { name: 'HudiniHost/Hudini', data: Buffer.from(fakeApp), mode: 0o755 },
    { name: 'HudiniHost/hudini-server', data: newServer },   // no unix mode: made executable by name
    { name: 'HudiniHost/README.txt', data: Buffer.from('new readme') },
    { name: 'HudiniHost/data/' },
    { name: 'HudiniHost/data/overlay-host.json', data: Buffer.from('{"modPass":"from-zip"}') },
  ]);
  fs.writeFileSync(path.join(rel, APP_ZIP), appZip);
  const sha = b => crypto.createHash('sha256').update(b).digest('hex');
  let sums = sha(zip) + '  ' + ASSET + '.zip\n' + sha(appZip) + '  ' + APP_ZIP + '\n';
  let slowZip = 0;   // ms before a zip is sent
  let list = [], sigVer = '1.0.0', sigMode = 'ok';   // sigMode: ok | bad (signed by another key) | site (by the key of the site files) | none
  const HPORT = T.PORTS.host + 40, port = T.PORTS.web + 30, url = f => `http://localhost:${port}/${f}`;
  const assets = [{ name: APP_ZIP, browser_download_url: url(APP_ZIP) }, { name: ASSET + '.zip', browser_download_url: url(ASSET + '.zip') }, { name: 'SHA256SUMS.txt', browser_download_url: url('SHA256SUMS.txt') }, { name: 'SHA256SUMS.txt.sig', browser_download_url: url('SHA256SUMS.txt.sig') }];
  // the app-mode install starts from the same rc build
  const inst = path.join(dir, 'Hudini'); fs.mkdirSync(path.join(inst, 'data'), { recursive: true });
  fs.copyFileSync(path.join(app, ASSET), path.join(inst, 'hudini-server')); fs.chmodSync(path.join(inst, 'hudini-server'), 0o755);
  fs.writeFileSync(path.join(inst, 'Hudini'), '#!/bin/sh\necho old app\n', { mode: 0o755 });
  fs.writeFileSync(path.join(inst, 'README.txt'), 'old readme');
  let serve = null;   // a step's own answer to a request; returns true when it has taken it
  const srv = http.createServer((q, s) => {
    if(serve?.(q, s)) return;
    if(q.url === '/releases'){ s.setHeader('content-type', 'application/json'); return s.end(JSON.stringify(list)); }
    if(q.url === '/SHA256SUMS.txt') return s.end(sums);
    if(q.url === '/SHA256SUMS.txt.sig'){
      if(sigMode === 'none'){ s.statusCode = 404; return s.end(); }
      if(sigMode === 'bad') return s.end(crypto.sign(null, Buffer.from(`hudini-update\n${sigVer}\n${sums}`), crypto.generateKeyPairSync('ed25519').privateKey).toString('base64'));
      if(sigMode === 'site') return s.end(crypto.sign(null, Buffer.from(`hudini-update\n${sigVer}\n${sums}`), SITE_KEYS.privateKey).toString('base64'));
      return s.end(signFor(sigVer, sums));
    }
    const f = path.join(rel, q.url.slice(1)); if(fs.existsSync(f)){ const body = fs.readFileSync(f); return void setTimeout(() => s.end(body), f.endsWith('.zip') ? slowZip : 0); } s.statusCode = 404; s.end();
  });
  await new Promise(r => srv.listen(port, r));
  const env = { ...process.env, OVERLAY_RELEASES_API: url('releases'), OVERLAY_NO_OPEN: '1', OVERLAY_ADMIN_TOKEN: T.ADMIN_TOKEN, OVERLAY_SITE: 'off', OVERLAY_PORT: String(HPORT) };
  const status = async () => { try{ return await (await fetch(`http://127.0.0.1:${HPORT}/api/status`, { headers: { 'x-hudini-token': T.ADMIN_TOKEN } })).json(); }catch{ return null; } };
  const run = () => { const p = spawn(path.join(app, ASSET), [], { cwd: app, env, detached: true }); p.unref(); return p; };
  const post = async (p, body = {}) => {
    const r = await fetch(`http://127.0.0.1:${HPORT}${p}`, { method: 'POST', body: JSON.stringify(body), headers: { 'x-hudini-token': T.ADMIN_TOKEN, 'content-type': 'application/json', origin: `http://127.0.0.1:${HPORT}` } });
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  const stateIs = (state, ms = 30000) => until(async () => { const x = await status(); return x && x.upd.state === state && x; }, ms);
  const cfgFile = path.join(app, 'data', 'overlay-host.json'), cfg = () => JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  const stopAll = async () => { const s = await status(); if(!s) return; try{ execFileSync('pkill', ['-f', path.join(app, ASSET)]); }catch{} await until(async () => !(await status()), 5000); };

  await step('legacy standalone build picks the old one-file asset', async () => {
    list = [{ tag_name: 'site-manifest', prerelease: true, assets }, { tag_name: 'host-v1.4.0', assets }, { tag_name: 'v1.0.0', assets }, { tag_name: 'v0.9.0', assets }, { tag_name: 'v0.5.0', prerelease: true, assets }, { tag_name: 'v1.1.0', draft: true, assets }];
    fs.writeFileSync(path.join(app, 'overlay-host.json'), JSON.stringify({ modPass: 'legacy-pass-123' }));   // settings of a pre-1.0 install
    run();
    const r = await stateIs('ready');
    eq(r && [r.version, r.upd.latest, r.upd.ready, r.upd.channel, r.upd.kind], ['1.0.0-rc.1', '1.0.0', true, 'beta', 'version'], 'rc build downloaded 1.0.0 (site-manifest, old host-v1.4.0 and drafts ignored, new-style app zip ignored)');
    await T.sleep(7000);   // nothing is connected: older builds restarted by themselves here
    eq((await status())?.version, '1.0.0-rc.1', 'does not restart by itself');
    eq((await post('/api/update/apply')).status, 200, 'the button');
    const s = await until(async () => { const x = await status(); return x?.version === '1.0.0' && x; }, 30000);
    check(!!s, 'restarted as 1.0.0');
    check(s && s.standalone === true && s.app === false, 'status says: standalone build without window');
    check(!fs.existsSync(path.join(app, ASSET + '.new')), 'no leftover .new file');
    const cfg = path.join(app, 'data', 'overlay-host.json');
    check(fs.existsSync(cfg) && JSON.parse(fs.readFileSync(cfg, 'utf8')).modPass === 'legacy-pass-123' && !fs.existsSync(path.join(app, 'overlay-host.json')), 'portable: old settings moved into data/');
    await stopAll();
  });

  await step('channels: a beta user stays on beta, the stable channel ignores rc releases', async () => {
    list = [{ tag_name: 'v1.0.1-rc.1', prerelease: true, assets }, { tag_name: 'v1.0.0', assets }];
    sigVer = '1.0.1-rc.1';
    run();
    let s = await stateIs('ready');
    eq(s && [s.version, s.upd.channel, s.upd.latest, s.upd.kind], ['1.0.0', 'beta', '1.0.1-rc.1', 'beta'], 'came from rc: still the beta channel, the next rc is offered');
    eq((await post('/api/update/channel', { channel: 'nightly' })).status, 400, 'unknown channel refused');
    eq((await post('/api/update/channel', { channel: 'stable' })).status, 200, 'switched to stable');
    s = await stateIs('latest');
    eq(s && [s.upd.channel, s.upd.ready, s.upd.kind, s.upd.rollback], ['stable', false, null, null], 'the downloaded rc is dropped, nothing to roll back to');
    eq((await post('/api/update/apply')).status, 400, 'nothing to install');
    await stopAll();
    run();
    s = await stateIs('latest');
    eq(s && [s.version, s.upd.channel], ['1.0.0', 'stable'], 'the choice is kept; rc not offered');
    slowZip = 4000;
    await post('/api/update/channel', { channel: 'beta' });
    check(await stateIs('downloading'), 'back on beta: downloading the rc');
    await post('/api/update/channel', { channel: 'stable' });
    s = await stateIs('latest');
    await T.sleep(1000);
    eq(s && [(await status()).upd.ready, (await post('/api/update/apply')).status], [false, 400], 'a download that finishes after leaving the channel is not kept');
    slowZip = 0;
    await stopAll();
    sigVer = '1.0.0';
  });

  await step('release with a wrong or missing signature is refused', async () => {
    build('0.9.0', path.join(app, ASSET));   // an older build again
    list = [{ tag_name: 'v1.0.0', assets }];
    for(const [mode, re] of [['bad', /подпись/], ['site', /подпись/], ['none', /подпис/]]){
      sigMode = mode;
      run();
      const s = await until(async () => { const x = await status(); return x && x.upd.state === 'error' && x; }, 20000);
      check(s && re.test(s.upd.err), `${mode} signature refused: ` + (s && s.upd.err));
      eq(s && s.version, '0.9.0', 'kept running the old version');
      await stopAll();
    }
    sigMode = 'ok';
    sigVer = '0.9.1';   // a valid signature, but for another version (old release under a new tag)
    run();
    const s = await until(async () => { const x = await status(); return x && x.upd.state === 'error' && x; }, 20000);
    check(s && /подпись/.test(s.upd.err), 'signature for another version refused: ' + (s && s.upd.err));
    await stopAll();
    sigVer = '1.0.0';
  });

  await step('tampered download is refused', async () => {
    build('0.9.0', path.join(app, ASSET));   // an older build again
    list = [{ tag_name: 'v1.0.0', assets }];
    sums = '0'.repeat(64) + '  ' + ASSET + '.zip\n';
    run();
    const s = await until(async () => { const x = await status(); return x && x.upd.state === 'error' && x; }, 20000);
    check(s && /контрольная сумма/.test(s.upd.err), 'checksum mismatch reported: ' + (s && s.upd.err));
    eq(s && s.version, '0.9.0', 'kept running the old version');
    await stopAll();
  });

  await step('standalone: a file that cannot be replaced leaves the old version running', async () => {
    sums = sha(zip) + '  ' + ASSET + '.zip\n' + sha(appZip) + '  ' + APP_ZIP + '\n';
    const blocker = path.join(app, ASSET + '.old'); fs.mkdirSync(path.join(blocker, 'x'), { recursive: true });   // rename onto it fails
    run();
    check(await stateIs('ready'), 'downloaded');
    await post('/api/update/apply');
    const s = await stateIs('error', 20000);
    check(s && /не смог заменить программу/.test(s.upd.err), 'error reported: ' + (s && s.upd.err));
    eq(s && s.version, '0.9.0', 'kept running the old version');
    check(fs.existsSync(path.join(app, ASSET)), 'program file still in place');
    await stopAll();
    fs.rmSync(blocker, { recursive: true, force: true });
  });

  // versions for the next steps
  const v101 = path.join(dir, 'host-1.0.1'), v101rc = path.join(dir, 'host-1.0.1-rc.1');
  build('1.0.1', v101); build('1.0.1-rc.1', v101rc);
  const install = file => { fs.copyFileSync(file, path.join(app, ASSET)); fs.chmodSync(path.join(app, ASSET), 0o755); };
  const setCfg = extra => fs.writeFileSync(cfgFile, JSON.stringify({ ...cfg(), ...extra }));
  const release = (ver, body, file) => {   // a release of its own: zip, sums and signature for that version
    const zipName = ASSET + '.zip', own = zipOne(file, 'Hudini/' + ASSET);
    fs.writeFileSync(path.join(rel, zipName), own); sums = sha(own) + '  ' + zipName + '\n'; sigVer = ver;
    return { tag_name: 'v' + ver, prerelease: ver.includes('-'), body, assets };
  };

  await step('auto download off: the check only reports, the button downloads and installs', async () => {
    install(path.join(rel, ASSET)); setCfg({ autoUpdate: false, channel: 'stable' });
    const body = ['**EN:** intro', '', "## What's new", '', '**EN**', '- Fixed <b>one</b> thing', '', '**RU**', '- Исправлено', '', 'Website: https://x.y'].join('\r\n');
    list = [release('1.0.1', body, v101)];
    run();
    let s = await stateIs('available');
    eq(s && [s.upd.latest, s.upd.ready, s.upd.auto, s.upd.kind], ['1.0.1', false, false, 'hotfix'], 'reported, not downloaded');
    check(!fs.existsSync(path.join(app, ASSET + '.new')), 'no file downloaded');
    eq(s && s.upd.notes, { ver: '1.0.1', sections: [{ title: '', items: ['Fixed <b>one</b> thing'] }] }, 'notes from the release text');
    const ru = await (await fetch(`http://127.0.0.1:${HPORT}/api/status`, { headers: { 'x-hudini-token': T.ADMIN_TOKEN, 'x-hudini-lang': 'ru' } })).json();
    eq(ru.upd.notes?.sections[0].items, ['Исправлено'], 'in the language of the window');
    await T.sleep(6000);
    eq((await status())?.version, '1.0.0', 'waits for the button');
    eq((await post('/api/update/apply')).status, 200, 'the button');
    s = await until(async () => { const x = await status(); return x?.version === '1.0.1' && x; }, 30000);
    check(!!s, 'downloaded, verified and restarted as 1.0.1');
    await stopAll();
    setCfg({ autoUpdate: true });
  });

  await step('while the stream is live: apply and rollback need confirm, also when it starts during the download', async () => {
    install(path.join(rel, ASSET)); setCfg({ autoUpdate: false, channel: 'stable' });
    list = [release('1.0.1', '', v101)];
    run();
    let s = await stateIs('available');
    const w = T.fakeWidget(HPORT, s.obsLink, null);
    check(await until(async () => (await status())?.live === 'unknown'), 'a widget that does not know');
    let r = await post('/api/update/apply');
    eq([r.status, r.code, r.action, r.live, r.download], [409, 'confirm', 'apply', 'unknown', true], 'unknown: asked');
    w.set(true);
    check(await until(async () => (await status())?.live === 'on'), 'live');
    r = await post('/api/update/apply', { confirm: 'yes' });
    eq([r.status, r.live], [409, 'on'], 'only confirm: true counts');
    await T.sleep(1000);
    eq((await status()).upd.state, 'available', 'nothing started');
    w.set(false);
    check(await until(async () => (await status())?.live === 'off'), 'the stream ended');
    slowZip = 2500;
    eq((await post('/api/update/apply')).status, 200, 'not streaming: as before');
    check(await stateIs('downloading'), 'downloading');
    w.set(true);   // the stream starts while the file is on its way
    s = await until(async () => { const x = await status(); return x?.upd.held && x; }, 20000);
    eq(s && [s.version, s.upd.state, s.upd.held.action, s.upd.held.live, s.upd.held.download], ['1.0.0', 'ready', 'apply', 'on', false], 'downloaded but held, not restarted');
    await T.sleep(1500);
    eq((await status())?.version, '1.0.0', 'still running');
    eq((await post('/api/update/apply')).status, 409, 'asking again without confirm');
    eq((await post('/api/update/apply', { confirm: true })).status, 200, 'confirmed');
    check(await until(async () => (await status())?.version === '1.0.1', 30000), 'restarted as 1.0.1');
    await stopAll(); w.stop(); slowZip = 0;

    install(v101); list = [release('1.0.0', '', path.join(rel, ASSET))];
    run();
    s = await until(async () => { const x = await status(); return x?.upd.rollback && x.upd.state === 'latest' && x; }, 20000);
    const w2 = T.fakeWidget(HPORT, s.obsLink, true);
    check(await until(async () => (await status())?.live === 'on'), 'live');
    const copy = path.join(app, 'data', 'overlay-host.before-rollback-1.0.1.json'); fs.rmSync(copy, { force: true });
    r = await post('/api/update/rollback');
    eq([r.status, r.code, r.action, r.live, r.ver], [409, 'confirm', 'rollback', 'on', '1.0.0'], 'rollback while live: asked');
    await T.sleep(1000);
    check(!fs.existsSync(copy) && (await status()).version === '1.0.1', 'nothing happened');
    eq((await post('/api/update/rollback', { confirm: true })).status, 200, 'confirmed');
    check(await until(async () => (await status())?.version === '1.0.0', 30000), 'rolled back');
    await stopAll(); w2.stop();
    setCfg({ autoUpdate: true });
  });

  await step('rollback: offered on stable only, never installed without the request', async () => {
    install(v101); setCfg({ channel: 'beta', ui: { sounds: true, tourDone: true, seenVer: '1.0.1' } });
    list = [release('1.0.0', '', path.join(rel, ASSET)), { tag_name: 'v0.9.0', assets }];
    run();
    let s = await stateIs('latest');
    eq(s && s.upd.rollback, null, 'beta channel: no rollback');
    eq((await post('/api/update/rollback')).status, 400, 'and the request is refused');
    await post('/api/update/channel', { channel: 'stable' });
    s = await until(async () => { const x = await status(); return x?.upd.rollback && x.upd.state === 'latest' && x; }, 20000);
    eq(s && [s.upd.rollback, s.upd.ready, s.upd.kind], [{ ver: '1.0.0' }, false, null], 'stable channel: the newest stable may be rolled back to');
    eq((await post('/api/update/apply')).status, 400, '«update» does not install an older version');
    await post('/api/update/check'); await T.sleep(2000);
    eq([(await status())?.version, fs.existsSync(path.join(app, ASSET + '.new'))], ['1.0.1', false], 'checks neither download nor install it');

    sigVer = '0.9.0';   // signed for another version
    eq((await post('/api/update/rollback')).status, 200, 'requested');
    s = await stateIs('error', 20000);
    check(s && /подпись/.test(s.upd.err) && s.version === '1.0.1', 'a wrong signature refuses the rollback: ' + (s && s.upd.err));
    eq(cfg().ui.seenVer, '1.0.1', 'settings unchanged');
    sigVer = '1.0.0';
    await post('/api/update/check'); await stateIs('latest');
    for(const action of ['hide', 'pause']) await post('/api/control', { action });
    const before = cfg(), copy = path.join(app, 'data', 'overlay-host.before-rollback-1.0.1.json');
    eq([before.ctlHidden, before.ctlPaused], [true, true], 'hidden and paused are saved');
    fs.rmSync(copy, { force: true });
    eq((await post('/api/update/rollback')).status, 200, 'requested again');
    s = await until(async () => { const x = await status(); return x?.version === '1.0.0' && x; }, 30000);
    check(!!s, 'restarted as 1.0.0 right after the click');
    check(fs.existsSync(copy) && JSON.parse(fs.readFileSync(copy, 'utf8')).ui.seenVer === '1.0.1', 'the settings were copied first');
    if(process.platform !== 'win32') eq(fs.statSync(copy).mode & 0o777, 0o600, 'the copy is readable by the owner only');
    eq(s && s.ui.whatsNew, null, 'a rollback is not announced as a new version');
    eq([cfg().modPass, cfg().room?.k], [before.modPass, before.room?.k], 'the room keys stay');
    // An old version does not know these two and would keep them, so they are taken out and the pause is handed over as a closed
    // entrance (modsOn). The «old» Host here is built from today's code: it reads the closed entrance as a pause again
    await until(async () => cfg().ctlPaused);
    eq([cfg().ctlHidden, cfg().ctlPaused], [undefined, true], 'no leftover hidden overlay; the moderators are still kept out');
    await stopAll();
  });

  await step('rollback after leaving the beta channel', async () => {
    install(v101rc); setCfg({ channel: undefined });
    list = [release('1.0.0', '', path.join(rel, ASSET))];
    run();
    let s = await stateIs('latest');
    eq(s && [s.upd.channel, s.upd.rollback], ['beta', null], 'an rc build is on beta');
    await post('/api/update/channel', { channel: 'stable' });
    s = await until(async () => { const x = await status(); return x?.upd.rollback && x; }, 20000);
    eq(s && s.upd.rollback, { ver: '1.0.0' }, 'stable: back to the last stable, or wait');
    await stopAll();
    sigVer = '1.0.0'; fs.writeFileSync(path.join(rel, ASSET + '.zip'), zip);
  });

  if(process.platform !== 'win32') await step('app mode: picks Hudini-<os>-<ver>.zip, unpacks all files, relaunches the app', async () => {
    list = [{ tag_name: 'v1.0.0', assets }];
    sums = sha(zip) + '  ' + ASSET + '.zip\n' + sha(appZip) + '  ' + APP_ZIP + '\n';
    fs.writeFileSync(path.join(inst, 'data', 'overlay-host.json'), JSON.stringify({ modPass: 'app-pass-456' }));
    const appEnv = { ...env, OVERLAY_APP: '1', OVERLAY_APP_EXE: path.join(inst, 'Hudini'), OVERLAY_APP_PID: '4242', OVERLAY_HOST_DIR: path.join(inst, 'data') };
    const p = spawn(path.join(inst, 'hudini-server'), [], { cwd: inst, env: appEnv, stdio: ['pipe', 'pipe', 'ignore'] });
    let out = ''; p.stdout.on('data', d => { out += d; });
    check(await until(() => new RegExp(`^READY ${HPORT}$`, 'm').test(out), 10000), 'prints READY <port> for the app');
    p.stdin.write('TRAY 1\nVISIBLE 0\n');   // window hidden in the tray
    const launched = path.join(inst, 'launched.txt');
    check(await until(() => /^UPDATE ready 1\.0\.0$/m.test(out), 30000), 'downloaded');
    await T.sleep(5000);
    check(!fs.existsSync(launched) && !/^RESTART$/m.test(out), 'hidden and idle: still no restart by itself');
    await post('/api/update/apply');
    check(await until(() => fs.existsSync(launched), 30000), 'new app started after the update');
    eq(fs.readFileSync(launched, 'utf8').trim(), '--updated --wait-pid 4242 --minimized', 'app relaunched with wait-pid, stays in the tray');
    check(/^RESTART$/m.test(out), 'told the app to close (RESTART)');
    check(fs.readFileSync(path.join(inst, 'hudini-server')).equals(newServer), 'server replaced from the zip');
    check((fs.statSync(path.join(inst, 'hudini-server')).mode & 0o111) !== 0, 'server is executable');
    eq(fs.readFileSync(path.join(inst, 'README.txt'), 'utf8'), 'new readme', 'README replaced');
    eq(fs.readFileSync(path.join(inst, 'Hudini'), 'utf8'), fakeApp, 'app executable replaced');
    check(fs.existsSync(path.join(inst, 'Hudini.old')) && fs.existsSync(path.join(inst, 'hudini-server.old')), 'old files kept as .old until next start');
    eq(JSON.parse(fs.readFileSync(path.join(inst, 'data', 'overlay-host.json'), 'utf8')).modPass, 'app-pass-456', 'data/ from the zip does not overwrite settings');
    check(!fs.existsSync(path.join(inst, 'data', 'update')), 'staging folder removed');
    check(await until(() => p.exitCode !== null, 5000), 'old server exited');
  });

  if(process.platform !== 'win32') await step('app mode: cleans .old files, exits when the app closes stdin', async () => {
    const appEnv = { ...env, OVERLAY_APP: '1', OVERLAY_APP_EXE: path.join(inst, 'Hudini'), OVERLAY_HOST_DIR: path.join(inst, 'data') };
    const p = spawn(path.join(inst, 'hudini-server'), [], { cwd: inst, env: appEnv, stdio: ['pipe', 'pipe', 'ignore'] });
    let out = ''; p.stdout.on('data', d => { out += d; });
    check(await until(() => new RegExp(`^READY ${HPORT}$`, 'm').test(out), 10000), 'new server ready');
    const s = await until(async () => { const x = await status(); return x && x.upd.state === 'latest' && x; }, 15000);
    check(s && s.version === '1.0.0' && s.app === true && s.standalone === false, 'runs 1.0.0 in app mode');
    check(!fs.existsSync(path.join(inst, 'Hudini.old')) && !fs.existsSync(path.join(inst, 'hudini-server.old')), '.old files removed on start');
    p.stdin.end();
    check(await until(() => p.exitCode !== null, 5000), 'exits when stdin closes (no orphan process)');
  });

  if(process.platform !== 'win32') await step('app mode, minimised window while live: asked first, and the new version opens normally', async () => {
    const next = `HudiniHost-${APP_OS}-1.0.1.zip`;
    fs.writeFileSync(path.join(rel, next), zipMany([
      { name: 'HudiniHost/Hudini', data: Buffer.from(fakeApp), mode: 0o755 },
      { name: 'HudiniHost/hudini-server', data: newServer },
    ]));
    list = [{ tag_name: 'v1.0.1', assets: [{ name: next, browser_download_url: url(next) }, ...assets.slice(2)] }];
    sums = sha(fs.readFileSync(path.join(rel, next))) + '  ' + next + '\n'; sigVer = '1.0.1';
    const launched = path.join(inst, 'launched.txt'); fs.rmSync(launched, { force: true });
    const appEnv = { ...env, OVERLAY_APP: '1', OVERLAY_APP_EXE: path.join(inst, 'Hudini'), OVERLAY_APP_PID: '4545', OVERLAY_APP_TOKEN: 'line', OVERLAY_HOST_DIR: path.join(inst, 'data') };
    const p = spawn(path.join(inst, 'hudini-server'), [], { cwd: inst, env: appEnv, stdio: ['pipe', 'pipe', 'ignore'] });
    let out = ''; p.stdout.on('data', d => { out += d; });
    const asked = () => out.split('\n').filter(l => l.startsWith('line CONFIRM ')).map(l => JSON.parse(l.slice(13)));
    p.stdin.write('TRAY 0\nVISIBLE 0\n');   // minimised: out of sight, not in the tray
    check(await until(() => /^line UPDATE ready 1\.0\.1$/m.test(out), 30000), 'downloaded');
    const s = await until(status, 5000);
    const w = T.fakeWidget(HPORT, s.obsLink, true);
    check(await until(async () => (await status())?.live === 'on'), 'the widget says the stream is live');
    p.stdin.write('APPLY\n');
    check(await until(() => asked().length === 1, 5000), 'APPLY while live: the app is asked to confirm');
    eq(asked()[0], { action: 'apply', live: 'on', ver: '1.0.1', download: false }, 'what the question says');
    await T.sleep(1500);
    check(!fs.existsSync(launched) && p.exitCode === null, 'nothing installed');
    p.stdin.write('APPLY confirm\n');
    check(await until(() => fs.existsSync(launched), 30000), 'APPLY confirm installs');
    eq(fs.existsSync(launched) && fs.readFileSync(launched, 'utf8').trim(), '--updated --wait-pid 4545', 'a minimised window does not start --minimized');
    check(await until(() => p.exitCode !== null, 5000), 'old server exited');
    w.stop(); fs.rmSync(launched, { force: true });
    fs.copyFileSync(path.join(app, ASSET), path.join(inst, 'hudini-server'));
    for(const n of fs.readdirSync(inst)) if(/\.old\d*$/.test(n)) fs.rmSync(path.join(inst, n), { recursive: true, force: true });
    fs.writeFileSync(path.join(inst, 'hudini-server'), newServer);
  });

  if(process.platform !== 'win32') await step('moderator role: the update waits for a confirmed APPLY from the app', async () => {
    const next = `HudiniHost-${APP_OS}-1.0.1.zip`;
    fs.writeFileSync(path.join(rel, next), zipMany([
      { name: 'HudiniHost/Hudini', data: Buffer.from(fakeApp), mode: 0o755 },
      { name: 'HudiniHost/hudini-server', data: newServer },
      { name: 'HudiniHost/README.txt', data: Buffer.from('new readme') },
    ]));
    list = [{ tag_name: 'v1.0.1', assets: [{ name: next, browser_download_url: url(next) }, ...assets.slice(2)] }];
    sums = sha(fs.readFileSync(path.join(rel, next))) + '  ' + next + '\n'; sigVer = '1.0.1';
    const launched = path.join(inst, 'launched.txt'); fs.rmSync(launched, { force: true });
    const appEnv = { ...env, OVERLAY_APP: '1', OVERLAY_ROLE: 'mod', OVERLAY_APP_EXE: path.join(inst, 'Hudini'), OVERLAY_APP_PID: '4343', OVERLAY_APP_TOKEN: 'line', OVERLAY_HOST_DIR: path.join(inst, 'data') };
    const p = spawn(path.join(inst, 'hudini-server'), [], { cwd: inst, env: appEnv, stdio: ['pipe', 'pipe', 'ignore'] });
    let out = ''; p.stdout.on('data', d => { out += d; });
    check(await until(() => /^line READY 0$/m.test(out), 10000), 'moderator role ready without ports');
    check(await until(() => /^line UPDATE ready 1\.0\.1$/m.test(out), 30000), 'announces the downloaded update to the app');
    await T.sleep(3000);
    check(!fs.existsSync(launched) && p.exitCode === null && !/^line RESTART$/m.test(out), 'does not restart the app on its own');
    p.stdin.write('APPLY\n');
    check(await until(() => /^line CONFIRM \{"action":"apply","live":"mod"/m.test(out), 5000), 'the moderator role always asks for a confirmation');
    await T.sleep(1500);
    check(!fs.existsSync(launched) && p.exitCode === null, 'nothing installed without it');
    p.stdin.write('APPLY confirm\n');
    check(await until(() => fs.existsSync(launched), 10000), 'APPLY confirm from the app installs it and relaunches');
    eq(fs.existsSync(launched) && fs.readFileSync(launched, 'utf8').trim(), '--updated --wait-pid 4343', 'relaunched with wait-pid');
    check(await until(() => p.exitCode !== null, 5000), 'old server exited');
    fs.rmSync(launched, { force: true });
    for(const n of fs.readdirSync(inst)) if(/\.old\d*$/.test(n)) fs.rmSync(path.join(inst, n), { recursive: true, force: true });
  });

  if(process.platform !== 'win32') await step('moderator role with auto download off: APPLY downloads, then installs', async () => {
    const next = `HudiniHost-${APP_OS}-1.0.1.zip`;
    list = [{ tag_name: 'v1.0.1', assets: [{ name: next, browser_download_url: url(next) }, ...assets.slice(2)] }];
    fs.writeFileSync(path.join(inst, 'hudini-server'), newServer);
    const f = path.join(inst, 'data', 'overlay-host.json'); fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), autoUpdate: false }));
    const launched = path.join(inst, 'launched.txt'); fs.rmSync(launched, { force: true });
    const appEnv = { ...env, OVERLAY_APP: '1', OVERLAY_ROLE: 'mod', OVERLAY_APP_EXE: path.join(inst, 'Hudini'), OVERLAY_APP_PID: '4444', OVERLAY_HOST_DIR: path.join(inst, 'data') };
    const p = spawn(path.join(inst, 'hudini-server'), [], { cwd: inst, env: appEnv, stdio: ['pipe', 'pipe', 'ignore'] });
    let out = ''; p.stdout.on('data', d => { out += d; });
    check(await until(() => /^UPDATE available 1\.0\.1$/m.test(out), 30000), 'tells the app that an update exists');
    check(!fs.existsSync(path.join(inst, 'data', 'update', '1.0.1')), 'not downloaded');
    p.stdin.write('APPLY confirm\n');
    check(await until(() => fs.existsSync(launched), 30000), 'APPLY confirm downloads and installs it');
    check(await until(() => p.exitCode !== null, 5000), 'old server exited');
    fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), autoUpdate: true }));
    fs.rmSync(launched, { force: true });
    for(const n of fs.readdirSync(inst)) if(/\.old\d*$/.test(n)) fs.rmSync(path.join(inst, n), { recursive: true, force: true });
  });

  if(process.platform !== 'win32') await step('app mode: a zip whose symlink points outside the app folder is refused', async () => {
    const evil = `HudiniHost-${APP_OS}-1.0.1.zip`;
    fs.writeFileSync(path.join(rel, evil), zipMany([
      { name: 'HudiniHost/Hudini', data: Buffer.from(fakeApp), mode: 0o755 },
      { name: 'HudiniHost/esc', data: Buffer.from('../..'), mode: 0o120777 },   // symlink to two levels up
      { name: 'HudiniHost/esc/pwned.txt', data: Buffer.from('x') },
    ]));
    list = [{ tag_name: 'v1.0.1', assets: [{ name: evil, browser_download_url: url(evil) }, ...assets.slice(2)] }];
    sums = sha(fs.readFileSync(path.join(rel, evil))) + '  ' + evil + '\n'; sigVer = '1.0.1';
    const appEnv = { ...env, OVERLAY_APP: '1', OVERLAY_APP_EXE: path.join(inst, 'Hudini'), OVERLAY_HOST_DIR: path.join(inst, 'data') };
    const p = spawn(path.join(inst, 'hudini-server'), [], { cwd: inst, env: appEnv, stdio: ['pipe', 'ignore', 'ignore'] });
    const s = await until(async () => { const x = await status(); return x && x.upd.state === 'error' && x; }, 20000);
    check(s && /архив повреждён/.test(s.upd.err), 'escaping symlink refused: ' + (s && s.upd.err));
    check(!fs.existsSync(path.join(dir, 'pwned.txt')) && !fs.existsSync(path.join(inst, '..', 'pwned.txt')), 'nothing written outside');
    eq(s && s.version, '1.0.0', 'kept running');
    p.stdin.end(); await until(() => p.exitCode !== null, 5000);
  });

  if(process.platform !== 'win32') await step('app mode: chained symlinks that end outside the app folder are refused', async () => {
    const evil = `HudiniHost-${APP_OS}-1.0.2.zip`;
    fs.writeFileSync(path.join(rel, evil), zipMany([
      { name: 'HudiniHost/Hudini', data: Buffer.from(fakeApp), mode: 0o755 },
      { name: 'HudiniHost/B', data: Buffer.from('.'), mode: 0o120777 },      // B → the app folder itself
      { name: 'HudiniHost/A', data: Buffer.from('B/..'), mode: 0o120777 },   // looks like the app folder, really its parent
    ]));
    list = [{ tag_name: 'v1.0.2', assets: [{ name: evil, browser_download_url: url(evil) }, ...assets.slice(2)] }];
    sums = sha(fs.readFileSync(path.join(rel, evil))) + '  ' + evil + '\n'; sigVer = '1.0.2';
    const appEnv = { ...env, OVERLAY_APP: '1', OVERLAY_APP_EXE: path.join(inst, 'Hudini'), OVERLAY_HOST_DIR: path.join(inst, 'data') };
    const p = spawn(path.join(inst, 'hudini-server'), [], { cwd: inst, env: appEnv, stdio: ['pipe', 'ignore', 'ignore'] });
    const s = await until(async () => { const x = await status(); return x && x.upd.state === 'error' && x; }, 20000);
    check(s && /архив повреждён: HudiniHost\/A/.test(s.upd.err), 'chained symlink refused: ' + (s && s.upd.err));
    check(!fs.existsSync(path.join(inst, 'A')) && !fs.existsSync(path.join(inst, 'data', 'update', '1.0.2')), 'nothing installed, staging folder removed');
    eq(s && s.version, '1.0.0', 'kept running');
    p.stdin.end(); await until(() => p.exitCode !== null, 5000);
  });

  // the new program cannot be started at all: its interpreter does not exist
  const broken = '#!/no/such/interpreter\n';

  if(process.platform !== 'win32') await step('app mode: a new app that does not start: the old files come back and the Host keeps running', async () => {
    const bad = `HudiniHost-${APP_OS}-1.0.3.zip`;
    fs.writeFileSync(path.join(rel, bad), zipMany([
      { name: 'HudiniHost/Hudini', data: Buffer.from(broken), mode: 0o755 },
      { name: 'HudiniHost/hudini-server', data: newServer },
      { name: 'HudiniHost/README.txt', data: Buffer.from('readme of 1.0.3') },
    ]));
    list = [{ tag_name: 'v1.0.3', assets: [{ name: bad, browser_download_url: url(bad) }, ...assets.slice(2)] }];
    sums = sha(fs.readFileSync(path.join(rel, bad))) + '  ' + bad + '\n'; sigVer = '1.0.3';
    for(const n of fs.readdirSync(inst)) if(n.endsWith('.old')) fs.rmSync(path.join(inst, n), { recursive: true, force: true });
    fs.copyFileSync(path.join(app, ASSET), path.join(inst, 'hudini-server'));   // 1.0.0
    fs.writeFileSync(path.join(inst, 'Hudini'), '#!/bin/sh\necho old app\n', { mode: 0o755 });
    fs.writeFileSync(path.join(inst, 'README.txt'), 'old readme');
    const appEnv = { ...env, OVERLAY_APP: '1', OVERLAY_APP_EXE: path.join(inst, 'Hudini'), OVERLAY_APP_PID: '4646', OVERLAY_APP_TOKEN: 'line', OVERLAY_HOST_DIR: path.join(inst, 'data') };
    const p = spawn(path.join(inst, 'hudini-server'), [], { cwd: inst, env: appEnv, stdio: ['pipe', 'pipe', 'ignore'] });
    let out = ''; p.stdout.on('data', d => out += d);
    check(!!(await stateIs('ready')), 'downloaded');
    const before = fs.readFileSync(path.join(inst, 'hudini-server'));
    await post('/api/update/apply');
    const s = await until(async () => { const x = await status(); return x && x.upd.state === 'error' && x; }, 10000);
    check(!!s, 'the failure is reported' + (p.exitCode !== null ? ', but the Host has exited' : ''));
    await T.sleep(1000);
    check(p.exitCode === null && !!(await status()), 'the old Host keeps running and answering');
    check(!/^line RESTART$/m.test(out), 'the app is not told to close');
    eq([fs.readFileSync(path.join(inst, 'README.txt'), 'utf8'), /old app/.test(fs.readFileSync(path.join(inst, 'Hudini'), 'utf8')), fs.readFileSync(path.join(inst, 'hudini-server')).equals(before)], ['old readme', true, true], 'the old files are back');
    check(!fs.readdirSync(inst).some(n => /\.old\d*$/.test(n)), 'no .old left');
    p.stdin.end(); await until(() => p.exitCode !== null, 5000);
  });

  if(process.platform !== 'win32') await step('standalone: a new program that does not start: the old one is put back and keeps running', async () => {
    const exe = path.join(app, ASSET), was = fs.readFileSync(exe);
    const file = path.join(dir, 'broken-program'); fs.writeFileSync(file, broken);
    list = [release('1.0.4', '', file)];
    run();
    check(!!(await stateIs('ready')), 'downloaded');
    await post('/api/update/apply');
    check(!!(await until(async () => { const x = await status(); return x && x.upd.state === 'error' && x; }, 10000)), 'the failure is reported');
    await T.sleep(1000);
    check(!!(await status()), 'the Host keeps running');
    check(fs.readFileSync(exe).equals(was), 'the program file is the old one');
    check(!fs.existsSync(exe + '.old') && !fs.existsSync(exe + '.new'), 'nothing left over');
    await stopAll();
  });

  await step('download limits: no data for a while ends it, a slow one goes on; sizes are capped', async () => {
    const p = spawn(path.join(app, ASSET), [], { cwd: app, env: { ...env, HUDINI_TEST_IDLE_MS: '2000' }, detached: true }); p.unref();
    check(!!(await until(async () => await status())), 'running');
    const file = path.join(rel, ASSET);
    let n = 4;
    // every release is a new version, so nothing downloaded before is reused
    const tryOne = async (what, handler, ms = 20000) => {
      list = [release('1.0.' + ++n, '', file)]; serve = handler;
      const s = await until(async () => {
        const x = await status(); if(!x) return false;
        if(x.upd.latest !== '1.0.' + n){ post('/api/update/check').catch(() => {}); return false; }   // asked again: the check before this one may still be ending
        return /ready|error/.test(x.upd.state) && x;
      }, ms);
      serve = null;
      return s ? [s.upd.state, s.upd.err] : [what + ': still ' + (await status())?.upd.state, ''];
    };
    const body = () => fs.readFileSync(path.join(rel, ASSET + '.zip'));
    const zip = q => q.url === '/' + ASSET + '.zip';

    let r = await tryOne('stall', (q, s) => { if(!zip(q)) return false; const b = body(); s.writeHead(200, { 'content-length': b.length }); s.write(b.subarray(0, 1000)); return true; });
    eq(r[0], 'error', 'a download that stops sending is given up');
    eq(r[1], 'нет ответа от сервера', 'and says why, with a text that has translations');

    r = await tryOne('slow', (q, s) => { if(!zip(q)) return false; const b = body(), k = Math.ceil(b.length / 8); s.writeHead(200, { 'content-length': b.length });
      let i = 0; const t = setInterval(() => { s.write(b.subarray(i * k, (i + 1) * k)); if(++i === 8){ clearInterval(t); s.end(); } }, 600); return true; });
    eq(r[0], 'ready', 'a slow download that keeps coming is not cut off after the same time in all: ' + r[1]);

    for(const [what, url] of [['SHA256SUMS', '/SHA256SUMS.txt'], ['signature', '/SHA256SUMS.txt.sig']]){
      r = await tryOne(what, (q, s) => { if(q.url !== url) return false; const good = url.endsWith('.sig') ? signFor(sigVer, sums) : sums; s.end(good + '\n'.repeat(70 * 1024)); return true; });
      // a longer SHA256SUMS does not match its signature, so the message is what tells the two refusals apart
      eq([r[0], /слишком большой/.test(r[1])], ['error', true], what + ' over 64 KB is refused: ' + r[1]);
    }

    r = await tryOne('declared', (q, s) => { if(!zip(q)) return false; s.writeHead(200, { 'content-length': 301 * 1048576 }); s.write('x'); return true; });
    eq([r[0], /слишком большой/.test(r[1])], ['error', true], 'an archive declared over 300 MB is refused at once: ' + r[1]);

    r = await tryOne('endless', (q, s) => { if(!zip(q)) return false; s.writeHead(200);   // no length: only counting the bytes can stop it
      const block = Buffer.alloc(1048576); let sent = 0; const more = () => { while(sent < 302){ sent++; if(!s.write(block)) return void s.once('drain', more); } s.end(); }; more(); return true; }, 60000);
    eq([r[0], /слишком большой/.test(r[1])], ['error', true], 'and one that turns out to be over 300 MB: ' + r[1]);
    await stopAll();
  });

  srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
