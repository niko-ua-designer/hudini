// The one "Giveaway" tab: old screens load as they were, the four views share their settings, every view and mode goes
// from collecting to the winner on stream, two panels spin once, and a panel of an older version does not spoil a giveaway.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const S = await T.stack({ irc: true, hostEnv: { OVERLAY_SITE: 'off' } });
  const { panel: p, widget: wid, host } = S;
  const irc = (page, user, text, badges = '') => page.evaluate(([u, t, x, id]) => window.__irc(`@badge-info=;badges=${x};color=#1E90FF;display-name=${u};emotes=;id=${id};mod=0;subscriber=0 :${u.toLowerCase()}!${u.toLowerCase()}@x.tmi.twitch.tv PRIVMSG #chan :${t}`), [user, text, badges, 'm' + Math.random().toString(36).slice(2, 10)]);
  const chat = (user, text, badges) => irc(p, user, text, badges);
  await p.evaluate(() => chatConnect('chan')); await until(() => p.evaluate(() => typeof window.__irc === 'function' && !!chatWs));
  const tab = async () => { await p.click('[data-tab=raffle]'); await p.evaluate(() => { for (const d of document.querySelectorAll('#gRoot details[data-step]')) d.open = true; }); };
  const yes = () => p.click('dialog.k-dialog .k-danger'), no = () => p.click('dialog.k-dialog .k-row .k-btn:not(.k-danger)');
  // The widget keeps a removed element in the page while it fades out, and the next giveaway gets the same id:
  // a step must not start while the old one can still be read there.
  const clean = async () => {
    await p.evaluate(() => { beginChange(); if (state.raffle) { rafReset(state.raffle); state.raffle = null; } state.els = []; selectedId = null; msel.clear(); givePick = null; commit(); });
    if (!await until(() => wid.evaluate(() => !drawList(lastState).length && !document.querySelector('.el')), 30000)) check(false, 'the stream is empty after the clean-up');
  };
  // what is visible on stream: type (and view) of every element that is not hidden
  const onStream = () => wid.evaluate(() => drawList(lastState).filter(e => !e.hidden).map(e => e.type === 'roulette' ? e.view : e.type));
  const stream = async (want, what) => check(await until(async () => JSON.stringify(await onStream()) === JSON.stringify(want), 30000), what + ': ' + want.join(), await onStream());
  const layers = () => p.$$eval('#layers .layer .name', n => n.map(x => x.textContent.split(' · ')[0]));
  const noRussianLeft = async page => page.evaluate(() => [...document.querySelectorAll('#gRoot *')].flatMap(n => [...n.childNodes].filter(c => c.nodeType === 3 && !n.closest('[data-i18n-skip],option,textarea') && /[А-Яа-яЁё]/.test(c.data) && n.offsetParent).map(c => c.data.trim())));

  await step('an old screen with all three tools loads as it was', async () => {
    const r = await p.evaluate(() => {
      const old = { lang: 'ru', els: [
        { id: 'c1', type: 'case', name: 'MY CASE', cc: '#ff0000', items: [{ n: 'a', r: 6, p: 40, img: 'https://example.com/a.png' }, { n: 're', r: 2, p: 60, sp: 1 }], kind: 'second', hideAfter: 20, vol: 0.3, snd: { win: 'https://example.com/w.mp3' } },
        { id: 'r1', type: 'roulette', view: 'wheel', title: 'Old wheel', prizes: [{ n: 'x', w: 3, c: '#112233' }], people: [{ n: 'amy', w: 2 }], used: [{ n: 'bob', w: 1 }], once: false, cOn: true, cWord: '!go', cWho: 'all', hideAfter: 15 },
        { id: 'r2', type: 'roulette', view: 'capsule' },
      ], raffle: { id: 'raffle', type: 'raffle', title: 'Skin', prize: 'AK', entry: 'any', subs: true, confirm: 30, phase: 'spin', spinAt: 1000, winner: 'amy', winners: ['amy'], reel: [['amy', 1]] } };
      const s = sanitizeState(old), by = Object.fromEntries(drawList(s).map(e => [e.id, e]));
      const keeps = old.els.concat(old.raffle).flatMap(o => Object.keys(o).filter(k => canonJSON(by[o.id][k]) !== canonJSON(k === 'items' ? o.items.map(i => ({ img: '', sp: 0, ...i })) : k === 'prizes' ? o.prizes.map(i => ({ note: '', ...i })) : o[k])).map(k => o.id + '.' + k));
      return { keeps, src: ['c1', 'r1', 'r2', 'raffle'].map(i => by[i].source), parked: drawList(s).some(e => e.parked || e.gw), extra: [by.raffle.mode, by.raffle.hideAfter, by.raffle.secs, by.c1.fxc, by.r1.fxc, by.raffle.fxc] };
    });
    eq(r.keeps, [], 'every saved field comes through unchanged');
    eq(r.src, ['one', 'list', 'one', 'chat'], 'participants: the case by one name, a roulette by its list, the reel from chat');
    eq([r.parked, r.extra], [false, ['names', 0, 120, false, false, true]], 'nothing is linked or parked; the new settings keep the old behaviour');
    await p.evaluate(() => { beginChange(); const s = sanitizeState({ els: [{ id: 'c1', type: 'case', name: 'MY CASE', items: [{ n: 'a', r: 6, p: 100 }] }, { id: 'r1', type: 'roulette', view: 'wheel', title: 'Old', prizes: [{ n: 'x', w: 3 }] }], raffle: { id: 'raffle', type: 'raffle', title: 'Skin', prize: 'AK' } }); state.els = s.els; state.raffle = s.raffle; commit(); });
    await tab();
    eq(await p.$$eval('#gWhichSel option', n => n.length), 3, 'three giveaways of their own: the tab says which one it edits');
    eq((await layers()).length, 3, 'all three are in the layers');
    const before = await p.evaluate(() => canonJSON([state.els, state.raffle]));
    for (const v of ['case', 'wheel', 'reel', 'case']) await p.click(`#gViews [data-v=${v}]`);
    eq(await p.evaluate(() => [canonJSON([state.els, state.raffle]), giveCurrent().id]), [before, 'c1'], 'the view tiles only move between them: nothing on screen changes');
    await p.selectOption('#gWhichSel', 'r1');
    eq([await p.evaluate(() => giveCurrent().id), await p.inputValue('#gTitle')], ['r1', 'Old'], 'and the list picks one too');
    await clean();
  });

  await step('four rows «what: value», one open at a time, and it is remembered', async () => {
    await tab(); await p.click('#gNew [data-v=wheel]');
    await p.evaluate(() => { for (const d of document.querySelectorAll('#gRoot details[data-step]')) d.open = false; });
    const open = () => p.$$eval('#gRoot details[data-step]', n => n.filter(d => d.open).map(d => d.dataset.step));
    eq(await p.$$eval('#gRoot details[data-step] small', n => n.map(x => x.textContent)), ['Что разыгрываем', 'Участники', 'Вид', 'Итог'], 'the rows');
    await p.click('details[data-step=what] summary'); await p.click('details[data-step=who] summary');
    eq(await open(), ['who'], 'opening a row closes the other');
    eq(await p.evaluate(() => lsGet('hudini.gline', '')), 'who', 'the open row is stored');
    eq(await p.$eval('#gSumWho', n => n.textContent), 'Список · Участников: 0', 'the row says what is set');
    await clean();
  });

  await step('«new elements hidden» is on until the person chooses; «Spin» still shows a new giveaway', async () => {
    const q = await T.newPage('fresh', { app: false, addHidden: null });
    const open = async () => { await q.goto(`${S.web.url}/panel/moderator.html`); await q.waitForFunction(() => window.hudiniReady); };
    await open();
    eq(await q.evaluate(() => $('addHidden').checked), true, 'never chosen: on');
    for (const view of ['wheel', 'case', 'capsule', 'reel']) {
      await q.evaluate(() => { beginChange(); state.raffle = null; state.els = []; selectedId = null; givePick = null; commit(); });
      await q.click('[data-tab=raffle]'); await q.click(`#gNew [data-v=${view}]`);
      await q.evaluate(() => { beginChange(); const g = giveCurrent(); g.source = 'list'; g.people = [{ n: 'amy', w: 1 }, { n: 'bob', w: 1 }]; commit(); });
      eq(await q.evaluate(() => giveCurrent().hidden), true, view + ': a new one is hidden');
      await q.click('#gSpin');
      check(await until(() => q.evaluate(() => { const s = stageOf(giveCurrent()); return hasResult(s) && !s.hidden; })), view + ': «Spin» shows it on stream');
    }
    // switching the view of a giveaway that is on screen does not take it off
    await q.evaluate(() => { beginChange(); state.raffle = null; state.els = []; selectedId = null; givePick = null; commit(); createGive('wheel'); beginChange(); giveCurrent().hidden = false; commit(); switchView('reel'); });
    eq(await q.evaluate(() => [viewOf(giveCurrent()), stageOf(giveCurrent()).hidden]), ['reel', false], 'it stays on screen under another view');
    await q.click('[data-tab=add]'); await q.click('[data-pane=add] label:has(#addHidden) .k-tl');
    await q.reload(); await q.waitForFunction(() => window.hudiniReady);
    eq(await q.evaluate(() => $('addHidden').checked), false, 'switched off: stays off');
    await q.context().close();
  });

  await step('one giveaway, four views: one of them on stream, settings and prizes shared', async () => {
    await tab();
    await p.click('#gNew [data-v=reel]');
    await p.click('#gSrc [data-v=list]'); await p.fill('#gPeople', 'amy\nbob x2'); await p.press('#gPeople', 'Tab');
    await p.fill('#gTitle', 'Friday'); await p.press('#gTitle', 'Tab');
    await p.evaluate(() => { beginChange(); state.raffle.x = 30; state.raffle.y = 60; state.raffle.vol = 0.4; commit(); });
    await stream(['raffle'], 'the reel');
    await p.click('#gViews [data-v=wheel]'); await stream(['wheel'], 'switched');
    let w = await p.evaluate(() => { const e = giveCurrent(); return [e.type, e.title, e.source, e.people.map(x => x.n), e.x, e.y, e.vol, !!e.gw && e.gw === state.raffle.gw, state.raffle.parked]; });
    eq(w, ['roulette', 'Friday', 'list', ['amy', 'bob'], 30, 60, 0.4, true, true], 'the wheel takes the title, the participants, the place and the volume; the reel is parked');
    eq([await layers(), await p.$$eval('.el', n => n.length)], [['Колесо'], 1], 'one row in the layers, one element on the canvas');
    eq(await p.evaluate(() => giveCurrent().mode), 'names', 'the wheel draws what the reel drew: who wins');
    await p.click('#gMode [data-v=prize]');
    await p.fill('#gPrizes .g-prize[data-i="0"] [data-f=n]', 'Knife'); await p.press('#gPrizes .g-prize[data-i="0"] [data-f=n]', 'Tab');
    await p.click('#gViews [data-v=case]'); await stream(['case'], 'to the case');
    let c = await p.evaluate(() => { const e = giveCurrent(); return [e.items.map(i => i.n)[0], e.items.length, e.name, Math.round(e.items.reduce((a, i) => a + i.p, 0))]; });
    eq(c, ['Knife', 5, 'Friday', 100], 'the case shows the same prizes with their chances');
    await p.evaluate(() => { beginChange(); const e = giveCurrent(); e.items[0].r = 6; e.items[0].img = 'https://example.com/k.png'; e.kind = 'second'; addRespin(e); commit(); });
    await p.click('#gViews [data-v=capsule]'); await stream(['capsule'], 'to the capsules');
    eq(await p.evaluate(() => [state.els.filter(e => e.type === 'roulette').length, giveCurrent().prizes.length]), [1, 5], 'capsules are the wheel element with another look, without the respin card');
    await p.click('#gViews [data-v=reel]'); await stream(['raffle'], 'back to the reel');
    await p.click('#gMode [data-v=prize]');
    eq(await p.evaluate(() => [state.raffle.prizes.map(x => x.n)[0], state.raffle.prizes[0].img]), ['Knife', 'https://example.com/k.png'], 'the reel by prizes has the same list, with the picture');
    await p.click('#gViews [data-v=case]');
    c = await p.evaluate(() => { const e = giveCurrent(); return [e.items[0].r, e.items[0].img, e.items.filter(i => i.sp).length, e.kind]; });
    eq(c, [6, 'https://example.com/k.png', 1, 'second'], 'back in the case: rarity, picture, respin card and the way of opening are still there');
    eq(await p.evaluate(() => [state.els.length, state.els.filter(e => isParked(e)).length]), [2, 1], 'no copies pile up');
    // inspector: nothing of the tab is repeated there, the size limits are those of the stream
    await p.evaluate(() => select(giveCurrent().id));
    eq(await p.evaluate(() => [I('iFont').closest('[data-for]').hidden, I('iSize').max, $('toRaffles').offsetParent !== null]), [true, '12', true], 'the inspector has no font block for a giveaway and leads to the tab');
    // delete removes the whole giveaway, once asked
    await T.deleteGiveaway(p); await no();
    eq(await p.evaluate(() => [state.els.length, !!state.raffle]), [2, true], '"cancel" keeps it');
    await T.deleteGiveaway(p); await yes();
    check(await until(() => p.evaluate(() => !state.els.length && !state.raffle)), 'delete removes every view of it');
    await p.evaluate(() => undo());
    eq(await p.evaluate(() => [state.els.length, !!state.raffle, giveCurrent()?.type]), [2, true, 'case'], 'undo brings it all back');
    await clean();
  });

  await step('reel by names from a list: the winner leaves the list, test changes nothing', async () => {
    await tab(); await p.click('#gNew [data-v=reel]');
    await p.click('#gSrc [data-v=list]'); await p.fill('#gPeople', 'amy\nbob\ncarl'); await p.press('#gPeople', 'Tab');
    await p.click('#gTest');
    let r = await p.evaluate(() => state.raffle);
    eq([r.phase, r.people.length, r.winners, r.tst === r.spinAt], ['spin', 3, [], true], 'test: the reel runs, nobody is counted');
    await p.click('#gHideResult');
    eq(await p.evaluate(() => [state.raffle.phase, state.raffle.winner]), ['idle', ''], 'hiding removes the result');
    await T.spin(p); r = await p.evaluate(() => state.raffle);
    check(['amy', 'bob', 'carl'].includes(r.winner) && r.people.length === 2 && r.used[0].n === r.winner && r.cUntil === 0, 'a winner from the list, who leaves it', r.winner);
    await p.evaluate(() => { window.__rafFreeze = 8600; }); await wid.evaluate(() => { window.__rafFreeze = 8600; });
    check(await until(async () => (await wid.textContent('.raf h2').catch(() => '')).includes(r.winner) && await wid.evaluate(() => document.querySelector('.raf').dataset.ph === 'result')), 'the stream names the winner');
    await p.evaluate(() => { window.__rafFreeze = null; }); await wid.evaluate(() => { window.__rafFreeze = null; });
    // the list holds 200 names and says so
    await p.fill('#gPeople', Array.from({ length: 230 }, (_, i) => 'n' + i).join('\n')); await p.press('#gPeople', 'Tab');
    check(await until(async () => (await p.textContent('#toast')).includes('30')), 'what did not fit is counted');
    eq([await p.evaluate(() => state.raffle.people.length), await p.textContent('#gPeopleN'), await p.isVisible('#gFull')], [200, 'Участников: 200 / 200 · выбыло: 1', true], '200 names, with the limit explained');
    await clean();
  });

  await step('while the reel spins, the tiles of participants and of the mode do not take it off the stream', async () => {
    await tab(); await p.click('#gNew [data-v=reel]');
    await p.click('#gSrc [data-v=list]'); await p.fill('#gPeople', 'amy\nbob\ncat'); await p.press('#gPeople', 'Tab');
    await T.spin(p);
    const off = () => p.evaluate(() => [...document.querySelectorAll('#gSrc button, #gMode button')].filter(b => b.disabled).map(b => b.dataset.v).sort());
    check(await until(async () => JSON.stringify(await off()) === JSON.stringify(['chat', 'one', 'prize'])), 'the other tiles are off', await off());
    // the buttons are repainted twice a second: a click that gets in before that is refused too
    await p.evaluate(() => { for (const [box, v] of [['gSrc', 'one'], ['gMode', 'prize']]) { const b = document.querySelector(`#${box} [data-v=${v}]`); b.disabled = false; b.click(); } });
    eq(await p.evaluate(() => [state.raffle.phase, state.raffle.source, state.raffle.mode]), ['spin', 'list', 'names'], 'the spin goes on, nothing is changed');
    check((await p.textContent('#toast')).includes('Сначала дождись конца прокрутки'), 'and it says why');
    check(await until(async () => !(await off()).length, 12000), 'after the spin they work again', await off());
    await clean();
  });

  await step('«Test» does not close a collection', async () => {
    for (const [view, mode] of [['reel', 'names'], ['reel', 'prize'], ['wheel'], ['case']]) {
      await tab(); await p.click(`#gNew [data-v=${view}]`);
      if (mode === 'prize') await p.click('#gMode [data-v=prize]');
      await p.click('#gSrc [data-v=chat]'); await p.click('#gCollect'); await chat('Early', '!участвую');
      const snap = () => p.evaluate(() => canonJSON([state.raffle.phase, state.raffle.to, drawList(state).map(e => [e.type, e.hidden, !!e.parked])]));
      eq([await p.isVisible('#gTest'), await p.evaluate(() => giveSpin(giveCurrent(), { test: true }))], [false, false], view + (mode ? ' ' + mode : '') + ': no «Test» while entries are open');
      const what = view + (mode ? ' ' + mode : '');
      eq(await p.evaluate(() => state.raffle.phase), 'collect', what + ': the collection goes on, the card stays');
      check((await p.textContent('#toast')).includes('«Тест» недоступен'), what + ': and a spin would say why');
      await chat('Late', '!участвую');
      check(await until(() => p.evaluate(() => state.raffle.n === 2)), what + ': the next viewer still gets in', await p.evaluate(() => state.raffle.n));
      if (view !== 'reel') {   // collected, waiting for the spin: the card is still on screen
        await p.click('#gCollect');
        eq(await p.isVisible('#gTest'), false, what + ': nor is it offered over the closed card');
      }
      await clean();
    }
  });

  await step('reel by prizes: a chat participant gets a prize by its chance', async () => {
    await tab(); await p.click('#gNew [data-v=reel]');
    await p.click('#gMode [data-v=prize]');
    await p.evaluate(() => { beginChange(); const e = state.raffle; e.prizes = [{ n: 'Gold', w: 50, c: '#ffd166', note: '' }, { n: 'Gold', w: 50, c: '#ffd166', note: '' }, { n: 'Never', w: 0, c: '#ff0000', note: '' }]; e.prize = 'my prize'; commit(); });
    await p.click('#gCollect'); await chat('Alice', '!участвую'); await T.spin(p);
    let r = await p.evaluate(() => state.raffle);
    eq([r.phase, r.winner, r.st === r.spinAt, r.prize, r.winners], ['spin', 'Alice', true, '', []], 'stage one: only the viewer is decided');
    await p.evaluate(() => { window.__rafFreeze = 8600; }); await wid.evaluate(() => { window.__rafFreeze = 8600; });
    check(await until(async () => (await wid.textContent('.gm-paper').catch(() => '')).includes('сейчас узнаем приз')), 'the stream names the viewer first');
    await p.evaluate(() => { window.__rafFreeze = null; }); await wid.evaluate(() => { window.__rafFreeze = null; });
    check(await until(() => p.evaluate(() => prizePending(giveCurrent()) && !giveBusy(giveCurrent(), nowMs())), 15000), 'the second spin waits for the button');
    await T.spin(p); r = await p.evaluate(() => state.raffle);
    eq([r.phase, r.winner, r.segs[r.win].n, r.prize, r.keep.prize, r.winners, r.pz === r.spinAt], ['spin', 'Alice', 'Gold', 'Gold', 'my prize', ['Alice'], true], 'the participant and the prize are decided in the panel');
    check(r.reel.length === 72 && r.reel[62][0] === 'Gold' && r.reel.every(x => x[0] !== 'Never'), 'the reel runs over the prizes that can drop');
    await p.evaluate(() => { window.__rafFreeze = 8600; }); await wid.evaluate(() => { window.__rafFreeze = 8600; });
    check(await until(() => wid.evaluate(() => document.querySelector('.raf').dataset.ph === 'result')), 'the stream shows the prize');
    const seen = await wid.evaluate(() => [...document.querySelectorAll('.gm-paper p, .gm-paper h2, .gm-it.win b')].map(n => n.textContent).sort());
    eq(seen, ['Alice получает', 'Gold', 'Gold', 'шанс 50%'], 'nickname, prize and chance');
    const pos = await wid.evaluate(() => { const m = document.querySelector('.gm-peg').getBoundingClientRect(), c = document.querySelector('.gm-it.win').getBoundingClientRect(); return [m.left, c.left, c.right]; });
    check(pos[0] > pos[1] && pos[0] < pos[2], 'the marker stops on the winning card');
    await p.evaluate(() => { window.__rafFreeze = null; }); await wid.evaluate(() => { window.__rafFreeze = null; });
    eq(await p.evaluate(() => lsGet('hudini.rafHist', [])[0]).then(h => [h.v, h.n]), ['Alice', 'Gold'], 'saved to the history');
    await p.click('#gMode [data-v=names]');
    eq(await p.evaluate(() => [state.raffle.prize, state.raffle.keep, state.raffle.phase]), ['my prize', null, 'closed'], 'back to names: the own prize text is back, the entrants stay');
    // one nickname
    await p.click('#gSrc [data-v=one]');
    eq(await p.evaluate(() => state.raffle.mode), 'prize', 'one nickname switches the reel to prizes');
    await p.fill('#gNick', 'Solo'); await T.spin(p);
    eq(await p.evaluate(() => [state.raffle.winner, state.raffle.segs[state.raffle.win].n]), ['Solo', 'Gold'], 'the typed viewer gets a prize');
    await clean();
  });

  for (const view of ['case', 'wheel', 'capsule']) {
    await step(view + ' with participants from chat: the entry card, then the view spins for one of them', async () => {
      await tab(); await p.click(`#gNew [data-v=${view}]`);
      await p.click('#gSrc [data-v=chat]');
      await p.evaluate(() => { $('gSecs').value = '10'; }); await p.click('#gCollect');
      let s = await p.evaluate(() => { const c = state.raffle, g = giveCurrent(); return [c.phase, c.to === g.id, g.parked, g.type, c.secs]; });
      eq(s.slice(0, 4), ['collect', true, true, view === 'case' ? 'case' : 'roulette'], 'the collection is for this view');
      await stream(['raffle'], 'the entry card stands in on stream');
      check(await until(async () => (await wid.textContent('.raf')).includes('!участвую')), 'it says how to join');
      eq(await p.evaluate(() => viewOf(giveCurrent())), view, 'the tab stays on the view');
      await chat('Alice', '!участвую'); await chat('Bob', '!участвую');
      check(await until(async () => (await p.textContent('#gN')) === '2'), 'two entrants in the tab');
      await p.evaluate(() => { giveCurrent().flow = 'prize'; state.raffle.closeAt = Date.now() + 300; });   // the 10 seconds are over
      check(await until(() => p.evaluate(() => prizePending(giveCurrent())), 6000), 'at the end the reel picks a viewer by itself');
      const picked = await p.evaluate(() => state.raffle.winner);
      eq(await p.evaluate(() => state.raffle.winners), [], 'not a winner until the prize is known');
      await stream(['raffle'], 'the reel with the viewer is on stream');
      await p.evaluate(() => { const c = state.raffle; c.spinAt -= 15000; c.ro = c.st = c.spinAt; publishNow(1); });   // the reel has stopped
      check(await until(() => p.evaluate(() => { const g = giveCurrent(); return g.type === 'case' ? !!g.openAt : !!g.spinAt; }), 9000), 'then the view spins their prize by itself');
      s = await p.evaluate(() => { const g = giveCurrent(), c = state.raffle; return [g.type === 'case' ? g.donor : g.viewer, c.winners, c.phase, c.to, c.parked, g.parked]; });
      check(['Alice', 'Bob'].includes(picked) && s[0] === picked && s[1][0] === picked, 'for the picked participant, who is counted as a winner', s);
      eq(s.slice(2), ['closed', '', true, false], 'the entry card is gone, the view is back');
      await stream([view], 'on stream');
      check(await p.isDisabled('#gSpin') && await p.isDisabled(`#gViews [data-v=reel]`), 'while it spins neither another spin nor a switch of the view');
      if (view === 'case') {
        await wid.evaluate(() => { window.__caseFreeze = 14500; });
        check(await until(async () => (await wid.textContent('.case .gm-paper').catch(() => '')).includes(s[0]) && await wid.evaluate(() => document.querySelector('.case').dataset.ph === 'result'), 12000), 'the case opens for them');
        await wid.evaluate(() => { window.__caseFreeze = null; });
      } else {
        await wid.evaluate(() => { window.__rouFreeze = 9000; });
        check(await until(async () => (await wid.textContent('.rou .gm-paper').catch(() => '')).includes(s[0]), 8000), 'the result names them');
        await wid.evaluate(() => { window.__rouFreeze = null; });
      }
      await p.click('#gHideResult');
      check(await until(async () => await p.evaluate(() => !hasResult(giveCurrent()))), 'reset removes the result');
      await p.click('#gNewRound'); await yes();
      check(await until(() => p.evaluate(() => !rafEntries(state.raffle.id).size && state.raffle.winners.length === 0)), 'the second reset starts a new giveaway, after a question');
      await p.click('#gTest');
      eq(await p.evaluate(() => [hasResult(giveCurrent()), rafEntries(state.raffle.id).size]), [true, 0], 'test spins without participants');
      await clean();
    });
  }

  await step('win effects of the other views: confetti, own video and own sound once, at the result', async () => {
    await tab(); await p.click('#gNew [data-v=wheel]');
    await p.click('#gFxc'); await wid.evaluate(() => { window.__wins = []; const w = GiveFx.win; GiveFx.win = el => { window.__wins.push([el.type, el.fxc]); w(el); }; });
    await p.click('#gSrc [data-v=one]'); await p.fill('#gNick', 'x'); await T.spin(p);
    check(await until(() => wid.evaluate(() => window.__wins.length === 1), 12000), 'the wheel result calls the effect');
    await sleep(600);
    eq(await wid.evaluate(() => window.__wins), [['roulette', true]], 'once');
    const san = await p.evaluate(() => { const o = sanitizeEl({ id: 'q', type: 'case', vfx: 'asset:abcdef123456', fxc: true }), r = sanitizeEl({ id: 'q', type: 'roulette', wsnd: 'asset:abcdef123457', prizes: [{ n: 'a', w: 1, img: 'asset:abcdef123458', r: 9, sp: 'x' }] }); return [[...assetsOfEl(o)], [...assetsOfEl(r)].sort(), r.prizes[0].r, r.prizes[0].sp]; });
    eq(san, [['abcdef123456'], ['abcdef123457', 'abcdef123458'], 6, 1], 'their files count as used, extra prize fields stay inside limits');
    await clean();
  });

  await step('a scene keeps the view that waits for the end of a collection', async () => {
    await tab(); await p.click('#gNew [data-v=wheel]'); await p.click('#gSrc [data-v=chat]'); await p.click('#gCollect');
    eq(await p.evaluate(() => snapshotEls().map(e => [e.type, e.parked, e.hidden])), [['roulette', false, false]], 'saved as an ordinary element');
    await p.evaluate(() => { stopCollect(state.raffle); changed(); });
    await p.click('#gViews [data-v=reel]');
    eq(await p.evaluate(() => snapshotEls().length), 0, 'a view parked for the reel is not saved without it');
    await p.click('#gViews [data-v=case]');
    await p.evaluate(() => { select(giveCurrent().id); duplicate(); });
    eq(await p.evaluate(() => state.els.filter(e => e.type === 'case').map(e => !!e.gw)), [true, false], 'a copy is a giveaway of its own');
    await clean();
  });

  // ---------- two panels ----------
  const inv = await p.evaluate(() => inviteLink(curRoom()));
  const p2 = await T.newPage('mod2', { irc: true });
  await p2.goto(inv); await p2.waitForFunction(() => typeof curRoom === 'function' && curRoom());
  await T.attach(p2, host);
  await until(async () => (await p2.getAttribute('#status', 'class')).includes('ok'), 12000);
  for (const page of [p, p2]) await page.evaluate(() => { if (!chatWs) chatConnect('chan'); window.__spins = 0; const f = giveSpin; giveSpin = (...a) => { const r = f(...a); if (r) window.__spins++; return r; }; });
  await sleep(500);
  const both = async (user, text, badges = '') => { const id = 'dup-' + Math.random().toString(36).slice(2, 10); await Promise.all([p, p2].map(page => page.evaluate(([u, t, x, id]) => window.__irc(`@badge-info=;badges=${x};color=#1E90FF;display-name=${u};emotes=;id=${id};mod=0;subscriber=0 :${u.toLowerCase()}!${u.toLowerCase()}@x.tmi.twitch.tv PRIVMSG #chan :${t}`), [user, text, badges, id]))); };
  const spins = async () => (await p.evaluate(() => window.__spins)) + (await p2.evaluate(() => window.__spins));

  await step('two panels with chat: "!розыгрыш крути" spins once', async () => {
    await p.evaluate(() => addRaffle());
    check(await until(() => p2.evaluate(() => !!state.raffle)), 'both panels see the giveaway');
    await both('Boss', '!розыгрыш старт', 'broadcaster/1'); await sleep(600);
    for (const n of ['a1', 'a2', 'a3', 'a4']) await both(n, '!участвую');
    await sleep(1200);
    await both('Boss', '!розыгрыш крути', 'broadcaster/1'); await sleep(2500);
    eq(await spins(), 1, 'one spin in total');
    const snap = page => page.evaluate(() => { const r = (typeof lastState !== 'undefined' ? lastState : state).raffle; return [r.phase, r.spinAt, r.winner, r.winners]; });
    const a = await snap(p);
    eq([await snap(p2), await snap(wid), a[3].length], [a, a, 1], 'the same winner on both panels and on stream, one entry in the winners');
  });

  await step('two panels: the end of a collection spins once', async () => {
    await p.evaluate(() => { window.__spins = 0; beginChange(); startCollect(state.raffle, 2500); commit(); }); await p2.evaluate(() => { window.__spins = 0; });
    await sleep(5000);
    eq(await spins(), 1, 'one spin although both panels watch the clock');
    await clean(); await sleep(500);
  });

  await step('two panels press «Spin» at the same moment: one spin, also after a reset', async () => {
    for (const view of ['reel', 'wheel']) {
      await tab(); await p.click(`#gNew [data-v=${view}]`);
      await p.click('#gSrc [data-v=list]'); await p.fill('#gPeople', 'amy\nbob\ncat\ndan\neve'); await p.press('#gPeople', 'Tab');
      check(await until(() => p2.evaluate(() => giveCurrent()?.people.length === 5)), view + ': both panels see the giveaway');
      for (const round of ['first', 'after a reset']) {
        for (const page of [p, p2]) await page.evaluate(() => { window.__spins = 0; });
        await Promise.all([p, p2].map(page => page.evaluate(() => $('gSpin').click())));
        await sleep(2000);
        eq(await spins(), 1, `${view}, ${round}: one spin in total`);
        if (view === 'reel') eq(await p.evaluate(() => [giveCurrent().used.length, hasResult(giveCurrent())]), [round === 'first' ? 1 : 2, true], `${view}, ${round}: one viewer left the list`);
        else eq(await p.evaluate(() => [giveCurrent().used.length, prizePending(giveCurrent())]), [0, true], `${view}, ${round}: one viewer is picked and waits for the prize`);
        if (view === 'reel') {
          const at = await p.evaluate(() => state.raffle.spinAt);
          check(await p.isDisabled('#gSpin'), 'reel: the button is off while it spins');
          await p.evaluate(() => { $('gSpin').disabled = false; $('gSpin').click(); }); await sleep(800);
          eq(await p.evaluate(() => [state.raffle.spinAt, state.raffle.used.length]), [at, round === 'first' ? 1 : 2], 'and a second spin is refused');
        }
        await p.click('#gHideResult');
        check(await until(() => p2.evaluate(() => !hasResult(giveCurrent()) && !pickOf(giveCurrent()))), 'both see the reset');
      }
      await clean(); await sleep(500);
    }
  });

  await step('two panels: a reel deleted and made again spins once each time', async () => {
    for (const round of [1, 2, 3]) {
      await p.evaluate(() => { beginChange(); const r = addRaffle(); commit(); r.source = 'list'; r.people = [{ n: 'amy', w: 1 }, { n: 'bob', w: 1 }, { n: 'cat', w: 1 }]; changed(); publishNow(1); });
      check(await until(() => p2.evaluate(() => state.raffle?.people.length === 3 && state.raffle.phase === 'idle')), round + ': both panels see the new reel');
      for (const page of [p, p2]) await page.evaluate(() => { window.__spins = 0; setPick(state.raffle); });
      await Promise.all([p, p2].map(page => page.evaluate(() => $('gSpin').click())));
      await sleep(1500);
      eq(await spins(), 1, round + ': one spin in total');
      await clean(); await sleep(500);
    }
  });

  await step('a claim of another panel that never spins: a toast, and the next press spins', async () => {
    await tab(); await p.click('#gNew [data-v=reel]'); await p.click('#gSrc [data-v=list]'); await p.fill('#gPeople', 'amy\nbob'); await p.press('#gPeople', 'Tab');
    await p.evaluate(() => { state.claims = [...(state.claims || []), { m: spinKey(state.raffle), o: 'mod_gone' }]; $('toast').textContent = ''; });
    await T.spin(p);
    eq(await p.evaluate(() => state.raffle.phase), 'idle', 'the other panel is waited for');
    check(await until(async () => (await p.textContent('#toast')).includes('Не прокрутилось'), 6000), 'and the panel says nothing came of it');
    await T.spin(p);
    eq(await p.evaluate(() => state.raffle.phase), 'spin', 'the next press spins');
    await clean(); await sleep(500);
  });

  // one view of a giveaway: on stream, in the layers of both panels and in their states
  const oneView = async (what, want) => {
    const front = page => page.evaluate(() => drawList(state).filter(e => isGive(e) && !isParked(e)).map(e => e.type === 'roulette' ? e.view : e.type));
    const ok = await until(async () => { const [a, b, s] = [await front(p), await front(p2), await onStream()]; return a.length === 1 && s.length === 1 && JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a) === JSON.stringify(s) && (!want || s[0] === want); }, 8000);
    check(ok, what, [await front(p), await front(p2), await onStream()]);
    await sleep(1200);
    check((await onStream()).length === 1 && (await layers()).length === 1, what + ': and it stays so', [await onStream(), await layers()]);
  };

  await step('two panels change the view at the same moment: one view stays', async () => {
    await tab(); await p.click('#gNew [data-v=reel]');
    check(await until(() => p2.evaluate(() => !!state.raffle)), 'both see the reel');
    await Promise.all([p.evaluate(() => switchView('case')), p2.evaluate(() => switchView('wheel'))]);
    await oneView('the first change of a new giveaway');
    await Promise.all([p.evaluate(() => switchView('capsule')), p2.evaluate(() => switchView('reel'))]);
    await oneView('a change of views that already exist');
    await clean(); await sleep(500);
  });

  await step('a view changed without a connection meets another change: one view stays', async () => {
    await tab(); await p.click('#gNew [data-v=reel]');
    check(await until(() => p2.evaluate(() => !!state.raffle)), 'both see the reel');
    await p2.evaluate(() => { dropHome(); switchView('wheel'); });
    await p.evaluate(() => switchView('case')); await sleep(700);
    await T.attach(p2, host);
    await oneView('after the offline panel is back');
    await clean(); await sleep(500);
  });

  await step('a scenario that names a view which got parked acts on the view on screen', async () => {
    await tab(); await p.click('#gNew [data-v=case]');
    const caseId = await p.evaluate(() => giveCurrent().id);
    await p.click('#gViews [data-v=wheel]');
    for (const t of ['show', 'flash', 'toggle', 'show']) await p.evaluate(([t, el]) => runAction({ t, el, secs: 30 }, {}), [t, caseId]);
    await oneView('show, flash and toggle', 'wheel');
    await p.evaluate(el => runAction({ t: 'hide', el }, {}), caseId);
    await stream([], '«hide» hides the wheel');
    await clean(); await sleep(500);
  });

  await step('«Hide all», another view, «Show all»: the view of now comes back', async () => {
    await tab(); await p.click('#gNew [data-v=wheel]');
    await p.evaluate(() => toggleHideAll()); await stream([], 'hidden');
    await p.click('#gViews [data-v=case]');
    await p.evaluate(() => toggleHideAll());
    await oneView('shown again', 'case');
    eq(await p.evaluate(() => state.els.filter(e => e.parked && !e.hidden).length), 0, 'the old view is not opened');
    await clean(); await sleep(500);
  });

  await step('the delete question is open while the other panel changes the view: the whole giveaway goes', async () => {
    await tab(); await p.click('#gNew [data-v=wheel]');
    check(await until(() => p2.evaluate(() => state.els.length === 1)), 'both see the wheel');
    await T.deleteGiveaway(p); await p.waitForSelector('dialog.k-dialog[open]');
    await p2.evaluate(() => switchView('case'));
    check(await until(() => p.evaluate(() => state.els.some(e => e.type === 'case'))), 'the change arrived');
    await yes();
    check(await until(async () => !(await onStream()).length && !(await p.evaluate(() => drawList(state).length)) && !(await p2.evaluate(() => drawList(state).length))), 'nothing is left', await p.evaluate(() => drawList(state).map(e => [e.type, e.hidden, e.parked])));
    await clean(); await sleep(500);
  });

  await step('the «start over» question is open while the other panel spins: nothing is reset', async () => {
    await tab(); await p.click('#gNew [data-v=reel]'); await p.click('#gCollect'); await chat('Amy', '!участвую');
    check(await until(() => p2.evaluate(() => state.raffle?.n === 1)), 'both see the entry');
    await p.click('#gCollect');
    await p.click('#gNewRound'); await p.waitForSelector('dialog.k-dialog[open]');
    await p2.evaluate(() => { beginChange(); const r = state.raffle; r.source = 'list'; r.people = [{ n: 'x', w: 1 }, { n: 'y', w: 1 }]; giveSpin(r); commit(); });
    check(await until(() => p.evaluate(() => state.raffle.phase === 'spin')), 'the spin arrived');
    await yes();
    check(await until(async () => (await p.textContent('#toast')).includes('розыгрыш изменился')), 'the panel says nothing was reset');
    eq(await p.evaluate(() => [state.raffle.phase, !!state.raffle.winner, rafEntries(state.raffle.id).size]), ['spin', true, 1], 'the spin and the entry stay');
    await stream(['raffle'], 'and it goes on on stream');
    await clean(); await sleep(500);
    // the view is changed while the question is open: the other view is not reset instead
    await tab(); await p.click('#gNew [data-v=reel]'); await p.click('#gCollect'); await chat('Amy', '!участвую'); await p.click('#gCollect');
    check(await until(() => p2.evaluate(() => state.raffle?.n === 1)), 'both see the entry');
    await p.click('#gNewRound'); await p.waitForSelector('dialog.k-dialog[open]');
    await p2.evaluate(() => switchView('wheel'));
    check(await until(() => p.evaluate(() => state.els.some(e => e.type === 'roulette'))), 'the change arrived');
    await yes(); await sleep(300);
    eq(await p.evaluate(() => [state.raffle.n, rafEntries(state.raffle.id).size]), [1, 1], 'the entries stay');
    await clean(); await sleep(500);
  });

  await step('«!розыгрыш крути» for a single name says where the name goes', async () => {
    await tab(); await p.click('#gNew [data-v=reel]'); await p.click('#gSrc [data-v=one]');
    await chat('Boss', '!розыгрыш крути', 'broadcaster/1');
    check(await until(async () => (await p.textContent('#toast')).includes('Для одного ника впиши ник')), 'not «no participants»', await p.textContent('#toast'));
    await clean(); await sleep(500);
  });

  await step('a panel of an older version in the room does not spoil a giveaway', async () => {
    await p2.context().close();
    await tab(); await p.click('#gNew [data-v=reel]'); await p.click('#gMode [data-v=prize]');
    await p.click('#gViews [data-v=wheel]');
    await p.evaluate(() => { beginChange(); const e = giveCurrent(); e.prizes[0].img = 'https://example.com/p.png'; e.fxc = true; commit(); });
    const full = await p.evaluate(() => canonJSON([state.els, state.raffle]));
    // what a 1.2.0-rc.1 panel sends back: the same screen without the fields it does not know
    await p.evaluate(() => {
      const old = JSON.parse(JSON.stringify({ els: state.els, raffle: state.raffle }));
      const NEW = ['gw', 'parked', 'source', 'vfx', 'key', 'kc', 'ksim', 'fxc', 'wsnd'];
      for (const e of old.els) { for (const k of NEW) delete e[k]; for (const x of [...e.prizes, ...e.segs]) { delete x.img; delete x.r; delete x.sp; } }
      for (const k of ['gw', 'parked', 'source', 'mode', 'prizes', 'segs', 'win', 'pz', 'tst', 'keep', 'secs', 'hideAfter', 'to', 'odds', 'who', 'people', 'used', 'once', 'cOn', 'cWord', 'cWho', 'cMode', 'cCd', 'cLim', 'rOn', 'rId', 'rOne', 'rWord', 'rMode', 'rCd', 'rLim', 'vcnt']) delete old.raffle[k];
      old.raffle.title = 'changed by the old panel';
      sealedPublish(topics(room).state, { v: 2, wv: 25, from: 'mod_oldpanel', t: Date.now() + 5, visible: true, ...old }, { qos: 1, retain: true });
    });
    check(await until(() => p.evaluate(() => state.raffle.title === 'changed by the old panel')), 'its change is accepted');
    const now = await p.evaluate(() => { const s = JSON.parse(JSON.stringify({ els: state.els, raffle: state.raffle })); s.raffle.title = ''; return canonJSON([s.els, s.raffle]); });
    const want = await p.evaluate(f => { const [els, raffle] = JSON.parse(f); raffle.title = ''; return canonJSON([els, raffle]); }, full);
    eq(now, want, 'everything it dropped is back');
    check(await until(() => wid.evaluate(() => lastState.raffle?.gw && lastState.raffle.parked && lastState.els[0].fxc === true && !!lastState.els[0].prizes[0].img)), 'and reaches the stream again');
    eq(await layers(), ['Колесо'], 'no second row appears in the layers');
    // an older panel shows the parked view as a hidden row, and its eye opens it
    await p.evaluate(() => {
      const old = JSON.parse(JSON.stringify({ els: state.els, raffle: state.raffle }));
      for (const e of [...old.els, old.raffle]) { delete e.gw; delete e.parked; }
      old.raffle.hidden = false;
      sealedPublish(topics(room).state, { v: 2, wv: 25, from: 'mod_oldpanel', t: Date.now() + 50, visible: true, ...old }, { qos: 1, retain: true });
    });
    await stream(['raffle'], 'the view it opened takes the stream alone');
    await sleep(800);
    eq([await onStream(), await layers()], [['raffle'], ['Лента']], 'one view on stream, one row');
    await clean();
  });

  await step('the reel starts sooner only when every screen knows it: an old widget or an old panel keeps the old time', async () => {
    const both = async at => { for (const page of [p, wid]) await page.evaluate(at => { window.__rafFreeze = at; }, at); };
    const shownAt = async at => { await both(at); await sleep(600); const r = await wid.evaluate(() => document.querySelector('.raf').dataset.ph === 'result'); await both(null); return r; };
    await tab(); await p.click('#gNew [data-v=reel]'); await p.click('#gSrc [data-v=list]'); await p.fill('#gPeople', 'amy\nbob'); await p.press('#gPeople', 'Tab');
    await T.spin(p);
    check(await until(() => wid.evaluate(() => !!document.querySelector('.raf .gm-row') && lastState.raffle.ro === lastState.raffle.spinAt)), 'a spin of this panel: marked as short');
    eq([await shownAt(8200), await shownAt(8400)], [false, true], 'the winner after 8.3 s');
    // the same spin as a panel before 1.2.0-rc.2 writes it: no mark
    await p.evaluate(() => { beginChange(); state.raffle.ro = 0; commit(); });
    check(await until(() => wid.evaluate(() => lastState.raffle.ro === 0)), 'without the mark');
    eq([await shownAt(8600), await shownAt(9900)], [false, true], 'the winner after 9.8 s, when that panel counts the result');
    await p.click('#gHideResult'); await stream(['raffle'], 'cleared');
    await p.evaluate(() => { widgets.set('oldwidget', { id: 'oldwidget', ver: 25, w: 1920, h: 1080, at: Date.now() }); beginChange(); const r = state.raffle; r.hideAfter = 1; r.confirm = 30; giveSpin(r); commit(); });
    const e = await p.evaluate(() => { const r = state.raffle; widgets.delete('oldwidget'); return [r.ro, r.ttl - r.spinAt, giveBusy(r, r.spinAt + 9700), giveBusy(r, r.spinAt + 9900)]; });
    eq(e, [0, 10800, true, false], 'an old widget is online: the result is counted and held by its time');
    await clean(); await sleep(500);
  });

  await step('a panel of an older version in the room: the tab warns about the modes it breaks', async () => {
    await tab(); await p.click('#gNew [data-v=wheel]');
    const warned = () => p.isVisible('#gOld');
    const old = from => p.evaluate(from => sealedPublish(topics(room).state, { v: 2, wv: 25, from, t: Date.now() + 50, visible: true, els: state.els, raffle: state.raffle }, { qos: 1, retain: false }), from);
    // the Host of this test names the moderators on the panel's connection, and no old one is among them
    check(await until(() => p.evaluate(() => Array.isArray(HostInfo.mods()))), 'the Host told who is online');
    await p.click('#gSrc [data-v=chat]'); await sleep(700);
    eq(await warned(), false, 'no old panel: no warning');
    await p.evaluate(() => { window.__mods = HostInfo.mods; HostInfo.mods = () => [{ name: 'Old', ver: '', old: true }]; });
    check(await until(warned), 'the Host names an old one: a wheel that collects from chat warns');
    await p.click('#gSrc [data-v=one]'); check(await until(async () => !await warned()), 'a wheel for one name does not');
    await p.click('#gViews [data-v=reel]'); await p.click('#gSrc [data-v=chat]'); await p.click('#gMode [data-v=names]'); await sleep(700);
    eq(await warned(), false, 'a reel by names works with it');
    await p.click('#gMode [data-v=prize]'); check(await until(warned), 'a reel by prizes does not');
    await p.evaluate(() => { HostInfo.mods = () => [{ name: 'New', ver: '1.2.0-rc.3', old: true }]; });
    check(await until(async () => !await warned()), 'a panel of 1.2.0-rc.3 knows the modes');
    await p.evaluate(() => { HostInfo.mods = () => [{ name: 'Beta', ver: '1.2.0-rc.2', old: true }]; });
    check(await until(warned), 'a panel of 1.2.0-rc.2 does not');
    // an older Host sends no list: the screen such a panel sends tells
    await p.evaluate(() => { HostInfo.mods = () => null; });
    check(await until(warned), 'a screen of such a panel was seen in an earlier step: still remembered');
    await p.evaluate(() => oldPanelAt.clear());   // as after ten minutes without one
    check(await until(async () => !await warned()), 'forgotten: no warning');
    await old('mod_oldpanel');
    check(await until(warned), 'its screen arrived: the warning');
    await p.evaluate(() => { HostInfo.mods = window.__mods; });
    check(await until(async () => !await warned()), 'the list of the Host is newer news');
    await clean(); await sleep(500);
  });

  await step('viewers can start a case too', async () => {
    await tab(); await p.click('#gNew [data-v=case]');
    await p.evaluate(() => { beginChange(); Object.assign(giveCurrent(), { cOn: true, cWord: '!case', cWho: 'all', cMode: 'spin', cCd: 0, cLim: 0 }); commit(); });
    await p.evaluate(() => onChat('lucky', '!case', { id: 'cv1', login: 'lucky', user: 'Lucky', mod: false, sub: false, badge: '' }));
    check(await until(() => p.evaluate(() => giveCurrent().donor === 'Lucky' && !!giveCurrent().openAt)), 'the case opens with the viewer name');
    await clean();
  });

  await step('a reel made again after a reload of the panel spins at once', async () => {
    const make = async () => { await tab(); await p.click('#gNew [data-v=reel]'); await p.click('#gSrc [data-v=list]'); await p.fill('#gPeople', 'amy\nbob'); await p.press('#gPeople', 'Tab'); };
    await make(); await T.spin(p);
    eq(await p.evaluate(() => state.raffle.phase), 'spin', 'the first reel spins');
    await clean(); await sleep(1500);
    await p.reload(); await p.waitForFunction(() => window.hudiniReady);
    check(await until(async () => (await p.getAttribute('#status', 'class')).includes('ok'), 15000), 'the panel is back');
    await make(); await T.spin(p);
    eq(await p.evaluate(() => state.raffle.phase), 'spin', 'the new one spins at once');
    await clean();
  });

  await step('the tab in English, Ukrainian and German has no Russian left', async () => {
    for (const lang of ['en', 'uk', 'de']) {
      const q = await T.newPage('lang-' + lang, { lang, app: false });
      await q.goto(`${S.web.url}/panel/moderator.html`); await q.waitForFunction(() => window.hudiniReady);
      await q.click('[data-tab=raffle]'); await q.evaluate(() => { for (const d of document.querySelectorAll('#gRoot details')) d.open = true; });
      const bad = new Set();
      const look = async () => { await sleep(700); if (lang !== 'uk') for (const t of await noRussianLeft(q)) bad.add(t); };
      await look();
      for (const view of ['reel', 'case', 'wheel', 'capsule']) {
        await q.evaluate(v => { if (!giveCurrent()) createGive(v); else switchView(v); }, view);
        await q.evaluate(() => { for (const d of document.querySelectorAll('#gRoot details')) d.open = true; });
        for (const src of ['chat', 'list', 'one']) { await q.click(`#gSrc [data-v=${src}]`); await look(); }
      }
      // several prizes: the viewer is picked, the button offers to spin their prize
      const button = await q.evaluate(() => {
        beginChange(); const g = giveCurrent(); Object.assign(g, { mode: 'prize', source: 'list', people: [{ n: 'amy', w: 1 }] }); giveSpin(g);
        const c = raf(); c.spinAt -= 15000; c.ro = c.st = c.spinAt; commit(); renderGive(); return prizePending(g);
      }) && (await sleep(700), await q.evaluate(() => [$('gSpin').textContent.trim(), $('gPrizes').querySelector('[data-f=n]').title === giveCurrent().prizes[0].n]));
      eq(button, [{ en: 'Spin the prize', uk: 'Крутити приз', de: 'Preis drehen' }[lang], true], lang + ': the button of the prize step; a prize name is not translated');
      if (lang === 'uk') eq(await q.evaluate(() => document.querySelector('#gRoot .k-title').textContent), 'Розіграш', 'uk: the tab speaks Ukrainian');
      else eq([...bad], [], lang + ': no Russian text in the tab');
      await q.context().close();
    }
  });

  await step('several prizes: one spin names the viewer, the next their prize; a won prize drops out', async () => {
    await tab(); await p.click('#gNew [data-v=wheel]');
    await p.evaluate(() => { beginChange(); const g = giveCurrent(); g.mode = 'prize'; g.source = 'list'; g.people = [{ n: 'amy', w: 1 }, { n: 'bob', w: 1 }, { n: 'carl', w: 1 }];
      g.prizes = [{ n: 'Gold', w: 50, c: '#ffd166', note: '' }, { n: 'Silver', w: 50, c: '#cccccc', note: '' }]; g.pOnce = true; g.flow = 'hand'; commit(); });
    await T.spin(p);
    eq(await p.evaluate(() => [viewOf(stageOf(giveCurrent())), prizePending(giveCurrent()), giveCurrent().prizes.filter(x => x.out).length]), ['reel', true, 0], 'the reel shows the viewer, nothing is given yet');
    const nick = await p.evaluate(() => stageOf(giveCurrent()).winner);
    check(await until(() => p.evaluate(() => !giveBusy(giveCurrent(), nowMs())), 15000), 'the first spin ends');
    await T.spin(p);
    const r = await p.evaluate(() => { const g = giveCurrent(); return [viewOf(stageOf(g)), g.nick || g.winner || '', wonName(g), g.prizes.filter(x => x.out).map(x => x.n), g.people.map(x => x.n)]; });
    eq([r[0], r[3], r[4].includes(nick)], ['wheel', [r[2]], false], 'the wheel gives the prize: it and the viewer drop out');
    check(await until(() => p.evaluate(() => !giveBusy(giveCurrent(), nowMs())), 20000), 'the prize spin ends');
    await T.spin(p);
    const last = await p.evaluate(() => { const g = giveCurrent(), c = stageOf(g); return [viewOf(c), c.st, c.prize, g.prizes.filter(x => x.out).length]; });
    eq([last[0], last[1], last[2] !== r[2] && !!last[2], last[3]], ['reel', 0, true, 2], 'the last prize is named with the viewer, no second spin');
    await clean();
  });

  await S.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
