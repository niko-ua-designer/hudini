// Widget files from the website: Hudini Host takes them only with a valid signature over the manifest, all or nothing,
// never an older manifest or an older widget, and checks its saved copies again at start.
// The manifest is made by tools/site-manifest.mjs, checked and signed by the scripts of .github/workflows/site-sign.yml,
// with test keys swapped into temp copies of server.js; a fake HTTP site stands in for Pages and the release.
// The site has its own key: the update key does not sign the site, and a release needs the site key (host.yml).
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync, spawn } = require('child_process');
const T = require('./lib');
const { step, check, eq, until } = T;
const HOST = path.join(T.ROOT, 'server');
const FILES = ['widget/widget.html', 'shared/core.js', 'shared/core.css', 'shared/case3d.js', 'shared/giveaway-3d.js', 'shared/giveaway-3d-art.js', 'shared/giveaway-3d-reel.js', 'shared/giveaway-3d-reel-art.js', 'shared/giveaway-3d-case.js', 'shared/giveaway-3d-case-art.js', 'shared/giveaway-3d-wheel.js', 'shared/giveaway-3d-wheel-art.js', 'shared/media.js', 'shared/cs2-maps.js'];
const ORIG = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(T.ROOT, 'web', f), 'utf8')]));
const VER = Number(/const WIDGET_VER\s*=\s*(\d+)/.exec(ORIG['widget/widget.html'])[1]);
const SEQ = 1_780_000_000;
const OFF = Number(process.env.HUDINI_TEST_PORT_OFFSET || 0);
const HPORT = T.PORTS.host + 60, SPORT = 19400 + OFF;
const TEST_SERVER = path.join(HOST, '.sitesig-test.js'), NOKEY_SERVER = path.join(HOST, '.sitesig-nokey-test.js');
const cleanUp = () => { for(const f of [TEST_SERVER, NOKEY_SERVER]) fs.rmSync(f, { force: true }); };

