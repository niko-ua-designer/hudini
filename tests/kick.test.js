// «Disconnect» of one moderator: the Host does not let that panel back for a while (by its clientId and its address),
// the streamer can let it back, and a new code forgets the list. No browser.
'use strict';
const os = require('os'), mqtt = require('mqtt');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;
const KICK_MS = 4000;
// an address of this computer that is not loopback: how a moderator over VPN or LAN looks to the Host
const LAN = Object.values(os.networkInterfaces()).flat().find(a => a.family === 'IPv4' && !a.internal)?.address;

(async () => {
  const host = T.startHost({ OVERLAY_SITE: 'off', HUDINI_TEST_KICK_MS: String(KICK_MS) }); await host.ready();
  await until(async () => (await host.api('/api/status')).room);
  const status = () => host.api('/api/status');
  const open = [];
  // resolves with the client, or with the return code of the refusal
  const login = async (clientId, addr = '127.0.0.1') => {
    const { pass } = await host.api('/api/code');
    const c = mqtt.connect(`wss://${addr}:${host.modPort}/mqtt`, { clientId, username: 'mod', password: pass, rejectUnauthorized: false, reconnectPeriod: 0, connectTimeout: 5000 });
    open.push(c);
    return new Promise(ok => { c.on('connect', () => ok(c)); c.on('error', e => ok(e.code ?? e.message)); });
  };
  const kick = key => host.api('/api/control', { action: 'kick', key });
  // status of a request for files or emotes on the moderators' port
  const get = async (path, addr) => {
    const { pass } = await host.api('/api/code');
    return new Promise((ok, no) => require('https').get(`https://${addr}:${host.modPort}${path}`, { rejectUnauthorized: false, headers: { authorization: `Bearer ${pass}` } }, r => { r.resume(); ok(r.statusCode); }).on('error', no));
  };
  const gone = c => until(() => !c.connected, 5000);

  await step('the same panel is refused, another one from 127.0.0.1 is not', async () => {
    const a = await login('mod_kickA');
    check(a.connected, 'in');
    const r = await kick('mod_kickA');
    check(r.ok && r.until > Date.now(), 'disconnected', r);
    check(await gone(a), 'the connection is closed');
    eq(await login('mod_kickA'), 5, 'not let back');   // these clients tell no version, as panels before 1.2.0-rc.2
    const other = await login('mod_other');
    check(other.connected, 'loopback is not blocked by its address: all guests of a tunnel come from it', other);
    other.end(true);
    eq((await status()).kicked.map(k => [k.id, k.ip, k.until === r.until]), [['mod_kickA', '127.0.0.1', true]], 'the Host window lists it');
    check(/disconnected a moderator.*not let in for/.test(host.log()) && /disconnected by the streamer/.test(host.log()), 'both are in the log');
  });

  await step('«Let back in» is of the management window only', async () => {
    const r = await fetch(host.base + '/api/mods/allow', { method: 'POST', headers: { origin: host.base, 'content-type': 'application/json' }, body: JSON.stringify({ id: 'mod_kickA' }) });
    eq(r.status, 403, 'the dock and the widget page cannot');
    eq((await host.api('/api/mods/allow', { id: 'mod_nobody' })).ok, false, 'nobody to let back');
    eq((await host.api('/api/mods/allow', { id: 'mod_kickA' })).ok, true, 'allowed');
    const a = await login('mod_kickA');
    check(a.connected, 'back', a);
    eq((await status()).kicked, [], 'the list is empty');
    a.end(true);
  });

  await step('another address is blocked as well: a reopened panel does not get in', async () => {
    if(!LAN) return console.log('  (no address besides 127.0.0.1 on this computer: skipped)');
    const a = await login('mod_lanA', LAN);
    check(a.connected, 'in over the network', a);
    await kick('mod_lanA'); await gone(a);
    eq(await login('mod_lanNew', LAN), 5, 'a new clientId from the same address');
    eq([await get('/files', LAN), await get('/emotes/set/my/g', LAN)], [403, 403], 'neither files nor emotes with the password');
    eq(await get('/files', '127.0.0.1'), 200, 'loopback keeps its files');
    const local = await login('mod_local');
    check(local.connected, 'others are not affected', local);
    local.end(true);
    await host.api('/api/mods/allow', { id: 'mod_lanA' });
    const b = await login('mod_lanNew', LAN);
    check(b.connected, 'allowed again together with the address', b);
    eq(await get('/files', LAN), 200, 'and the files are back');
    b.end(true);
  });

  await step('the refusal ends by itself', async () => {
    const a = await login('mod_time');
    await kick('mod_time'); await gone(a);
    eq(await login('mod_time'), 5, 'refused');
    await sleep(KICK_MS + 300);
    eq((await status()).kicked, [], 'forgotten');
    const b = await login('mod_time');
    check(b.connected, 'in again', b);
    b.end(true);
  });

  await step('«New code» forgets the list', async () => {
    const a = await login('mod_code');
    await kick('mod_code'); await gone(a);
    await host.api('/api/code/new', {});
    eq((await status()).kicked, [], 'empty');
    const b = await login('mod_code');
    check(b.connected, 'with the new code', b);
    b.end(true);
  });

  for(const c of open) c.end(true);
  await host.stop();

  await step('the refusal depends on the version of the panel: before 1.2.0-rc.3 it never came back after a 3', async () => {
    const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } }), { panel } = S;
    const mod = async () => (await S.host.api('/api/status')).modList.find(m => !m.me);
    await panel.evaluate(() => { window.__codes = []; });
    for(const [ver, code] of [['1.2.0-rc.2', 5], ['1.2.0-rc.3', 3], ['1.2.0', 3]]){
      await panel.evaluate(() => homeClient.on('error', e => __codes.push(e.code)));
      const tell = () => panel.evaluate(async ver => homeClient.publish(topics(room).base + '/me', await sealJSON(KEYS, { name: 'kick', ver, t: Date.now() }, true), { qos: 1 }) && null, ver);
      check(await until(async () => { await tell(); await sleep(200); return (await mod())?.ver === ver; }), ver + ' is known to the Host');
      const { id } = await mod();
      await S.host.api('/api/control', { action: 'kick', key: id });
      check(await until(() => panel.evaluate(() => __codes.length)), ver + ': refused');
      eq(await panel.evaluate(() => __codes.splice(0)), [code], ver + ': the code');
      await S.host.api('/api/mods/allow', { id });
      await panel.evaluate(() => { dropHome(); reopenHome(); });
      check(await until(mod), ver + ': back');
    }
    await S.close(); await T.closeBrowser();
  });
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
