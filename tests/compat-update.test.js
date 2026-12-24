// Real updates from released versions: the server of v1.1.3 and v1.2.0-rc.2 (from the git tags) is compiled, runs in app mode with data
// made by itself, takes an archive laid out as .github/workflows/host.yml makes it, and the current server comes up on the same data.
// The builds differ from the released ones only in the update key (the fake GitHub has to sign) and the version of the new one.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync, spawn } = require('child_process');
const T = require('./lib');
const { step, check, eq, until } = T;
const WORK = path.join(T.ROOT, 'temp', 'compat', 'update');
const OFF = Number(process.env.HUDINI_TEST_PORT_OFFSET || 0), HPORT = 17830 + OFF, WEB = 19300 + OFF;
const NOW = /^const VERSION = '([^']+)'/m.exec(fs.readFileSync(path.join(T.ROOT, 'server/server.js'), 'utf8'))[1], FINAL = NOW.split('-')[0];
const keys = crypto.generateKeyPairSync('ed25519'), pub = keys.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const pretty = v => v.replace(/^(\d+\.\d+)\.0(?=-|$)/, '$1').replace('-rc.', 'rc');

// The sources of a tag (or the working tree) in temp/compat/update/<name>
function tree(tag){
  const dir = path.join(WORK, tag || 'now');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  if(tag) execFileSync('sh', ['-c', 'git archive "$1" server web CHANGELOG.md LICENSE THIRD-PARTY.txt | tar x -C "$2"', '-', tag, dir], { cwd: T.ROOT });
  else for(const f of ['server', 'web', 'CHANGELOG.md', 'LICENSE', 'THIRD-PARTY.txt'])
    fs.cpSync(path.join(T.ROOT, f), path.join(dir, f), { recursive: true, filter: s => !/server\/(node_modules|dist)(\/|$)|\.update-test/.test(s) });
  fs.symlinkSync(path.join(T.ROOT, 'server/node_modules'), path.join(dir, 'server/node_modules'));
  return dir;
}
function compile(dir, version, out){
  const file = path.join(dir, 'server/server.js');
  let src = fs.readFileSync(file, 'utf8').replace(/^const UPDATE_KEY = '[^']*'/m, `const UPDATE_KEY = '${pub}'`);
  if(version) src = src.replace(/^const VERSION = '[^']+'/m, `const VERSION = '${version}'`);
  if(!src.includes(pub)) throw new Error('no update key in ' + file);
  fs.writeFileSync(file, src);
  execFileSync('bun', ['build', '--compile', '--minify', 'server.js', '--outfile', out], { cwd: path.join(dir, 'server'), stdio: 'pipe' });
}
// The window program: waits for the old one, then starts the server next to it, as app/src-tauri does
const APP = `#!/bin/sh
D="$(cd "$(dirname "$0")" && pwd)"
echo "$@" > "$D/data/launched.txt"
while [ "$1" ] && [ "$1" != --wait-pid ]; do shift; done
while kill -0 "$2" 2>/dev/null; do sleep 0.1; done
export OVERLAY_APP=1 OVERLAY_NO_OPEN=1 OVERLAY_HOST_DIR="$D/data" OVERLAY_APP_EXE="$D/HudiniHost" OVERLAY_APP_PID=$$ OVERLAY_ROLE=streamer
sleep 90 | "$D/hudini-server" > "$D/data/server.out" 2>&1
`;
function release(ver, server){
  const pkg = path.join(WORK, 'pkg-' + ver), box = path.join(pkg, 'HudiniHost'), name = `HudiniHost-linux-${pretty(ver)}.zip`, out = path.join(WORK, name);
  fs.rmSync(pkg, { recursive: true, force: true }); fs.rmSync(out, { force: true }); fs.mkdirSync(path.join(box, 'data'), { recursive: true });
  fs.writeFileSync(path.join(box, 'HudiniHost'), APP, { mode: 0o755 });
  fs.copyFileSync(server, path.join(box, 'hudini-server')); fs.chmodSync(path.join(box, 'hudini-server'), 0o755);
  fs.copyFileSync(path.join(T.ROOT, 'server/PORTABLE.txt'), path.join(box, 'README.txt'));
  for(const f of ['LICENSE', 'THIRD-PARTY.txt']) fs.copyFileSync(path.join(T.ROOT, f), path.join(box, f));
  execFileSync('zip', ['-9', '-q', '-r', '-y', out, 'HudiniHost'], { cwd: pkg });
  return { name, sums: `${sha(fs.readFileSync(out))}  ${name}\n` };
}

