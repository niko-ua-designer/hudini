// One whole stream from start to end: the streamer, two moderators, the OBS widget and viewers in chat use the main features.
// Each step is a moment of a real stream; after it the stream and every panel must agree.
'use strict';
const fs = require('fs'), path = require('path');
const { T, Stream, say, isOnline, CHANNEL } = require('./stack');
const { installEars, hear } = require('./ears');
const { step, check, eq, until, sleep } = T;

const openTab = (page, name) => page.click(`[data-tab=${name}]`);
const elements = page => page.evaluate(() => { const s = typeof lastState === 'undefined' ? state : lastState; return JSON.stringify([...s.els, ...(s.raffle ? [s.raffle] : [])].map(e => Object.entries(e).sort(([a], [b]) => a < b ? -1 : 1))); });   // every property: colour, size, volume, entries
const widgetTexts = widget => widget.$$eval('.el .txt', nodes => nodes.map(n => n.textContent));
const videoMoves = (page, kind) => page.evaluate(async kind => {   // the picture itself changes and is not black: a running clock proves neither
  const v = [...nodes.values()].find(n => n._el.type === 'stream' && n._el.kind === kind)?.querySelector('video');
  if(!v?.videoWidth) return false;
  const c = new OffscreenCanvas(64, 36).getContext('2d', { willReadFrequently: true });
  const frame = () => { c.drawImage(v, 0, 0, 64, 36); return c.getImageData(0, 0, 64, 36).data; };
  const a = frame(); await new Promise(r => setTimeout(r, 700)); const b = frame();
  let light = 0, moved = 0; for(let i = 0; i < a.length; i += 4){ light += b[i] + b[i + 1] + b[i + 2]; moved += Math.abs(a[i] - b[i]) > 20; }
  return light / (64 * 36 * 3) > 8 && moved > 5;
}, kind);

