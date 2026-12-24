// Whose sound goes with the shared screen (web/panel/appsound.js and appsound-dialog.js): the dialog, what is asked of the program, the sound
// on its way to the OBS widget on both roads, and how the capture ends. The program is faked: window.__TAURI__ feeds a
// 1000 Hz tone through a channel; the real capture is tested in app/appsound.
// HUDINI_TEST_SHOTS=<folder> keeps the screenshots.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;
const shot = n => path.join(process.env.HUDINI_TEST_SHOTS || require('os').tmpdir(), `appsound-${n}.png`);

T.extraArgs.push('--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required');

// The program's side: media_support, the list, start/beat/stop. window.__snd records what was asked and drives the channel
function fakeProgram(){
  const snd = window.__snd = { support: sessionStorage.getItem('fake.nosupport') !== '1', calls: [], screen: [], fail: false, listFail: false, running: [{ id: 'discord', name: 'Discord' }, { id: 'spotify', name: 'Spotify' }, { id: '<b>x</b>', name: '<b>X</b>' }], timers: {}, next: 0, key: null };
  const core = window.__TAURI__.core, real = core.invoke;
  core.Channel = class { constructor(){ this.onmessage = () => {}; } };
  core.invoke = async (cmd, args) => {
    if(cmd === 'media_support') return { os: 'linux', ready: true, appsound: snd.support };
    if(cmd === 'panel_key' && snd.key) return snd.key;
    if(!cmd.startsWith('appsound_')) return real(cmd, args);
    const { on, ...rest } = args || {};
    if(cmd !== 'appsound_list') snd.calls.push([cmd, rest]);
    if(cmd === 'appsound_list'){ snd.lists = (snd.lists || 0) + 1; if(snd.listSlow) await new Promise(r => { snd.answer = r; }); if(snd.listFail) throw 'no list'; return snd.running; }
    if(cmd === 'appsound_start'){
      if(snd.fail) throw 'parec: no';
      if(snd.startSlow) await new Promise(r => { snd.started = r; });
      const id = ++snd.next; let n = 0;
      snd.on = on;
      snd.timers[id] = setInterval(() => {
        const pcm = new Int16Array(3840);
        for(let i = 0; i < 1920; i++, n++) pcm[i * 2] = pcm[i * 2 + 1] = Math.sin(n * 2 * Math.PI * 1000 / 48000) * 8000;
        on.onmessage(pcm.buffer);
      }, 40);
      return id;
    }
    if(cmd === 'appsound_stop') clearInterval(snd.timers[args.id]);
    return null;
  };
  // the system's screen choice: a canvas, and the options it was asked with
  const md = navigator.mediaDevices;
  md.getDisplayMedia = async opts => {
    snd.screen.push(JSON.parse(JSON.stringify(opts)));
    if(snd.deny) throw new DOMException('denied', 'NotAllowedError');
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const g = cv.getContext('2d'); let i = 0;
    setInterval(() => { g.fillStyle = 'hsl(' + (i++ * 9 % 360) + ',80%,50%)'; g.fillRect(0, 0, 320, 180); }, 60);
    return snd.stream = cv.captureStream(15);
  };
}
const TODAY = { video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, restrictOwnAudio: true }, systemAudio: 'include' };

const calls = (p, cmd) => p.evaluate(c => __snd.calls.filter(x => x[0] === c).map(x => x[1]), cmd);
const screens = p => p.evaluate(() => __snd.screen);
const dialog = p => p.locator('dialog.appsnd');
const pick = (p, mode) => p.click(`dialog.appsnd .k-seg label:has(input[value=${mode}])`);
const tick = (p, id) => p.click(`dialog.appsnd label[data-app="${id}"]`);
const confirm = p => p.click('dialog.appsnd .k-primary');
const rows = p => p.evaluate(() => [...document.querySelectorAll('dialog.appsnd label[data-app]')].map(l => [l.dataset.app, l.querySelector('input').checked, l.querySelector('.k-hint').textContent]));
// the dialog as a person sees it: ordinary names, and the switches done moving
const APPS = [{ id: 'discord', name: 'Discord' }, { id: 'firefox', name: 'firefox' }, { id: 'spotify', name: 'Spotify' }];
async function picture(p, name){ await sleep(400); await p.screenshot({ path: shot(name) }); }
const sharing = p => p.evaluate(() => !!hudiniBroadcast.hub?.local('screen'));
const tracks = p => p.evaluate(() => hudiniBroadcast.hub.local('screen').stream.getTracks().map(t => t.kind + ':' + t.readyState).sort());
const toastText = p => p.evaluate(() => $('toast').classList.contains('show') ? $('toast').textContent : '');

