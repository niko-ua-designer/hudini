// The panel on the shared components: foldable cards that stay as they were left, the right panel (layers with their own
// scroll, action tiles, settings by kind), questions in the panel's own windows, and a narrow window.
'use strict';
const T = require('./lib');
const { step, check, eq, until, sleep } = T;

(async () => {
  const web = await T.webServer();
  const open = async (opts = {}) => {
    const p = await T.newPage('kit', { app: false, w: 1440, h: 880, ...opts });
    p.native = []; p.on('dialog', d => p.native.push(d.type() + ': ' + d.message()));
    await p.goto(`${web.url}/panel/moderator.html`);
    await p.waitForFunction(() => window.hudiniReady && window.HudiniUI, null, { timeout: 15000 });
    return p;
  };
  const shown = (p, sel) => p.isVisible(sel);

  await step('every checkbox of the panel is a switch of the shared kit', async () => {
    const p = await open();
    const bad = await p.evaluate(() => [...document.querySelectorAll('input[type=checkbox]')].filter(i => !i.classList.contains('k-sw')).map(i => i.id));
    eq(bad, [], 'no plain checkbox');
    const old = await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => !b.closest('#stage') && b.offsetParent && !/k-(btn|tile|item|x|q|sw|swatch)/.test(b.className) && !b.closest('.k-seg')).map(b => b.id || b.textContent.trim().slice(0, 20)));
    eq(old, [], 'every visible button is a kit button, tile, row or icon button');
    await p.context().close();
  });

  await step('a press on the caption of a row with a hint works the switch, not the hint', async () => {
    const p = await open();
    const bad = await p.evaluate(() => [...document.querySelectorAll('label:has(.k-help)')].filter(l => l.control !== l.querySelector('input,select,textarea')).map(l => l.textContent.trim().slice(0, 30)));
    eq(bad, [], 'every such row belongs to its control');
    await p.click('[data-pane=add] label:has(#addHidden) .k-tl');
    eq(await p.evaluate(() => document.getElementById('addHidden').checked), true, 'switched on');
    await p.context().close();
  });

  await step('cards fold and stay as they were left, also after a restart; the default comes back with the standard view', async () => {
    const p = await open();
    const openNow = () => p.evaluate(() => ['add.text', 'add.bg'].map(k => document.querySelector(`[data-fold="${k}"]`).open));
    eq(await openNow(), [true, false], 'as the page has them');
    await p.click('[data-fold="add.text"]>summary'); await p.click('[data-fold="add.bg"]>summary');
    await sleep(500);
    await p.reload(); await p.waitForFunction(() => window.hudiniReady && window.HudiniUI);
    eq(await openNow(), [false, true], 'kept');
    await p.evaluate(() => HudiniUI.reset());
    eq(await openNow(), [true, false], 'the standard view opens them as at the start');
    await p.context().close();
  });

  await step('the right panel: layers keep their own scroll, the selected element has eight action tiles and no delete tile', async () => {
    const p = await open();
    await p.evaluate(() => { for(let i = 0; i < 24; i++) addText('layer ' + i); });
    const g = await p.evaluate(() => { const l = document.getElementById('layers'), t = document.getElementById('inspActs').getBoundingClientRect();
      return { scroll: l.scrollHeight > l.clientHeight, tall: l.clientHeight <= innerHeight * 0.4 + 1, tiles: t.bottom <= innerHeight, trash: document.querySelectorAll('#layers .layer button[data-act=del]').length, bDel: !!document.getElementById('bDel') }; });
    eq(g, { scroll: true, tall: true, tiles: true, trash: 24, bDel: false }, 'twelve and more layers leave the actions on screen');
    eq(await p.$$eval('#inspActs .k-tile>span:last-child', n => n.map(x => x.textContent.trim())), ['На стриме', 'На 5 сек', 'По центру', 'Поворот 0°', 'Выше', 'Ниже', 'Копия', 'В библиотеку'], 'the tiles');
    await p.click('#bigEye');
    eq(await p.evaluate(() => [byId(selectedId).hidden, document.getElementById('bigEye').getAttribute('aria-pressed'), document.querySelector('#bigEye>span:last-child').textContent]), [true, 'false', 'Скрыт'], 'the first tile hides and says so');
    await p.fill('#flashSecs', '12');
    eq(await p.evaluate(() => [document.querySelector('#flashBtn>span:last-child').textContent, document.getElementById('layersCard').open]), ['На 12 сек', true], 'the seconds of the layers header reach the tile, the card stays open');
    await p.click('#flashBtn');
    eq(await p.evaluate(() => [byId(selectedId).hidden, byId(selectedId).ttl > Date.now() + 10000]), [false, true], 'shown for that long');
    const order = await p.evaluate(() => { const y = s => document.querySelector(s).getBoundingClientRect().top; const l = ['#inspActs', '[data-fold="insp.text"]', '#sizeCard', '[data-fold="insp.look"]', '#kfBox']; return l.every((s, i) => !i || y(s) > y(l[i - 1])); });
    check(order, 'actions, own settings, size, look, animation');
    eq(await p.evaluate(() => document.getElementById('kfBox').open), false, 'animation is folded');
    await p.context().close();
  });

  await step('a CS2 element shows only the settings its kind uses', async () => {
    const p = await open();
    await p.click('.k-tiles [data-add=cs2]');
    const view = async v => { await p.selectOption('#iCsView', v); await sleep(80); return Promise.all(['#csLabelRow', '#csFlipRow', '#csRadarBox', '#csStreakRow'].map(s => shown(p, s))); };
    eq(await view('card'), [true, true, false, false], 'card: own name and flip digits');
    eq(await view('radar'), [false, false, true, false], 'radar: neither');
    eq(await view('streak'), [false, false, false, true], 'popup: neither');
    eq(await view('hud_tour'), [false, true, false, false], 'full-screen HUD: no own name');
    eq(await p.$$eval('#iCsView optgroup', n => n.map(x => x.label)), ['Игрок', 'Наблюдатель', 'Весь экран'], 'the kinds are grouped');
    await p.context().close();
  });

  await step('the tools above the canvas appear with a selection; the grid and the cursors sit in «Вид»', async () => {
    const p = await open();
    check(!(await shown(p, '#tDel')) && !(await shown(p, '#gridOn')), 'nothing selected: only the view button');
    await p.evaluate(() => addText('A'));
    check(await shown(p, '#tDel'), 'selected: the tools');
    await p.click('#viewBtn');
    check(await shown(p, '#gridOn') && await shown(p, '#curOn') && await shown(p, '#gridStep'), 'the menu');
    await p.click('#viewMenu label.k-tg >> nth=0');
    eq(await p.evaluate(() => [gridOn, document.getElementById('stage').classList.contains('grid')]), [true, true], 'the grid is on');
    await p.keyboard.press('Escape');
    eq(await p.evaluate(() => [document.getElementById('viewMenu').hidden, !!selectedId]), [true, true], 'Escape closes the menu and keeps the selection');
    await p.context().close();
  });

  await step('a menu closed in any way leaves no «press outside» listener behind', async () => {
    const p = await open();
    await p.evaluate(() => {
      const live = window.__away = new Set(), add = window.addEventListener, del = window.removeEventListener;
      window.addEventListener = function(t, f, o){ if(t === 'pointerdown' && o === true && f.toString().includes('inside')) live.add(f); return add.call(this, t, f, o); };
      window.removeEventListener = function(t, f, o){ if(t === 'pointerdown' && o === true) live.delete(f); return del.call(this, t, f, o); };
    });
    const count = async () => { await sleep(60); return p.evaluate(() => window.__away.size); };
    const open_ = async (btn, menu) => { await p.click(btn); eq([await shown(p, menu), await count()], [true, 1], menu + ' open: one listener'); };
    const closed = async (menu, how) => eq([await shown(p, menu), await count()], [false, 0], menu + ', closed by ' + how);
    await open_('#moreBtn', '#moreMenu'); await p.click('#moreBtn'); await closed('#moreMenu', 'its button');
    await open_('#moreBtn', '#moreMenu'); await p.keyboard.press('Escape'); await closed('#moreMenu', 'Escape');
    await open_('#moreBtn', '#moreMenu'); await p.click('#nameBtn'); await closed('#moreMenu', 'a button inside'); await p.click('#nameSkip');
    await open_('#moreBtn', '#moreMenu'); await p.mouse.click(700, 500); await closed('#moreMenu', 'a press outside');
    await open_('#viewBtn', '#viewMenu'); await p.keyboard.press('Escape'); await closed('#viewMenu', 'Escape');
    await open_('#viewBtn', '#viewMenu'); await p.click('#viewBtn'); await closed('#viewMenu', 'its button');
    await open_('#viewBtn', '#viewMenu'); await p.mouse.click(700, 500); await closed('#viewMenu', 'a press outside');
    await p.evaluate(() => toggleConnPop()); eq(await count(), 1, 'the connection window: one listener');
    await p.evaluate(() => toggleConnPop()); eq(await count(), 0, 'closed by a second call');
    await p.context().close();
  });

  await step('names are asked in the panel\'s own window; cancelling changes nothing', async () => {
    const p = await open();
    await p.evaluate(() => addText('A'));
    await p.click('#bLib'); await p.waitForSelector('dialog.k-dialog input');
    await p.keyboard.press('Escape'); await sleep(150);
    eq(await p.evaluate(() => library.length), 0, 'cancelled');
    await p.click('#bLib'); await p.fill('dialog.k-dialog input', 'Мой текст'); await p.keyboard.press('Enter');
    check(await until(() => p.evaluate(() => library.map(i => i.name).join() === 'Мой текст')), 'saved under the typed name');
    await p.click('#tabs [data-tab=scenes]'); await p.click('#sceneSave'); await p.fill('dialog.k-dialog input', 'Старт'); await p.click('dialog.k-dialog .k-primary');
    check(await until(() => shown(p, '#sceneList .scene')), 'a scene');
    eq([await shown(p, '#sceneList [data-a=show]'), await shown(p, '#sceneList [data-a=add]'), await shown(p, '#sceneList [data-a=upd]'), await shown(p, '#sceneList [data-a=del]')], [true, true, false, false], 'show and add; overwrite and delete wait in the row menu');
    await p.click('#sceneList .scene .name'); await sleep(100);
    eq(await p.evaluate(() => state.els.length), 1, 'a click on the name does not replace the screen');
    await p.click('#sceneList [data-a=add]');
    check(await until(() => p.evaluate(() => state.els.length === 2)), 'added on top');
    await p.click('#sceneList [data-a=more]'); await p.click('#sceneList [data-a=del]'); await p.click('dialog.k-dialog .k-danger');
    check(await until(async () => !(await p.$('#sceneList .scene'))), 'deleted after the question');
    eq(p.native, [], 'no browser dialog anywhere');
    await p.context().close();
  });

  await step('chat: the feed comes first, the settings are folded under it', async () => {
    const p = await open({ h: 600, w: 900 });
    await p.click('#tabs [data-tab=chat]');
    const g = await p.evaluate(() => { const f = document.getElementById('chatFeed').getBoundingClientRect(); return { top: f.top < innerHeight - 150, below: [...document.querySelectorAll('[data-pane=chat] details.k-card')].every(d => !d.open && d.getBoundingClientRect().top > f.bottom) }; });
    eq(g, { top: true, below: true }, 'on the smallest window the feed is on screen');
    await p.click('#chatAddFeed');
    eq(await p.evaluate(() => state.els.map(e => e.type)), ['chat'], 'the chat layer can be added from the tab');
    await p.evaluate(() => select(null)); await p.click('#chatAddFeed');
    eq(await p.evaluate(() => [state.els.length, byId(selectedId)?.type]), [1, 'chat'], 'then the button opens its settings');
    await p.context().close();
  });

  await step('an automation is edited in rows with captions and saved', async () => {
    const p = await open();
    await p.evaluate(() => addText('A'));
    await p.click('#tabs [data-tab=auto]'); await p.click('#scnNew');
    await p.fill('#scnEdit input >> nth=0', 'Привет');
    await p.fill('#scnEdit input[placeholder="!команда"]', '!привет');
    await p.selectOption('#scnEdit .act .k-fld select', { index: 1 });
    await p.click('#scnEdit .k-primary');
    eq(await p.evaluate(() => scnList().map(s => [s.name, s.trig.cmd, s.acts.length, !!s.acts[0].el])), [['Привет', '!привет', 1, true]], 'saved');
    await p.context().close();
  });

  await step('the smallest window: one header line, nothing outside the columns, in German too', async () => {
    for(const lang of ['de', 'uk']){
      const p = await open({ w: 900, h: 600, lang });
      await p.evaluate(() => addText('A'));
      const g = await p.evaluate(() => { const kids = [...document.querySelector('header').children].filter(n => n.offsetParent && n.offsetWidth && !n.matches('.k-banner,#moreMenu'));
        const mid = kids.map(n => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; });
        return { line: Math.max(...mid) - Math.min(...mid) < 8, right: Math.max(...kids.map(n => n.getBoundingClientRect().right)) <= innerWidth, page: document.documentElement.scrollWidth <= innerWidth, stage: document.getElementById('stageBox').clientWidth >= 360 }; });
      eq(g, { line: true, right: true, page: true, stage: true }, lang);
      await p.context().close();
    }
  });

  await web.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
