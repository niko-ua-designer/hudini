// The report: report.html for eyes, result.json and a few printed lines for everything else.
'use strict';
const fs = require('fs'), path = require('path');
const { pngs } = require('./compare');

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const picture = (src, title) => `<figure><a href="${esc(src)}"><img loading="lazy" src="${esc(src)}"></a><figcaption>${esc(title)}</figcaption></figure>`;

const howMuch = c => c.share < 0.001 ? c.pixels + ' pixels' : (c.share * 100).toFixed(1) + '%';

function screenTable(numbers){
  const rows = Object.entries(numbers).map(([road, n]) => `<tr><td>${road}<td>${n.seconds} s<td>${n.fps} (slowest second ${n.slowestSecondFps})<td>${n.longestFreezeMs} ms<td>${n.delayMs} ms (95%: ${n.delay95Ms}; start ${n.delayFirstQuarterMs}, end ${n.delayLastQuarterMs})<td>${n.soundPlayingPercent}%<td>${n.longestSilenceMs} ms`);
  return `<table><tr><th>Road<th>Time<th>Pictures a second<th>Longest freeze<th>Delay<th>Sound playing<th>Longest silence</tr>${rows.join('')}</table>`;
}

function html(r, dirs){
  const changed = r.pictures.changed.map(c => `<h3>${esc(c.file)}: ${howMuch(c)} changed</h3><div class="row">${picture('../baseline/' + c.file, 'before')}${picture('shots/' + c.file, 'after')}${picture('diff/' + c.file, 'what changed')}</div>`);
  const flags = r.flags.map(f => `<tr class="${f.isNew ? 'new' : ''}"><td>${f.isNew ? 'new' : 'known'}<td>${f.kind}<td>${esc(f.lang)}<td>${esc(f.windows.join(', '))}<td>${esc(f.text)}<td>${esc(f.where)}`);
  const byWindow = Map.groupBy(pngs(dirs.shots), f => f.split('.')[0]);
  const windows = [...byWindow].map(([name, files]) => `<h3>${esc(name)}</h3><div class="row">${files.map(f => picture('shots/' + f, f.split('.')[1])).join('')}</div>`);
  const moments = pngs(dirs.stream).map(f => picture('stream/' + f, f.replace('.png', '')));
  return `<!DOCTYPE html><meta charset="utf-8"><title>Hudini check</title><style>
    body{font:15px/1.5 system-ui;background:#15171d;color:#e8e8ee;margin:24px;max-width:1800px} h1 b{color:${r.ok ? '#5ddc8b' : '#ff6b6b'}} a{color:#a78bfa}
    .row{display:grid;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:12px} figure{margin:0} img{width:100%;border:1px solid #333} figcaption{color:#9a9aa8}
    table{border-collapse:collapse;margin:8px 0} td,th{border:1px solid #333;padding:4px 10px;text-align:left} .new{background:#4a2530} .bad{color:#ff8b8b} summary{cursor:pointer;font-size:20px;margin:16px 0}</style>
    <h1>Hudini check: <b>${r.ok ? 'passed' : 'failed'}</b></h1><p>${esc(r.commit)} · ${esc(r.date)} · ${r.minutes} min · ${r.passed} checks passed, ${r.failed.length} failed</p>
    ${r.failed.length ? `<h2>Failed</h2><ul>${r.failed.map(f => `<li class="bad">${esc(f)}`).join('')}</ul>` : ''}
    ${r.screen ? '<h2>Screen share</h2>' + screenTable(r.screen) : ''}
    <h2>Changed pictures: ${changed.length}</h2>${r.pictures.added.length ? `<p>Not in the baseline yet: ${r.pictures.added.length}</p>` : ''}${changed.join('')}
    <details ${r.flags.some(f => f.isNew) ? 'open' : ''}><summary>Text flags: ${r.flags.length}, new ${r.flags.filter(f => f.isNew).length}</summary><table>${flags.join('')}</table></details>
    <details><summary>The stream, moment by moment</summary><div class="row">${moments.join('')}</div></details>
    <details><summary>Every window in every language</summary>${windows.join('')}</details>`;
}

// What an agent reads: only what needs attention
function summary(r, dir){
  const fresh = r.flags.filter(f => f.isNew), line = f => `  ${f.kind} ${f.lang} [${f.windows.slice(0, 3).join(', ')}] ${f.where}: ${f.text}`;
  return [`${r.ok ? 'PASSED' : 'FAILED'}: ${r.passed} checks passed, ${r.failed.length} failed, ${r.minutes} min`, ...r.failed.map(f => '  ✗ ' + f),
    ...(r.screen ? Object.entries(r.screen).map(([road, n]) => `Screen share, ${road}: ${n.seconds} s, ${n.fps} fps, longest freeze ${n.longestFreezeMs} ms, delay ${n.delayMs} ms, sound ${n.soundPlayingPercent}%, longest silence ${n.longestSilenceMs} ms`) : []),
    `Pictures: ${r.pictures.changed.length} changed, ${r.pictures.added.length} without a baseline, ${r.pictures.same} the same`,
    ...r.pictures.changed.slice(0, 40).map(c => `  ${c.file} ${howMuch(c)}`),
    `Text flags: ${fresh.length} new, ${r.flags.length - fresh.length} known`, ...fresh.slice(0, 40).map(line), ...(fresh.length > 40 ? [`  … ${fresh.length - 40} more in result.json`] : []),
    'Report: ' + path.join(dir, 'report.html')].join('\n');
}

function writeReport(result, dirs){
  fs.writeFileSync(path.join(dirs.last, 'result.json'), JSON.stringify(result, null, 1));
  fs.writeFileSync(path.join(dirs.last, 'report.html'), html(result, dirs));
  return summary(result, dirs.last);
}

module.exports = { writeReport };
