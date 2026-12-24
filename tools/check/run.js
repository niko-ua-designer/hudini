// The self-check of Hudini in one command:
//   node tools/check/run.js                      everything: a whole stream, every window in 4 languages, 3 minutes of screen share
//   node tools/check/run.js windows              one part only: stream | windows | screen
//   node tools/check/run.js windows --langs en,de --only panel    some windows
//   node tools/check/run.js screen --minutes 10
//   node tools/check/run.js accept [text]        the last pictures (whose name contains the text) and flags become the baseline
// Output: temp/check/last/report.html, result.json, log.txt. Exit code 1 when a check failed.
// Changed pictures do not fail the run: whether a change is right is for a person or an agent to say.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..');
process.env.HUDINI_TEST_PORT_OFFSET ||= '10000';   // its own ports, next to a run of the tests
process.env.PATH += path.delimiter + path.join(os.homedir(), '.bun/bin');   // the Host runs with Bun, which may be missing from PATH
const { comparePictures, pngs } = require('./compare');
const { flagKey } = require('./flags');
const { writeReport } = require('./report');

const OUT = path.join(ROOT, 'temp/check'), last = path.join(OUT, 'last');
const DIRS = { last, shots: path.join(last, 'shots'), stream: path.join(last, 'stream'), diff: path.join(last, 'diff'), baseline: path.join(OUT, 'baseline') };
const KNOWN_FLAGS = path.join(DIRS.baseline, 'flags.json');
const LANGS = ['ru', 'en', 'uk', 'de'];
const readJson = (file, otherwise) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : otherwise;

function parseArgs(argv){
  const option = (name, otherwise) => { const i = argv.indexOf('--' + name); return i < 0 ? otherwise : argv[i + 1]; };
  const part = argv[0]?.startsWith('--') ? undefined : argv[0], only = option('only');
  if(part && !['stream', 'windows', 'screen', 'accept'].includes(part)) throw new Error('unknown part: ' + part);
  const minutes = Number(option('minutes', 3)); if(!(minutes > 0)) throw new Error('--minutes needs a number');
  const langs = option('langs', LANGS.join()).split(','), unknown = langs.filter(l => !LANGS.includes(l)); if(unknown.length) throw new Error('unknown language: ' + unknown);
  return { part, text: argv[1] || '', langs, only: only && new RegExp(only), minutes };
}

// The game and its cores are left alone: this process and all it starts move to the free ones
function leaveGameCores(){
  if(process.platform === 'linux' && spawnSync('pgrep', ['-x', 'cs2']).status === 0) spawnSync('taskset', ['-a', '-pc', '6-11,18-23', String(process.pid)]);
}

function accept(text){
  const files = pngs(DIRS.shots).filter(f => f.includes(text)), windows = new Set(files.map(f => f.replace('.png', '')));
  fs.mkdirSync(DIRS.baseline, { recursive: true });
  for(const f of files) fs.copyFileSync(path.join(DIRS.shots, f), path.join(DIRS.baseline, f));
  const ofAccepted = key => { const [, window, lang] = key.split('|'); return windows.has(window + '.' + lang); };
  const now = readJson(path.join(last, 'flags.json'), []).map(flagKey).filter(ofAccepted);
  fs.writeFileSync(KNOWN_FLAGS, JSON.stringify([...readJson(KNOWN_FLAGS, []).filter(k => !ofAccepted(k)), ...now], null, 1));
  console.log(`Accepted ${files.length} pictures and ${now.length} flags`);
}

// tests/lib.js prints every check: the lines go to the log, the failures are remembered
function collectChecks(){
  const out = { passed: 0, failed: [] }, log = fs.createWriteStream(path.join(last, 'log.txt')), print = console.log;
  let step = '';
  console.log = (...words) => {
    const line = words.join(' '); log.write(line + '\n');
    if(line.startsWith('• ')){ step = line.slice(2); print(line); }
    else if(line.startsWith('  ✓ ')) out.passed++;
    else if(line.startsWith('  ✗ ')){ out.failed.push(step + ': ' + line.slice(4)); print(line); }
  };
  return { out, print };
}

// The same text in many windows is one line of the report
function groupFlags(flags){
  const known = new Set(readJson(KNOWN_FLAGS, [])), groups = new Map();
  for(const f of flags){
    const key = [f.kind, f.lang, f.text, f.where].join('|'), g = groups.get(key) || { kind: f.kind, lang: f.lang, text: f.text, where: f.where, windows: [], isNew: false };
    if(!g.windows.includes(f.window)) g.windows.push(f.window);
    g.isNew ||= !known.has(flagKey(f)); groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.isNew - a.isNew || b.kind.localeCompare(a.kind));
}

async function main(){
  const args = parseArgs(process.argv.slice(2));
  if(args.part === 'accept') return accept(args.text);
  leaveGameCores();
  fs.rmSync(last, { recursive: true, force: true });
  for(const dir of [DIRS.shots, DIRS.stream]) fs.mkdirSync(dir, { recursive: true });
  const { out, print } = collectChecks(), started = Date.now(), wants = part => !args.part || args.part === part;
  const attempt = async (name, run) => { try{ return await run(); }catch(e){ console.log('• ' + name); console.log('  ✗ stopped: ' + String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
  const T = require('../../tests/lib');

  if(wants('stream')) await attempt('stream', () => require('./stream').playStream({ shotsDir: DIRS.stream }));
  const flags = wants('windows') && await attempt('windows', () => require('./windows').checkWindows({ langs: args.langs, only: args.only, shotsDir: DIRS.shots })) || [];
  fs.writeFileSync(path.join(last, 'flags.json'), JSON.stringify(flags));
  const screen = wants('screen') && await attempt('screen', () => require('./screen').checkScreenShare({ minutes: args.minutes })) || null;
  console.log('• errors in the pages');
  for(const e of new Set(T.pageErrors)) console.log('  ✗ ' + e);

  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
  const result = { ok: !out.failed.length, commit: git('log', '-1', '--format=%h %s') + (git('status', '--porcelain', '-uno') ? ' + changes' : ''), date: new Date().toLocaleString('sv'), minutes: +((Date.now() - started) / 60000).toFixed(1),
    passed: out.passed, failed: out.failed, screen, pictures: await comparePictures(DIRS.shots, DIRS.baseline, DIRS.diff), flags: groupFlags(flags) };
  print('\n' + writeReport(result, DIRS));
  process.exit(result.ok ? 0 : 1);
}

main().catch(e => { console.error(e); process.exit(2); });
