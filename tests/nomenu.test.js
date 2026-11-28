// The app's windows have no web view menu on a right click (app/src-tauri/src/no-menu.js, put into every page by main.rs):
// the script runs here in the pages the way the app injects it; typing fields keep their menu.
'use strict';
const fs = require('fs'), path = require('path');
const T = require('./lib');
const { step, check, eq } = T;
const SCRIPT = fs.readFileSync(path.join(__dirname, '../app/src-tauri/src/no-menu.js'), 'utf8');

(async () => {
  const web = await T.webServer();
  const main = fs.readFileSync(path.join(__dirname, '../app/src-tauri/src/main.rs'), 'utf8');

  await step('main.rs puts the script into both windows (Host / moderator and the streamer panel)', async () => {
    check(main.includes('include_str!("no-menu.js")'), 'the script is part of the app');
    eq([(main.match(/WebviewWindowBuilder::new\(app, /g) || []).length, (main.match(/\.initialization_script\(NO_MENU_JS\)/g) || []).length], [2, 2], 'every window the app makes gets it');
  });

  for(const [name, url] of [['moderator', '/panel/moderator.html'], ['start', '/app/start.html']]){
    await step(`${name}: right click opens no menu, except in a field for text`, async () => {
      const p = await T.newPage(name);
      await p.addInitScript({ content: SCRIPT });
      await p.goto(web.url + url);
      await p.waitForLoadState('load');
      const r = await p.evaluate(() => {
        // true: the web view's menu would open
        const menu = el => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }));
        const add = html => { const d = document.createElement('div'); d.innerHTML = html; document.body.appendChild(d); return d.firstElementChild; };
        const out = { body: menu(document.body), button: menu(add('<button>b</button>')), canvas: menu(add('<canvas></canvas>')), image: menu(add('<img alt="">')),
          checkbox: menu(add('<input type="checkbox">')), range: menu(add('<input type="range">')), off: menu(add('<div contenteditable="false">x</div>')),
          input: menu(add('<input>')), text: menu(add('<input type="text">')), password: menu(add('<input type="password">')), area: menu(add('<textarea></textarea>')),
          editable: menu(add('<div contenteditable="true"><b>x</b></div>').firstElementChild), word: menu(add('<div contenteditable>x</div>').firstChild) };
        // a page's own menu still gets the event untouched
        const own = add('<div>own</div>'); let seen = null;
        own.addEventListener('contextmenu', e => { seen = e.defaultPrevented; }); menu(own);
        out.own = seen;
        return out;
      });
      eq([r.body, r.button, r.canvas, r.image, r.checkbox, r.range, r.off], [false, false, false, false, false, false, false], 'no menu elsewhere');
      eq([r.input, r.text, r.password, r.area, r.editable, r.word], [true, true, true, true, true, true], 'typing fields keep copy and paste');
      eq(r.own, false, 'a page\'s own handler sees the event first');
      await p.context().close();
    });
  }

  await web.close(); await T.closeBrowser();
  process.exit(T.finish());
})().catch(e => { console.error(e); process.exit(1); });
