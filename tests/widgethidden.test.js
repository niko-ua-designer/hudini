// The widget does no work for what nobody sees: faded elements are invisible to the renderer, their animations stand still,
// CS2 and the case are not drawn, videos pause while the streamer hides the overlay. Shown again, everything is up to date.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel: mod, widget: wid, host } = S;
  const edit = code => mod.evaluate(`(() => { beginChange(); const by = id => state.els.find(e => e.id === id); ${code} commit(); })()`);
  const show = (id, on) => edit(`by('${id}').hidden = ${!on};`);
  const look = id => wid.evaluate(id => { const n = document.querySelector(`.el[data-id="${id}"]`), s = getComputedStyle(n.querySelector('.fx'));
    return [getComputedStyle(n).visibility, s.animationPlayState]; }, id);
  const caseRuns = () => wid.evaluate(() => !!document.querySelector('.case')._loop);
  const paused = () => wid.evaluate(() => document.querySelector('.el video').paused);
  const score = () => wid.evaluate(() => document.querySelector('.cs2').textContent);
  const feed = ct => wid.evaluate(ct => { CS2 = { at: Date.now(), t: Date.now(), ct, tt: 1, map: 'de_dust2' }; for(const n of nodes.values()) if(n._el.type === 'cs2') paintNode(n, n._el, n._z); }, ct);

  await wid.context().route('https://media.example/**', r => r.fulfill({ status: 404, body: '' }));

  await step('a text, a video, a CS2 score and an opening case are on screen', async () => {
    await edit(`state.els = [
      sanitizeEl({ id: 'txt', type: 'text', text: 'PULSE', anim: 'pulse' }),
      sanitizeEl({ id: 'vid', type: 'video', src: 'https://media.example/nothing.webm' }),
      sanitizeEl({ id: 'cs', type: 'cs2', view: 'score' }),
      sanitizeEl({ id: 'box', type: 'case', items: [{ n: 'a', r: 2, p: 100 }], reel: Array(60).fill(0), win: 0, openAt: Date.now(), hideAfter: 60 }) ];`);
    check(await until(() => wid.evaluate(() => document.querySelectorAll('.el').length === 4)), 'four elements');
    // there is no real video file: the element only records whether it is playing
    await wid.evaluate(() => { const v = document.querySelector('.el video'); v._p = false; Object.defineProperty(v, 'paused', { get: () => v._p });
      v.play = () => { v._p = false; return Promise.resolve(); }; v.pause = () => { v._p = true; }; });
    await feed(4);
    check(await until(caseRuns), 'the case draws frames');
    eq(await look('txt'), ['visible', 'running'], 'the text is visible and animated');
  });

  await step('hidden elements stop costing anything after the fade', async () => {
    for(const id of ['txt', 'vid', 'cs', 'box']) await show(id, false);
    check(await until(async () => (await look('txt')).join() === 'hidden,paused'), 'invisible to the renderer, the animation stands', await look('txt'));
    check(await until(async () => !(await caseRuns())), 'the case draws no frames');
    check(await paused(), 'the video is paused');
    const before = await score(); await feed(9);
    eq(await score(), before, 'the CS2 score is not redrawn');
  });

  await step('shown again: everything is current', async () => {
    for(const id of ['txt', 'vid', 'cs', 'box']) await show(id, true);
    check(await until(async () => (await look('txt')).join() === 'visible,running'), 'the text is back');
    check(await until(async () => (await score()).includes('9')), 'the CS2 score is repainted', await score());
    check(await until(caseRuns), 'the case draws again');
    check(await until(async () => !(await paused())), 'the video plays');
  });

  await step('the streamer hides the whole overlay', async () => {
    await host.api('/api/control', { action: 'hide' });
    check(await until(async () => (await look('txt')).join() === 'hidden,paused'), 'nothing is rendered', await look('txt'));
    check(await paused(), 'the video is paused');
    check(await until(async () => !(await caseRuns())), 'the case draws no frames');
    const before = await score(); await feed(7);
    eq(await score(), before, 'the CS2 score is not redrawn');
    await host.api('/api/control', { action: 'show' });
    check(await until(async () => (await look('txt')).join() === 'visible,running' && !(await paused()) && (await caseRuns())), 'all of it runs again');
    check(await until(async () => (await score()).includes('7')), 'with the current score', await score());
  });

  await step('an expired "show for N seconds" on a layer the streamer hid does not redraw the screen for ever', async () => {
    await host.api('/api/control', { action: 'hideel', key: 'ttl', on: true });
    check(await until(() => wid.evaluate(() => HIDE_IDS.has('ttl'))), 'hidden in the dock');
    // straight to the widget: an open panel would end the timed show itself
    await wid.evaluate(() => applyState({ ...lastState, els: [sanitizeEl({ id: 'ttl', type: 'text', text: 'SOON', ttl: Date.now() + 300 })] }));
    await sleep(1000);
    const n = await wid.evaluate(async () => { const real = applyState; let n = 0; window.applyState = s => { n++; real(s); }; await new Promise(r => setTimeout(r, 1000)); window.applyState = real; return n; });
    check(n <= 1, 'the screen is not applied ten times a second', n);
    await host.api('/api/control', { action: 'hideel', key: 'ttl', on: false });
  });

  await step('a video hidden before it could start stays stopped', async () => {
    await wid.context().route('https://media.example/tiny.webm', async r => { await sleep(800); r.fulfill({ body: fs.readFileSync(path.join(__dirname, 'fixtures/tiny.webm')), contentType: 'video/webm' }); });
    await edit(`state.els = [sanitizeEl({ id: 'quick', type: 'video', src: 'https://media.example/tiny.webm' })];`);
    check(await until(() => wid.evaluate(() => !!document.querySelector('.el video'))), 'created');
    await show('quick', false);
    check(await until(() => wid.evaluate(() => document.querySelector('.el video').readyState >= 3), 8000), 'loaded after it was hidden');
    await sleep(500);
    check(await paused(), 'it does not play');
    await show('quick', true);
    check(await until(async () => !(await paused())), 'and plays when shown');
    await edit(`state.els = [sanitizeEl({ id: 'born', type: 'video', src: 'https://media.example/tiny.webm', hidden: true })];`);
    check(await until(() => wid.evaluate(() => document.querySelector('.el[data-id="born"] video')?.readyState >= 3), 8000), 'one that arrives hidden is loaded');
    await sleep(500);
    check(await wid.evaluate(() => document.querySelector('.el[data-id="born"] video').paused), 'and does not play either');
  });

  await step('the error of the widget is reported for a minute, not for ever', async () => {
    const title = () => mod.getAttribute('#obsStatus', 'title');
    await wid.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'boom-test' })));
    check(await until(async () => (await title()).includes('boom-test'), 10000), 'reported');
    await wid.evaluate(() => { errorAt -= 61000; });
    check(await until(async () => !(await title()).includes('boom-test'), 10000), 'gone after a minute');
  });

  await step('the widget starts while Google Fonts does not answer', async () => {
    const slow = await T.newPage('widget-slow', { w: 1920, h: 1080 });
    await slow.context().route(/fonts\.googleapis\.com/, () => {});   // never answered
    await slow.goto(S.obsLink, { waitUntil: 'commit' });
    check(await until(() => slow.evaluate(() => typeof lastState !== 'undefined' && document.querySelectorAll('.el').length > 0), 8000), 'the screen is drawn');
    await slow.context().close();
  });

  await step('a case that leaves while hidden gives its WebGL context back; shown again it is drawn again', async () => {
    await wid.evaluate(() => { window.__gl = []; const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(t, ...a){ const c = get.call(this, t, ...a); if(/webgl/.test(t) && c && this.parentNode === null && !__gl.includes(c)) __gl.push(c); return c; }; });
    const live = () => wid.evaluate(() => __gl.filter(c => !c.isContextLost()).length);
    const drawn = () => wid.evaluate(() => !!document.querySelector('.case canvas'));
    const open = (id, hideAfter) => edit(`state.els = [sanitizeEl({ id: '${id}', type: 'case', items: [{ n: 'a', r: 2, p: 100 }], reel: Array(60).fill(0), win: 0, openAt: Date.now(), hideAfter: ${hideAfter} })];`);
    await edit('state.els = [];');
    await open('gl1', 60);
    check(await until(async () => await drawn() && await live() === 1, 15000), 'one context while the case is on screen', await live());
    await show('gl1', false);
    check(await until(async () => await live() === 0), 'released once the case has faded out', await live());
    await show('gl1', true);
    check(await until(async () => await drawn() && await live() === 1), 'shown again: drawn again', await live());
    await show('gl1', false);
    check(await until(async () => !(await caseRuns())), 'hidden once more');
    await edit('state.els = [];');
    check(await until(async () => await live() === 0), 'deleted while hidden: nothing is left', await live());
  });

  eq(T.pageErrors, [], 'no page errors');
  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
