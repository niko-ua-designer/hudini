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

  await step('a moderator hears the sounds of the stream, with a volume of his own', async () => {
    const spy = page => page.evaluate(() => { window.__heard = []; window.Audio = function(src){ const a = { src, volume: 1, paused: false, addEventListener(){}, play: async () => {}, pause(){ this.paused = true; } }; window.__heard.push(a); return a; }; });
    const heard = page => page.evaluate(() => window.__heard.map(a => [Math.round(a.volume * 100), a.paused]));
    const beep = () => p.evaluate(() => sendFx({ type: 'sound', src: 'https://example.com/a.mp3', vol: 0.8 }));
    const both = async (mine, stream, text) => { await until(async () => (await heard(w)).length >= stream.length); await sleep(300); eq([await heard(p), await heard(w)], [mine, stream], text); await spy(p); await spy(w); };
    const slide = v => p.$eval('#mixer .mx[data-key=overlay] input', (i, v) => { i.value = v; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); }, v);
    await p.evaluate(() => { beginChange(); state.vol = 1; commit(); }); await sleep(600);
    await p.click('[data-tab=sound]'); await spy(p); await spy(w);
    await beep(); await both([[80, false]], [[80, false]], 'the same sound');
    await p.evaluate(() => { beginChange(); state.vol = 0.5; state.visible = false; commit(); }); await sleep(600);
    await beep(); await both([[40, false]], [[40, false]], 'the volume of the overlay counts for both; a hidden overlay does not stop the sound button');
    await p.evaluate(() => { beginChange(); state.vol = 1; state.visible = true; commit(); }); await sleep(600);
    await slide(50); await beep(); await both([[40, false]], [[80, false]], 'half as loud for him only');
    await beep(); await until(async () => (await heard(w)).length === 1); await p.evaluate(() => sendFx({ type: 'stopsounds' }));
    check(await until(async () => (await heard(p))[0]?.[1] && (await heard(w))[0]?.[1]), '«Остановить звуки» stops both'); await spy(p); await spy(w);
    await p.evaluate(() => { beginChange(); state.els.push(sanitizeEl({ id: 'tend', type: 'timer', mode: 'countdown', dur: 700, left: 700, running: true, endAt: nowMs() + 700, endSound: 'https://example.com/end.mp3', vol: 1 }));
      state.els.push(sanitizeEl({ id: 'vid', type: 'video', src: 'https://example.com/v.mp4', sound: true, vol: 0.6 })); commit(); });
    await both([[50, false]], [[100, false]], 'the end of a timer');
    const video = page => page.evaluate(() => { const v = nodes.get('vid').querySelector('video'); return [v.muted, Math.round(v.volume * 100)]; });
    eq([await video(p), (await video(w))[1]], [[false, 30], 60], 'a video plays with its sound');
    await p.click('#mixer .mx[data-key=overlay] .mxm'); await beep(); await both([], [[80, false]], 'switched off by him: only the stream hears');
    eq((await video(p))[0], true, 'the video is silent too');
    await p.click('#mixer .mx[data-key=overlay] .mxm'); eq((await video(p))[0], false, 'and on again');
    await control('off', { key: 'sound', on: true }); await until(() => p.evaluate(() => hostCtl?.off?.sound === true));
    await beep(); await sleep(800); await both([], [], 'switched off by the streamer: nobody');
    await control('off', { key: 'sound', on: false }); await until(() => p.evaluate(() => hostCtl?.off?.sound !== true));
    eq(await p.evaluate(() => { document.body.classList.add('streamer-panel'); const r = [StageSnd.ok(), mxRows().some(x => x.key === 'overlay')]; document.body.classList.remove('streamer-panel'); return r; }), [false, false], 'the streamer hears it from OBS, not from the panel');
    await p.evaluate(() => removeIds(['tend', 'vid'], true));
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
