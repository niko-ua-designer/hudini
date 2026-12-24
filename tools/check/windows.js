// A picture of every window in every language, over the same prepared stage, plus the text flags of each.
'use strict';
const path = require('path');
const { T, Stream } = require('./stack');
const { findFlags } = require('./flags');
const { sleep } = T;

// The stage is the same every time: fixed ids, nothing running
function prepareStage(){
  const still = [
    { type: 'text', text: 'HUDINI', x: 50, y: 12, fs: 8, font: 'montserrat', color: '#ffffff', stroke: '#000000', sw: 6 },
    { type: 'counter', title: 'Score', value: 7, x: 14, y: 14, fs: 4 },
    { type: 'poll', title: 'Map?', opts: ['Mirage', 'Nuke', 'Inferno'], votes: [3, 5, 1], x: 80, y: 35, fs: 3.2 },
  ];
  beginChange();
  state.raffle = null; selectedId = null; givePick = null;
  state.els = still.map((e, i) => sanitizeEl({ font: 'montserrat', color: '#ffffff', rot: 0, op: 1, anim: 'none', ...e, id: 'check' + i }));
  commit();
}
// A closed section hides what broke in it
const unfold = page => page.evaluate(() => { for(const d of document.querySelectorAll('details')) if(d.parentElement.checkVisibility()) d.open = true; });
const tab = name => async page => { await page.click(`[data-tab=${name}]`); await unfold(page); };
const giveaway = view => async page => {
  await page.evaluate(prepareStage);
  await page.click('[data-tab=raffle]');
  await page.click(`#gNew [data-v=${view}]`);
  await unfold(page);
};

const APP_SIZE = { w: 1000, h: 700 };
const WINDOWS = [
  // the panel of a moderator
  ...['add', 'scenes', 'chat', 'auto', 'raffle', 'cs2', 'sound', 'room'].map(name => ({ name: 'panel-' + name, page: 'mod', go: tab(name) })),
  { name: 'panel-selected', page: 'mod', go: async p => { await tab('add')(p); await p.evaluate(() => select('check0')); }, after: p => p.evaluate(() => select(null)) },
  { name: 'panel-menu', page: 'mod', shows: '#moreMenu', go: p => p.click('#moreBtn'), after: p => p.keyboard.press('Escape') },
  { name: 'panel-people', page: 'mod', shows: '#peopleMenu', go: p => p.click('#peopleBtn'), after: p => p.keyboard.press('Escape') },
  { name: 'panel-name', page: 'mod', shows: '#nameDlg', go: p => p.evaluate(() => { document.getElementById('nameDlg').hidden = false; }), after: p => p.evaluate(() => { document.getElementById('nameDlg').hidden = true; }) },
  ...['reel', 'case', 'wheel', 'capsule'].map(view => ({ name: 'giveaway-' + view, page: 'mod', go: giveaway(view), after: p => p.evaluate(prepareStage) })),
  { name: 'panel-help', page: 'mod', shows: '#hd-giveaway', go: async p => { await tab('add')(p); await p.evaluate(() => HudiniUI.openHelp()); } },
  // the streamer's panel, OBS
  { name: 'streamer-add', page: 'streamer', go: tab('add') },
  { name: 'streamer-room', page: 'streamer', go: tab('room') },
  { name: 'streamer-host', page: 'streamer', go: tab('host') },
  { name: 'streamer-live', page: 'streamer', shows: '#liveHide', go: p => p.click('#viewSeg [data-view=live]') },
  { name: 'streamer-people', page: 'streamer', shows: '#peopleMenu', go: p => p.click('#peopleBtn'), after: async p => { await p.keyboard.press('Escape'); await p.click('#viewSeg [data-view=canvas]'); } },
  { name: 'widget', page: 'widget' },
  { name: 'dock', page: 'dock' },
  // Hudini Host
  ...['home', 'obs', 'mods', 'notify', 'app', 'log'].map(name => ({ name: 'host-' + name, page: 'host', go: async p => { await p.evaluate(v => document.querySelector(`#nav [data-go="${v}"]`).click(), name); await unfold(p); } })),
  { name: 'host-emotes', page: 'host', shows: '#emyModal', go: p => p.evaluate(() => { document.querySelector('#nav [data-go="home"]').click(); document.getElementById('emyOpen').click(); }) },
  // the first screen of the app
  { name: 'app-streamer', page: 'app', go: p => p.click('#tabStr') },
  { name: 'app-moderator', page: 'app', go: p => p.click('#tabMod') },
];

