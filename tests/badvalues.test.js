// Values of the wrong type in moderators' messages: an object with its own toString / valueOf where a string or a number
// is expected. Signed with the room's real moderator key, so they pass every check before the type. No browser.
'use strict';
const mqtt = require('mqtt');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

const PORT = 17990 + Number(process.env.HUDINI_TEST_PORT_OFFSET || 0), MPORT = PORT + 1;
const subtle = globalThis.crypto.subtle;
const bad = { toString: 1, valueOf: 1 };

(async () => {
  const host = T.startHost({ OVERLAY_PORT: String(PORT), OVERLAY_SITE: 'off' });
  await host.ready();
  const code = (await host.code()).data;
  const aes = await subtle.importKey('raw', Buffer.from(code.k, 'base64url'), 'AES-GCM', false, ['encrypt']);
  const signKey = await subtle.importKey('jwk', code.s, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signed = async obj => {
    const iv = crypto.getRandomValues(new Uint8Array(12)), ct = Buffer.from(await subtle.encrypt({ name: 'AES-GCM', iv }, aes, Buffer.from(JSON.stringify(obj))));
    const sig = Buffer.from(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signKey, Buffer.concat([iv, ct])));
    return Buffer.concat([Buffer.from([1, 1]), iv, sig, ct]);
  };
  const c = mqtt.connect(`wss://127.0.0.1:${MPORT}/mqtt`, { username: 'mod', password: code.pass, reconnectPeriod: 0, rejectUnauthorized: false });
  await new Promise((res, rej) => { c.on('connect', res); c.on('error', rej); });
  const send = async (topic, obj) => c.publish(`stream-overlay/v1/${code.room}/${topic}`, await signed(obj), { qos: 0 });
  const alive = () => host.proc.exitCode === null;
  const dock = () => fetch(`http://localhost:${PORT}/api/status`).then(r => r.json());
  const survives = async (topic, obj, what) => {
    if(!alive()) return check(false, what + ': the Host is already gone');
    await send(topic, obj);
    await sleep(700);   // the screen is parsed a quarter of a second later
    check(alive(), what);
  };

  await step('the screen (state topic)', async () => {
    await survives('state', { t: bad, els: [] }, 'time of the screen');
    await survives('state', { t: Date.now(), els: [{ id: 'a', type: 'image', src: bad }] }, 'source of an element');
    await survives('state', { t: Date.now(), els: [{ id: 'a', type: 'web', url: bad, label: bad }] }, 'address and label');
    if(!alive()) return;
    await send('state', { t: Date.now(), els: [{ id: 'good', type: 'text', text: 'still here' }] });
    check(await until(async () => (await dock()).els?.[0]?.id === 'good', 4000), 'the next screen is still read');
  });

  await step('CS2 series commands (cs2cmd topic)', async () => {
    await survives('cs2cmd', { t: bad, op: 'reset' }, 'time of the command');
    await survives('cs2cmd', { t: Date.now(), op: 'bo', bo: bad }, 'format of the series');
    await survives('cs2cmd', { t: Date.now(), op: 'edit', bo: bad, names: { a: bad, b: [bad] }, maps: [{ map: bad, a: { name: bad, score: bad }, b: { score: [bad] }, at: bad }] }, 'names, maps and scores');
  });

  await step('the panel about itself (me topic)', async () => {
    await survives('me', { name: bad, ver: bad, chan: bad }, 'name, version and channel');
  });

  c.end(true);
  await host.stop();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
