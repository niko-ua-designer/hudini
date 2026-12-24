// Runs every *.test.js in this folder. `node run.js core` runs only the files whose name contains "core".
// Several suites run side by side, each lane on its own ports; the output of a suite is printed in one piece when it ends.
// HUDINI_TEST_JOBS sets the number of lanes (1: one after another). HUDINI_TEST_SHOTS=<folder> keeps the screenshots.
'use strict';
const { spawn } = require('child_process');
const net = require('net');
const fs = require('fs'), os = require('os'), path = require('path');

const LANES = Number(process.env.HUDINI_TEST_JOBS) || Math.min(6, Math.max(1, os.availableParallelism() - 1));
const FIRST_PORT = 17790, LANE_PORTS = 400;   // every suite keeps to ports 17790–18189, moved by HUDINI_TEST_PORT_OFFSET
const FIRST_OFFSET = Number(process.env.HUDINI_TEST_PORT_OFFSET || 0);
const TIME_LIMIT = 10 * 60 * 1000;
// These measure how smoothly something plays, so nothing else runs next to them
const ALONE = ['sharehost'];
// These build the same _site/ folder, so they run one after another in one lane
const SITE = ['connectguide', 'migrate', 'report', 'seo', 'sitenav'];
// The longest suites start first, otherwise the last one would run alone at the end
const LONG = ['raffle', 'update', 'winners', 'pausestate', 'roulette', 'features'];

const only = process.argv[2] || '';
const suites = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js') && f.includes(only)).map(f => f.slice(0, -'.test.js'.length)).sort();
const tmp = fs.mkdtempSync(path.join(__dirname, '.tmp-'));   // on the disk: /tmp may be a small one in memory
const running = new Set(), failed = [];
let checks = 0;

function portIsFree(port){
  return new Promise(done => {
    const server = net.createServer().once('error', () => done(false));
    server.listen(port, () => server.close(() => done(true)));
  });
}
// Port offsets for the lanes; a range where another program holds a port is skipped
async function freeOffsets(count){
  const offsets = [];
  for(let offset = FIRST_OFFSET; offsets.length < count; offset += LANE_PORTS){
    const ports = Array.from({ length: LANE_PORTS }, (_, i) => FIRST_PORT + offset + i);
    if((await Promise.all(ports.map(portIsFree))).every(Boolean)) offsets.push(offset);
  }
  return offsets;
}

// A suite is a process group of its own: whatever it left running (a Host after a crash) ends with it
function killGroup(proc){ try{ process.kill(-proc.pid, 'SIGKILL'); }catch{} }

function runSuite(name, offset){
  return new Promise(done => {
    const started = Date.now();
    const file = path.join(tmp, name + '.log'), log = fs.openSync(file, 'w');   // a file, not a pipe: a suite that exits at once loses what is still in the pipe
    const proc = spawn(process.execPath, [path.join(__dirname, name + '.test.js')], { detached: true, stdio: ['ignore', log, log],
      env: { ...process.env, TMPDIR: tmp, HUDINI_TEST_PORT_OFFSET: String(offset) } });
    running.add(proc);
    const limit = setTimeout(() => { fs.writeSync(log, '\nstopped: the time limit is over\n'); killGroup(proc); }, TIME_LIMIT);
    proc.on('exit', code => {
      clearTimeout(limit); running.delete(proc); killGroup(proc); fs.closeSync(log);
      const out = fs.readFileSync(file, 'utf8');
      if(code !== 0){
        const lines = out.trimEnd().split('\n'), bad = lines.filter(line => line.startsWith('  ✗ '));
        failed.push({ name, lines: bad.length ? bad : lines.slice(-10) });   // a crash has no failed check: its last lines tell why
      }
      checks += Number(/(\d+)\/\d+ passed/.exec(out)?.[1] || 0);
      console.log(`\n=== ${name}.test.js ===\n${out.trimEnd()}\n=== ${name}.test.js: ${code === 0 ? 'OK' : 'FAILED'} (${Math.round((Date.now() - started) / 1000)} s) ===`);
      done();
    });
  });
}

// Every lane takes the next group of suites until none is left
async function runGroups(groups, offsets){
  const queue = [...groups];
  await Promise.all(offsets.map(async offset => {
    while(queue.length) for(const name of queue.shift()) await runSuite(name, offset);
  }));
}

function cleanUp(){
  for(const proc of running) killGroup(proc);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
for(const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { cleanUp(); process.exit(1); });

(async () => {
  const started = Date.now(), offsets = await freeOffsets(LANES);
  const alone = suites.filter(s => ALONE.includes(s)), site = suites.filter(s => SITE.includes(s));
  const long = LONG.filter(s => suites.includes(s)), rest = suites.filter(s => ![...ALONE, ...SITE, ...LONG].includes(s));
  await runGroups([...long.map(s => [s]), ...(site.length ? [site] : []), ...rest.map(s => [s])], offsets);
  await runGroups(alone.map(s => [s]), offsets.slice(0, 1));
  cleanUp();
  for(const f of failed) console.log(`\n${f.name}.test.js FAILED\n${f.lines.join('\n')}`);
  console.log(`\n${checks} checks in ${suites.length} suites, ${Math.round((Date.now() - started) / 1000)} s`);
  console.log(failed.length ? `${failed.length} of ${suites.length} suites failed: ${failed.map(f => f.name).join(', ')}` : `All ${suites.length} suites passed`);
  process.exitCode = failed.length ? 1 : 0;   // not exit(): the output may still be on its way into a pipe
})();