(async () => {
  await step('the commands are not given to the page served by the Host', async () => {
    const cap = f => fs.readFileSync(path.join(T.ROOT, 'app/src-tauri/capabilities', f), 'utf8');
    check(!/appsound/.test(cap('remote.json')), 'remote.json has none of them');
    for(const c of ['list', 'start', 'beat', 'stop']) check(cap('default.json').includes(`allow-appsound-${c}`), `default.json allows appsound_${c}`);
  });

  const web = await T.webServer();
  const host = T.startHost({ OVERLAY_SITE: 'off', OVERLAY_PANEL_ORIGIN: web.url });
  await host.ready();
  await host.api('/api/ui', { tourDone: true });
  const obsLink = (await host.api('/api/status')).obsLink;
  const online = p => until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 15000);
  const widget = await T.newPage('widget', { w: 1920, h: 1080 });
  await widget.goto(obsLink);

  // the streamer's panel window of the program
  const newStreamer = async (lang = 'ru', program = true, kept = null) => {
    const p = await T.newPage('streamer', { lang, app: program, view: 'live' });
    if(kept) await p.addInitScript(v => { const s = JSON.parse(localStorage.getItem('fake.store') || '{}'); s['overlay.shareSound'] = v; localStorage.setItem('fake.store', JSON.stringify(s)); }, kept);
    const k = await host.api('/api/streamer/open', {});
    if(program){
      await p.addInitScript(fakeProgram);
      await p.addInitScript(key => { window.__snd.key = key; }, { key: k.key, port: k.port });
      await p.goto(`${k.url}?streamer=1`);
    }else await p.goto(`${k.url}?streamer=1#hk=${k.key}&port=${k.port}`);
    check(await online(p), 'the streamer panel is online');
    await p.waitForFunction(() => !!window.hudiniBroadcast);
    if(program) await p.waitForFunction(() => HudiniAppSound.available() === __snd.support);
    return p;
  };

  // the loudest frequency the widget gets from the screen layer, 0 when it is silent or has no sound
  const heard = () => widget.evaluate(async () => {
    const v = [...nodes.values()].find(x => x._el.kind === 'screen')?.querySelector('video'); if(!v) return -1;
    const st = v.srcObject || v.captureStream();
    if(!st.getAudioTracks().length) return -2;
    const ac = window.__ac ||= new AudioContext(); await ac.resume();
    const src = ac.createMediaStreamSource(new MediaStream(st.getAudioTracks())), an = ac.createAnalyser(); an.fftSize = 4096; src.connect(an);
    await new Promise(r => setTimeout(r, 400));
    const bins = new Float32Array(an.frequencyBinCount); an.getFloatFrequencyData(bins); src.disconnect();
    let top = 0; for(let i = 1; i < bins.length; i++) if(bins[i] > bins[top]) top = i;
    return bins[top] > -70 ? Math.round(top * ac.sampleRate / an.fftSize) : 0;
  });
  const tone = async () => { let f; const ok = await until(async () => { f = await heard(); return Math.abs(f - 1000) < 40; }, 30000, 500); return ok || f; };
  const soundOnStream = p => p.evaluate(() => state.els.find(e => e.type === 'stream')?.sound);
  const stopAll = async p => { await T.shareClick(p, '#bcScreen'); await p.evaluate(() => { state.els = state.els.filter(x => x.type !== 'stream'); commit(); }); };

  let sp = await newStreamer();

  await step('the dialog: first time «Весь», cancel starts nothing', async () => {
    await T.shareClick(sp, '#bcScreen');
    await dialog(sp).waitFor();
    eq(await sp.evaluate(() => [document.querySelector('.appsnd input:checked').value, document.querySelector('.appsnd .appsnd-list').hidden]), ['all', true], '«Весь», no list');
    await sp.click('dialog.appsnd .k-row .k-btn:not(.k-primary)');
    await dialog(sp).waitFor({ state: 'detached' });
    eq([await screens(sp), await calls(sp, 'appsound_start'), await sharing(sp)], [[], [], false], 'nothing was captured');
    await T.shareClick(sp, '#bcScreen'); await sp.keyboard.press('Escape');
    await dialog(sp).waitFor({ state: 'detached' });
    eq(await sharing(sp), false, 'Escape cancels too');
  });

  await step('«Весь»: the screen without system sound, then the program\'s sound; it reaches the widget directly', async () => {
    await T.shareClick(sp, '#bcScreen'); await confirm(sp);
    check(await until(() => sharing(sp)), 'the screen is shared');
    eq((await screens(sp))[0], { ...TODAY, audio: false, systemAudio: 'exclude' }, 'the system is not asked for sound');
    eq(await calls(sp, 'appsound_start'), [{ mode: 'all', ids: [] }], 'all, no ids');
    eq(await tracks(sp), ['audio:live', 'video:live'], 'picture and sound');
    eq(await until(() => soundOnStream(sp)), true, 'whoever chose a sound gets a layer with its sound on');
    eq(await tone(), true, 'the widget hears the 1000 Hz of the program');
    check(await until(async () => (await calls(sp, 'appsound_beat')).length >= 2, 8000), 'the sign of life goes while chunks come');
    await stopAll(sp);
    check(await until(async () => (await calls(sp, 'appsound_stop')).length === 1), 'Stop closes the capture');
    await sleep(300);
    eq(await calls(sp, 'appsound_stop'), [{ id: 1 }], 'once');
  });

  await step('«Только эти»: ticks, a disabled button with none, the ids are sent and the choice is kept', async () => {
    await T.shareClick(sp, '#bcScreen'); await pick(sp, 'only');
    await until(async () => (await rows(sp)).length === 3);
    eq((await rows(sp)).map(r => r[0]), ['<b>x</b>', 'discord', 'spotify'], 'the running programs');
    eq(await sp.evaluate(() => [document.querySelector('.appsnd [data-app="<b>x</b>"] .k-tl').textContent, !!document.querySelector('.appsnd .k-tl b'), document.querySelector('.appsnd .k-primary').disabled]), ['<b>X</b>', false, true], 'names are text; nothing ticked, the button is off');
    await tick(sp, 'discord'); await tick(sp, 'spotify');
    await confirm(sp);
    check(await until(() => sharing(sp)), 'shared');
    eq((await calls(sp, 'appsound_start')).at(-1), { mode: 'only', ids: ['discord', 'spotify'] }, 'the ticked ids');
    await stopAll(sp);
    // the program restarted: its store is what stays
    await until(async () => (await T.stored(sp, 'overlay.shareSound'))?.mode === 'only');   // the store is written a moment later
    const kept = await T.stored(sp, 'overlay.shareSound');
    eq(kept, { mode: 'only', apps: [{ id: 'discord', name: 'Discord' }, { id: 'spotify', name: 'Spotify' }] }, 'stored');
    await sp.context().close();
    sp = await newStreamer('ru', true, kept);
    await sp.evaluate(() => { __snd.running = [{ id: 'discord', name: 'Discord' }]; });
    await T.shareClick(sp, '#bcScreen');
    check(await until(async () => (await rows(sp)).some(r => r[2])), 'a saved program that is not running is listed');
    eq([await sp.evaluate(() => document.querySelector('.appsnd input:checked').value), await rows(sp)], ['only', [['discord', true, ''], ['spotify', true, 'не запущено']]], 'the last choice is preselected');
    await sp.evaluate(() => { __snd.running.push({ id: 'obs', name: 'obs' }); });
    check(await until(async () => (await rows(sp)).some(r => r[0] === 'obs'), 5000), 'a program started while the dialog is open appears');
  });

  await step('«Все, кроме этих» shares the ticks', async () => {
    await pick(sp, 'except'); await tick(sp, 'spotify'); await confirm(sp);
    check(await until(() => sharing(sp)), 'shared');
    eq((await calls(sp, 'appsound_start')).at(-1), { mode: 'except', ids: ['discord'] }, 'all but Discord');
    await stopAll(sp);
  });

  await step('«Без звука»: no capture at all', async () => {
    const n = (await calls(sp, 'appsound_start')).length;
    await T.shareClick(sp, '#bcScreen'); await pick(sp, 'off'); await confirm(sp);
    check(await until(() => sharing(sp)), 'shared');
    eq([(await screens(sp)).at(-1).audio, (await calls(sp, 'appsound_start')).length - n, await tracks(sp)], [false, 0, ['video:live']], 'a picture only');
    eq(await soundOnStream(sp), false, 'the layer is silent');
    await stopAll(sp);
  });

  await step('a failed start keeps the picture; the list failing keeps «Весь»', async () => {
    await sp.evaluate(() => { __snd.fail = true; __snd.listFail = true; });
    await T.shareClick(sp, '#bcScreen'); await pick(sp, 'except');
    check(await until(() => sp.evaluate(() => /Не удалось получить список программ/.test(document.querySelector('.appsnd').textContent))), 'the list says so');
    await pick(sp, 'all'); await confirm(sp);
    check(await until(() => sharing(sp)), 'the screen is shared');
    check(await until(async () => /экран идёт без звука/.test(await toastText(sp))), 'and the person is told: ' + await toastText(sp));
    eq(await tracks(sp), ['video:live'], 'without sound');
    await stopAll(sp);
    await sp.evaluate(() => { __snd.fail = false; __snd.listFail = false; });
  });

  await step('a list that does not answer is not asked again; a closed dialog asks no more', async () => {
    await sp.evaluate(() => { __snd.listSlow = true; __snd.lists = 0; });
    await T.shareClick(sp, '#bcScreen'); await sleep(4500);
    eq(await sp.evaluate(() => __snd.lists), 1, 'one question while there is no answer');
    await sp.evaluate(() => { __snd.listSlow = false; __snd.answer(); });
    check(await until(() => sp.evaluate(() => __snd.lists >= 2), 5000), 'the next one after the answer');
    await sp.keyboard.press('Escape'); await dialog(sp).waitFor({ state: 'detached' });
    const n = await sp.evaluate(() => __snd.lists); await sleep(2500);
    eq(await sp.evaluate(() => __snd.lists), n, 'none after closing');
  });

  await step('the system\'s screen choice cancelled: no capture of sound', async () => {
    const n = (await calls(sp, 'appsound_start')).length;
    await sp.evaluate(() => { __snd.deny = true; });
    await T.shareClick(sp, '#bcScreen'); await confirm(sp);
    await sleep(500);
    eq([await sharing(sp), (await calls(sp, 'appsound_start')).length - n], [false, 0], 'nothing started');
    await sp.evaluate(() => { __snd.deny = false; });
  });

  await step('messages of the program: a program that cannot be separated, and an interrupted capture', async () => {
    await T.shareClick(sp, '#bcScreen'); await confirm(sp);
    check(await until(() => sharing(sp)) && await until(async () => (await tracks(sp)).length === 2), 'shared with sound');
    await sp.evaluate(() => __snd.on.onmessage({ t: 'skipped', apps: ['Steam'] }));
    check(await until(async () => /Не удалось отделить звук: Steam/.test(await toastText(sp))), 'named: ' + await toastText(sp));
    await sp.evaluate(() => { $('toast').classList.remove('show'); __snd.on.onmessage({ t: 'skipped', apps: ['Steam'] }); });
    eq(await toastText(sp), '', 'once per program');
    await stopAll(sp);
  });

  await step('a capture that breaks off starts again by itself; the person is told only when it does not come back', async () => {
    await T.shareClick(sp, '#bcScreen'); await pick(sp, 'only'); await until(async () => (await rows(sp)).length > 0); await confirm(sp);
    check(await until(() => sharing(sp)) && await until(async () => (await tracks(sp)).length === 2), 'shared with sound');
    const starts = await calls(sp, 'appsound_start'), old = await sp.evaluate(() => __snd.next);
    const breakOff = () => sp.evaluate(() => { $('toast').classList.remove('show'); clearInterval(__snd.timers[__snd.next]); __snd.on.onmessage({ t: 'end', why: 'x' }); });
    await breakOff();
    check(await until(async () => (await calls(sp, 'appsound_start')).length === starts.length + 1, 6000), 'the capture is opened again');
    eq((await calls(sp, 'appsound_start')).at(-1), starts.at(-1), 'the same programs');
    check((await calls(sp, 'appsound_stop')).some(x => x.id === old), 'the broken one is closed');
    eq([await toastText(sp), await tone()], ['', true], 'nobody is bothered, the widget hears the tone again');
    await sp.evaluate(() => { __snd.fail = true; }); await breakOff();
    check(await until(async () => /Звук программ прервался/.test(await toastText(sp)), 25000), 'no luck: the end is told');
    eq([await sharing(sp), await tracks(sp)], [true, ['audio:live', 'video:live']], 'the share goes on');
    await sp.evaluate(() => { __snd.fail = false; });
    await stopAll(sp);
    const n = (await calls(sp, 'appsound_start')).length; await sleep(2500);
    eq((await calls(sp, 'appsound_start')).length, n, 'after Stop nothing starts again');
  });

  await step('sharing ended in the system while the sound is starting: no dead screen is left', async () => {
    await sp.evaluate(() => { __snd.startSlow = true; });
    await T.shareClick(sp, '#bcScreen'); await pick(sp, 'all'); await confirm(sp);
    check(await until(() => sp.evaluate(() => !!__snd.started)), 'the capture is starting');
    await sp.evaluate(() => { const t = __snd.stream.getVideoTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); __snd.startSlow = false; __snd.started(); });
    await sleep(800);
    eq([await sharing(sp), await sp.evaluate(() => state.els.some(e => e.type === 'stream'))], [false, false], 'no source and no layer');
    eq((await calls(sp, 'appsound_stop')).at(-1), { id: await sp.evaluate(() => __snd.next) }, 'the capture is closed');
  });

  await step('through the Host: the sound reaches the widget there too', async () => {
    await sp.evaluate(() => { window.__hudiniForceP2 = true; });
    await widget.evaluate(() => { window.__hudiniForceP2 = true; });
    await T.shareClick(sp, '#bcScreen'); await confirm(sp);
    check(await until(() => sharing(sp)), 'shared');
    eq(await tone(), true, 'the widget hears the 1000 Hz');
    check(await until(() => sp.evaluate(() => hudiniBroadcast.hub.info(hudiniBroadcast.hub.id, 'screen')?.path === 'host'), 8000), 'and it went through the Host');
    await stopAll(sp);
  });

  await step('«Показать модераторам»: the same dialog; an already shared screen needs none', async () => {
    await T.shareClick(sp, '#bcSrcScreen');
    const n = (await calls(sp, 'appsound_start')).length;
    await T.shareClick(sp, '#bcBgCamGo'); await confirm(sp);
    check(await until(() => sp.evaluate(() => !!hudiniBroadcast.hub.backdrop())), 'the show runs');
    eq((await calls(sp, 'appsound_start')).length, n + 1, 'with the program\'s sound');
    const stops = (await calls(sp, 'appsound_stop')).length;
    await T.shareClick(sp, '#bcBgCamGo');
    check(await until(async () => (await calls(sp, 'appsound_stop')).length === stops + 1), 'stopping the show closes the capture');
    await T.shareClick(sp, '#bcScreen'); await confirm(sp);
    check(await until(() => sharing(sp)), 'the screen is a layer');
    await T.shareClick(sp, '#bcBgCamGo');
    await sleep(300);
    eq([await dialog(sp).count(), await sp.evaluate(() => !!hudiniBroadcast.hub.showInfo())], [0, true], 'shown without a question');
    await T.shareClick(sp, '#bcBgCamGo'); await stopAll(sp);
  });
  await sp.context().close();

  await step('a permission taken away ends a moderator\'s share and its capture', async () => {
    const code = (await host.code()).data;
    const mod = await T.newPage('mod');
    await mod.addInitScript(fakeProgram);
    await mod.addInitScript(sess => { const s = JSON.parse(localStorage.getItem('fake.store') || '{}'); s['app.sessions'] = [sess]; localStorage.setItem('fake.store', JSON.stringify(s)); },
      { id: code.room, name: 'T', pass: code.pass, fp: code.fp, addrs: [{ h: '127.0.0.1', port: host.modPort, net: 'lan' }], k: code.k, p: code.p, s: code.s, pinned: false, added: Date.now(), last: 0, lastNet: '' });
    await host.api('/api/perms', { perms: { screen: true } });
    await mod.goto(`${web.url}/panel/moderator.html?session=${code.room}`);
    check(await online(mod), 'the moderator is online');
    await mod.waitForFunction(() => !!window.hudiniBroadcast && HudiniAppSound.available() && !$('bcScreen').disabled);
    await T.shareClick(mod, '#bcScreen'); await confirm(mod);
    check(await until(() => sharing(mod)) && await until(async () => (await tracks(mod)).length === 2), 'shared with sound');
    await host.api('/api/perms', { perms: { screen: false } });
    check(await until(async () => !(await sharing(mod)) && (await calls(mod, 'appsound_stop')).length === 1, 8000), 'the capture is closed');
    await mod.context().close();
  });

  await step('a program without app sound, and a browser: no dialog, today\'s options', async () => {
    const b = await newStreamer('ru', false);
    await b.evaluate(() => { const md = navigator.mediaDevices; window.__opts = []; md.getDisplayMedia = async o => { __opts.push(JSON.parse(JSON.stringify(o))); throw new DOMException('no', 'AbortError'); }; });
    await T.shareClick(b, '#bcScreen'); await sleep(300);
    eq([await b.evaluate(() => HudiniAppSound.available()), await dialog(b).count(), await b.evaluate(() => __opts)], [false, 0, [TODAY]], 'the browser');
    await b.context().close();
    const s = await T.newPage('streamer', { app: true, view: 'live' });
    const k = await host.api('/api/streamer/open', {});
    await s.addInitScript(() => sessionStorage.setItem('fake.nosupport', '1'));
    await s.addInitScript(fakeProgram);
    await s.addInitScript(key => { window.__snd.key = key; }, { key: k.key, port: k.port });
    await s.goto(`${k.url}?streamer=1`);
    check(await online(s), 'the program is online');
    await s.evaluate(() => { __snd.deny = true; });
    await T.shareClick(s, '#bcScreen'); await sleep(300);
    eq([await dialog(s).count(), await screens(s)], [0, [TODAY]], 'appsound:false');
    await s.evaluate(() => { __snd.deny = false; }); await T.shareClick(s, '#bcScreen');
    check(await until(async () => /pulseaudio-utils/.test(await toastText(s))), 'on Linux the person learns what is missing: ' + await toastText(s));
    await s.evaluate(() => { __snd.support = true; }); await T.shareClick(s, '#bcScreen'); await until(async () => !(await sharing(s)));
    await s.evaluate(() => HudiniAppSound.available());
    check(await until(() => s.evaluate(() => HudiniAppSound.available())), 'installed later: it works without a restart');
    await s.context().close();
  });

  await step('the dialog in every language fits, and outside Russian has no Russian', async () => {
    for(const lang of ['ru', 'en', 'uk', 'de']){
      const p = await newStreamer(lang);
      await p.evaluate(apps => { __snd.running = apps; }, APPS);
      await T.shareClick(p, '#bcScreen'); await pick(p, 'except');
      await until(async () => (await rows(p)).length === 3);
      await tick(p, 'discord');
      const text = await dialog(p).innerText();
      if(lang === 'en' || lang === 'de') check(!/[А-Яа-яЁё]/.test(text), `${lang}: ${text.replace(/\n/g, ' · ')}`);
      else if(lang === 'uk') check(!/[ыэъё]/i.test(text), `uk: ${text.replace(/\n/g, ' · ')}`);
      check(await p.evaluate(() => { const d = document.querySelector('.appsnd'); return d.scrollWidth <= d.clientWidth; }), 'no sideways scroll');
      await picture(p, 'dialog-' + lang);
      await p.context().close();
    }
  });

  await host.stop(); await web.close(); await T.closeBrowser();
  process.exit(T.finish());
})();
