// The canvas shows what the stream shows (effects, CS2 tab, streamer's switches), and panel settings survive a restart.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ hostEnv: { OVERLAY_SITE: 'off' } });
  const p = S.panel, w = S.widget;
  const count = page => page.evaluate(() => { window.__fx = { confetti: 0, shake: 0 }; const { confetti, shake } = StageFx;
    StageFx.confetti = cv => { window.__fx.confetti++; confetti(cv); }; StageFx.shake = n => { window.__fx.shake++; shake(n); }; });
  const fx = page => page.evaluate(() => window.__fx);
  const control = (action, extra) => S.host.api('/api/control', { action, ...extra });

  await step('effects reach the canvas and the stream, the CS2 tab hides the same HUD parts', async () => {
    await count(p); await count(w);
    await p.evaluate(() => { sendFx({ type: 'confetti' }); sendFx({ type: 'shake' }); });
    check(await until(async () => (await fx(w)).shake === 1 && (await fx(p)).shake === 2), 'shake: the stage on stream, elements and tab on the canvas', JSON.stringify(await fx(p)));
    eq((await fx(p)).confetti, 1, 'confetti on the canvas');
    await p.evaluate(() => sendFx({ type: 'cs2tab', m: 'timeout', ms: 4000 }));   // as another panel would send it
    check(await until(() => p.evaluate(() => !$('taStage').hidden && stage.classList.contains('ctab-hb'))), 'the tab is on the canvas');
    check(await until(() => p.evaluate(() => $('taStage').hidden && !stage.classList.contains('ctab-hb'))), 'and leaves it');
  });

  await step('mute, "show for" and poll time survive a reload', async () => {
    await p.evaluate(() => { beginChange(); state.vol = 0.2; commit(); $('hdrMute').click();
      for(const [id, v, ev] of [['flashSecs', 30, 'input'], ['pSecs', 180, 'change']]){ $(id).value = v; $(id).dispatchEvent(new Event(ev)); } });
    await sleep(800); await p.reload();
    check(await until(() => p.evaluate(() => typeof client !== 'undefined' && client?.connected && state.vol === 0)), 'the muted screen is back');
    eq(await p.evaluate(() => [$('flashSecs').value, $('pSecs').value]), ['30', '180'], 'the fields');
    await p.evaluate(() => $('hdrMute').click());
    eq(await p.evaluate(() => state.vol), 0.2, 'unmute gives the old level');
  });

  await step('the streamer switches effects off: neither side plays them', async () => {
    await count(p); await count(w);
    await control('off', { key: 'fx', on: true });
    await until(() => p.evaluate(() => hostCtl?.off?.fx === true));
    await p.evaluate(() => { sendFx({ type: 'confetti' }); sendFx({ type: 'shake' }); });
    await sleep(1500);
    eq([await fx(p), await fx(w)], [{ confetti: 0, shake: 0 }, { confetti: 0, shake: 0 }], 'nothing played');
  });

  await S.host.stop(); await S.close();
  await T.closeBrowser();
  process.exit(T.finish());
})();
