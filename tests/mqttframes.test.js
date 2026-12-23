// The Host reads every byte of an MQTT connection when it arrives, also as many small WebSocket messages at once.
// Bun hands a stream's buffer out one piece per read(), so pieces used to stay unread and the client got no answer.
'use strict';
const mqtt = require('mqtt-packet'), WebSocket = require('ws');
const T = require('./lib');
const { step, check, until } = T;

(async () => {
  const host = T.startHost({ OVERLAY_SITE: 'off' }); await host.ready();
  const { room, pass } = (await host.code()).data;

  async function subscribeInPieces(url, login){
    const ws = new WebSocket(url, 'mqtt', { rejectUnauthorized: false });
    const parser = mqtt.parser(), got = [];
    parser.on('packet', p => got.push(p.cmd));
    ws.on('message', data => parser.parse(data));
    await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); });
    ws.send(mqtt.generate({ cmd:'connect', clientId:'pieces', ...login }));
    // without waiting for «connack» (MQTT allows that): the pieces arrive while the login is being checked
    const packet = mqtt.generate({ cmd:'subscribe', messageId:1, subscriptions:[{ topic:`stream-overlay/v1/${room}/state`, qos:0 }] });
    for(const byte of packet){ await new Promise(setImmediate); ws.send(Buffer.from([byte])); }
    check(await until(() => got.includes('connack'), 5000), 'connected');
    check(await until(() => got.includes('suback'), 5000), `a subscribe sent in ${packet.length} one-byte messages is answered`);
    ws.close();
  }

  await step('local port (OBS widget)', () => subscribeInPieces(`ws://localhost:${host.port}/mqtt`));
  await step('moderators\' port', () => subscribeInPieces(`wss://127.0.0.1:${host.modPort}/mqtt`, { username: 'mod', password: Buffer.from(pass) }));

  await host.stop();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