// Clocks, delays, addresses and codes differ in every run: the same sign is drawn in their place. own: the codes of this Host
function maskChanging(own){
  const CHANGING = [[/\b\d{1,2}:\d{2}(:\d{2})?\b/g, '00:00'], [/\b\d{1,3}(\.[\dx]{1,3}){3}\b/g, '0.0.0.0'], [/hudini1:\S+/g, 'hudini1:code'],
    [/\d+(?= ?(мс|ms)(?!\p{L}))/gu, '0'], [/(was online) \d+ \w+/g, '$1 0 s'], [/\b[0-9a-f]{8,}(…[0-9a-f]*)?/g, 'code'], [/hudini-host-\w+/g, 'hudini-host'], [/\b([0-9A-F]{2,4}[: ]){3,}[0-9A-F]{2,4}\b/gi, 'code']];
  const fix = text => CHANGING.reduce((t, [what, sign]) => t.replace(what, sign), own.reduce((t, code) => t.replaceAll(code, 'code'), text));
  const mask = () => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){ const n = walker.currentNode, t = fix(n.data); if(t !== n.data) n.data = t; }
    for(const input of document.querySelectorAll('input[readonly], input[type=text]')){ const t = fix(input.value); if(t !== input.value) input.value = t; }
  };
  mask();
  if(window.__masked) return;
  window.__masked = new MutationObserver(mask);   // a window that refreshes itself every second stays masked
  window.__masked.observe(document.body, { subtree: true, childList: true, characterData: true });
  const style = document.createElement('style'); style.textContent = '.spark { display: none !important } #toast { visibility: hidden !important } #chatFeed { flex: none !important; height: 200px !important }';   // the last delays; a message that leaves by itself; the feed takes all the height and pushes the sections out
  document.head.append(style);
}

const PAGES = {
  mod: (s, lang) => s.moderator('Alex', { lang, w: 1440, h: 1800 }),   // tall: everything in a tab is in the picture; the streamer's panel has the usual height
  streamer: (s, lang) => s.streamer({ lang, w: 1440, h: 900 }),
  widget: (s, lang) => s.widget({ lang }),
  dock: (s, lang) => s.dock({ lang }),
  host: (s, lang) => s.hostWindow({ lang, h: 1600 }),
  app: async (s, lang) => { const p = await s.page('app', { lang, ...APP_SIZE }); await p.goto(`${s.web.url}/app/start.html`); await p.waitForFunction(() => window.hudiniStartReady); return p; },
};

async function shoot(page, file, own){
  await sleep(700);   // the window has drawn itself and its hints are gone
  await page.mouse.move(0, 0);
  await page.evaluate(maskChanging, own);
  await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
}

// → [{ kind, text, where, window, lang }]
async function checkWindows({ langs, shotsDir, only }){
  const flags = [];
  const list = WINDOWS.filter(w => !only || only.test(w.name));
  if(!list.length) throw new Error(`no window is called ${only}`);
  for(const lang of langs) await T.step('windows in ' + lang, async () => {
    const stream = await new Stream().start();   // a new Host for each language: its log and counters do not depend on what was checked before
    try{
      const code = (await stream.host.code()).data, own = [code.room, String(stream.host.modPort), String(stream.host.port), String(T.PORTS.web)];
      const earlier = await PAGES.mod(stream, lang === 'ru' ? 'en' : 'ru');   // the screen was left by a moderator with another language: nothing of it may stay
      await earlier.evaluate(prepareStage); await sleep(700); await earlier.context().close();
      const open = {};
      for(const name of Object.keys(PAGES)) open[name] = await PAGES[name](stream, lang);   // all of them, with --only too: the windows show who is online
      await open.mod.evaluate(prepareStage);
      for(const win of list){
        const page = open[win.page];
        try{
          await win.go?.(page);
          if(win.shows && !await T.until(() => page.isVisible(win.shows))) throw new Error(win.shows + ' did not open');
          await shoot(page, path.join(shotsDir, `${win.name}.${lang}.png`), own);
          for(const f of await findFlags(page, lang)) flags.push({ ...f, window: win.name, lang });
          await win.after?.(page);
          T.check(true, `${win.name} ${lang}: picture taken`);
        }catch(e){ T.check(false, `${win.name} ${lang}: ${String(e.message).split('\n')[0]}`); }
      }
    }finally{ await stream.close(); }
  });
  return flags;
}

module.exports = { checkWindows, WINDOWS };
