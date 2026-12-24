// Features on top of the core flow: chat feed and messages, polls, scenarios, CS2 (player, events, observer),
// editor tools, scenes, password vault and backup.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ irc: true, hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel: mod, widget: wid, host } = S;
  const cfg = () => JSON.parse(fs.readFileSync(path.join(host.dir, 'overlay-host.json'), 'utf8'));
  const gsi = body => fetch(`http://127.0.0.1:${host.port}/gsi`, { method: 'POST', headers: { host: `127.0.0.1:${host.port}` }, body: JSON.stringify({ ...body, auth: { token: cfg().gsiToken } }) });
  const irc = (user, text, badges = '') => mod.evaluate(([u, t, x]) => window.__irc(`@badge-info=;badges=${x};color=#1E90FF;display-name=${u};emotes=25:0-4;id=${Math.random()};mod=0;subscriber=0 :${u.toLowerCase()}!${u.toLowerCase()}@x.tmi.twitch.tv PRIVMSG #chan :${t}`), [user, text, badges]);

  await step('chat feed and showing a message on stream', async () => {
    await mod.click('[data-tab=chat]'); await mod.fill('#chatChan', 'chan'); await mod.click('#chatBtn'); await sleep(200);
    await irc('Kappa_Fan', 'Kappa привет стрим!'); await irc('Vasya', 'лол', 'moderator/1');
    eq(await mod.$$eval('.cm', n => n.length), 2, 'two messages in the feed');
    check(await mod.$$eval('.cm img', n => n.length) >= 1, 'emote rendered as image');
    await mod.click('.cm');
    check(await until(async () => (await wid.$$eval('.msg', n => n.map(x => x.textContent))).some(t => t.includes('привет стрим'))), 'message shown on stream');
    const lines = () => wid.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.msg')); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size; });
    await mod.evaluate(() => { const e = state.els.find(x => x.type === 'msg'); beginChange(); e.text = 'слово '.repeat(20).trim(); commit(); select(e.id); });
    const setW = v => mod.evaluate(v => { const i = $('iMsgW'); i.value = v; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); }, v);
    check(await mod.isVisible('#iMsgW') && await mod.isVisible('#iSize'), '«Размер» and «Ширина» are together');
    await setW(90); await sleep(400); const wide = await lines(); await setW(15);
    check(await until(async () => await lines() > wide), 'a narrow message wraps into more lines on stream: ' + wide + ' → ' + await lines());
    eq(await mod.evaluate(() => { const e = state.els.find(x => x.type === 'msg'); undo(); return e.bw; }), 15, 'the width is the one of the frame');
    await mod.evaluate(() => { undo(); undo(); select(null); });
    check(await mod.evaluate(() => !document.querySelector('.cm script, .cm [onerror]')), 'chat text is not injected as HTML');
    await irc('Evil', '<img src=x onerror=alert(1)>');
    check(await mod.evaluate(() => !document.querySelector('#chatFeed img[src="x"]')), 'HTML in chat stays text');
  });

  await step('a chat connection that went silent is opened again', async () => {
    const p = await T.newPage('silent', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    await p.evaluate(() => {
      window.__socks = []; window.__alive = false; CHAT_PING.ms = 200;
      window.WebSocket = function(){ const ws = { sent: [], closed: false, close(){ this.closed = true; },   // a dead socket never calls onclose
        send(m){ this.sent.push(m); if(window.__alive && m.startsWith('PING')) setTimeout(() => this.onmessage({ data: ':tmi.twitch.tv PONG tmi.twitch.tv :tmi.twitch.tv' }), 5); } };
        __socks.push(ws); setTimeout(() => ws.onopen(), 5); return ws; };
      window.__unsub = TwitchChat.subscribe('other', () => {});
      chatConnect('chan');
    });
    const socks = () => p.evaluate(() => __socks.map(w => [w.sent.find(m => m.startsWith('JOIN')), w.sent.filter(m => m.startsWith('PING')).length, w.closed]));
    check(await until(async () => (await socks()).length >= 4, 8000), 'both the panel chat and the chat on screen connect again', await socks());
    eq((await socks()).slice(0, 2), [['JOIN #other', 2, true], ['JOIN #chan', 2, true]], 'after two pings without a reply, and the old sockets are closed');
    await p.evaluate(() => { window.__alive = true; });
    await sleep(4000);
    const n = (await socks()).length; await sleep(4200);
    eq((await socks()).length, n, 'a connection that answers is kept');
    await p.evaluate(() => { __unsub(); chatDisconnect(); });
    await p.context().close();
  });

  await step('every room has its own chat; the old single channel moves to the first room', async () => {
    const p = await T.newPage('rooms', { irc: true, app: false });
    await p.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('store:overlay.chat', JSON.stringify('oldchan')); } } catch {} });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const st = () => p.evaluate(() => ({ room: room, chat: curRoom().chat, other: rooms.filter(r => r.code !== room).map(r => r.chat), ws: !!chatWs, field: document.getElementById('chatChan').value, feed: document.querySelectorAll('.cm').length }));
    const first = await st();
    eq([first.chat, first.ws, first.field], ['oldchan', true, 'oldchan'], 'the old channel went to the current room and connected');
    eq(await p.evaluate(() => JSON.parse(localStorage.getItem('store:overlay.chat') || '""')), '', 'the old single key is cleared');
    await p.evaluate(() => window.__irc('@badge-info=;badges=;color=#1E90FF;display-name=Anna;emotes=;id=1;mod=0;subscriber=0 :anna!anna@x.tmi.twitch.tv PRIVMSG #chan :hello'));
    eq((await st()).feed, 1, 'a message in the feed of the first room');
    const code1 = first.room;
    await p.evaluate(async () => { const r = await makeRoom('Second'); rooms.push(r); await switchRoom(r.code); saveRooms(); renderRooms(); });
    const second = await st();
    eq([second.chat, second.ws, second.field, second.feed], [undefined, false, '', 0], 'a new room starts without a chat and with an empty feed');
    eq(second.other, ['oldchan'], 'the first room keeps its channel');
    await p.evaluate(() => chatConnect('second_chan'));
    eq((await st()).chat, 'second_chan', 'the second room has its own channel');
    await p.evaluate(code => switchRoom(code), code1);
    const back = await st();
    eq([back.chat, back.ws, back.field, back.feed], ['oldchan', true, 'oldchan', 0], 'back in the first room its chat reconnects, the feed starts clean');
    await p.evaluate(() => document.getElementById('chatBtn').click());
    eq([(await st()).chat, (await st()).ws], [undefined, false], 'Disconnect clears the channel of this room only');
    eq((await st()).other, ['second_chan'], 'the other room is untouched');
    await p.context().close();
  });

  await step('DVD screensaver bounces off the edges of the element, not its centre', async () => {
    await mod.click('[data-tab=add]');
    for (const [txt, fs] of [['WIDE LOGO TEXT', 9], ['i', 3]]) {
      await mod.fill('#newText', txt); await mod.click('#addText');
      const id = await mod.evaluate(f => { const e = state.els.at(-1); beginChange(); e.fs = f; e.x = 50; e.y = 50; commit(); selectedId = e.id; msel.clear(); renderAll(); return e.id; }, fs);
      await sleep(300);
      const R = await mod.evaluate(i => {
        const box = boxOf(i), hw = (box.r - box.l) / 2, hh = (box.b - box.t) / 2;
        const kf = kfPreset('dvd', state.els.find(e => e.id === i), box), xs = kf.f.map(f => f.x), ys = kf.f.map(f => f.y);
        const eps = 0.05;
        return { hw, hh, n: kf.f.length, inside: kf.f.every(f => f.x >= hw - eps && f.x <= 100 - hw + eps && f.y >= hh - eps && f.y <= 100 - hh + eps),
          wall: kf.f.slice(1).every(f => f.x <= hw + eps || f.x >= 100 - hw - eps || f.y <= hh + eps || f.y >= 100 - hh - eps ),
          reachX: [Math.min(...xs), Math.max(...xs)], reachY: [Math.min(...ys), Math.max(...ys)], d: kf.f.every(f => f.d >= 1), mode: kf.mode };
      }, id);
      check(R.hw > 0.05 && R.n >= 6 && R.mode === 'loop', `${txt}: a loop of ${R.n} keyframes, half-width ${R.hw.toFixed(1)}%`);
      check(R.inside, `${txt}: the whole frame of the element stays on the screen`);
      check(R.wall, `${txt}: every turn after the start happens at a wall`);
      check(Math.abs(R.reachX[0] - R.hw) < 0.05 && Math.abs(R.reachX[1] - (100 - R.hw)) < 0.05, `${txt}: the element touches both side walls (${R.reachX.map(v => v.toFixed(1))})`);
      check(Math.abs(R.reachY[0] - R.hh) < 0.05 && Math.abs(R.reachY[1] - (100 - R.hh)) < 0.05, `${txt}: and the top and bottom (${R.reachY.map(v => v.toFixed(1))})`);
      check(R.d, `${txt}: every step lasts at least a millisecond`);
    }
    await mod.evaluate(() => { beginChange(); state.els = []; selectedId = null; commit(); });
  });

  await step('one Animation block: keyframes add and delete, one total duration scales effects and keyframes', async () => {
    await mod.click('[data-tab=add]');
    await mod.fill('#newText', 'ANIM'); await mod.click('#addText');
    const id = await mod.evaluate(() => { const e = state.els.at(-1); selectedId = e.id; msel.clear(); renderAll(); return e.id; });
    await sleep(300);
    eq(await mod.$$eval('#iAnim', n => n.length), 0, 'no separate effect select any more');
    await mod.click('#kfBox>summary');   // «Animation» is folded until asked for
    await mod.click('#kfAdd'); await mod.evaluate(i => { beginChange(); const e = state.els.find(x => x.id === i); e.x = 20; commit(); }, id); await mod.click('#kfAdd');
    eq(await mod.evaluate(i => state.els.find(x => x.id === i).kf.f.length, id), 2, 'two keyframes added');
    await mod.click('#kfDelLast');
    eq(await mod.evaluate(i => state.els.find(x => x.id === i).kf.f.length, id), 1, 'the last keyframe deleted');
    await mod.click('#kfClear');
    eq(await mod.evaluate(i => !!state.els.find(x => x.id === i).kf, id), false, 'all keyframes cleared');
    // old screen with the multiplier keeps working; nothing stored by default; garbage is cleaned
    const old = await mod.evaluate(() => {
      const o = sanitizeEl({ id: 'q', type: 'text', text: 'x', anim: 'pulse' });
      const sp = sanitizeEl({ id: 'q', type: 'text', anim: 'pulse', spd: 2 });
      const both = sanitizeEl({ id: 'q', type: 'text', anim: 'pulse', spd: 2, adur: 3 });
      return { has: 'spd' in o || 'adur' in o, f: animSpeed(o), sp: animSpeed(sp), both: [both.adur, 'spd' in both, Math.round(animSpeed(both) * 100) / 100],
        big: sanitizeEl({ id: 'q', type: 'text', adur: 9999 }).adur, small: sanitizeEl({ id: 'q', type: 'text', adur: 0.001 }).adur,
        junk: ['adur' in sanitizeEl({ id: 'q', type: 'text', adur: 'abc' }), 'adur' in sanitizeEl({ id: 'q', type: 'text', adur: -4 })],
        none: animSpeed({ anim: 'none', adur: 3 }) };
    });
    eq([old.has, old.f, old.sp, old.both, old.big, old.small, old.junk, old.none], [false, 1, 2, [3, false, 0.33], 600, 0.1, [false, false], 1], 'old spd works, adur wins and replaces spd, values clamp to 0.1-600, junk dropped');
    // keyframes: 0 -> 100 in 2 s, linear; position at a given moment for a given total duration
    const half = await mod.evaluate(() => {
      const kf = sanitizeKf({ f: [{ x: 0, y: 50, d: 2000, e: 'linear' }, { x: 100, y: 50 }], mode: 'once', playing: true, start: 1000 });
      const at = (adur, t) => { const n = { style: {}, classList: { add() {}, remove() {} } }; animApply(n, { kf, op: 1, adur }, t); return parseFloat(n.style.left); };
      return [at(undefined, 2000), at(1, 1500), at(1, 2000), at(4, 3000), at(0.5, 1250), at(0.5, 1500), at(3, 2500), at(3, 4000)];
    });
    eq(half.map(v => Math.round(v)), [50, 50, 100, 50, 50, 100, 50, 100], 'keyframes of 2 s: natural / squeezed to 1 s / stretched to 4 s / 0.5 s / 3 s reach the end exactly on time');
    // the slider and the number field write the same duration, the widget gets it
    await mod.evaluate(i => { const e = state.els.find(x => x.id === i); beginChange(); e.anim = 'pulse'; commit(); selectedId = i; renderAll(); }, id);
    await sleep(500);
    const dur = () => wid.evaluate(() => getComputedStyle(document.querySelector('.fx.a-pulse')).animationDuration);
    const fire = (sel, v) => mod.evaluate(([s, v]) => { const f = document.querySelector(s); f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
    eq(await dur(), '1s', 'effect at the natural duration lasts 1 s');
    eq(await mod.textContent('#vAs'), 'исходно 1,0 сек', 'the label shows the original duration');
    for (const d of [0.5, 1, 3]) {
      await fire('#iAd', String(d));
      eq(await mod.evaluate(i => state.els.find(x => x.id === i).adur, id), d, 'field stores ' + d + ' s');
      eq(await mod.evaluate(() => +document.getElementById('iAs').value), await mod.evaluate(v => idxOfDur(v), d), 'slider follows the field at ' + d);
      check(await until(async () => (await dur()) === d + 's'), 'the widget plays one pulse cycle in exactly ' + d + ' s');
    }
    await fire('#iAs', '36');   // index 36 = 10 s
    eq(await mod.evaluate(() => [state.els.at(-1).adur, document.getElementById('iAd').value]), [10, '10'], 'slider 36 = 10 s and the field follows');
    eq(await mod.evaluate(() => [durOfIdx(0), durOfIdx(18), durOfIdx(19), durOfIdx(36), durOfIdx(37), durOfIdx(86)]), [0.1, 1, 1.5, 10, 11, 60], 'slider steps: 0.05 s to 1 s, 0.5 s to 10 s, then 1 s');
    await fire('#iAd', '0.1');
    check(await until(async () => (await dur()) === '0.1s'), 'a pulse shorter than a second works');
    // keyframes: the total duration scales every frame evenly; adding a frame keeps the speed
    await mod.click('#kfAdd');
    await mod.evaluate(i => { beginChange(); state.els.find(x => x.id === i).x = 70; commit(); }, id);
    await mod.click('#kfAdd');
    await mod.evaluate(i => { beginChange(); state.els.find(x => x.id === i).x = 40; commit(); }, id);
    await mod.click('#kfAdd');
    await mod.evaluate(i => { const e = state.els.find(x => x.id === i); beginChange(); e.adur = 1; e.kf.f.forEach(f => f.d = 1000); commit(); renderAll(); }, id);
    eq(await mod.evaluate(i => { const e = state.els.find(x => x.id === i); return [animNatural(e), kfRealDuration(e)]; }, id), [2, 1000], 'three 1 s frames: natural 2 s squeezed to 1 s');
    await mod.click('#kfAdd');
    eq(await mod.evaluate(i => { const e = state.els.find(x => x.id === i); return [animNatural(e), e.adur, kfRealDuration(e)]; }, id), [3, 1.5, 1500], 'a fourth frame keeps the multiplier: total grows to 1.5 s, not redistributed');
    eq(await mod.textContent('#vAs'), 'исходно 3,0 сек', 'the label shows the new natural duration');
    await mod.click('#vAs');
    eq(await mod.evaluate(i => { const e = state.els.find(x => x.id === i); return ['adur' in e, 'spd' in e, animSpeed(e), document.getElementById('iAd').value]; }, id), [false, false, 1, '3'], 'clicking the label restores the original duration');
    await mod.evaluate(() => { beginChange(); state.els = []; selectedId = null; commit(); });
  });

  await step('poll counts chat votes once per viewer', async () => {
    await mod.click('[data-tab=add]'); await mod.click('[data-add=poll]'); await mod.click('#pToggle');
    await mod.evaluate(() => { onChat('a', '1'); onChat('b', '!2'); onChat('c', '2'); onChat('c', '1'); onChat('d', 'hello 2'); });
    eq(await mod.evaluate(() => state.els.find(e => e.type === 'poll').votes), [2, 1, 0], 'one vote per viewer, last choice counts (c switched 2→1), "hello 2" is not a vote');
    check(await until(async () => (await wid.$$eval('.poll', n => n.length)) === 1), 'poll on stream');
  });

  await step('counter: one button, chat mode counts words, "moderators only" skips viewers', async () => {
    await mod.click('[data-tab=add]');
    eq(await mod.$$eval('[data-add=chatcounter]', n => n.length), 0, 'no separate chat-counter button');
    await mod.click('[data-add=counter]');
    const id = await mod.evaluate(() => { const e = state.els.filter(x => x.type === 'counter').pop(); return e.id; });
    await mod.evaluate(i => { const e = state.els.find(x => x.id === i); Object.assign(e, { cmode: 'chat', kw: 'F', running: true, value: 0 }); }, id);
    await irc('Anna', 'F'); await irc('Boris', 'f lol'); await irc('Chris', 'nope');
    eq(await mod.evaluate(i => state.els.find(x => x.id === i).value, id), 2, 'chat mode: two matching messages counted');
    await mod.evaluate(i => { state.els.find(x => x.id === i).modsOnly = true; }, id);
    await irc('Anna', 'F'); await irc('Vasya', 'F', 'moderator/1'); await irc('Streamer', 'F', 'broadcaster/1');
    eq(await mod.evaluate(i => state.els.find(x => x.id === i).value, id), 4, 'moderators only: viewer skipped, moderator and broadcaster counted');
    eq(await mod.evaluate(i => sanitizeState({ els: [{ ...state.els.find(x => x.id === i) }] }).els[0].modsOnly, id), true, 'modsOnly survives sanitize');
  });

  // the Giveaway tab with the given steps opened
  const gtab = async () => { await mod.click('[data-tab=raffle]'); await mod.evaluate(() => { for (const d of document.querySelectorAll('#gRoot details[data-step]')) d.open = true; }); };
  const yes = () => mod.click('dialog.k-dialog .k-danger');

  await step('reel: entries from chat, sub-only and x2, the reel lands on the winner, confirm and reroll', async () => {
    await gtab(); await mod.click('#gNew [data-v=reel]');
    check(await mod.evaluate(() => !state.els.some(e => e.type === 'raffle') && !!state.raffle), 'the reel lives in state.raffle');
    await mod.fill('#gPrize', 'AK-47 | Redline'); await mod.dispatchEvent('#gPrize', 'change');
    await mod.fill('#gSecs', '60'); await mod.dispatchEvent('#gSecs', 'change'); await mod.click('#gCollect');
    await irc('Alice', '!участвую'); await irc('Bob', 'привет'); await irc('Carl', '!участвую', 'subscriber/12'); await irc('Alice', '!участвую');
    let r = await mod.evaluate(() => state.raffle);
    eq([r.phase, r.n, r.secs], ['collect', 2, 60], 'two entrants: keyword only, one entry per viewer; the time is saved');
    check(await until(async () => (await wid.textContent('.raf')).includes('!участвую')), 'stream shows how to join');
    check(await until(async () => JSON.stringify(await mod.$$eval('#gPool .g-who span:first-child', n => n.map(x => x.textContent))) === '["Carl","Alice"]'), 'the tab lists the newest entrants first');
    await mod.evaluate(() => { $('gMore1').open = true; });
    await mod.click('#gSubs'); await irc('Dan', '!участвую'); await irc('Eve', '!участвую', 'subscriber/3');
    eq(await mod.evaluate(() => [...rafEntries(state.raffle.id).keys()]), ['alice', 'carl', 'eve'], 'subscribers-only blocks Dan');
    const wins = await mod.evaluate(() => { const el = state.raffle; const c = {}; for (let i = 0; i < 3000; i++) { const w = rafPick(el).win[0]; c[w] = (c[w] || 0) + 1; } return c; });
    check(wins.carl > wins.alice * 1.6 && wins.eve > wins.alice * 1.6, `subs win about twice as often (${JSON.stringify(wins)})`);
    await mod.fill('#gConfirm', '3'); await mod.dispatchEvent('#gConfirm', 'change');
    await T.spin(mod);
    r = await mod.evaluate(() => state.raffle);
    eq([r.phase, r.reel.length, r.reel[62][0]], ['spin', 72, r.winner], 'reel is built with the winner in the winning slot');
    check(await until(() => wid.evaluate(() => document.querySelector('.raf')?.dataset.ph === 'result'), 12000), 'stream reveals the winner after the reel');
    const pos = await wid.evaluate(() => { const m = document.querySelector('.gm-peg').getBoundingClientRect(), c = document.querySelector('.gm-it.win').getBoundingClientRect(); return [m.left, c.left, c.right]; });
    check(pos[0] > pos[1] && pos[0] < pos[2], 'the marker stops on the winning card');
    check((await wid.textContent('.raf .gm-paper')).includes(r.winner), 'winner name shown');
    const first = r.winner;
    await irc(first, 'я тут'); await sleep(150);
    check(await mod.evaluate(() => state.raffle.ok), 'winner confirmed by writing in chat');
    check(await until(async () => /Ещё победитель/.test(await mod.textContent('#gSpin'))), 'the main button offers one more winner');
    await T.spin(mod); r = await mod.evaluate(() => state.raffle);
    check(r.winner !== first && r.winners.includes(first), 'next winner: previous one drops out');
    const second = r.winner;
    check(await until(async () => (await mod.evaluate(() => state.raffle.winner)) !== second, 16000), 'no reply in time → spins again without them');
    await T.deleteGiveaway(mod); await yes();
    check(await until(() => mod.evaluate(() => state.raffle === null)), 'the delete button removes the giveaway (after one question)');
  });

  await step('reel on the canvas: selected and dragged by mouse, in the layers, hidden from the tab; old screens migrate', async () => {
    await gtab();
    check(await mod.isVisible('#gNew'), 'empty tab offers the four views');
    await mod.click('#gNew [data-v=reel]');
    await mod.evaluate(() => select(null)); await sleep(300);
    const box = await mod.locator('.el[data-type=raffle] .fx').boundingBox(), st = await mod.locator('#stage').boundingBox();
    await mod.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await mod.mouse.down();
    await mod.mouse.move(st.x + st.width * 0.3, st.y + st.height * 0.7, { steps: 8 }); await mod.mouse.up();
    const at = await mod.evaluate(() => [state.raffle.x, state.raffle.y, selectedId === state.raffle.id]);
    check(Math.abs(at[0] - 30) < 2 && Math.abs(at[1] - 70) < 2 && at[2], 'a click selects it, dragging moves it: ' + at.join());
    check(await until(async () => Math.abs(await wid.evaluate(() => parseFloat(document.querySelector('.el[data-type=raffle]').style.left)) - at[0]) < 0.1), 'stream uses the position from the canvas');
    eq(await mod.$$eval('#layers .layer.rfl .name', n => n.map(x => x.textContent.startsWith('Лента'))), [true], 'it has its own row on top of the layers');
    eq(await mod.evaluate(() => [I('iSize').min, I('iSize').max, I('iSize').value]), ['1', '12', '3'], 'the inspector offers the sizes the stream accepts');
    await mod.keyboard.press('ArrowRight');
    check(await until(() => mod.evaluate(x => state.raffle.x > x, at[0])), 'arrow keys move it too');
    await sleep(500);
    await mod.evaluate(() => undo());
    check(await mod.evaluate(x => !!state.raffle && Math.abs(state.raffle.x - x) < 0.01, at[0]), 'undo takes the move back');
    await mod.click('#layers .layer.rfl [data-act=eye]');
    check(await until(async () => (await wid.evaluate(() => getComputedStyle(document.querySelector('.raf').closest('.el')).opacity)) === '0'), 'the eye in the layers hides it on stream');
    await mod.click('label.k-tg:has(#gShown)');
    check(await until(async () => (await wid.evaluate(() => getComputedStyle(document.querySelector('.raf').closest('.el')).opacity)) === '1'), '"Show on stream" in the tab brings it back');
    // an old screen kept the giveaway as a layer: the first one moves to state.raffle
    const mig = await mod.evaluate(() => { const s = sanitizeState({ els: [{ id: 'a1', type: 'text', text: 'x', x: 10, y: 10 }, { id: 'old1', type: 'raffle', x: 20, y: 25, title: 'Old', phase: 'collect', n: 3 }, { id: 'old2', type: 'raffle', x: 5, y: 5 }] }); return { els: s.els.map(e => e.id), raffle: s.raffle && [s.raffle.id, s.raffle.title, s.raffle.phase, s.raffle.n, s.raffle.mode, s.raffle.source] }; });
    eq(mig, { els: ['a1'], raffle: ['old1', 'Old', 'collect', 3, 'names', 'chat'] }, 'old screen: the first giveaway layer becomes state.raffle');
    eq(await mod.evaluate(() => sanitizeState({ els: [] }).raffle), null, 'no giveaway by default');
    await mod.click('#layers .layer.rfl [data-act=del]'); await yes();
    check(await until(async () => (await wid.$$eval('.raf', n => n.length)) === 0), 'deleted from the layers: gone from the stream');
    await mod.click('[data-tab=add]');
  });

  await step('case: items with chances, honest reel, reveal by rarity', async () => {
    await gtab(); await mod.click('#gNew [data-v=case]');
    const el0 = await mod.evaluate(() => state.els.at(-1));
    eq([el0.type, el0.items.length, el0.items.reduce((a, it) => a + it.p, 0)], ['case', 5, 100], 'case with 5 default items, chances add up to 100%');
    await mod.evaluate(() => { const el = state.els.at(-1); el.hideAfter = 60; el.items[0].p = 30; changed(); renderInspector(); });
    check(!(await mod.isHidden('#gFix')), '«To 100%» offered when chances do not add up');
    await mod.click('#gFix'); eq(Math.round(await mod.evaluate(() => state.els.at(-1).items.reduce((a, it) => a + it.p, 0))), 100, 'chances scaled back to 100%');
    const odds = await mod.evaluate(() => { const el = state.els.at(-1); const c = [0, 0, 0, 0, 0]; for (let i = 0; i < 20000; i++) c[casePick(el)]++; return c.map(x => x / 200); });
    check(Math.abs(odds[0] - 37.5) < 2 && Math.abs(odds[4] - 2.5) < 0.8, `weighted drop matches the chances (${odds.map(x => x.toFixed(1)).join(' / ')})`);
    eq([await mod.isDisabled('#gSpin'), await mod.textContent('#gWhy')], [true, 'Впиши ник зрителя'], 'opening needs a nickname, and the tab says so');
    await mod.fill('#gNick', 'etsuitoku'); await mod.fill('#gAmount', '500 ₽'); await T.spin(mod);
    const el = await mod.evaluate(() => state.els.at(-1));
    eq([el.reel.length, el.reel[52]], [60, el.win], 'reel built with the dropped item in the winning slot');
    eq([el.kind, el.reel2.length, el.bmode], ['normal', 0, 'under'], 'a new case is a normal one: no second reel');
    check(await until(() => wid.evaluate(() => document.querySelector('.case')?.dataset.ph === 'spin'), 8000), 'the case opens on stream');
    check((await wid.textContent('.case .gm-line')).includes('etsuitoku'), 'donor shown');
    await wid.evaluate(() => { window.__caseFreeze = 12950; }); await sleep(600);
    const pos = await wid.evaluate(() => { const m = document.querySelector('.gm-peg').getBoundingClientRect(), c = document.querySelector('.gm-it.win').getBoundingClientRect(); return [m.left, c.left, c.right]; });
    check(pos[0] > pos[1] && pos[0] < pos[2], 'reel stops on the dropped item');
    await wid.evaluate(() => { window.__caseFreeze = 14500; }); await sleep(500);
    eq(await wid.evaluate(() => document.querySelector('.case').dataset.ph), 'result', 'the result is up');
    check((await wid.textContent('.case h2')) === el.items[el.win].n, 'dropped item named on stream');
    eq(await mod.evaluate(() => lsGet('hudini.caseHist', [])[0]?.d), 'etsuitoku', 'opening saved to history');
    await wid.evaluate(() => { window.__caseFreeze = null; });
    await mod.evaluate(() => { beginChange(); state.els = state.els.filter(e => e.type !== 'case'); selectedId = null; commit(); });
  });

  await step('case kinds: normal, bait (both ways), random hides its kind, second chance; panel and stream agree', async () => {
    await gtab(); await mod.click('#gNew [data-v=case]');
    const id = await mod.evaluate(() => state.els.at(-1).id);
    await mod.evaluate(i => { selectedId = i; msel.clear(); renderAll(); }, id);
    eq(await mod.$$eval('#gKind option', n => n.map(x => x.value)), ['normal', 'bait', 'random', 'second'], 'four ways to open in the list');
    check(await mod.isHidden('#gSp'), 'no respin button while the kind is normal');
    await mod.selectOption('#gKind', 'second');
    eq(await mod.evaluate(i => state.els.find(e => e.id === i).kind, id), 'second', 'picking a kind from the list');
    eq(await mod.evaluate(i => state.els.find(e => e.id === i).items.filter(x => x.sp).length, id), 1, 'second chance adds the Respin card to the items');
    check(await mod.isHidden('#gSp'), 'the add button hides once the card exists');
    await mod.evaluate(i => { const el = state.els.find(e => e.id === i); el.items.find(x => x.sp).p = 50; }, id);
    const S = await mod.evaluate(i => {
      const el = state.els.find(e => e.id === i), rarest = el.items.reduce((b, it, k) => it.r > el.items[b].r ? k : b, 0), out = {};
      const run = (kind, n) => {
        el.kind = kind;
        const r = { n, over: 0, under: 0, bait: 0, normal: 0, near: 0, nearTried: 0, reel2: 0, better: 0, jitOk: true, lens: true, spLeak: 0, spMiss: 0 };
        for (let k = 0; k < n; k++) {
          caseOpen(el, 'd', '1');
          if (el.kindNow === 'bait') r.bait++; if (el.kindNow === 'normal') r.normal++;
          if (caseKind(el) === 'bait') { r[el.bmode]++; if (el.win !== rarest) { r.nearTried++; if (el.reel[el.bmode === 'over' ? 53 : 51] === rarest) r.near++; } }
          if (kind !== 'second' && (el.items[el.win].sp || el.reel.some(ix => el.items[ix].sp))) r.spLeak++;
          if (el.reel2.length) { r.reel2++; if (el.items[el.win].sp && !el.items[el.win2].sp && el.reel2[52] === el.win2 && el.reel2.every(ix => !el.items[ix].sp)) r.better++; if (el.reel2.length !== 60) r.lens = false; }
          else if (kind === 'second' && el.items[el.win].sp) r.spMiss++;
          if (kind !== 'bait' && Math.abs(el.jit) > 0.4 + 1e-9) r.jitOk = false;
          el.openAt = 0;
        }
        return r;
      };
      out.normal = run('normal', 100); out.bait = run('bait', 300); out.random = run('random', 400);
      out.second = run('second', 600);
      el.kind = 'bait'; return out;
    }, id);
    eq([S.normal.reel2, S.normal.bait, S.normal.jitOk], [0, 0, true], 'normal: no second reel, stop point inside the card');
    check(S.bait.over > 60 && S.bait.under > 60 && S.bait.over + S.bait.under === 300, `bait: both ways happen (over ${S.bait.over}, under ${S.bait.under})`);
    eq(S.bait.near, S.bait.nearTried, 'bait: the rarest item sits next to the winner on the side the reel is heading to');
    check(S.random.bait > 150 && S.random.normal > 150 && S.random.bait + S.random.normal === 400, `random: the kind of each opening is decided at the opening (${S.random.bait} bait / ${S.random.normal} normal)`);
    check(S.second.reel2 > 120 && S.second.reel2 < 280, `second chance: the Respin card (33% here) starts the second reel (${S.second.reel2} of 600)`);
    check(S.second.better === S.second.reel2 && S.second.lens && S.second.spMiss === 0, 'second reel: 60 plain cards, no Respin in it, the winner on the stop position; every Respin win gets a second reel');
    eq([S.normal.spLeak, S.bait.spLeak, S.random.spLeak], [0, 0, 0], 'the Respin card never shows up on the reel in other kinds');
    // panel and stream draw the same frame
    // freeze the clock and draw that exact frame (requestAnimationFrame of a background page may be late);
    // positions are in cards, so pages of different width compare
    const framePos = (page, ms) => page.evaluate(m => {
      window.__caseFreeze = m; const c = document.querySelector('.case'); if (!c) return null;
      Giveaway.draw(c); const q = c.firstChild.offsetWidth / 680;
      return { ph: c.dataset.ph, moment: c.dataset.moment || '', sign: c.querySelector('.gm-sign b').textContent,
        cells: [...c.querySelectorAll('.gm-it b:last-child')].map(n => n.textContent).join(), row: (parseFloat(c.querySelector('.gm-row').style.transform.slice(11)) / q / 178).toFixed(1) };
    }, ms);
    const sameOpening = async id => { const want = await mod.evaluate(i => { const e = state.els.find(x => x.id === i); return [e.openAt, e.bmode, e.kind, e.reel2.length, e.win2]; }, id);
      const got = () => wid.evaluate(() => { const e = lastState.els.find(x => x.type === 'case'); return e && [e.openAt, e.bmode, e.kind, e.reel2.length, e.win2]; });
      const ok = await until(async () => JSON.stringify(await got()) === JSON.stringify(want), 12000);
      if (!ok) console.log('    sameOpening want', JSON.stringify(want), 'got', JSON.stringify(await got()));
      return ok; };
    await mod.evaluate(i => { const el = state.els.find(e => e.id === i); el.kind = 'bait'; el.hideAfter = 60; el.openAt = 0; changed(); }, id);
    await mod.fill('#gNick', 'etsuitoku'); await T.spin(mod);
    await mod.evaluate(i => { const el = state.els.find(e => e.id === i); el.bmode = 'over'; changed(); publishNow(1); }, id);
    check(await sameOpening(id), 'the stream has received the opening');
    await sleep(300);
    for (const ms of [8000, 11700, 12400, 12950]) {
      const a = await framePos(mod, ms), b = await framePos(wid, ms);
      eq(a, b, `bait frame at ${ms} ms is the same in the panel and on stream`);
    }
    eq((await framePos(wid, 11700)).moment, 'bait', 'bait: the tension moment is flagged (shake and lamps)');
    eq((await framePos(wid, 6000)).moment, '', 'bait: not before the tension moment');
    await framePos(wid, 12990);
    const m1 = await wid.evaluate(() => { const m = document.querySelector('.gm-peg').getBoundingClientRect(), c = document.querySelector('.gm-it.win').getBoundingClientRect(); return [m.left, c.left, c.right]; });
    check(m1[0] > m1[1] && m1[0] < m1[2], 'bait "over": after the roll-back the marker stands on the winner');
    const sign = async ms => (await framePos(wid, ms)).sign;
    eq(await sign(11700), await sign(6000), 'no caption by default: the sign keeps the name');
    await mod.evaluate(i => { const el = state.els.find(e => e.id === i); el.uhhText = 'SO CLOSE'; changed(); publishNow(1); }, id);
    check(await until(async () => (await sign(11700)) === 'SO CLOSE'), 'own caption shows on the sign when set');
    await mod.evaluate(i => { const el = state.els.find(e => e.id === i); el.uhhText = ''; changed(); publishNow(1); }, id);
    await wid.evaluate(() => { window.__caseFreeze = null; }); await mod.evaluate(() => { window.__caseFreeze = null; });
    // second chance: force a second reel
    await mod.evaluate(i => { const el = state.els.find(e => e.id === i); el.kind = 'second'; el.items.find(x => x.sp).p = 100; el.openAt = 0; el.ttl = 0; for (let k = 0; k < 200; k++) { caseOpen(el, 'etsuitoku', '1'); if (el.reel2.length) break; } changed(); publishNow(1); }, id);
    check(await sameOpening(id), 'the stream has received the second reel');
    await sleep(300);
    const T2 = await mod.evaluate(i => { const el = state.els.find(e => e.id === i); return { two: el.reel2.length, ct: caseT(el), n2: el.items[el.win2].n }; }, id);
    eq(T2.two, 60, 'second chance rolled a second reel');
    const f1 = await framePos(wid, 13500), f1p = await framePos(mod, 13500);
    eq([f1.moment, f1p.moment], ['up', 'up'], 'the respin moment is flagged between the reels, on stream and in the panel');
    const f2 = await framePos(wid, 20500), f2p = await framePos(mod, 20500);
    eq([f2.ph, f2.cells, f2.row], ['spin', f2p.cells, f2p.row], 'second reel: the same position in the panel and on stream');
    const fin = await framePos(wid, T2.ct.reveal + 400);
    eq(fin.ph, 'result', 'second chance: the reveal comes after the second reel');
    check((await wid.textContent('.case h2')) === T2.n2, 'the item of the second reel is the one shown');
    await wid.evaluate(() => { window.__caseFreeze = null; }); await mod.evaluate(() => { window.__caseFreeze = null; });
    await mod.evaluate(() => { beginChange(); state.els = state.els.filter(e => e.type !== 'case'); selectedId = null; commit(); });
  });

  await step('own fonts: dropped onto the stage, stored in Hudini Host, same line height as the built-in font', async () => {
    await mod.click('[data-tab=add]'); await mod.fill('#newText', 'Шрифт 123'); await mod.click('#addText');
    const box = () => wid.evaluate(() => [...document.querySelectorAll('.el')].find(n => n.textContent.includes('Шрифт 123'))?.querySelector('.content')?.getBoundingClientRect().height);
    check(await until(box), 'text on stream');
    const mont = await until(() => wid.evaluate(() => document.fonts.check('900 20px Montserrat')), 8000);
    await sleep(1000); const h0 = await box();
    const font = fs.readFileSync(path.join(__dirname, 'fixtures', 'font.ttf'));
    const dt = await mod.evaluateHandle(b64 => { const d = new DataTransfer(); const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); d.items.add(new File([bin], 'MyFont.ttf')); return d; }, font.toString('base64'));
    await mod.dispatchEvent('#stage', 'drop', { dataTransfer: dt });
    check(await until(() => mod.evaluate(() => (state.fonts || []).some(f => f.name === 'MyFont'))), 'font added to the room list');
    const key = await mod.evaluate(() => state.els.find(e => e.type === 'text' && e.text === 'Шрифт 123').font);
    check(/^u:/.test(key), 'selected element switched to the new font');
    check(await mod.evaluate(() => [...I('iFont').options].some(o => o.textContent === 'MyFont')), 'font is in the font list');
    check(await until(() => wid.evaluate(k => [...document.fonts].some(f => f.family.replace(/"/g, '') === 'hu-' + k.slice(2) && f.status === 'loaded'), key)), 'widget downloads and loads the font from Hudini Host');
    await sleep(200); const h1 = await box();
    if (mont) check(Math.abs(h1 - h0) < 1.5, `auto-fit keeps the height of Montserrat (${h0.toFixed(1)} → ${h1.toFixed(1)})`);
    else check(Math.abs(h1 / (await wid.evaluate(() => parseFloat(getComputedStyle([...document.querySelectorAll('.el')].find(n => n.textContent.includes('Шрифт 123')).querySelector('.txt')).fontSize))) - 1.219) < 0.03, 'auto-fit: line height matches Montserrat proportions (web font offline here)');
  });

  await step('small fixes: custom "tense" case sound survives, IRC tags cannot poison prototypes, silence() mutes the case', async () => {
    const snd = await mod.evaluate(() => sanitizeEl({ id: 'x', type: 'case', snd: { tense: 'https://example.com/a.mp3', bogus: 'https://example.com/b.mp3' } }).snd);
    eq(Object.keys(snd), ['tense'], 'custom "tense" sound is kept, unknown moments are dropped');
    const tags = await mod.evaluate(() => { const t = parseTags('__proto__=x;constructor=y;subscriber=1;whatever=2;room-id=42'); return [Object.getPrototypeOf(t) === null, ({}).x, t.subscriber, t.whatever, t['room-id']]; });
    eq(tags, [true, undefined, '1', undefined, '42'], 'tags parsed into a prototype-less object; only the tags the app reads are kept');
    check(await wid.evaluate(() => typeof Giveaway.silence === 'function'), 'Giveaway.silence exists on the widget');
  });

  await step('HUD styles and flip digits, line icons in the panel', async () => {
    await mod.click('[data-tab=add]'); await mod.click('[data-add=cs2]'); await mod.selectOption('#iCsView', 'card');
    await mod.selectOption('#iCsTheme', 'ko'); await mod.click('label.k-tg:has(#iCsFlip)');
    const el = await mod.evaluate(() => state.els.at(-1));
    eq([el.theme, el.flip, el.font], ['ko', true, 'russo'], 'KO style, flip on, blocky font picked for it');
    check(await until(() => wid.evaluate(() => [...document.querySelectorAll('.cs2')].some(c => c.dataset.theme === 'ko'))), 'style reaches the stream');
    eq(await mod.evaluate(() => sanitizeEl({ id: 'x', type: 'cs2' }).theme), 'glass', 'glass is the default style');
    const left = await mod.evaluate(() => { const re = /\p{Extended_Pictographic}/u, out = []; const w = document.createTreeWalker(document.querySelector('aside'), NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (re.test(n.data) && !n.parentElement.closest('[data-i18n-skip],#stage') && n.parentElement.offsetParent) out.push(n.data.trim()); return out; });
    eq(left, [], 'no emoji left in the panel, only line icons');
    check(await mod.evaluate(() => document.querySelectorAll('aside svg.ic').length > 20), 'icons are drawn');
  });

  await step('chat commands for trusted people, timed poll, timer command', async () => {
    await mod.click('[data-tab=chat]');
    const poll = () => mod.evaluate(() => { const p = state.els.find(e => e.type === 'poll'); return { running:p.running, closeAt:p.closeAt }; });
    await mod.evaluate(() => { const p = state.els.find(e => e.type === 'poll'); p.running = false; changed(); });
    await irc('Viewer', '!опрос 30');
    eq((await poll()).running, false, 'a viewer can not start the poll');
    await irc('ModGuy', '!опрос 30', 'moderator/1');
    const p1 = await poll();
    check(p1.running && p1.closeAt > Date.now() + 25000, 'a chat mod starts it with auto-close in 30 s');
    check(await until(async () => /⏳ 0:[23]\d/.test((await wid.$$eval('.poll', n => n.map(x => x.textContent)))[0] || '')), 'countdown on stream');
    await irc('ModGuy', '!опрос стоп', 'moderator/1');
    eq((await poll()).running, false, '!опрос стоп closes it');
    await mod.evaluate(() => { document.querySelector('[data-fold="chat.cmd"]').open = true; });
    await mod.selectOption('#cmdMode', 'broadcaster');
    await irc('ModGuy', '!poll', 'moderator/1');
    eq((await poll()).running, false, 'mode "only the streamer" ignores mods');
    await irc('Streamer', '!poll', 'broadcaster/1');
    eq((await poll()).running, true, 'the streamer can');
    await mod.selectOption('#cmdMode', 'list'); await mod.fill('#cmdList', 'Friend1, Other'); await mod.dispatchEvent('#cmdList', 'change');
    await irc('Friend1', '!poll stop');
    eq((await poll()).running, false, 'a nick from my list can');
    await mod.evaluate(() => { const p = state.els.find(e => e.type === 'poll'); p.running = true; p.closeAt = Date.now() + 1500; changed(); });
    check(await until(async () => !(await poll()).running, 5000), 'poll closes by itself at the time');
    await mod.selectOption('#cmdMode', 'mods');
    await mod.click('[data-tab=add]'); await mod.click('[data-add=countdown]'); await mod.click('[data-tab=chat]');
    await irc('ModGuy', '!таймер 2м', 'moderator/1');
    const t = await mod.evaluate(() => { const x = state.els.find(e => e.type === 'timer'); return { running:x.running, dur:x.dur }; });
    check(t.running && t.dur === 120000, '!таймер 2м runs a 2 minute countdown');
    await irc('ModGuy', '!таймер стоп', 'moderator/1');
    eq(await mod.evaluate(() => state.els.find(e => e.type === 'timer').running), false, '!таймер стоп pauses it');
    await mod.click('[data-tab=add]');
  });

  await step('scenario: chat command → flash + confetti, with cooldown', async () => {
    await mod.fill('#newText', 'КРИНЖ'); await mod.click('#addText');
    const id = await mod.evaluate(() => state.els.find(e => e.text === 'КРИНЖ').id);
    await mod.evaluate(id => { const x = byId(id); x.hidden = true; changed(); scnList().push({ id: 'c1', name: 'Кринж', on: true, trig: { type: 'chat', cmd: '!кринж', cd: 30 }, acts: [{ t: 'flash', el: id, secs: 5 }, { t: 'confetti' }] }); saveScn(); renderScn(); }, id);
    await mod.click('[data-tab=auto]'); await mod.check('#scnRun');
    await wid.evaluate(() => { window.__c = 0; const o = StageFx.confetti; StageFx.confetti = cv => { window.__c++; o(cv); }; });
    await irc('Petya', '!кринж ахах');
    check(await until(async () => (await wid.evaluate(() => window.__c)) === 1), 'confetti fired');
    check(await mod.evaluate(id => !byId(id).hidden && !!byId(id).ttl, id), 'element flashed for N seconds');
    await irc('Petya', '!кринж снова'); await sleep(500);
    eq(await wid.evaluate(() => window.__c), 1, 'cooldown blocks the second run');
  });

  await step('CS2 player card, events and streak popup', async () => {
    const me = (rk, k, hp = 100) => ({ provider: { steamid: '1' }, map: { name: 'de_dust2', round: 3, team_ct: { score: 1 }, team_t: { score: 2 } }, round: { phase: 'live' },
      player: { steamid: '1', name: 'streamer', team: 'T', state: { health: hp, armor: 50, money: 3000, round_kills: rk, round_killhs: 1 }, match_stats: { kills: k, deaths: 1, assists: 2 }, weapons: { a: { name: 'weapon_ak47', state: 'active', ammo_clip: 20, ammo_clip_max: 30 } } } });
    eq((await fetch(`http://127.0.0.1:${host.port}/gsi`, { method: 'POST', body: JSON.stringify({ auth: { token: 'nope' } }) })).status, 403, 'GSI with wrong token → 403');
    await mod.evaluate(() => { scnList().push({ id: 'ace1', name: 'triple', on: true, trig: { type: 'cs2', ev: 'multikill', n: 3, cd: 0 }, acts: [{ t: 'shake' }] }); saveScn(); renderScn(); });
    await mod.click('[data-tab=add]'); await mod.click('[data-add=cs2]');
    await mod.click('[data-add=cs2]'); await mod.selectOption('#iCsView', 'streak');
    await wid.evaluate(() => { window.__s = 0; const o = StageFx.shake; StageFx.shake = n => { window.__s++; o(n); }; });
    await gsi(me(0, 5)); await sleep(400);
    check(await until(async () => (await wid.$$eval('.cs2[data-view=card]', n => n.map(x => x.textContent))).some(t => t.includes('streamer') && t.includes('Dust2'))), 'card shows name and map');
    await gsi(me(1, 6)); await sleep(250); await gsi(me(2, 7)); await sleep(250); await gsi(me(3, 8));
    check(await until(async () => (await wid.$$eval('.cs2[data-view=streak]', n => n.map(x => x.textContent))).some(t => t.includes('TRIPLE'))), 'TRIPLE KILL popup');
    check(await until(async () => (await wid.evaluate(() => window.__s)) === 1), 'scenario on multikill shakes the screen');
  });

  await step('CS2 observer mode (alpha)', async () => {
    const names = ['s1mple', 'b1t', 'iM', 'jL', 'Aleksib', 'ZywOo', 'apEX', 'flameZ', 'mezii', 'Spinx'];
    const players = {}; names.forEach((n, i) => players['7650' + i] = { name: n, observer_slot: i, team: i < 5 ? 'CT' : 'T', state: { health: i === 3 ? 0 : 100 - i * 7, armor: 100, money: 1000 + i * 650, round_kills: 0 }, match_stats: { kills: 10 + i, deaths: 8, assists: i }, weapons: { w1: { name: 'weapon_ak47', type: 'Rifle', state: 'active', ammo_clip: 20, ammo_clip_max: 30 } } });
    await gsi({ provider: { steamid: '999' }, map: { name: 'de_inferno', round: 17, phase: 'live', team_ct: { score: 9, name: 'NAVI' }, team_t: { score: 8, name: 'Vitality' } }, round: { phase: 'live', bomb: 'planted' }, phase_countdowns: { phase: 'bomb', phase_ends_in: '38.2' },
      player: { steamid: '76505', name: 'ZywOo', team: 'T', observer_slot: 5, state: { health: 65 } }, allplayers: players });
    await mod.click('[data-add=cs2]'); await mod.selectOption('#iCsView', 'teams');
    await mod.click('[data-add=cs2]'); await mod.selectOption('#iCsView', 'scorebar');
    eq(await until(() => wid.$$eval('.tm-row', n => n.length || 0)), 10, 'team panels list 10 players');
    eq(await wid.$$eval('.tm-row.dead', n => n.length), 1, 'dead player marked');
    check(await until(() => wid.$('.sb-time')), 'score bar on stream');
    const t1 = await wid.$eval('.sb-time', x => x.textContent); await sleep(2100); const t2 = await wid.$eval('.sb-time', x => x.textContent);
    check(t1 !== t2, `bomb timer ticks ${t1} → ${t2}`);
    check((await mod.$eval('#iCsView option[value=teams]', o => o.textContent)).includes('α'), 'observer views carry the α mark');
  });

  await step('CS2 fight hint: a plate over the panel canvas, nothing on stream', async () => {
    const names = ['s1mple', 'b1t', 'iM', 'jL', 'Aleksib', 'ZywOo', 'apEX', 'flameZ', 'mezii', 'Spinx'];
    const pkt = (hurt, shot) => { const players = {}; names.forEach((n, i) => players['7650' + i] = { name: n, observer_slot: i, team: i < 5 ? 'CT' : 'T',
      state: { health: i === hurt ? 40 : 100, armor: 100, money: 1000, round_kills: 0 }, match_stats: { kills: 0, deaths: 0, assists: 0 },
      weapons: { w1: { name: 'weapon_ak47', type: 'Rifle', state: 'active', ammo_clip: i === shot ? 22 : 30, ammo_clip_max: 30 } } });
      return { provider: { steamid: '999' }, map: { name: 'de_inferno', round: 18, phase: 'live', team_ct: { score: 9 }, team_t: { score: 9 } }, round: { phase: 'live' },
        player: { steamid: '76505', name: 'ZywOo', team: 'T', observer_slot: 5, state: { health: 100 } }, allplayers: players }; };
    await mod.click('[data-tab=chat]');   // the plate shows on any tab
    await gsi(pkt(-1, -1)); await sleep(150); await gsi(pkt(1, 5));
    check(await until(() => mod.isVisible('#fightBar')), 'plate is visible over the canvas');
    eq(await mod.$eval('#fightBar', b => [b.querySelector('#fightA').textContent, b.querySelector('#fightB').textContent]), ['2b1t', '6ZywOo'], 'slot keys and nicks: 2 b1t ↔ 6 ZywOo');
    check(await mod.$eval('#fightBar', b => !!b.closest('#stageBox') && !b.closest('#stage')), 'it sits over the canvas, not on it');
    check(await wid.evaluate(() => !document.body.textContent.includes('b1t ↔') && !document.getElementById('fightBar')), 'nothing about it in the widget');
    if(process.env.HUDINI_SHOT_DIR) await mod.screenshot({ path: path.join(process.env.HUDINI_SHOT_DIR, 'fight-panel.png') });
    check(await until(() => mod.isHidden('#fightBar'), 6000), 'plate goes away by itself');
  });

  await step('CS2 HUD: tournament, ADR, kill feed, table, compare', async () => {
    const names = ['a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'b2', 'b3', 'b4', 'b5'];
    const P = (hp, k, dmg) => { const o = {}; names.forEach((n, i) => o['9' + i] = { name:n, observer_slot:i, team:i < 5 ? 'CT' : 'T', state:{ health:hp[i], armor:50, money:2000, round_kills:0, round_totaldmg:dmg[i] }, match_stats:{ kills:k[i], deaths:1, assists:0 }, weapons:{ w:{ name:'weapon_ak47', type:'Rifle', state:'active' } } }); return o; };
    const G = (players, phase, round) => ({ provider:{ steamid:'999' }, map:{ name:'de_nuke', round, team_ct:{ score:round + (phase === 'over' ? 1 : 0) }, team_t:{ score:0 } }, round:{ phase }, player:{ steamid:'90', name:'a1', team:'CT', state:{ health:100 } }, allplayers:players });
    const full = Array(10).fill(100), z = Array(10).fill(0);
    await gsi(G(P(full, z, z), 'live', 0));
    await gsi(G(P(full, z, [100, 50, 0, 0, 0, 0, 0, 0, 0, 0]), 'over', 0));
    await gsi(G(P(full, z, z), 'live', 1));
    await mod.click('[data-tab=add]'); await mod.click('[data-add=cs2]'); await mod.selectOption('#iCsView', 'hud_tour');
    await gsi(G(P([100, 100, 100, 100, 100, 0, 100, 100, 100, 100], [1, 0, 0, 0, 0, 0, 0, 0, 0, 0], z), 'live', 1));
    eq(await until(() => wid.$$eval('.hd-card', n => n.length || 0)), 10, 'tournament HUD shows 10 player cards');
    eq(await wid.$$eval('.hd-feed', n => n.length), 0, 'Hudini kill feed is off by default');
    check(await mod.isVisible('#csKfRow'), 'kill feed toggle shown for the tournament HUD');
    await mod.click('#csKfRow .k-sw');
    check(await until(async () => (await wid.$$eval('.hd-kill', n => n.map(x => x.textContent))).some(t => t.includes('a1') && t.includes('b1'))), 'kill feed: a1 killed b1');
    check(await until(async () => /ADR\s*100/.test(await wid.$eval('.hd-big', x => x.textContent).catch(() => ''))), 'observed card shows ADR 100 after one round');
    await mod.selectOption('#iCsView', 'table');
    check(!(await mod.isVisible('#csKfRow')), 'no kill feed toggle for the table');
    eq(await until(() => wid.$$eval('.hd-tr:not(.hd-th)', n => n.length || 0)), 10, 'table lists 10 players');
    await mod.selectOption('#iCsView', 'compare'); await mod.selectOption('#iCsPa', 'a1'); await mod.selectOption('#iCsPb', 'b2');
    check(await until(async () => /a1[\s\S]*b2/.test(await wid.$eval('.hd-vs', x => x.textContent).catch(() => ''))), 'compare shows the two chosen players');
    check(await mod.evaluate(() => { const e = state.els.at(-1); return e.x === 50 && e.y === 50; }), 'full-screen HUD is pinned to the screen');
    await mod.evaluate(() => { beginChange(); state.els = state.els.filter(e => !(e.type === 'cs2' && CS2_FULL.has(e.view))); commit(); });
  });

  await step('CS2 team names and logos follow the team after a side swap', async () => {
    const r = await mod.evaluate(() => {
      const el = sanitizeEl({ id: 'x', type: 'cs2', tnCT: 'Alpha', tnT: 'Beta', lgCT: 'https://example.com/a.png', lgT: 'https://example.com/b.png' });
      const a = cs2View(el, { ctName: 'x', tName: 'y', sw: 0 }), b = cs2View(el, { ctName: 'x', tName: 'y', sw: 1 });
      const bare = cs2View(sanitizeEl({ id: 'y', type: 'cs2' }), { ctName: 'NAVI', tName: 'Vitality', sw: 1 });
      return [a.ctName, a.tName, a.lgCT, b.ctName, b.tName, b.lgCT, b.lgT, bare.ctName, bare.tName];
    });
    eq(r, ['Alpha', 'Beta', 'https://example.com/a.png', 'Beta', 'Alpha', 'https://example.com/b.png', 'https://example.com/a.png', 'NAVI', 'Vitality'], 'manual names and logos swap, names from the game are used as sent by the Host');
  });

  await step('CS2 nicknames: a replaced nick shows on the cards, the big card and the kill feed; reset brings the game nick back', async () => {
    const id = i => '7656119800000000' + i;
    const names = ['LuIsetsiKk', 'p2', 'p3', 'p4', 'p5', 'q1', 'q2', 'q3', 'q4', 'q5'];
    const players = {}; names.forEach((n, i) => players[id(i)] = { name: n, observer_slot: i, team: i < 5 ? 'CT' : 'T', state: { health: 100, armor: 0, money: 800, round_kills: 0 }, match_stats: { kills: 0, deaths: 0, assists: 0 } });
    await gsi({ provider: { steamid: '999' }, map: { name: 'de_nuke', round: 3, phase: 'live', team_ct: { score: 1 }, team_t: { score: 2 } }, round: { phase: 'live' }, player: { steamid: id(0), name: names[0], team: 'CT', observer_slot: 0, state: { health: 100 } }, allplayers: players });
    await mod.click('[data-tab=add]'); await mod.click('[data-add=cs2]'); await mod.selectOption('#iCsView', 'hud_tour');
    check(await until(() => mod.$(`#csNickList .csn[data-id="${id(0)}"] input`)), 'the nickname list shows the players the HUD sees');
    eq(await mod.$$eval('#csNickList .csn', n => n.length), 10, 'ten rows');
    const text = sel => wid.$$eval(sel, n => n.map(x => x.textContent).join('|'));
    check(await until(async () => (await text('.hd-name')).includes('LuIsetsiKk')), 'game nick before');
    await mod.evaluate(() => { $('csNickBox').open = true; });
    const inp = mod.locator(`#csNickList .csn[data-id="${id(0)}"] input`);
    await inp.fill('Luis'); await inp.press('Enter'); await inp.blur();
    check(await until(async () => (await text('.hd-name')).includes('Luis') && !(await text('.hd-name')).includes('LuIsetsiKk')), 'card shows Luis');
    check(await until(async () => (await text('.hd-bname')).includes('Luis')), 'big card shows Luis');
    check(await until(async () => (await mod.evaluate(() => state.els.filter(e => e.type === 'cs2').every(e => e.nicks && e.nicks['7656119800000000' + 0] === 'Luis')))), 'saved on every CS2 element');
    await mod.evaluate(() => undo());
    check(await until(async () => (await text('.hd-name')).includes('LuIsetsiKk')), 'one undo step takes the nick back');
    await mod.evaluate(i => setNick(i, 'Luis'), id(0));
    await mod.click(`#csNickList .csn[data-id="${id(0)}"] button`);
    check(await until(async () => (await text('.hd-name')).includes('LuIsetsiKk') && !(await text('.hd-bname')).includes('Luis')), 'reset brings the game nick back');
    eq(await mod.evaluate(() => Object.keys(byId(selectedId).nicks).length), 0, 'and removes the entry');
    const junk = await mod.evaluate(() => { const o = { '123': 'x', '12345678901234567': '  Ok\u0007Nick  ', '12345678901234568': 5, '12345678901234569': 'a'.repeat(60), '1234567890123456a': 'no', '12345678901234560': '   ' };
      for(let i = 0; i < 30; i++) o['9000000000000' + String(1000 + i)] = 'n' + i;
      const n = sanitizeEl({ id: 'z', type: 'cs2', nicks: o }).nicks; return [Object.keys(n).length, n['12345678901234567'], n['12345678901234569'].length, '123' in n, '12345678901234568' in n, '12345678901234560' in n, sanitizeEl({ id: 'z', type: 'cs2', nicks: 'x' }).nicks && Object.keys(sanitizeEl({ id: 'z', type: 'cs2', nicks: 'x' }).nicks).length]; });
    eq(junk, [20, 'OkNick', 24, false, false, false, 0], 'garbage in nicks is cleaned: keys, types, length, control characters, at most 20');
    await mod.evaluate(() => { beginChange(); state.els = state.els.filter(e => !(e.type === 'cs2' && CS2_FULL.has(e.view))); commit(); });
  });

  await step('CS2 side swap and nicks reach the auto tab, the radar, the fight plate and the series', async () => {
    const r = await mod.evaluate(() => {
      const A = '76561198000000001', B = '76561198000000002';
      const el = sanitizeEl({ id: 'q', type: 'cs2', view: 'hud_tour', tnCT: 'Alpha', tnT: 'Beta', nicks: { [A]: 'Luis' } });
      const base = sw => ({ map: 'de_nuke', phase: 'live', pphase: 'timeout_ct', round: 5, ct: 3, tt: 2, ctName: 'GameCT', tName: 'GameT', sw, obs: A,
        players: [{ id: A, name: 'LuIsetsiKk', team: sw ? 'T' : 'CT', slot: 1, k: 1, d: 0, alive: true, hp: 100, pos: [0, 0, 0] }, { id: B, name: 'foe', team: sw ? 'CT' : 'T', slot: 6, k: 0, d: 1, alive: true, hp: 100, pos: [100, 100, 0] }] });
      const tab = (sw, m) => { const box = document.createElement('div'); document.body.appendChild(box);
        cs2TabRender(box, { d: base(sw), a: { ...cleanCs2Auto({ on: true }), theme: 'A' }, m, look: cs2TabLook([el]) });
        const t = { heads: [...box.querySelectorAll('h4 span')].map(x => x.textContent), tt: box.querySelector('.tt').textContent, sub: box.querySelector('.sub').textContent, nms: [...box.querySelectorAll('.nm')].map(x => x.textContent) }; box.remove(); return t; };
      const t0 = tab(0, 'timeout'), t1 = tab(1, 'timeout');
      const rd = sw => { const c = document.createElement('div'); document.body.appendChild(c); paintRadar(c, el, cs2View(el, base(sw))); const o = [...c.querySelectorAll('.rd-dot')].map(x => x.title); c.remove(); return o; };
      CS2_SERIES = cleanSeriesView({ bo: 3, a: { name: 'Alpha', w: 1 }, b: { name: 'Beta', w: 0 }, maps: [], ctIs: 'a', map: 'de_nuke' });
      const s0 = seriesLabel(); CS2_SERIES.ctIs = 'b'; const s1 = seriesLabel(); CS2_SERIES = null;
      const sc = sw => { const c = document.createElement('div'); document.body.appendChild(c); CS2 = { ...base(sw), at: Date.now() }; paintCs2(c, { ...el, view: 'scorebar' }); const o = c.textContent; c.remove(); return o; };
      const sb0 = sc(0), sb1 = sc(1); CS2 = null;
      return { t0, t1, rd0: rd(0), rd1: rd(1), s0, s1, sb0, sb1 };
    });
    eq(r.t0.heads, ['Alpha', 'Beta'], 'auto tab: names on their sides before the swap');
    eq(r.t1.heads, ['Beta', 'Alpha'], 'auto tab: after the swap Beta stands on CT, Alpha on T');
    check(r.t0.sub.includes('Alpha') && r.t1.sub.includes('Beta'), 'timeout title names the team that called it: ' + r.t0.sub + ' / ' + r.t1.sub);
    check(r.t0.nms.includes('Luis') && !r.t0.nms.includes('LuIsetsiKk'), 'auto tab shows the replaced nick');
    check(r.rd0.some(x => x.includes('Luis')) && r.rd0.some(x => x.includes('foe')) && !r.rd0.some(x => x.includes('LuIsetsiKk')), 'radar dots carry the nick in the hint: ' + r.rd0.join('|'));
    check(r.s0.includes('1 : 0') && r.s1.includes('0 : 1'), 'series shows the wins by sides, ' + r.s0 + ' / ' + r.s1);
    check(r.sb0.indexOf('Alpha') < r.sb0.indexOf('Beta') && r.sb1.indexOf('Beta') < r.sb1.indexOf('Alpha'), 'score bar: names swap with the sides');
    await mod.evaluate(() => { beginChange(); state.els = state.els.filter(e => e.type !== 'cs2'); commit(); beginChange(); const x = sanitizeEl({ id: 'f1', type: 'cs2', view: 'card', nicks: { '76561198000000001': 'Luis' } }); state.els.push(x); commit(); showFight({ a: { id: '76561198000000001', name: 'LuIsetsiKk', team: 'CT', slot: 1 }, b: { id: '5', name: 'foe', team: 'T', slot: 6 }, ttl: 3000 }); });
    eq(await mod.$eval('#fightBar', b => [b.querySelector('#fightA').textContent, b.querySelector('#fightB').textContent]), ['1Luis', '6foe'], 'fight plate uses the replaced nick, the other keeps the game one');
    await mod.evaluate(() => { beginChange(); state.els = state.els.filter(e => e.type !== 'cs2'); commit(); });
  });

  await step('snapping to other elements: move, resize, Ctrl and highlight of the target', async () => {
    await mod.click('[data-tab=add]');
    await mod.evaluate(() => { beginChange(); state.els = []; commit(); });
    for(const t of ['Alpha', 'Beta']){ await mod.fill('#newText', t); await mod.click('#addText'); }
    await mod.evaluate(() => { state.els[0].x = 30; state.els[0].y = 20; state.els[1].x = 70; state.els[1].y = 75; changed(); renderAll(); });
    await sleep(1500);   // the entrance animation of new elements must finish: it changes their size
    const box = i => mod.evaluate(i => boxOf(state.els[i].id), i);
    const stageRect = await mod.evaluate(() => { const r = stage.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const centerOf = async i => { const b = await mod.locator(`.el[data-id="${await mod.evaluate(i => state.els[i].id, i)}"] .fx`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const A = await box(0), B = await box(1);
    const dragB = async (dxPct, ctrl) => {
      const c = await centerOf(1);
      await mod.mouse.move(c.x, c.y); await mod.mouse.down();
      if(ctrl) await mod.keyboard.down('Control');
      await mod.mouse.move(c.x + dxPct / 100 * stageRect.w, c.y, { steps: 6 });
      const guide = await mod.evaluate(() => ({ v: $('gv2').classList.contains('show'), t: !!document.querySelector('.el.snapT') }));
      await mod.mouse.up(); if(ctrl) await mod.keyboard.up('Control');
      return guide;
    };
    // Beta's left edge 0.4% to the right of Alpha's right edge, the drag ends exactly there
    let g = await dragB(A.r + 0.4 - B.l);
    let B2 = await box(1);
    check(Math.abs(B2.l - A.r) < 0.15, `left edge of Beta snapped to the right edge of Alpha: ${B2.l.toFixed(2)} vs ${A.r.toFixed(2)}`);
    check(g.v && g.t, 'blue guide and the target element are highlighted while snapping');
    check(await mod.evaluate(() => !document.querySelector('.el.snapT') && !$('gv2').classList.contains('show')), 'highlight gone after release');
    await mod.evaluate(i => { state.els[1].x = 70; changed(); renderAll(); });
    const B3 = await box(1);
    await dragB(A.r + 0.4 - B3.l, true);
    B2 = await box(1);
    check(Math.abs(B2.l - (A.r + 0.4)) < 0.15, `Ctrl turns snapping off: gap ${(B2.l - A.r).toFixed(2)}%`);
    // resize: scale Beta so its right edge lands on Alpha's left edge (Beta stands left of Alpha)
    await mod.evaluate(() => { state.els[1].x = 12; state.els[1].y = 75; state.els[1].fs = 4; changed(); renderAll(); });
    await sleep(300);
    await mod.evaluate(() => { selectedId = state.els[1].id; msel.clear(); renderAll(); });
    const B4 = await box(1), wB = (B4.r - B4.l) / 100 * stageRect.w, hB = (B4.b - B4.t) / 100 * stageRect.h;
    const hb = await mod.locator('.el.sel .rz-se').boundingBox();
    const hc = { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 };
    const kWant = (A.l * 0.996 - B4.l) / (B4.r - B4.l);    // the corner drags the right edge a bit short of the line; the left edge stays (anchor)
    await mod.mouse.move(hc.x, hc.y); await mod.mouse.down();
    await mod.mouse.move(hc.x + wB * (kWant - 1), hc.y + hB * (kWant - 1), { steps: 6 });
    await mod.mouse.up();
    const B5 = await box(1);
    check(Math.abs(B5.l - B4.l) < 0.15, `the opposite (left) edge stays put while scaling: ${B4.l.toFixed(2)} → ${B5.l.toFixed(2)}`);
    check(Math.abs(B5.r - A.l) < 0.2, `scaling snapped the right edge of Beta to the left edge of Alpha: ${B5.r.toFixed(2)} vs ${A.l.toFixed(2)}`);
  });

  await step('sound tab: master × element volume, mute keeps the slider, effects volume', async () => {
    await mod.evaluate(() => { beginChange(); state.els = []; commit(); });
    await mod.click('[data-tab=sound]');
    eq(await mod.$$eval('#mixer .mx', n => n.length), 3, 'master, effects and the moderator\'s own row, nothing else yet');
    check(await mod.isVisible('#mixerEmpty'), 'hint about the empty list');
    await mod.click('[data-tab=add]');
    await mod.evaluate(() => { addEl({ type: 'video', src: 'https://example.com/a.mp4', x: 30, y: 30, w: 30, sound: true }); });
    await mod.evaluate(() => addCase()); await mod.evaluate(() => addRaffle()); await mod.click('[data-add=countdown]');
    await mod.evaluate(() => { const t = state.els.find(e => e.type === 'timer'); t.endSound = 'https://example.com/end.mp3'; changed(); });
    await mod.click('[data-tab=sound]');
    eq(await mod.$$eval('#mixer .mx', n => n.length), 7, 'video, case, giveaway and a timer with an end sound are listed');
    const ids = await mod.evaluate(() => Object.fromEntries(['video', 'case', 'raffle', 'timer'].map(t => [t, (t === 'raffle' ? state.raffle : state.els.find(e => e.type === t)).id])));
    const slide = (key, v) => mod.$eval(`#mixer .mx[data-key="${key}"] input`, (i, v) => { i.value = v; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); }, v);
    const vol = id => wid.$eval(`.el[data-id="${id}"] video`, v => v.volume).catch(() => -1);
    await slide('master', 50);
    check(await until(async () => Math.abs((await vol(ids.video)) - 0.5) < 0.01), 'video on stream: master 50% × its own 100% = 0.5');
    await slide(ids.video, 40);
    check(await until(async () => Math.abs((await vol(ids.video)) - 0.2) < 0.01), 'video on stream: 50% × 40% = 0.2');
    eq(await wid.evaluate(() => masterVol()), 0.5, 'widget knows the master volume');
    await slide('fx', 30);
    check(await until(async () => Math.abs((await wid.evaluate(() => fxVol())) - 0.3) < 0.01), 'effects volume reaches the widget');
    eq(await mod.evaluate(ids => ['timer', 'raffle', 'case'].map(t => drawList(state).find(e => e.id === ids[t]).vol), ids), [0.8, 1, 0.8], 'default volumes: timer 0.8, giveaway 1, case 0.8');
    // 🔇: the slider keeps its place, the sound is off
    await mod.click(`#mixer .mx[data-key="${ids.video}"] .mxm`);
    check(await until(async () => await wid.$eval(`.el[data-id="${ids.video}"] video`, v => v.muted).catch(() => false)), 'muted video is muted on stream');
    check(await mod.$eval(`#mixer .mx[data-key="${ids.video}"]`, n => n.classList.contains('off')), 'row is shown as muted');
    eq(await mod.evaluate(id => state.els.find(e => e.id === id).vol, ids.video), 0.4, 'slider position stays at 40');
    await mod.click(`#mixer .mx[data-key="${ids.case}"] .mxm`);
    eq(await mod.evaluate(id => state.els.find(e => e.id === id).vol, ids.case), 0, 'case muted: volume 0');
    await mod.click(`#mixer .mx[data-key="${ids.case}"] .mxm`);
    eq(await mod.evaluate(id => state.els.find(e => e.id === id).vol, ids.case), 0.8, 'case unmuted: back to 0.8');
    check(await mod.evaluate(() => { const s = sanitizeState({ vol: 5, fxVol: -1, els: [] }); return s.vol === 1 && s.fxVol === 0; }), 'volumes are clamped to 0..1');
    await mod.click('[data-tab=add]');
  });

  await step('editor: multi-select, align, group, undo', async () => {
    await mod.evaluate(() => { beginChange(); state.els = []; state.raffle = null; commit(); });   // the reel is a canvas element too: Ctrl+A would take it
    for(const t of ['А', 'Б', 'В']){ await mod.fill('#newText', t); await mod.click('#addText'); }
    await mod.evaluate(() => { [[20, 30], [50, 60], [75, 45]].forEach(([x, y], i) => { state.els[i].x = x; state.els[i].y = y; }); changed(); });
    await mod.keyboard.press('Escape'); await mod.click('#stage', { position: { x: 3, y: 3 } });
    await mod.keyboard.press('Control+KeyA');
    eq(await mod.evaluate(() => msel.size), 3, 'Ctrl+A selects all');
    await mod.click('[data-align="t"]');
    const tops = await mod.evaluate(() => state.els.map(e => boxOf(e.id).t));
    check(Math.max(...tops) - Math.min(...tops) < 0.3, 'align top: same top edge ' + tops.map(t => t.toFixed(2)));
    await mod.click('#tGroup');
    check(await mod.evaluate(() => new Set(state.els.map(e => e.g)).size === 1 && !!state.els[0].g), 'grouped');
    await mod.click('#undoBtn');
    check(await mod.evaluate(() => state.els.every(e => !e.g)), 'undo removes the group');
    const beta = await mod.$$eval('.lvl.beta', n => n.map(x => x.closest('[data-tab]')?.dataset.tab || x.parentElement.id));
    eq(beta, ['auto'], 'only the scenarios carry the β mark');
    check(await mod.$$eval('.lvl.alpha', n => n.length) >= 1, 'α marks stay on experiments');
    // своя рамка: тянем ручку ширины, размер больше не зависит от содержимого
    await mod.evaluate(() => { selectedId = state.els[0].id; msel.clear(); renderAll(); });
    const hb = await mod.locator('.el.sel .rz-e').boundingBox();
    await mod.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await mod.mouse.down();
    await mod.mouse.move(hb.x + 120, hb.y + hb.height / 2, { steps: 5 }); await mod.mouse.up();
    const bw = await mod.evaluate(() => state.els[0].bw);
    check(bw > 2, 'width handle sets a fixed frame: ' + bw);
    const w1 = await until(() => wid.$eval(`.el[data-id="${'x'}"]`, n => n.offsetWidth).catch(() => 0), 300) ;
    void w1;
    const id0 = await mod.evaluate(() => state.els[0].id);
    const before = await until(() => wid.$eval(`.el[data-id="${id0}"]`, n => n.getBoundingClientRect().width).catch(() => 0));
    await mod.evaluate(() => { state.els[0].text = 'Очень длинный текст, который раньше раздувал элемент'; changed(); });
    await until(async () => (await wid.$eval(`.el[data-id="${id0}"]`, n => n.textContent).catch(() => '')).includes('Очень'));
    const after = await wid.$eval(`.el[data-id="${id0}"]`, n => n.getBoundingClientRect().width);
    check(Math.abs(after - before) < 2 && Math.abs(after - bw / 100 * 1920) < 4, `frame keeps its width on stream (${Math.round(before)} → ${Math.round(after)} px)`);
    await mod.dblclick('.el.sel .rz-e');
    eq(await mod.evaluate(() => state.els[0].bw), 0, 'double-click: size by content again');
    await mod.evaluate(() => { state.els[0].text = 'А'; changed(); });
    await mod.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await mod.click('#stage', { position: { x: 3, y: 3 } }); await mod.keyboard.press('Control+KeyA');
    await mod.keyboard.press('Control+KeyC'); await mod.keyboard.press('Control+KeyV');
    check(await until(() => mod.evaluate(() => state.els.length === 6)), 'Ctrl+C, Ctrl+V pastes copies of all 3');
    const xs = await mod.evaluate(() => state.els.map(e => Math.round(e.x)));
    check(xs[3] === xs[0] + 3, 'pasted copies are shifted: ' + xs);
    await mod.keyboard.press('Control+KeyV');
    check(await until(() => mod.evaluate(() => state.els.length === 9 && Math.round(state.els[6].x) === Math.round(state.els[0].x) + 6)), 'second paste shifts further');
    await mod.keyboard.press('Control+KeyX');
    check(await until(() => mod.evaluate(() => state.els.length === 6)), 'Ctrl+X cuts the selection');
  });

  await step('layers: folders, rename, fold, mass hide, range select, drag over eyes', async () => {
    await mod.evaluate(() => { beginChange(); state.els = []; commit(); });
    for(const t of ['А', 'Б', 'В', 'Г']){ await mod.fill('#newText', t); await mod.click('#addText'); }
    await mod.keyboard.press('Escape');
    const ids = await mod.evaluate(() => state.els.map(e => e.id));
    const row = i => `#layers .layer[data-id="${ids[i]}"]`;
    await mod.click(row(0) + ' .name'); await mod.click(row(1) + ' .name', { modifiers: ['Control'] });
    eq(await mod.evaluate(() => msel.size), 2, 'Ctrl+click adds a row');
    await mod.click('#tGroup');
    eq(await mod.$$eval('#layers .layer.folder', n => n.length), 1, 'one folder row');
    check((await mod.textContent('#layers .layer.folder .name')).trim() === 'Группа 1', 'folder is named "Группа 1"');
    check(await mod.evaluate(() => { const ix = state.els.map((e, i) => e.g ? i : -1).filter(i => i >= 0); return ix.length === 2 && ix[1] - ix[0] === 1; }), 'group members stand next to each other');
    // переименование двойным кликом
    await mod.dblclick('#layers .layer.folder .name');
    await mod.fill('#layers .folderName', 'Алерты'); await mod.keyboard.press('Enter');
    check(await mod.evaluate(() => state.els.filter(e => e.g).every(e => e.gn === 'Алерты')), 'rename sets the name on every member');
    check((await mod.textContent('#layers .layer.folder .name')).trim() === 'Алерты', 'folder row shows the new name');
    await mod.keyboard.press('Escape'); await mod.click('#layers .layer.folder .ico');
    await mod.keyboard.press('F2');
    check(!!(await mod.$('#layers .folderName')), 'F2 starts renaming');
    await mod.keyboard.press('Escape');
    check(!(await mod.$('#layers .folderName')) && await mod.evaluate(() => state.els.find(e => e.g).gn === 'Алерты'), 'Esc cancels the rename');
    // сворачивание живёт после перерисовки
    await mod.click('#layers .layer.folder [data-act=fold]');
    eq(await mod.$$eval('#layers .layer.in', n => n.length), 0, 'folded: members are hidden in the list');
    await mod.evaluate(() => renderAll());
    eq(await mod.$$eval('#layers .layer.in', n => n.length), 0, 'folded state survives a re-render');
    await mod.click('#layers .layer.folder [data-act=fold]');
    eq(await mod.$$eval('#layers .layer.in', n => n.length), 2, 'unfolded');
    // 👁 папки
    await mod.click('#layers .layer.folder [data-act=eye]');
    check(await mod.evaluate(() => state.els.filter(e => e.g).every(e => e.hidden)) && await mod.evaluate(() => state.els.filter(e => !e.g).every(e => !e.hidden)), 'folder eye hides only its members');
    check(await until(async () => (await wid.$$eval('.el', n => n.filter(x => x.style.opacity === '0').length)) === 2), 'stream hides both members');
    await mod.click('#layers .layer.folder [data-act=eye]');
    check(await mod.evaluate(() => state.els.every(e => !e.hidden)), 'folder eye shows them again');
    // диапазон Shift и 👁 на всё выделение
    await mod.click(row(3) + ' .name'); await mod.click('#layers .layer.folder .ico', { modifiers: ['Shift'] });
    eq(await mod.evaluate(() => msel.size), 4, 'Shift+click selects the range, folder included');
    await mod.click(row(2) + ' [data-act=eye]');
    check(await mod.evaluate(() => state.els.every(e => e.hidden)), 'eye of a selected row hides the whole selection');
    await mod.click('#undoBtn');
    check(await mod.evaluate(() => state.els.every(e => !e.hidden)), 'one undo shows all of them again');
    // протяжка по глазкам
    await mod.keyboard.press('Escape'); await mod.click('#stage', { position: { x: 3, y: 3 } });
    const eye = sel => mod.locator(sel + ' [data-act=eye]').boundingBox();
    const b1 = await eye(row(3)), b2 = await eye(row(2)), b3 = await eye('#layers .layer.folder');
    await mod.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2); await mod.mouse.down();
    await mod.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2, { steps: 6 });
    await mod.mouse.move(b3.x + b3.width / 2, b3.y + b3.height / 2, { steps: 6 }); await mod.mouse.up();
    check(await mod.evaluate(() => state.els.every(e => e.hidden)), 'dragging across the eyes hides every row passed');
    await mod.click('#undoBtn');
    check(await mod.evaluate(() => state.els.every(e => !e.hidden)), 'the whole drag is one undo step');
    // порядок: папка двигается блоком
    await mod.click('#layers .layer.folder .ico'); await mod.locator('#bUp').dispatchEvent('click');
    eq(await mod.evaluate(() => state.els.map(e => e.text).join('')), 'ВАБГ', 'folder jumps over the neighbour as a block');
    await mod.click(row(0) + ' .name'); await mod.locator('#bUp').dispatchEvent('click'); await mod.locator('#bUp').dispatchEvent('click');
    eq(await mod.evaluate(() => state.els.map(e => e.text).join('')), 'ВБАГ', 'a member moves only inside its group, not out of it');
    // разгруппировать
    await mod.click('#layers .layer.folder [data-act=ungroup]');
    check(await mod.evaluate(() => state.els.every(e => !e.g && !e.gn)) && !(await mod.$('#layers .layer.folder')), 'ungroup removes the folder and the name');
  });

  await step('chat on stream: themes, feed, delete, fade, direction, channel', async () => {
    await mod.evaluate(() => { beginChange(); state.els = []; commit(); });
    await mod.click('[data-tab=add]'); await mod.click('#addChatFeed');
    eq(await mod.evaluate(() => state.els.length && state.els[0].type), 'chat', 'the tile adds a chat element');
    await mod.fill('#iChChan', 'https://twitch.tv/Chan'); await mod.press('#iChChan', 'Enter');
    eq(await mod.evaluate(() => state.els[0].chan), 'chan', 'channel is cleaned to a bare name');
    const line = (user, text, id, emotes = '') => `@badge-info=;badges=;color=#1E90FF;display-name=${user};emotes=${emotes};id=${id};mod=0;subscriber=0 :${user.toLowerCase()}!${user.toLowerCase()}@x.tmi.twitch.tv PRIVMSG #chan :${text}`;
    const send = l => wid.evaluate(x => window.__irc(x), l);
    const rows = () => wid.$$eval('.chat .cl', n => n.length);
    check(await until(() => wid.$('.chat[data-theme=glass]')), 'the stream shows the chat element with the default theme');
    check(await until(() => wid.evaluate(() => !!window.__irc)), 'the widget opened its own chat connection');
    await send(line('Kappa_Fan', 'Kappa привет стрим!', 'm1', '25:0-4'));
    await send(line('Vasya', 'второе', 'm2'));
    await send(line('Evil', '<img src=x onerror=alert(1)>', 'm3'));
    check(await until(async () => (await rows()) === 3), 'three messages in the feed');
    eq(await wid.$$eval('.chat .cl:first-child .m-emote', n => n.length), 1, 'emote is an image');
    check(await wid.$eval('.chat .cl:last-child', n => n.textContent.includes('<img') && !n.querySelector('img')), 'HTML in a message stays plain text');
    // удаление модератором и бан
    await send('@login=vasya;room-id=1;target-msg-id=m2;tmi-sent-ts=1 :tmi.twitch.tv CLEARMSG #chan :второе');
    check(await until(async () => (await rows()) === 2), 'a deleted message leaves the stream');
    await send('@ban-duration=600;room-id=1;target-user-id=2 :tmi.twitch.tv CLEARCHAT #chan :kappa_fan');
    check(await until(async () => (await rows()) === 1), 'a timeout removes that viewer messages');
    await send(':tmi.twitch.tv CLEARCHAT #chan');
    check(await until(async () => (await rows()) === 0), 'clear chat empties the feed');
    // исчезание
    await mod.evaluate(() => { state.els[0].fade = 1; changed(); });
    await sleep(900);   // настройка доходит до виджета раньше сообщения
    await send(line('Anna', 'исчезну', 'm4'));
    check(await until(async () => (await rows()) === 1), 'message shown');
    check(await until(async () => (await rows()) === 0, 5000), 'message fades away after the set time');
    await mod.evaluate(() => { state.els[0].fade = 0; changed(); });
    await sleep(900);
    // порядок и тема
    await send(line('A1', 'первое', 'm5')); await send(line('A2', 'второе', 'm6'));
    check(await until(async () => (await rows()) === 2), 'two messages again');
    check(await wid.$eval('.chat .cl:first-child', n => n.textContent.includes('первое')), 'new messages at the bottom by default');
    await mod.evaluate(() => { state.els[0].dir = 'up'; changed(); });
    check(await until(() => wid.$eval('.chat .cl:first-child', n => n.textContent.includes('второе'))), 'switching to new-on-top flips the feed');
    for(const theme of ['bubbles', 'minimal', 'neon', 'panel', 'accent']){
      await mod.evaluate(t => { state.els[0].theme = t; changed(); }, theme);
      check(await until(() => wid.$(`.chat[data-theme=${theme}]`)), 'theme ' + theme);
    }
    await mod.evaluate(() => { state.els[0].theme = 'bogus'; changed(); });
    eq(await mod.evaluate(() => sanitizeEl(state.els[0]).theme), 'glass', 'unknown theme falls back to glass');
    // смена канала
    await mod.evaluate(() => { state.els[0].chan = 'other'; changed(); });
    check(await until(async () => (await rows()) === 0), 'switching the channel clears the feed');
    await mod.evaluate(() => { beginChange(); state.els = []; commit(); });
    check(await until(async () => (await wid.$$('.chat')).length === 0), 'removed from the stream');
    await mod.fill('#newText', 'А'); await mod.click('#addText');   // дальше шагам нужен непустой экран
  });

  await step('browser on the right: tabs, address check, hides under menus, restored, iframe fallback', async () => {
    const calls = () => mod.evaluate(() => window.__calls.filter(c => c[0].startsWith('browser_')));
    const opened = async () => (await calls()).filter(c => c[0] === 'browser_open').map(c => c[1]);
    await mod.evaluate(() => { window.__calls.length = 0; chatConnect('chan'); });
    check(!(await mod.evaluate(() => document.body.classList.contains('web'))), 'the column starts closed');
    await mod.click('#webBtn');
    check(await mod.evaluate(() => document.body.classList.contains('web')), 'the globe button opens the column');
    check(await until(async () => (await opened()).some(a => a.id === 'chat' && a.url === 'https://www.twitch.tv/popout/chan/chat?popout=')), 'the chat tab opens the popout chat of the room channel');
    check((await calls()).some(c => c[0] === 'browser_place' && c[1].w > 100 && c[1].h > 100 && c[1].x > 300), 'the native view is placed inside the column: ' + JSON.stringify((await calls()).filter(c => c[0] === 'browser_place').at(-1)?.[1]));
    // свои вкладки
    await mod.click('#webTabs [data-add]');
    await mod.fill('#webUrl', 'javascript:alert(1)'); await mod.press('#webUrl', 'Enter');
    check(!(await opened()).some(a => /javascript/.test(a.url)), 'a javascript: address is refused');
    await mod.fill('#webUrl', 'http://127.0.0.1:7778/'); await mod.press('#webUrl', 'Enter');
    check(!(await opened()).some(a => /127\.0\.0\.1/.test(a.url)), 'local addresses are refused');
    await mod.fill('#webUrl', 'example.com'); await mod.press('#webUrl', 'Enter');
    check(await until(async () => (await opened()).some(a => a.id !== 'chat' && a.url === 'https://example.com/')), 'an address without a scheme becomes https');
    eq(await mod.$$eval('#webTabs button[data-id]', n => n.length), 2, 'two tabs');
    // меню поверх колонки: нативный webview прячется и возвращается
    await mod.evaluate(() => { window.__calls.length = 0; });
    await mod.click('#moreBtn');
    check(await until(async () => (await calls()).some(c => c[0] === 'browser_visible' && c[1].visible === false)), 'the view hides under an open menu');
    await mod.keyboard.press('Escape');
    check(await until(async () => (await calls()).some(c => c[0] === 'browser_visible' && c[1].visible === true)), 'and comes back when the menu closes');
    // смена канала меняет адрес чата
    await mod.evaluate(() => { window.__calls.length = 0; chatConnect('other'); });
    await mod.click('#webTabs button[data-id=chat]');
    check(await until(async () => (await opened()).some(a => a.id === 'chat' && a.url.includes('/popout/other/chat'))), 'another channel opens that chat');
    // вкладки сохраняются
    await until(async () => (await T.stored(mod, 'overlay.browser'))?.tabs?.length === 1, 4000); const saved = await T.stored(mod, 'overlay.browser');
    check(saved?.open === true && saved.tabs?.length === 1 && saved.tabs[0].url === 'https://example.com/', 'open state and tabs are stored: ' + JSON.stringify(saved));
    // закрытие вкладки
    await mod.evaluate(() => { window.__calls.length = 0; });
    await mod.click('#webTabs [data-close]');
    check(await until(async () => (await calls()).some(c => c[0] === 'browser_close')), 'closing a tab closes its view');
    eq(await mod.$$eval('#webTabs button[data-id]', n => n.length), 1, 'only the chat tab is left');
    await mod.click('#webBtn');
    check(!(await mod.evaluate(() => document.body.classList.contains('web'))), 'the globe button closes the column');
    // без приложения: iframe со встроенным чатом
    const web = await T.newPage('web-iframe', { irc: true, app: false });
    await web.goto(`${S.web.url}/panel/moderator.html`); await web.waitForFunction(() => window.hudiniReady);
    await web.evaluate(() => chatConnect('chan')); await web.click('#webBtn');
    check(await until(() => web.evaluate(() => { const f = document.getElementById('webFrame'); return !f.hidden && /twitch\.tv\/embed\/chan\/chat\?parent=/.test(f.getAttribute('src') || ''); })), 'without the app the chat is an iframe embed');
    await web.context().close();
  });

  await step('scenes: save and restore the screen', async () => {
    await T.autoKit(mod, 'Начало');
    await mod.click('[data-tab=scenes]'); await mod.click('#sceneSave');
    check(await until(() => mod.evaluate(() => (scenes[room] || []).some(x => x.name === 'Начало'))), 'the scene is saved under the typed name');
    const n = await mod.evaluate(() => state.els.length);
    await mod.click('#moreBtn'); await mod.click('#clearAll'); await sleep(200); await mod.click('.scene [data-a=show]'); await sleep(200);
    eq(await mod.evaluate(() => state.els.length), n, 'scene brings the elements back');
    check(await until(async () => (await wid.$$eval('.el', x => x.length)) >= n), 'widget shows the scene');
  });

  await step('password vault and encrypted backup', async () => {
    await T.answerPw(mod, [['secret123', 'secret123'], ['bk-pass-1']]);
    await mod.click('#moreBtn'); await mod.click('#passBtn');
    check(await until(async () => !!(await T.stored(mod, 'overlay.vault2'))?.locked), 'vault locked');
    check(!JSON.stringify(await T.stored(mod, 'overlay.vault2')).includes('"d"'), 'no private key in clear');
    await mod.click('[data-tab=room]');
    const [dl] = await Promise.all([mod.waitForEvent('download'), mod.click('#roomExport')]);
    const bk = fs.readFileSync(await dl.path(), 'utf8');
    check(JSON.parse(bk).overlayBackup === 2 && !bk.includes(await mod.evaluate(() => room)), 'backup is encrypted');
    await mod.reload();
    check(await until(() => mod.isVisible('#lock')), 'lock screen after reload');
    await mod.fill('#lockPass', 'wrong'); await mod.click('#lockGo');
    check(await until(async () => /Неверный/.test(await mod.textContent('#lockErr'))), 'wrong password refused');
    await mod.fill('#lockPass', 'secret123'); await mod.click('#lockGo');
    check(await until(async () => (await mod.getAttribute('#status', 'class')).includes('ok'), 12000), 'unlocked and back online');
  });

  // Пульт без программы и поддельный клиент MQTT: что уходит на экран при смене комнаты и после работы без связи
  await step('room switch and offline edits never wipe the screen of the room', async () => {
    const p = await T.newPage('sync', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const r = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const sent = [];
      const fake = () => ({ connected: true, subscribe(){}, unsubscribe(){}, publish(topic, box, opts, cb){ sent.push(topic); cb(); }, on(){}, end(){} });
      const inject = async msg => { await onMessage(topics(room).state, await sealJSON(KEYS, msg, true), { retain: true }); await sleep(80); };
      const el = (id, text) => ({ id, type: 'text', text });
      const out = {};
      const B = await makeRoom('B'); rooms.push(B);
      addText('ROOM A SCREEN'); scheduleSend();   // отправка ещё ждёт своих 50 мс, а модератор уже выбрал другую комнату
      await switchRoom(B.code); await sleep(120);
      out.pending = pendingOffline;
      useMain(fake()); await sleep(100);
      out.sentBefore = sent.length;
      await inject({ v: 2, from: 'mod_X', t: Date.now() - 1000, els: [el('b1', 'B SCREEN')] });
      out.afterRetained = state.els.map(e => e.text); out.sentAfter = sent.length;
      // без связи добавили элемент, а другой модератор тем временем поменял экран
      useMain(null); addText('OFFLINE NEW'); out.pending2 = pendingOffline === room;
      useMain(fake()); await sleep(50); let s = sent.length;
      await inject({ v: 2, from: 'mod_X', t: Date.now(), els: [el('b1', 'B SCREEN'), el('x2', 'OTHER MOD')] });
      out.merged = state.els.map(e => e.text); out.mergeSent = sent.length - s;
      // без связи поменяли элемент, а экран с тех пор не менялся: наша правка остаётся
      useMain(null); state.els[0].text = 'EDITED OFFLINE'; commit();
      useMain(fake()); await sleep(50); s = sent.length;
      await inject({ v: 2, from: 'mod_X', t: stateSeenT.get(room), els: [el('b1', 'B SCREEN'), el('x2', 'OTHER MOD')] });
      out.unchanged = state.els.map(e => e.text); out.unchangedSent = sent.length - s;
      // сохранённого экрана нет: отправляем после короткого ожидания
      useMain(null); addText('LONELY'); useMain(fake()); s = sent.length; await sleep(1700); out.timeoutSent = sent.length - s;
      return out;
    });
    eq([r.pending, r.sentBefore, r.sentAfter], [null, 0, 0], 'nothing of the old room is sent to the new one');
    eq(r.afterRetained, ['B SCREEN'], 'the saved screen of the new room is shown');
    check(r.pending2, 'an edit without the connection waits for it');
    eq([r.merged, r.mergeSent], [['B SCREEN', 'OTHER MOD', 'OFFLINE NEW'], 1], 'the screen changed meanwhile: it stays, only the new element is added');
    eq([r.unchanged, r.unchangedSent], [['EDITED OFFLINE', 'OTHER MOD', 'OFFLINE NEW'], 1], 'the screen did not change meanwhile: our edit is sent');
    eq(r.timeoutSent, 1, 'no saved screen: the edits are sent after the wait');
    await p.context().close();
  });

  await step('edits and deletions made without the link survive another moderator\'s change', async () => {
    const p = await T.newPage('offline', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const r = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const sent = [], toasts = [], say = window.toast; window.toast = (m, ...a) => { toasts.push(m); return say(m, ...a); };
      const fake = () => ({ connected: true, subscribe(){}, unsubscribe(){}, publish(topic, box, opts, cb){ sent.push(topic); cb(); }, on(){}, end(){} });
      const inject = async msg => { await onMessage(topics(room).state, await sealJSON(KEYS, msg, true), { retain: true }); await sleep(80); };
      const el = (id, text) => ({ id, type: 'text', text });
      const other = els => ({ v: 2, from: 'mod_x', t: Date.now() + 5, els });
      const texts = () => state.els.map(e => e.text), clash = () => toasts.filter(t => /другой модератор/.test(t)).length;
      const out = {};
      useMain(fake()); await inject(other([el('a', 'A'), el('b', 'B'), el('c', 'C')]));
      useMain(null); state.els[0].text = 'A MINE'; commit(); state.els = state.els.filter(e => e.id !== 'b'); commit();
      useMain(fake()); let s = sent.length; await inject(other([el('a', 'A'), el('b', 'B'), el('c', 'C THEIRS')]));
      out.merged = texts(); out.sent = sent.length - s; out.quiet = clash();
      // the same element changed on both sides: theirs stays, the panel says so
      useMain(null); state.els[0].text = 'A OFFLINE'; commit();
      useMain(fake()); await inject(other([el('a', 'A THEIRS'), el('c', 'C THEIRS')]));
      out.conflict = texts(); out.told = clash();
      // the link drops while the screen is being sealed: the publish fails and the edit still waits for the link
      const c = fake(); useMain(c); state.els[0].text = 'A LOST'; commit(); c.connected = false; await sleep(150);
      out.pending = pendingOffline === room;
      useMain(fake()); await inject(other([el('a', 'A THEIRS'), el('c', 'C AGAIN')]));
      out.lost = texts();
      return out;
    });
    eq([r.merged, r.sent, r.quiet], [['A MINE', 'C THEIRS'], 1, 0], 'my edit and deletion are applied over their change');
    eq([r.conflict, r.told], [['A THEIRS', 'C THEIRS'], 1], 'a real conflict keeps theirs and is reported');
    check(r.pending, 'a publish that failed with the link waits for the link');
    eq(r.lost, ['A LOST', 'C AGAIN'], 'and the edit is sent after the reconnect');
    await p.context().close();
  });

  await step('clock skew: edits from a panel with a slow clock are still newer than what it has seen', async () => {
    const p = await T.newPage('skew', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const r = await p.evaluate(async () => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      const sent = [];
      useMain({ connected: true, subscribe(){}, unsubscribe(){}, publish(topic, box, opts, cb){ sent.push(box); cb(); }, on(){}, end(){} });
      const ahead = Date.now() + 120000;   // у другого модератора часы спешат на 2 минуты
      await onMessage(topics(room).state, await sealJSON(KEYS, { v: 2, from: 'mod_B', t: ahead, els: [{ id: 'b1', type: 'text', text: 'FROM_B' }] }, true), { retain: false });
      addText('MINE'); await sleep(100);
      const last = await unsealJSON(KEYS, sent.at(-1), true);
      return { newer: last.t > ahead, els: last.els.map(e => e.text) };
    });
    eq(r, { newer: true, els: ['FROM_B', 'MINE'] }, 'our screen is stamped after the newest one seen');
    await p.context().close();
  });

  await step('a screen from another moderator during a drag is kept, the dragged element keeps its position', async () => {
    const p = await T.newPage('drag-remote', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    await p.evaluate(() => {
      window.__sent = [];
      useMain({ connected: true, subscribe(){}, unsubscribe(){}, publish(topic, box, opts, cb){ __sent.push(box); cb(); }, on(){}, end(){} });
      state = { visible: true, vol: 1, fxVol: 1, els: [sanitizeEl({ id: 'm1', type: 'text', text: 'MINE', x: 30, y: 30 })], raffle: null }; renderAll();
    });
    const box = await p.locator('.el[data-id="m1"] .content').boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down();
    await p.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 20, { steps: 4 });
    const mid = await p.evaluate(async () => {
      await onMessage(topics(room).state, await sealJSON(KEYS, { v: 2, from: 'mod_E', t: Date.now() + 5, els: [{ id: 'm1', type: 'text', text: 'MINE EDITED', x: 30, y: 30 }, { id: 'e1', type: 'text', text: 'FROM_E' }] }, true), { retain: false });
      return { texts: state.els.map(e => e.text), moved: byId('m1').x > 32, dragging: !!drag };
    });
    eq(mid, { texts: ['MINE EDITED', 'FROM_E'], moved: true, dragging: true }, 'the other screen is taken at once, the dragged element stays under the mouse');
    await p.mouse.move(box.x + box.width / 2 + 90, box.y + box.height / 2 + 20, { steps: 3 }); await p.mouse.up();
    const sent = await until(() => p.evaluate(async () => { const m = await unsealJSON(KEYS, __sent.at(-1), true); return m.els.length === 2 && m.els.map(e => e.text + (e.id === 'm1' && e.x > 32 ? ' moved' : '')); }));
    eq(sent, ['MINE EDITED moved', 'FROM_E'], 'the drag result keeps the other moderator\'s change');
    await p.context().close();
  });

  await step('element limit for duplicate and chat messages; a scene added on top gets its own groups', async () => {
    const p = await T.newPage('limits', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const r = await p.evaluate(() => {
      for (let i = 0; i < MAX_ELS; i++) state.els.push(sanitizeEl({ id: 'e' + i, type: 'text', text: 't' + i }));
      renderAll(); msel.clear(); msel.add('e199'); selectedId = 'e199'; duplicate();
      document.getElementById('msgReplace').checked = false;
      showChatMsg({ id: '1', user: 'u', color: '#ffffff', text: 'hi', emotes: [], badge: '', t: Date.now() });
      const n = state.els.length, t = document.getElementById('toast').textContent;
      state = { visible: true, vol: 1, fxVol: 1, els: [sanitizeEl({ id: 'a', type: 'text', text: 'A', g: 'grp', gn: 'G' }), sanitizeEl({ id: 'b', type: 'text', text: 'B', g: 'grp', gn: 'G' }), sanitizeEl({ id: 'c', type: 'text', text: 'C' })], raffle: null };
      applyScene({ name: 's', els: snapshotEls() }, true);
      return { n, t, units: layerUnits().map(u => u.g ? 'folder ' + u.els.map(e => e.text).join('') : u.el.text), groupOfA: groupOf('a').length };
    });
    eq([r.n, /максимум 200/.test(r.t)], [200, true], 'nothing is added past the limit, with a message');
    eq([r.units, r.groupOfA], [['C', 'folder BA', 'C', 'folder BA'], 2], 'the scene on top has its own folder, the old group stays as it was');
    // переименование папки переживает перерисовку от чужого экрана
    const alive = await p.evaluate(async () => {
      state = { visible: true, vol: 1, fxVol: 1, els: [0, 1, 2].map(i => sanitizeEl({ id: 'g' + i, type: 'text', text: 'x' + i, g: 'abc', gn: 'Folder' })), raffle: null };
      renderAll(); renameFolder('abc'); const inp = document.querySelector('#layers input.folderName'); inp.value = 'Renamed';
      renderAll(); await new Promise(r => setTimeout(r, 50));
      return !!document.querySelector('#layers input.folderName') && document.activeElement === inp;
    });
    check(alive, 'the folder name field survives a redraw');
    await p.keyboard.press('Enter');
    eq(await p.evaluate(() => [state.els[0].gn, !!document.querySelector('#layers input'), document.querySelector('#layers .folder .name')?.textContent]), ['Renamed', false, 'Renamed'], 'Enter saves the name and the list is drawn again');
    await p.context().close();
  });

  await step('addresses of this PC and the home network are refused everywhere', async () => {
    const p = await T.newPage('web-addr', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const bad = ['http://localhost.:7777/', 'http://[::ffff:127.0.0.1]:7777/', 'http://2130706433/', 'http://10.1.2.3/', 'http://172.20.0.1/', 'http://192.168.0.1/', 'http://169.254.1.1/', 'http://100.100.1.1/', 'http://[fd00::1]/', 'http://[fe80::1]/'];
    eq(await p.evaluate(list => list.filter(u => webUrl(u)), bad), [], 'the browser column refuses local and private addresses');
    eq(await p.evaluate(() => [webUrl('http://172.32.0.1/'), webUrl('example.com')]), ['http://172.32.0.1/', 'https://example.com/'], 'public addresses still open');
    const r = await p.evaluate(() => {
      state = { visible: true, vol: 1, fxVol: 1, els: [sanitizeEl({ id: 'w', type: 'web', url: 'https://example.com/' })], raffle: null }; selectedId = 'w'; renderAll();
      const f = document.getElementById('iUrl'); f.value = 'http://127.0.0.1:7777/'; f.dispatchEvent(new Event('change'));
      return [state.els[0]?.url, f.value, /нельзя показать/.test(document.getElementById('toast').textContent)];
    });
    eq(r, ['https://example.com/', 'https://example.com/', true], 'a site element cannot be changed to a local address');
    const sb = await p.getAttribute('#webFrame', 'sandbox');
    check(/allow-scripts/.test(sb) && !/allow-top-navigation/.test(sb), 'the browser iframe is sandboxed without top navigation: ' + sb);
    await p.context().close();
  });

  await step('a plain click changes nothing; a drag over the eyes ends when the button is lost', async () => {
    const p = await T.newPage('click', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    await p.evaluate(() => { window.__sent = []; useMain({ connected: true, subscribe(){}, unsubscribe(){}, publish(t, box, o, cb){ if(!t.endsWith('/cur')) __sent.push(box); cb(); }, on(){}, end(){} });
      state = { visible: true, vol: 1, fxVol: 1, els: [sanitizeEl({ id: 't1', type: 'text', text: 'T', x: 50, y: 50 }), sanitizeEl({ id: 't2', type: 'text', text: 'U', x: 20, y: 20 })], raffle: null }; undoStack.length = 0; renderAll(); });
    const box = await p.locator('.el[data-id="t1"] .content').boundingBox();
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await sleep(150);
    eq(await p.evaluate(() => [undoStack.length, __sent.length, changeOpen, selectedId]), [0, 0, false, 't1'], 'a click selects without an undo step or a send');
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 3 }); await p.mouse.up(); await sleep(150);
    eq(await p.evaluate(() => [undoStack.length, __sent.length > 0]), [1, true], 'a real move is one undo step and is sent');
    const eb = await p.locator('#layers .layer[data-id="t2"] button[data-act=eye]').boundingBox();
    await p.mouse.move(eb.x + eb.width / 2, eb.y + eb.height / 2); await p.mouse.down();
    check(await p.evaluate(() => !!eyeDrag && byId('t2').hidden), 'pressing the eye starts hiding');
    await p.evaluate(() => dispatchEvent(new PointerEvent('pointermove', { buttons: 0, clientX: 5, clientY: 5 })));
    eq(await p.evaluate(() => [!!eyeDrag, changeOpen]), [false, false], 'a move without a pressed button ends the eye drag');
    await p.mouse.up();
    const eb2 = await p.locator('#layers .layer[data-id="t1"] button[data-act=eye]').boundingBox();
    await p.mouse.move(eb2.x + eb2.width / 2, eb2.y + eb2.height / 2); await p.mouse.down();
    await p.evaluate(() => dispatchEvent(new Event('blur')));
    eq(await p.evaluate(() => [!!eyeDrag, changeOpen]), [false, false], 'leaving the window ends it too');
    await p.mouse.up();
    // в браузере кончилось место: пульт говорит об этом один раз
    const said = await p.evaluate(async () => {
      const orig = Storage.prototype.setItem; let shown = 0;
      addEventListener('hudini-store-error', () => shown++);
      Storage.prototype.setItem = function(){ throw new DOMException('quota', 'QuotaExceededError'); };
      try{ lsSet('x', 1); lsSet('y', 2); }finally{ Storage.prototype.setItem = orig; }
      await new Promise(r => setTimeout(r, 50));
      return [shown, document.getElementById('toast').textContent];
    });
    eq(said, [1, 'Не удалось сохранить: в браузере кончилось место'], 'a failed save is reported once');
    await p.context().close();
  });

  await step('a hostile backup or broken stored data cannot stop the panel', async () => {
    const p = await T.newPage('hostile', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const code = await p.evaluate(() => room);
    const file = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'hudini-bk-')), 'backup.json');
    fs.writeFileSync(file, JSON.stringify({
      scenarios: { [code]: [{ id: 'x1', name: 'pack', on: true, trig: { type: 'manual' }, acts: [{ t: 'constructor' }, { t: 'flash', el: 'q', secs: '9', evil: 1 }] },
        { id: 'a"b', trig: { type: 'manual' }, acts: [] }, { id: 'z2', trig: { type: 'toString' }, acts: [] }], toString: [{ id: 't1', trig: { type: 'manual' }, acts: [] }] },
      scenes: { [code]: [{ name: 's', els: [{ id: 'k', type: 'text', text: 'ok' }, { type: 'nope' }, 5] }] },
      library: [{ name: 'l', room: code, el: { type: 'text', text: 'lib', items: 7 } }, { name: 'bad', room: code, el: { type: 'web', url: 'http://127.0.0.1:7777/' } }],
    }));
    await T.autoKit(p);
    await p.setInputFiles('#roomFile', file);
    check(await until(() => p.evaluate(() => __asked.some(m => /без пароля/.test(m)))), 'a backup without a password asks first');
    const got = await until(() => p.evaluate(() => scnStore[room]?.length && { scn: scnStore[room], scenes: scenes[room].map(s => s.els.map(e => e.text)), lib: library.map(l => l.el.text), toStr: scnStore.toString?.length, used: usedAssets().size }));
    eq(got?.scn, [{ id: 'x1', name: 'pack', on: true, trig: { type: 'manual' }, acts: [{ t: 'flash', el: 'q', secs: 9 }] }], 'only known actions and fields of a scenario are kept');
    eq([got?.scenes, got?.lib, got?.used], [[['ok']], ['lib'], 0], 'scene and library elements are checked like screen elements');
    eq(got?.toStr, 1, 'a room code like toString works as a key');
    await p.evaluate(c => {
      localStorage.setItem('store:overlay.scn', JSON.stringify({ [c]: [{ id: 'y', trig: { type: 'manual' }, acts: [{ t: 'constructor' }] }] }));
      localStorage.setItem('store:overlay.scenes', JSON.stringify({ [c]: [{ name: 'x', els: [{ id: 'e', type: 'case', items: 5 }] }] }));
    }, code);
    await p.reload();
    check(await until(() => p.evaluate(() => window.hudiniReady), 15000), 'the panel starts with broken stored scenarios and scenes');
    eq(await p.evaluate(() => [document.querySelectorAll('.scn').length, scnStore[room][0].acts.length]), [1, 0], 'the scenario is listed without the unknown action');
    await p.context().close();
  });

  await step('room keys are checked before a room is used', async () => {
    const p = await T.newPage('badroom', { app: false });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const r = await p.evaluate(async () => {
      addText('OLD ROOM TEXT');
      const before = room, bad = { code: 'badroom123', name: 'Bad', k: 'AAAA', p: 'AAAA', s: { kty: 'EC' } };
      const inv = new URL(location.href); inv.search = ''; inv.hash = 'invite=' + b64u.enc(TE.encode(JSON.stringify(bad)));
      const res = await acceptInvite(inv.href);
      const out = { res, same: room === before, els: state.els.map(e => e.text), hasBad: rooms.some(r => r.code === 'badroom123') };
      rooms.push(bad); out.sw = await switchRoom('badroom123'); out.same2 = room === before && !!KEYS;
      await saveRooms(); lsSet('overlay.current', 'badroom123');
      return out;
    });
    eq(r, { res: false, same: true, els: ['OLD ROOM TEXT'], hasBad: false, sw: false, same2: true }, 'an invite with broken keys is refused, a broken room is not opened');
    await p.reload(); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    check(await p.evaluate(() => room !== 'badroom123' && !!KEYS && curRoom()?.code === room), 'a broken saved room: the panel starts in another one');
    check(await until(async () => /повреждены/.test(await p.textContent('#toast'))), 'and says why');
    await p.context().close();
  });

  await step('giveaway entries belong to their room; the old key moves to the first room that opens it', async () => {
    const p = await T.newPage('raffle-rooms', { app: false });
    await p.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('store:hudini.raf.raffle', JSON.stringify([['old_one', { user: 'old_one', color: '#ffffff', sub: false }]])); } });
    await p.goto(`${S.web.url}/panel/moderator.html`); await p.waitForFunction(() => window.hudiniReady, null, { timeout: 15000 });
    const r = await p.evaluate(async () => {
      const join = u => onChat(u, '!участвую', { login: u, user: u, color: '#ffffff' });
      addRaffle(); raf().phase = 'collect';
      const legacy = [...rafEntries('raffle').keys()];
      join('alice_a'); join('bob_a');
      const A = room, B = await makeRoom('B'); rooms.push(B); await switchRoom(B.code);
      addRaffle(); raf().phase = 'collect'; join('dave_b');
      const pool = [...rafEntries('raffle').keys()];
      await switchRoom(A);
      return { legacy, pool, back: [...rafEntries('raffle').keys()], oldKey: localStorage.getItem('store:hudini.raf.raffle') };
    });
    eq(r, { legacy: ['old_one'], pool: ['dave_b'], back: ['old_one', 'alice_a', 'bob_a'], oldKey: null }, 'each room has its own entries');
    await p.context().close();
  });

  await step('help drawer: connection guides are part of the help', async () => {
    await mod.evaluate(() => window.HudiniUI.openHelp('connect'));
    check(await until(async () => /Radmin VPN/.test(await mod.evaluate(() => document.getElementById('helpDrawer')?.textContent || '')), 8000), 'drawer lists Radmin VPN');
    const txt = await mod.evaluate(() => document.getElementById('helpDrawer').textContent);
    check(/Radmin VPN/.test(txt) && /Tailscale/.test(txt) && /ZeroTier/.test(txt), 'all connection methods are in the drawer');
  });

  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