(async () => {
  if(process.platform !== 'linux') return console.log('Linux only');
  try{ for(const t of ['v1.1.3', 'v1.2.0-rc.2']) execFileSync('git', ['rev-parse', '-q', '--verify', t + '^{commit}'], { cwd: T.ROOT, stdio: 'pipe' }); }
  catch{ return console.log('skipped: the release tags are not in this clone'); }
  console.log('building…');
  const bin = v => path.join(WORK, 'server-' + v), OLD = ['1.1.3', '1.2.0-rc.2'], NEW = [NOW, FINAL];
  fs.mkdirSync(WORK, { recursive: true });
  for(const v of OLD) compile(tree('v' + v), '', bin(v));
  for(const v of NEW) compile(tree(''), v, bin(v));
  const rel = Object.fromEntries(NEW.map(v => [v, release(v, bin(v))]));
  let list = [];
  const url = p => `http://localhost:${WEB}/${p}`;
  const srv = http.createServer((q, s) => {
    const [, ver, file] = q.url.split('/');
    if(q.url === '/releases') return s.end(JSON.stringify(list));
    if(file === 'SHA256SUMS.txt') return s.end(rel[ver].sums);
    if(file === 'SHA256SUMS.txt.sig') return s.end(crypto.sign(null, Buffer.from(`hudini-update\n${ver}\n${rel[ver].sums}`), keys.privateKey).toString('base64') + '\n');
    s.end(fs.readFileSync(path.join(WORK, file)));
  });
  await new Promise(r => srv.listen(WEB, r));
  const entry = v => ({ tag_name: 'v' + v, prerelease: v.includes('-'), body: '**EN**\n- x\n', assets: [rel[v].name, 'SHA256SUMS.txt', 'SHA256SUMS.txt.sig'].map(name => ({ name, browser_download_url: url(v + '/' + name) })) });
  const admin = `http://127.0.0.1:${HPORT}`, head = { 'x-hudini-token': T.ADMIN_TOKEN, origin: admin, 'content-type': 'application/json' };
  const api = async (p, body) => { const r = await fetch(admin + p, body ? { method: 'POST', headers: head, body: JSON.stringify(body) } : { headers: head }); return r.json(); };
  const status = () => api('/api/status').catch(() => null);

  async function update(from, to, offered){
    const inst = path.join(WORK, 'inst'), data = path.join(inst, 'data'), cfgFile = path.join(data, 'overlay-host.json');
    fs.rmSync(inst, { recursive: true, force: true }); fs.mkdirSync(data, { recursive: true });
    fs.copyFileSync(bin(from), path.join(inst, 'hudini-server')); fs.chmodSync(path.join(inst, 'hudini-server'), 0o755);
    fs.writeFileSync(path.join(inst, 'HudiniHost'), '#!/bin/sh\n', { mode: 0o755 }); fs.writeFileSync(path.join(inst, 'README.txt'), 'old');
    list = offered.map(entry);
    const window_ = spawn('sleep', ['300']);   // the old window: closes when the server says RESTART
    const old = spawn(path.join(inst, 'hudini-server'), [], { cwd: data, env: { ...process.env, OVERLAY_APP: '1', OVERLAY_NO_OPEN: '1', OVERLAY_HOST_DIR: data, OVERLAY_APP_EXE: path.join(inst, 'HudiniHost'),
      OVERLAY_APP_PID: String(window_.pid), OVERLAY_ROLE: 'streamer', OVERLAY_PORT: String(HPORT), OVERLAY_MOD_PORT: String(HPORT + 1), OVERLAY_ADMIN_TOKEN: T.ADMIN_TOKEN, OVERLAY_RELEASES_API: url('releases'), OVERLAY_SITE: 'off', HUDINI_TEST_EMOTES: 'off' } });
    let out = ''; old.stdout.on('data', d => { out += d; if(/^RESTART/m.test(out)) window_.kill(); }); old.stderr.on('data', d => out += d);
    check(await until(async () => (await status())?.version === from, 20000), from + ' runs');
    await api('/api/perms', { cam: true, screen: true, mic: false });
    const was = { ...(await api('/api/code')), link: (await status()).obsLink };
    const ready = await until(async () => { const s = await status(); return /ready|error|latest/.test(s?.upd.state) && s.upd; }, 60000);
    if(to === from){ eq(ready.state, 'latest', 'nothing is offered'); old.kill(); window_.kill(); await until(async () => !(await status()), 8000); return; }
    const before = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
    // 1.1 installs by itself 4 s after its start while neither OBS nor a moderator is connected; later versions wait for the button
    if(from.startsWith('1.1.')) check(/verified/.test(out) || ready.state === 'ready', 'downloaded and verified ' + to);
    else {
      eq([ready.state, ready.latest], ['ready', to], 'downloaded ' + to);
      eq((await api('/api/update/apply', { confirm: true })).ok, true, 'the button');
    }
    const now = await until(async () => { const s = await status(); return s?.version === to && s; }, 40000);
    check(now, to + ' runs'); if(!now){ console.log(out.slice(-2000)); try{ console.log(fs.readFileSync(path.join(data, 'server.out'), 'utf8').slice(-2000)); }catch{} return; }
    const code = await api('/api/code'), cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
    eq([code.code, code.pass, code.fp, now.obsLink], [was.code, was.pass, was.fp, was.link], 'moderator code, password, certificate and OBS link are the same');
    eq(cfg.perms, before.perms, 'permissions are kept');
    eq(now.upd.channel, from.includes('-') ? 'beta' : 'stable', 'channel');
    check(!fs.existsSync(path.join(data, 'update')) && !fs.readdirSync(inst).some(n => n.endsWith('.old')), 'nothing left over', fs.readdirSync(inst));
    check(fs.readFileSync(path.join(inst, 'README.txt'), 'utf8') !== 'old', 'the other files are new');
    check(await until(() => /Updated to version/.test(fs.readFileSync(path.join(data, 'server.out'), 'utf8')) || now.logs.some(l => /Updated to version/.test(JSON.stringify(l))), 3000), 'and it says so');
    const lost = Object.keys(before).filter(k => !(k in cfg) && k !== 'modsOn'); eq(lost, [], 'no setting was dropped');   // «Пускать модераторов» became the pause
    try{ execFileSync('pkill', ['-f', path.join(inst, 'hudini-server')]); }catch{} window_.kill(); await until(async () => !(await status()), 8000);
  }
  await step(`1.1.3 is not offered ${NOW}`, () => update('1.1.3', '1.1.3', [NOW]));
  await step(`1.1.3 → ${FINAL}`, () => update('1.1.3', FINAL, [FINAL, NOW]));
  await step(`1.2.0-rc.2 → ${NOW}`, () => update('1.2.0-rc.2', NOW, [NOW]));
  await step(`1.2.0-rc.2 → ${FINAL}`, () => update('1.2.0-rc.2', FINAL, [FINAL, NOW]));
  srv.close(); srv.closeAllConnections(); fs.rmSync(path.join(WORK, 'inst'), { recursive: true, force: true });
  for(const f of fs.readdirSync(WORK)) if(/^(pkg-|server-|HudiniHost-)/.test(f)) fs.rmSync(path.join(WORK, f), { recursive: true, force: true });
  process.exit(T.finish());
})();
