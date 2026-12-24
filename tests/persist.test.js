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
  await step('a change made right before closing is kept, a screen without a signature is not', async () => {
    const file = require('path').join(host.dir, 'screen.bin');
    await panel.evaluate(() => client.publish(topics(room).state, new Uint8Array(100).fill(7), { qos: 1, retain: true }));
    await sleep(1800);
    check(require('fs').statSync(file).size > 100, 'the unsigned one did not replace the file');
    await panel.evaluate(() => { beginChange(); state.vol = 0.55; changed(); commit(); publishNow(1); });
    await sleep(150);
    await s.host.stop();
    const again = T.startHost({ OVERLAY_HOST_DIR: host.dir }); await again.ready(); s.host = again;
    await panel.reload();
    await panel.waitForFunction(() => window.hudiniReady && !!curRoom()?.k);
    await T.attach(panel, again);
    check(await until(async () => panel.evaluate(() => state.vol === 0.55), 15000), 'the last change came back');
  });
  await step('a Host without a saved screen gets it from the open panel', async () => {
    const fs = require('fs'), file = require('path').join(host.dir, 'screen.bin');
    await panel.evaluate(() => { addEl({ type: 'text', text: 'kept', x: 50, y: 50 }); publishNow(1); }); await sleep(1500);
    await s.host.stop(); fs.rmSync(file);
    const again = T.startHost({ OVERLAY_HOST_DIR: host.dir }); await again.ready(); s.host = again;
    await T.attach(panel, again);
    check(await until(() => fs.existsSync(file), 15000), 'saved without any change in the panel');
    eq(await panel.evaluate(() => [state.vol, state.els.length]), [0.55, 1], 'the screen in the panel stays');
  });
  await s.host.stop(); await s.close(); await T.closeBrowser();   // s.close() stops only the first Host
  process.exit(T.finish());
})();
