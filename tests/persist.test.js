// The screen with its sliders survives closing the program: the Host keeps the last one and hands it out again at start.
const T = require('./lib');
(async () => {
  const { step, eq, check, until, sleep } = T;
  const s = await T.stack(), { panel, host } = s;
  await step('volume and elements come back after the Host restarts', async () => {
    await panel.evaluate(() => { beginChange(); state.vol = 0.35; state.fxVol = 0.6; changed(); commit(); });
    await sleep(2500);
    await host.stop();
    const again = T.startHost({ OVERLAY_HOST_DIR: host.dir }); await again.ready();
    s.host = again;
    await panel.reload();
    await panel.waitForFunction(() => window.hudiniReady && !!curRoom()?.k);
    await T.attach(panel, again);
    check(await until(async () => panel.evaluate(() => state.vol === 0.35 && state.fxVol === 0.6), 15000), 'sliders came back');
    eq(await panel.evaluate(() => $('hdrVol').value), '35', 'header slider position');
  });
  await s.close(); await T.closeBrowser();
  process.exit(T.finish());
})();
