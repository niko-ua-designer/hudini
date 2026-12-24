// Compares this run's pictures with the accepted ones (the baseline). The browser we already have reads the PNGs: no extra packages.
// Pictures from another computer differ in fonts, so the baseline stays local, in temp/check/baseline.
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('../../tests/node_modules/playwright');

const PIXEL_STEP = 3;        // a channel may differ this much (0–255) before the pixel counts as changed; the same shade one step lighter is about 5
const PIXELS_ALLOWED = 40;   // fewer changed pixels than this is noise

// Runs inside the page: changed pixels in red over the dimmed new picture
async function diffInPage([before, after, step]){
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const [a, b] = await Promise.all([load(before), load(after)]);
  const w = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
  const pixels = img => { const c = new OffscreenCanvas(w, h).getContext('2d'); c.drawImage(img, 0, 0); return c.getImageData(0, 0, w, h); };
  const p = pixels(a), q = pixels(b); let changed = 0;
  for(let i = 0; i < p.data.length; i += 4){
    const differs = [0, 1, 2, 3].some(n => Math.abs(p.data[i + n] - q.data[i + n]) > step);
    if(differs){ changed++; q.data.set([255, 40, 40, 255], i); }
    else for(let n = 0; n < 3; n++) q.data[i + n] *= 0.35;
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(q, 0, 0);
  return { changed, share: changed / (w * h), png: c.toDataURL('image/png') };
}

const dataUrl = file => 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
const pngs = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.png')) : [];

// → { changed: [{ file, pixels, share }], added: [file], same: number }
async function comparePictures(shotsDir, baselineDir, diffDir){
  const known = new Set(pngs(baselineDir)), out = { changed: [], added: [], same: 0 };
  fs.mkdirSync(diffDir, { recursive: true });
  const browser = await chromium.launch(), page = await browser.newPage();
  for(const file of pngs(shotsDir)){
    if(!known.has(file)){ out.added.push(file); continue; }
    const now = path.join(shotsDir, file), was = path.join(baselineDir, file);
    if(fs.readFileSync(now).equals(fs.readFileSync(was))){ out.same++; continue; }
    const d = await page.evaluate(diffInPage, [dataUrl(was), dataUrl(now), PIXEL_STEP]);
    if(d.changed <= PIXELS_ALLOWED){ out.same++; continue; }
    fs.writeFileSync(path.join(diffDir, file), Buffer.from(d.png.split(',')[1], 'base64'));
    out.changed.push({ file, pixels: d.changed, share: d.share });
  }
  await browser.close();
  return out;
}

module.exports = { comparePictures, pngs };
