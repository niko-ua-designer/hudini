// The widget does no work for what nobody sees: faded elements are invisible to the renderer, their animations stand still,
// CS2 and the case are not drawn, videos pause while the streamer hides the overlay. Shown again, everything is up to date.
'use strict';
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

  eq(T.pageErrors, [], 'no page errors');
  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
