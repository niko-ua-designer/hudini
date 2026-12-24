// The whole stream as the checks use it: the Host, the streamer's panel, moderators, the OBS widget and viewers in chat.
// Everything real except the camera, the screen and the network (tests/lib.js), so a check needs no person and no internet.
'use strict';
const fs = require('fs');
const T = require('../../tests/lib');
const { until } = T;

T.extraArgs.push('--use-fake-device-for-media-stream=device-count=2', '--use-fake-ui-for-media-stream',
  '--auto-select-desktop-capture-source=Entire screen', '--autoplay-policy=no-user-gesture-required');   // OBS lets a page play sound without a click

const CHANNEL = 'chan';
const EMOTE_SITES = /^https:\/\/(7tv\.io|api\.betterttv\.net|api\.frankerfacez\.com)\//;
const isOnline = page => until(async () => (await page.getAttribute('#status', 'class')).includes('ok'), 30000);   // a refused panel tries again every few seconds

// Twitch chat without the network. A panel may read it twice (the feed and the chat element on the stage): every reader hears __say
function fakeTwitch(){
  const Real = window.WebSocket, readers = new Set();
  window.WebSocket = class extends Real {
    constructor(url, protocols){
      if(!String(url).includes('irc-ws')) return new Real(url, protocols);
      const reader = { send(text){ if(text.startsWith('JOIN')) setTimeout(() => reader.onmessage?.({ data: ':tmi.twitch.tv 366 justinfan #chan :End' }), 10); }, close(){ readers.delete(reader); } };
      readers.add(reader); setTimeout(() => reader.onopen?.(), 5);
      return reader;
    }
  };
  window.__say = line => { for(const r of readers) r.onmessage?.({ data: line }); };
}

// An interrupted run (Ctrl+C, a time limit) takes its Host with it
let hostProcess = null;
for(const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { hostProcess?.kill('SIGKILL'); process.exit(130); });

class Stream {
  async start(){
    this.web = await T.webServer();
    await this.startHost();
    await this.host.api('/api/ui', { tourDone: true });   // the tour would cover the Host window
    return this;
  }
  async startHost(dir){
    // A Host left from an interrupted run would answer instead of this one, with its old code
    if(await fetch(`http://127.0.0.1:${T.PORTS.host}/`).then(() => true, () => false)) throw new Error(`port ${T.PORTS.host} is taken: another check is running, or its Host was left behind`);
    this.host = T.startHost({ OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: this.web.url, ...(dir ? { OVERLAY_HOST_DIR: dir } : {}) });
    hostProcess = this.host.proc;
    if(!await this.host.ready()) throw new Error('the Host did not start:\n' + this.host.log().slice(-2000));
  }
  async restartHost(){
    const { dir } = this.host;
    await this.host.stop();
    await this.startHost(dir);
  }

  async page(name, options){
    const page = await T.newPage(name, options);
    await page.addInitScript(fakeTwitch);
    page.on('response', r => { if(r.status() === 404 && r.url().startsWith(this.web.url) && !r.url().includes('/version.json')) T.pageErrors.push(`${name}: no such file ${new URL(r.url()).pathname}`); });   // version.json: only the built site has it
    await page.context().route(EMOTE_SITES, r => r.fulfill({ status: 404, body: '{}', headers: { 'access-control-allow-origin': '*' } }));
    return page;
  }
  // A moderator who has already added the streamer: the saved session holds the address, the password and the room keys
  async moderator(name, options = {}){
    const code = (await this.host.code()).data;
    const page = await this.page(name, options);
    await page.addInitScript(([session, name]) => {
      if(localStorage.getItem('check.seeded')) return;
      const store = JSON.parse(localStorage.getItem('fake.store') || '{}');
      Object.assign(store, { 'app.sessions': [session], 'overlay.modName': name });
      localStorage.setItem('fake.store', JSON.stringify(store)); localStorage.setItem('check.seeded', '1');
    }, [{ id: code.room, name: 'Streamer', pass: code.pass, fp: code.fp, addrs: [{ h: '127.0.0.1', port: this.host.modPort, net: 'lan' }],
      k: code.k, p: code.p, s: code.s, pinned: false, added: Date.now(), last: 0, lastNet: '' }, name]);
    await page.goto(`${this.web.url}/panel/moderator.html?session=${code.room}`);
    if(!await isOnline(page)) throw new Error(name + ' did not connect');
    return page;
  }
  async streamer(options = {}){
    const page = await this.page('streamer', { app: false, ...options });
    const key = await this.host.api('/api/streamer/open', {});
    await page.goto(`${key.url}?streamer=1#hk=${key.key}&port=${key.port}`);
    if(!await isOnline(page)) throw new Error('the streamer panel did not connect');
    await page.waitForFunction(() => !!window.hudiniBroadcast);
    return page;
  }
  async widget({ throughHost = false, ...options } = {}){
    const page = await this.page('widget', { w: 1920, h: 1080, ...options });
    const url = new URL((await this.host.api('/api/status')).obsLink);
    if(throughHost) url.searchParams.set('p2', '1');   // no direct road: media goes through the Host
    await page.goto(url.href);
    return page;
  }
  async hostWindow(options = {}){
    const page = await this.page('host', { app: false, w: 1000, h: 1100, ...options });
    await page.goto(`${this.host.admin}/auth?t=${this.host.token}`);
    await page.waitForURL(u => new URL(u).pathname === '/');
    await page.waitForFunction(() => document.getElementById('ver').textContent !== '—');
    return page;
  }
  async dock(options = {}){
    const page = await this.page('dock', { app: false, w: 380, h: 800, ...options });
    await page.goto(`${this.host.base}/dock?lang=${options.lang || 'ru'}`);
    await until(async () => await page.locator('#togs .k-sw').count() > 0);
    return page;
  }
  async close(){
    await T.closeBrowser(); await this.host.stop(); await this.web.close();
    fs.rmSync(this.host.dir, { recursive: true, force: true });
  }
}

// One viewer's message, delivered to every page that reads the chat (each reads Twitch by itself on a real stream)
let messageNo = 0;
async function say(pages, viewer, text){
  const id = 'c0000000-0000-4000-8000-' + String(++messageNo).padStart(12, '0');
  const login = viewer.toLowerCase();
  const line = `@badge-info=;badges=;color=#1E90FF;display-name=${viewer};emotes=;id=${id};mod=0;subscriber=0 :${login}!${login}@x.tmi.twitch.tv PRIVMSG #${CHANNEL} :${text}`;
  await Promise.all(pages.map(p => p.evaluate(l => window.__say(l), line)));
}

module.exports = { T, Stream, say, isOnline, CHANNEL };