async function playStream({ shotsDir }){
  const s = await new Stream().start();
  let streamer, anna, boris, widget;
  const panels = () => [streamer, anna, boris], everyone = () => [...panels(), widget];
  const agree = async what => check(await until(async () => new Set(await Promise.all(everyone().map(elements))).size === 1, 10000), what + ': the same on the stream and in all three panels');
  const chat = (viewer, text) => say(everyone(), viewer, text);
  const control = (action, more = {}) => s.host.api('/api/control', { action, ...more });
  const shotAll = async moment => { for(const [name, page] of [['widget', widget], ['streamer', streamer], ['anna', anna], ['boris', boris]]) await page.screenshot({ path: path.join(shotsDir, `${moment}.${name}.png`) }); };
  const openWidget = async () => { widget = await s.page('widget', { w: 1920, h: 1080 }); await widget.addInitScript(installEars); await widget.goto((await s.host.api('/api/status')).obsLink); };

  try{
    await step('everyone comes', async () => {
      await openWidget();
      [streamer, anna, boris] = [await s.streamer(), await s.moderator('Anna', { lang: 'en' }), await s.moderator('Boris', { lang: 'de' })];
      for(const p of panels()) await p.evaluate(ch => chatConnect(ch), CHANNEL);
      check(await until(async () => (await s.host.api('/api/status')).obsOnline), 'the Host sees the widget in OBS');
      check(await until(async () => /1920×1080/.test(await anna.textContent('#obsStatus'))), 'the moderator sees it too');
    });

    await step('a text: one moderator adds, the other moves, the first undoes', async () => {
      await openTab(anna, 'add'); await anna.fill('#newText', 'WELCOME'); await anna.click('#addText');
      check(await until(async () => (await widgetTexts(widget)).includes('WELCOME')), 'the text is on stream');
      await agree('added');
      await boris.evaluate(() => { beginChange(); state.els[0].x = 20; state.els[0].y = 15; commit(); });
      await agree('moved');
      await anna.evaluate(() => { const c = state.els[0]; beginChange(); c.text = 'HELLO'; commit(); });
      await agree('renamed');
      await anna.click('#undoBtn');
      check(await until(async () => (await widgetTexts(widget)).includes('WELCOME')), 'undo brings the old text back');
      eq(await anna.evaluate(() => state.els[0].x), 20, 'and keeps the move of the other moderator');
    });

    await step('timer, counter and chat on stream', async () => {
      await openTab(anna, 'add');
      for(const type of ['stopwatch', 'counter']) await anna.click(`[data-add=${type}]`);
      await anna.click('#addChatFeed');
      await agree('three elements');
      await chat('Viewer1', 'hello stream');
      check(await until(() => widget.evaluate(() => /hello stream/.test(document.querySelector('.chat')?.textContent))), 'a message of a viewer is on stream');
      check(await until(() => boris.evaluate(() => /hello stream/.test(document.getElementById('chatFeed').textContent))), 'and in the panel');
    });

    await step('a poll in chat', async () => {
      await anna.click('[data-add=poll]'); await anna.click('#pToggle');
      check(await until(() => boris.evaluate(() => state.els.some(e => e.type === 'poll' && e.running))), 'the poll runs');
      await chat('Viewer1', '1'); await chat('Viewer2', '2'); await chat('Viewer3', '2');
      const votes = page => page.evaluate(() => (typeof lastState === 'undefined' ? state : lastState).els.find(e => e.type === 'poll').votes.join());
      check(await until(async () => (await Promise.all(everyone().map(votes))).every(v => v === '1,2,0'), 10000), 'three viewers are three votes everywhere', await Promise.all(everyone().map(votes)));
      await chat('Viewer1', '2');
      check(await until(async () => (await Promise.all(everyone().map(votes))).every(v => v === '0,3,0'), 10000), 'a viewer who votes again changes the vote, not adds one', await Promise.all(everyone().map(votes)));
      await shotAll('1-elements');
    });

    await step('a scene is saved and shown again', async () => {
      await openTab(boris, 'scenes'); await T.autoKit(boris, 'Start');
      const count = await boris.evaluate(() => state.els.length);
      await boris.click('#sceneSave');
      check(await until(() => boris.evaluate(() => scenes[room]?.some(x => x.name === 'Start'))), 'saved');
      await boris.click('#moreBtn'); await boris.click('#clearAll');
      check(await until(async () => await widget.evaluate(() => lastState.els.length) === 0), 'cleared: the stream is empty');
      await boris.click('.scene [data-a=show]');
      check(await until(async () => await widget.evaluate(() => lastState.els.length) === count), 'the scene brings everything back');
      await agree('the scene');
    });

    for(const view of ['reel', 'case', 'wheel', 'capsule']) await step('giveaway: ' + view, async () => {
      await anna.evaluate(() => {
        beginChange(); if(state.raffle) rafReset(state.raffle); state.raffle = null; state.els = []; selectedId = null; givePick = null; commit();
      });
      check(await until(() => widget.evaluate(() => !document.querySelector('.el')), 30000), 'the stream is empty');   // the old giveaway fades out first
      await anna.evaluate(view => {
        createGive(view);
        beginChange(); Object.assign(giveCurrent(), { source: 'chat', hidden: false }); commit();
      }, view);
      await openTab(anna, 'raffle');
      await anna.click('#gCollect');
      check(await until(() => boris.evaluate(() => state.raffle?.phase === 'collect')), 'entries are open');
      const word = await anna.evaluate(() => state.raffle.kw);
      for(const viewer of ['Viewer1', 'Viewer2', 'Viewer2', 'Viewer3']) await chat(viewer, word);   // one of them twice
      check(await until(() => anna.evaluate(() => state.raffle.n === 3)), 'three viewers entered', await anna.evaluate(() => state.raffle.n));
      await anna.click('#gCollect');
      check(await until(() => widget.evaluate(() => lastState.raffle?.phase === 'closed')), 'entries are closed');
      await hear(widget);
      await anna.click('#gSpin');
      const isResult = () => widget.evaluate(() => !!document.querySelector('.raf[data-ph=result], .case[data-ph=result], .rou[data-ph=result]'));
      check(await until(isResult, 40000), 'the result is on stream');
      const sound = await hear(widget);
      check(sound.peak > 0.01 || sound.files > 0, 'the spin is heard: ' + JSON.stringify(sound));
      const winner = await anna.evaluate(() => { const g = giveCurrent(); return state.raffle?.winner || g.viewer || ''; });
      check(/^viewer[123]$/i.test(winner), 'the winner is one of the viewers: ' + winner);
      check(await until(() => widget.evaluate(w => [...document.querySelectorAll('.el')].some(e => e.innerText.toLowerCase().includes(w.toLowerCase())), winner)), 'and the stream shows this winner');
      await agree('the giveaway');
      await shotAll('2-giveaway-' + view);
    });

    await step('CS2 on stream', async () => {
      const token = JSON.parse(fs.readFileSync(path.join(s.host.dir, 'overlay-host.json'), 'utf8')).gsiToken;
      await fetch(`http://127.0.0.1:${s.host.port}/gsi`, { method: 'POST', body: JSON.stringify({ auth: { token }, provider: { steamid: '1' }, map: { name: 'de_inferno', round: 17, phase: 'live', team_ct: { score: 9 }, team_t: { score: 8 } },
        round: { phase: 'live' }, player: { steamid: '1', name: 'streamer', team: 'CT', state: { health: 65, armor: 100, money: 4000, round_kills: 1 }, match_stats: { kills: 21, deaths: 8, assists: 3 } } }) });
      await openTab(anna, 'add'); await anna.click('[data-add=cs2]');
      check(await until(() => widget.evaluate(() => /21/.test([...nodes.values()].find(n => n._el.type === 'cs2')?.textContent))), 'the kills from the game are on stream');
    });

    await step('a moderator shows a camera, the streamer agrees', async () => {
      await s.host.api('/api/perms', { perms: { cam: true } });
      check(await until(() => anna.evaluate(() => !$('bcCam').disabled)), 'the button is on');
      await anna.click('#bcCam');
      const media = async () => (await (await fetch(`${s.host.base}/api/status`)).json()).media;
      check(await until(async () => (await media()).pending.length === 1, 10000), 'the question is in the dock');
      await control('mediaallow', { key: (await media()).pending[0].key });
      check(await until(() => videoMoves(widget, 'cam'), 30000), 'the picture on stream moves and is not black');
      await shotAll('3-camera');
      await control('mediastop', { key: (await media()).live[0].sid });
      check(await until(() => anna.evaluate(() => !hudiniBroadcast.hub.local('cam'))), '«stop» in the dock ends it');
    });

    await step('the streamer pauses the moderators and hides the overlay', async () => {
      await control('pause');
      const before = await elements(widget);
      await sleep(500);
      await openTab(boris, 'add'); await boris.evaluate(() => { $('newText').value = 'NOT NOW'; $('addText').click(); });
      await sleep(1500);
      check(await elements(widget) === before, 'a paused moderator changes nothing on stream');
      await control('resume');
      check(await isOnline(boris) && await isOnline(anna), 'the moderators come back by themselves');
      await agree('after the pause');
      await control('hide');
      const seen = () => widget.evaluate(() => [...document.querySelectorAll('.el')].some(e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })));
      check(await until(async () => !(await seen())), 'hidden: nothing is visible');
      await control('show');
      check(await until(seen), 'shown again');
    });

    await step('the Host restarts in the middle of the stream', async () => {
      await agree('before the restart');
      const before = await elements(widget);
      await s.restartHost();
      for(const [name, p] of [['Anna', anna], ['Boris', boris]]) check(await isOnline(p), name + ' is back', await p.textContent('#status'));
      // the streamer's key lives as long as the Host: the panel says so and is opened again from the Host window
      check(await until(async () => /Открыть пульт/.test(await streamer.textContent('#status'))), 'the panel of the streamer says what to do', await streamer.textContent('#status'));
      await streamer.context().close(); streamer = await s.streamer();
      await agree('after the restart');
      check(await elements(widget) === before, 'nothing is lost');
      await openTab(anna, 'add'); await anna.fill('#newText', 'STILL HERE'); await anna.click('#addText');
      check(await until(async () => (await widgetTexts(widget)).includes('STILL HERE'), 15000), 'and changes still reach the stream');
    });

    await step('OBS reloads the widget', async () => {
      const before = await elements(anna);
      await widget.context().close(); await openWidget();
      check(await until(async () => await elements(widget) === before, 15000), 'the same screen comes back');
      await shotAll('4-end');
    });

    await step('the streamer starts the computer again, no panel is open', async () => {
      await sleep(3000);   // the Host has saved the screen
      const before = await elements(widget);
      for(const p of everyone()) await p.context().close();
      await s.restartHost(); await openWidget();
      check(await until(async () => await elements(widget) === before, 15000), 'the Host itself keeps the screen');
    });
  }finally{ await s.close(); }
}

module.exports = { playStream };