const pair = () => {
  const k = crypto.generateKeyPairSync('ed25519');
  return { key: k.privateKey, pub: k.publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), pem: k.privateKey.export({ format: 'pem', type: 'pkcs8' }) };
};
const SITE = pair(), UPDATE = pair(), OTHER = pair();
const signText = (domain, seq, text, key = SITE.key) => crypto.sign(null, Buffer.from(`${domain}\n${seq}\n${text}`), key).toString('base64');
// server.js with other public keys
function withKeys(source, keys){
  for(const [name, pub] of Object.entries(keys)){
    const line = new RegExp(`^const ${name} = '[^']*';`, 'm');
    if(!line.test(source)) throw new Error(name + ' not found in server.js');
    source = source.replace(line, `const ${name} = '${pub}';`);
  }
  return source;
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hudini-sitesig-'));
  const source = fs.readFileSync(path.join(HOST, 'server.js'), 'utf8');
  const testSource = withKeys(source, { UPDATE_KEY: UPDATE.pub, SITE_KEY: SITE.pub });
  const nokeySource = withKeys(source, { UPDATE_KEY: UPDATE.pub, SITE_KEY: '' });
  fs.writeFileSync(TEST_SERVER, testSource); fs.writeFileSync(NOKEY_SERVER, nokeySource);
  // the check and sign steps of the workflow, run as they are
  const workflow = fs.readFileSync(path.join(T.ROOT, '.github/workflows/site-sign.yml'), 'utf8');
  const stepScript = name => new RegExp(`name: ${name}\\n[\\s\\S]*?node -e '\\n([\\s\\S]*?)\\n +'\\n`).exec(workflow)?.[1];
  const checkScript = stepScript('Check the manifest'), signScript = stepScript('Sign');
  const run = (script, root, env) => execFileSync(process.execPath, ['-e', script], { cwd: root, env: { ...process.env, ...env }, stdio: 'pipe' });

  // What the signing job sees: the commit in src/ and the manifest of the build job in built/
  let releases = 0;
  function prepare(mark, seq, widgetVer = VER){
    const root = path.join(dir, 'release-' + (++releases)), site = path.join(root, '_site');
    const files = {};
    for(const f of FILES){
      let txt = ORIG[f];
      if(f === 'widget/widget.html') txt = txt.replace(/(const WIDGET_VER\s*=\s*)\d+/, '$1' + widgetVer) + `\n<!-- site ${mark} -->\n`;
      else txt += `\n/* site ${mark} */\n`;
      files[f] = txt;
      for(const d of [site, path.join(root, 'src/web')]){ fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), txt); }
    }
    fs.mkdirSync(path.join(root, 'src/server'));
    fs.writeFileSync(path.join(root, 'src/server/server.js'), testSource);
    fs.mkdirSync(path.join(root, 'built'));
    execFileSync(process.execPath, [path.join(T.ROOT, 'tools/site-manifest.mjs'), site, String(seq), path.join(root, 'built/site-manifest.json')], { stdio: 'pipe' });
    return { root, files };
  }
  // One published state of the site: the six files with a mark, their manifest and its signature
  function release(mark, seq, { widgetVer = VER, key = SITE.pem, server } = {}){
    const { root, files } = prepare(mark, seq, widgetVer);
    if(server) fs.writeFileSync(path.join(root, 'src/server/server.js'), server);
    run(checkScript, root, { SEQ: String(seq) });
    run(signScript, root, { HUDINI_SITE_SIGNING_KEY: key });
    const read = f => fs.readFileSync(path.join(root, f), 'utf8');
    return { mark, seq, files, manifest: read('site-manifest.json'), sig: read('site-manifest.json.sig') };
  }

  // The fake site: `pub` is what it serves now; null = nothing there
  let pub = null, hits = 0, bigHits = 0;   // bigHits: downloads of the 3D pictures
  const HUGE = Symbol('huge'), HUGE_BYTES = 64 * 1048576;   // a response far above any real file, sent as long as it is read
  const sendHuge = s => {
    const chunk = Buffer.alloc(65536, 'x'); let sent = 0;
    const more = () => { while(sent < HUGE_BYTES && !s.destroyed){ sent += chunk.length; if(!s.write(chunk)) return s.once('drain', more); } if(!s.destroyed) s.end(); };
    more();
  };
  const srv = http.createServer((q, s) => {
    const p = new URL(q.url, 'http://x').pathname;
    let body;
    if(p === '/rel/site-manifest.json'){ hits++; body = pub?.manifest; }
    else if(p === '/rel/site-manifest.json.sig') body = pub?.sig;
    else if(p.startsWith('/site/')){ if(p.endsWith('-art.js')) bigHits++; body = pub?.files[p.slice(6)]; }
    if(body == null){ s.statusCode = 404; return s.end(); }
    if(body === HUGE) return sendHuge(s);
    s.end(body);
  });
  await new Promise(r => srv.listen(SPORT, r));

  let host = null;
  const newData = () => fs.mkdtempSync(path.join(dir, 'data-'));
  async function start(data, { server = TEST_SERVER, env = {} } = {}){
    await stop();
    const proc = spawn('bun', ['run', server], { cwd: HOST, env: { ...process.env, OVERLAY_HOST_DIR: data, OVERLAY_NO_OPEN: '1', OVERLAY_NO_UPDATE: '1',
      OVERLAY_ADMIN_TOKEN: T.ADMIN_TOKEN, OVERLAY_PORT: String(HPORT), OVERLAY_MOD_PORT: String(HPORT + 1),
      OVERLAY_SITE: `http://localhost:${SPORT}/site`, OVERLAY_SITE_MANIFEST: `http://localhost:${SPORT}/rel/site-manifest.json`, ...env } });
    host = { proc, log: '' };
    proc.stdout.on('data', d => { host.log += d; }); proc.stderr.on('data', d => { host.log += d; });
    check(await until(async () => (await fetch(`http://127.0.0.1:${HPORT}/api/status`, { headers: { 'x-hudini-token': T.ADMIN_TOKEN } })).ok, 15000), 'Host started');
  }
  async function stop(){
    const p = host?.proc; if(!p) return;
    if(p.exitCode === null){ p.kill('SIGTERM'); await until(() => p.exitCode !== null, 3000); if(p.exitCode === null) p.kill('SIGKILL'); }
    host = null;
  }
  const logged = re => until(() => re.test(host.log), 8000);
  const get = async (f, query = '') => (await fetch(`http://localhost:${HPORT}/${f}${query}`)).text();
  // Which version every file the Host serves comes from: a mark, or 'built-in'
  const marks = async () => Promise.all(FILES.map(async f => /(?:<!--|\/\*) site (\S+) (?:-->|\*\/)/.exec(await get(f))?.[1] || 'built-in'));
  const serves = async (mark, what) => eq(await marks(), FILES.map(() => mark), what);
  const cacheFile = data => path.join(data, 'cache', 'site-signed.json');
  const savedSeq = data => JSON.parse(fs.readFileSync(path.join(data, 'overlay-host.json'), 'utf8')).siteSeq;

  const A = release('A', SEQ), B = release('B', SEQ + 100), C = release('C', SEQ + 200);
  const main = newData();   // one install that lives through the steps below

  await step('manifest tool and sign step', async () => {
    check(!!checkScript && !!signScript, 'check and sign scripts found in the workflow');
    const m = JSON.parse(A.manifest);
    eq([m.seq, m.widgetVer, Object.keys(m.files)], [SEQ, VER, FILES], 'seq, widget version and exactly the files the Host serves');
    eq(m.files['shared/core.js'], crypto.createHash('sha256').update(A.files['shared/core.js']).digest('hex'), 'SHA-256 of the file');
    for(const [what, opts, re] of [
      ['a secret that does not match SITE_KEY', { key: OTHER.pem }, /does not match SITE_KEY/],
      ['the update key as the secret', { key: UPDATE.pem }, /does not match SITE_KEY/],
      ['an empty SITE_KEY', { server: nokeySource }, /SITE_KEY in server\/server\.js is empty/],
    ]){
      let refused = '';
      try{ release('X', SEQ, opts); }catch(e){ refused = String(e.stderr); }
      check(re.test(refused), what + ': not signed', refused);
    }
    check(/^    environment: site-sign /m.test(workflow) && !/secrets\.HUDINI_SIGNING_KEY|environment: release/.test(workflow), 'own environment and secret, not those of the app releases');
  });

  await step('a release cannot be published without the site key', async () => {
    const host = fs.readFileSync(path.join(T.ROOT, '.github/workflows/host.yml'), 'utf8');
    const m = /- name: Site key\n +if: (.+)\n +run: \|\n((?: {10}.*\n)+)/.exec(host);
    check(!!m, 'step found in host.yml');
    // the same condition as the publish job, in the job everything else waits for
    check(m[1] === /^  publish:\n[\s\S]*?\n    if: (.+)$/m.exec(host)[1], 'runs whenever a release would be published', m[1]);
    check(host.indexOf('- name: Site key') < host.indexOf('\n  build:'), 'before anything is built');
    if(process.platform !== 'linux') return;   // the step uses GNU grep, as on the runner
    const passes = src => {
      const root = fs.mkdtempSync(path.join(dir, 'host-')); fs.mkdirSync(path.join(root, 'server')); fs.writeFileSync(path.join(root, 'server/server.js'), src);
      try{ execFileSync('bash', ['-eo', 'pipefail', '-c', m[2]], { cwd: root, stdio: 'pipe' }); return true; }catch{ return false; }
    };
    check(passes(testSource), 'a site key of its own: publish');
    check(!passes(nokeySource), 'empty SITE_KEY: stop');
    check(!passes(withKeys(source, { SITE_KEY: 'not a key' })), 'not a public key: stop');
    check(!passes(withKeys(source, { UPDATE_KEY: UPDATE.pub, SITE_KEY: UPDATE.pub })), 'the update key as SITE_KEY: stop');
  });

  await step('the signing job holds the key apart from repository code', async () => {
    const [build, sign] = workflow.split(/^  sign:$/m);
    check(!!sign, 'two jobs');
    check(!/secrets\.|environment:|contents: write/.test(build.slice(build.indexOf('\njobs:'))), 'build job: no secrets, no environment, read only');
    eq([...sign.matchAll(/uses: (\S+?)@/g)].map(m => m[1]), ['actions/checkout', 'actions/download-artifact'], 'signing job: only these actions');
    const code = sign.replace(/(^|\s)(#|\/\/) .*$/gm, '');
    check(!/(^|[\s;&|(])(sh|bash|source|npm|npx|bun|python3?) |\bnode (?!-e )|require\("\.|import\(/m.test(code), 'signing job: runs only the inline scripts');
  });

  await step('the signing job refuses a manifest that is not exactly what the commit holds', async () => {
    const edit = fn => root => { const f = path.join(root, 'built/site-manifest.json'), m = JSON.parse(fs.readFileSync(f, 'utf8')); fs.writeFileSync(f, JSON.stringify(fn(m) || m) + '\n'); };
    const raw = fn => root => { const f = path.join(root, 'built/site-manifest.json'); fs.writeFileSync(f, fn(fs.readFileSync(f, 'utf8'))); };
    const link = file => root => { const moved = path.join(root, 'elsewhere'); fs.renameSync(path.join(root, file), moved); fs.symlinkSync(moved, path.join(root, file)); };
    const cases = [
      ['arbitrary text', raw(() => 'SHA256SUMS of something else\n'), /not JSON/],
      ['an extra key', edit(m => { m.note = 'x'; }), /unexpected shape/],
      ['another key order', edit(m => ({ widgetVer: m.widgetVer, seq: m.seq, files: m.files })), /unexpected shape/],
      ['files as a list', edit(m => { m.files = Object.values(m.files); }), /unexpected shape/],
      ['a duplicate key', raw(t => t.replace('{"seq":', '{"seq":"free text","seq":')), /canonical/],
      ['extra spacing', raw(t => t + '\n'), /canonical/],
      ['a huge file', raw(t => t + ' '.repeat(5000)), /not a plain file/],
      ['an absurd seq', edit(m => { m.seq = Number.MAX_SAFE_INTEGER; }), /seq is not the commit time/],
      ['a seq of another commit', edit(m => { m.seq += 1; }), /seq is not the commit time/],
      ['a path outside the site', edit(m => { m.files['../server/server.js'] = 'a'.repeat(64); }), /unexpected file name/],
      ['text instead of a hash', edit(m => { m.files['shared/core.js'] = 'free text'; }), /not a SHA-256/],
      ['a hash of other content', edit(m => { m.files['shared/core.js'] = 'a'.repeat(64); }), /differs from the file in the commit: shared\/core\.js/],
      ['a file that differs from the commit', root => fs.appendFileSync(path.join(root, 'src/web/shared/media.js'), 'x'), /differs from the file in the commit/],
      ['a file the commit does not have', edit(m => { m.files['shared/extra.js'] = 'a'.repeat(64); }), /missing/],
      ['no widget', edit(m => { delete m.files['widget/widget.html']; }), /unexpected list of files/],
      ['another widget version', edit(m => { m.widgetVer += 1; }), /widgetVer differs/],
      ['a manifest that is a link', link('built/site-manifest.json'), /not a plain file/],
      ['a site file that is a link', link('src/web/shared/core.js'), /not a plain file/],
    ];
    for(const [what, spoil, re] of cases){
      const { root } = prepare('X', SEQ);
      spoil(root);
      let refused = '';
      try{ run(checkScript, root, { SEQ: String(SEQ) }); }catch(e){ refused = String(e.stderr); }
      check(re.test(refused) && !fs.existsSync(path.join(root, 'site-manifest.json')), what + ': refused', refused);
    }
    let refused = '';
    try{ release('X', Math.floor(Date.now() / 1000) + 86400); }catch(e){ refused = String(e.stderr); }
    check(/in the future/.test(refused), 'a commit time in the future: refused', refused);
  });

  await step('a valid signature is applied', async () => {
    pub = A;
    await start(main);
    check(await logged(/Widget files updated from the site \(signature verified\)/), 'logged');
    await serves('A', 'all files come from the site');
    eq(savedSeq(main), SEQ, 'accepted seq saved');
    check(fs.existsSync(cacheFile(main)), 'files saved together with the manifest and signature');
  });

  await step('saved verified files are used while the site is unreachable', async () => {
    pub = null;
    await start(main);
    await serves('A', 'saved copies served');
    check(await logged(/site-manifest\.json: HTTP 404\), keeping the current ones/), 'missing manifest logged');
  });

  await step('newer files without a signature are not taken, and said once', async () => {
    pub = { ...A, files: B.files };
    hits = 0;
    await start(main);
    check(await logged(/differ from the signed ones/), 'logged');
    await serves('A', 'previous files kept');
    await get('widget/widget.html', '?upd=1');   // the widget asks for fresh files: a second round
    eq(hits, 2, 'the site was asked again');
    eq(host.log.split('differ from the signed ones').length - 1, 1, 'the same reason is logged once');
    await serves('A', 'previous files still served');
  });

  await step('the next signed version is applied', async () => {
    pub = B;
    await start(main);
    check(await logged(/signature verified/), 'logged');
    await serves('B', 'new files served');
    eq(savedSeq(main), SEQ + 100, 'seq raised');
    bigHits = 0; hits = 0; await get('widget/widget.html', '?upd=2');
    eq([hits, bigHits], [1, 0], 'the next check does not download the unchanged pictures of the 3D giveaway again');
  });

  const refusedKeeping = async (state, re, what) => {
    pub = state;
    await start(main);
    check(await logged(re), what + ': refused and logged', host.log);
    await serves('B', what + ': previous files kept');
    eq(savedSeq(main), SEQ + 100, what + ': seq unchanged');
  };
  const BAD = /Could not update widget files from the site \(bad signature\)/;

  await step('a wrong signature is refused', async () => {
    await refusedKeeping({ ...C, sig: signText('hudini-site', C.seq, C.manifest, OTHER.key) }, BAD, 'another key');
    await refusedKeeping({ ...C, sig: signText('hudini-update', C.seq, C.manifest) }, BAD, 'signature for the update purpose');
    await refusedKeeping({ ...C, sig: signText('hudini-site', C.seq, C.manifest, UPDATE.key) }, BAD, 'signed with the update key');
    await refusedKeeping({ ...C, manifest: C.manifest.replace(String(C.seq), String(C.seq + 1)) }, BAD, 'manifest edited after signing');
    await refusedKeeping({ ...C, manifest: 'not json' }, BAD, 'garbage manifest');
  });

  await step('a missing signature is refused', async () => {
    await refusedKeeping({ ...C, sig: null }, /site-manifest\.json\.sig: HTTP 404/, 'no .sig');
    const data = newData();
    await start(data);
    check(await logged(/site-manifest\.json\.sig: HTTP 404/), 'fresh install: logged');
    await serves('built-in', 'fresh install: built-in files');
    check(!fs.existsSync(cacheFile(data)), 'nothing saved');
  });

  await step('an older signed manifest is refused (no rollback)', async () => {
    await refusedKeeping(A, /older than the one already accepted/, 'older seq');
    fs.rmSync(cacheFile(main));
    await start(main);
    check(await logged(/older than the one already accepted/), 'without the saved files: still refused');
    await serves('built-in', 'built-in files');
    pub = B;
    await start(main);
    check(await logged(/signature verified/), 'the same seq is accepted again');
    await serves('B', 'files restored');
  });

  await step('one tampered or missing file: nothing is taken', async () => {
    await refusedKeeping({ ...C, files: { ...C.files, 'shared/media.js': C.files['shared/media.js'] + 'alert(1)' } }, /differ from the signed ones/, 'tampered file');
    await refusedKeeping({ ...C, files: { ...C.files, 'shared/cs2-maps.js': null } }, /cs2-maps\.js: HTTP 404/, 'missing file');
  });

  await step('a response far too large is cut off while reading', async () => {
    await refusedKeeping({ ...C, manifest: HUGE }, /site-manifest\.json: too large\), keeping the current ones/, 'manifest');
    await refusedKeeping({ ...C, sig: HUGE }, /site-manifest\.json\.sig: too large\), keeping the current ones/, 'signature');
    await refusedKeeping({ ...C, files: { ...C.files, 'shared/core.css': HUGE } }, /core\.css: too large\), keeping the current ones/, 'one file');
  });

  await step('a corrupted cache is rejected at start', async () => {
    const good = fs.readFileSync(cacheFile(main), 'utf8');
    const edit = fn => { const c = JSON.parse(good); fn(c); return JSON.stringify(c); };
    const cases = [
      ['changed file', edit(c => { c.files['shared/core.js'] = Buffer.from('alert(1) /* site EVIL */').toString('base64'); }), /does not match the signed list/],
      ['file removed', edit(c => { delete c.files['shared/media.js']; }), /does not match the signed list/],
      ['foreign signature', edit(c => { c.sig = signText('hudini-site', B.seq, c.manifest, OTHER.key); }), /bad signature/],
      ['signed with the update key', edit(c => { c.sig = signText('hudini-site', B.seq, c.manifest, UPDATE.key); }), /bad signature/],
      ['truncated', good.slice(0, 100), /Saved widget files not used/],
      ['null', 'null', /Saved widget files not used/],
    ];
    pub = null;
    for(const [what, text, re] of cases){
      fs.writeFileSync(cacheFile(main), text);
      await start(main);
      check(await logged(re) && /Saved widget files not used/.test(host.log), what + ': logged', host.log);
      await serves('built-in', what + ': built-in files');
    }
    fs.writeFileSync(cacheFile(main), good);
    await start(main);
    await serves('B', 'the intact cache is used again');
  });

  await step('unsigned cache files of 1.1 are ignored', async () => {
    const data = newData(); fs.mkdirSync(path.join(data, 'cache'));
    for(const f of FILES) fs.writeFileSync(path.join(data, 'cache', f.replace(/\//g, '_')), A.files[f]);
    pub = null;
    await start(data);
    await serves('built-in', 'built-in files');
  });

  await step('a widget older than the built-in one is refused', async () => {
    const old = release('OLD', SEQ + 300, { widgetVer: VER - 1 });
    const re = new RegExp(`signed widget ${VER - 1} is older than the built-in ${VER}`);
    await refusedKeeping(old, re, 'from the site');
    // saved before an app update that brought a newer widget
    const data = newData(); fs.mkdirSync(path.join(data, 'cache'));
    const files = Object.fromEntries(FILES.map(f => [f, Buffer.from(old.files[f]).toString('base64')]));
    fs.writeFileSync(cacheFile(data), JSON.stringify({ manifest: old.manifest, sig: old.sig, files }));
    pub = null;
    await start(data);
    check(await logged(new RegExp('Saved widget files not used \\(' + re.source)), 'saved copy: logged', host.log);
    await serves('built-in', 'saved copy: built-in files');
    pub = release('NEW', SEQ + 400, { widgetVer: VER + 1 });
    await start(data);
    check(await logged(/signature verified/), 'a newer widget is accepted');
    await serves('NEW', 'newer files served');
  });

  const OFF_LINE = /Widget files from the site are off: this build has no site signing key/;

  await step('with an empty SITE_KEY nothing is taken from the site', async () => {
    // an install with good saved files, and a site with files signed by the update key
    pub = { ...C, sig: signText('hudini-site', C.seq, C.manifest, UPDATE.key) };
    hits = 0;
    await start(main, { server: NOKEY_SERVER });
    check(await logged(OFF_LINE), 'logged');
    await serves('built-in', 'built-in files, not the saved ones');
    pub = C;
    await get('widget/widget.html', '?upd=1');
    await serves('built-in', 'still built-in');
    eq(hits, 0, 'the site is not asked');
    eq(host.log.split('Widget files from the site').length - 1, 1, 'one line, once');
    eq(savedSeq(main), SEQ + 100, 'accepted seq kept');
    await start(main);   // the saved files are served first, the new ones once they are fetched and checked
    check(await until(async () => (await marks()).every(m => m === 'C'), 8000), 'a build with the key fetches them');
    await serves('C', 'a build with the key takes them');
    check(!OFF_LINE.test(host.log), 'and does not say they are off');
  });

  await step('changing the addresses does not change the signature check', async () => {
    pub = C;   // signed with the test key; the real server.js knows only the real site key, if it has one yet
    const data = newData();
    await start(data, { server: path.join(HOST, 'server.js') });
    check(await logged(/^const SITE_KEY = '';/m.test(source) ? OFF_LINE : BAD), 'refused by the unmodified Host', host.log);
    await serves('built-in', 'built-in files');
  });

  await step('OVERLAY_SITE=off asks nothing', async () => {
    hits = 0;
    await start(newData(), { env: { OVERLAY_SITE: 'off' } });
    await get('widget/widget.html', '?upd=1');
    eq(hits, 0, 'no requests');
    await serves('built-in', 'built-in files');
  });

  await stop(); srv.close(); srv.closeAllConnections();
  cleanUp(); fs.rmSync(dir, { recursive: true, force: true });
  process.exit(T.finish());
})().catch(e => { console.error(e); cleanUp(); process.exit(1); });
