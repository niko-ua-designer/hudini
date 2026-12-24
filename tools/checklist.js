// Чек-лист релиза: одна HTML-страница из файла данных.
//   node tools/checklist.js notes/checks/rc3.json   ->  temp/checklist/rc3.html
//
// Файл данных: { release, title, intro, changelog: ["1.2.0-rc.3"],
//   groups: [{ name, items: [{ id, title, how?, options? }] }] }
// id не меняй после выдачи страницы: по нему хранятся отметки.
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// Короткий постоянный id строки из списка изменений: по её тексту.
function textId(text) {
  let hash = 5381;
  for (const char of text) hash = (hash * 33 + char.codePointAt(0)) >>> 0;
  return 'log-' + hash.toString(36);
}

// Русские пункты одной версии из CHANGELOG.md.
function changelogItems(changelog, version) {
  const section = changelog.split(/^## /m).find(part => part.startsWith(version + '\n'));
  if (!section) throw new Error('Нет раздела в CHANGELOG.md: ' + version);
  const russian = (section.split(/^\*\*RU\*\*$/m)[1] || '').split(/^\*\*[A-Z]{2}\*\*$/m)[0];
  return russian.split('\n')
    .filter(line => line.startsWith('- '))
    .map(line => ({ id: textId(line.slice(2)), title: line.slice(2) }));
}

function allGroups(data) {
  const changelog = read('CHANGELOG.md');
  const fromLog = (data.changelog || []).map(version => ({
    name: 'Всё из списка изменений ' + version,
    closed: true,
    items: changelogItems(changelog, version),
  }));
  const groups = [...data.groups, ...fromLog];
  const ids = groups.flatMap(group => group.items.map(item => item.id));
  const twice = ids.find((id, i) => !id || ids.indexOf(id) !== i);
  if (twice !== undefined) throw new Error('Пустой или повторный id: ' + twice);
  return groups;
}

// Цвета и скругления берём из общего набора программы.
const colours = () => read('web/shared/kit.css').match(/^:root\{[^}]*\}/m)[0].replace(/\s*--k-chevron:[^\n]*/, '');

const style = `
*{box-sizing:border-box}
body{margin:0;background:var(--k-bg);color:var(--k-text);font:14px/1.45 var(--k-font);color-scheme:dark}
header{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;gap:var(--k-s2) var(--k-s3);align-items:center;padding:10px 16px;background:var(--k-panel);border-bottom:1px solid var(--k-line)}
h1{margin:0;font-size:16px}
#count{color:var(--k-muted);margin-right:auto}
main{max-width:860px;margin:0 auto;padding:16px}
.intro{color:var(--k-soft);margin:0 0 16px}
summary{cursor:pointer;font-weight:700;font-size:15px;padding:8px 0}
summary span{color:var(--k-muted);font-weight:400;font-size:12px;margin-left:8px}
.item{background:var(--k-panel);border:1px solid var(--k-line);border-radius:var(--k-r-card);padding:12px;margin:0 0 8px}
.item.bad{border-color:var(--k-bad)}
.item.good{border-color:#2ecc7166}
.title{font-weight:600}
.how{color:var(--k-muted);font-size:13px;margin-top:2px}
.row{display:flex;flex-wrap:wrap;gap:var(--k-s2);margin-top:10px}
.row .gap{width:var(--k-s3)}
button,.file{height:var(--k-h);padding:0 var(--k-s3);border:1px solid var(--k-line);border-radius:var(--k-r);background:var(--k-panel2);color:var(--k-text);font:inherit;font-size:13px;cursor:pointer;display:inline-flex;align-items:center}
button:hover,.file:hover{border-color:var(--k-acc)}
button.primary{background:var(--k-acc-btn);border-color:var(--k-acc-btn);color:#fff;font-weight:600}
button[aria-pressed=true]{background:var(--k-sel-bg);border-color:var(--k-acc);font-weight:600}
button[aria-pressed=true][data-value="работает"]{background:#2ecc7126;border-color:var(--k-ok)}
button[aria-pressed=true][data-value="не так"]{background:#ff4d5e26;border-color:var(--k-bad)}
.options button{height:auto;min-height:var(--k-h);padding-block:5px;text-align:left}
textarea{display:block;width:100%;min-height:36px;margin-top:8px;padding:7px 10px;border:1px solid var(--k-line);border-radius:var(--k-r);background:var(--k-panel2);color:var(--k-text);font:inherit;font-size:13px;resize:vertical;field-sizing:content}
textarea:focus{outline:none;border-color:var(--k-acc)}
`;

// Эта функция целиком уходит в страницу и работает в браузере.
function page(release, groups) {
  const storeKey = 'hudini-checklist-' + release;
  const marks = JSON.parse(localStorage.getItem(storeKey) || '{}');
  const items = groups.flatMap(group => group.items.map(item => ({ ...item, group: group.name })));

  const element = (tag, props, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const markOf = id => marks[id] || (marks[id] = {});

  function save() {
    localStorage.setItem(storeKey, JSON.stringify(marks));
    refresh();
  }

  // Ряд кнопок, где выбрана не больше одной; повторный клик снимает выбор.
  const choices = (id, field, values) => values.map(value => {
    const button = element('button', { type: 'button', textContent: value });
    Object.assign(button.dataset, { id, field, value });
    button.onclick = () => {
      const mark = markOf(id);
      mark[field] = mark[field] === value ? '' : value;
      save();
    };
    return button;
  });

  function card(item) {
    const note = element('textarea', { placeholder: 'Замечание', rows: 1 });
    note.dataset.id = item.id;
    note.oninput = () => { markOf(item.id).note = note.value; save(); };

    const box = element('div', { className: 'item', id: item.id }, element('div', { className: 'title', textContent: item.title }));
    if (item.how) box.append(element('div', { className: 'how', textContent: item.how }));
    if (item.options) box.append(element('div', { className: 'row options' }, ...choices(item.id, 'answer', item.options)));
    box.append(
      element('div', { className: 'row' },
        ...choices(item.id, 'check', ['работает', 'не так']),
        element('span', { className: 'gap' }),
        ...choices(item.id, 'take', ['берём', 'не берём'])),
      note);
    return box;
  }

  const isMarked = item => {
    const mark = marks[item.id] || {};
    return Boolean(mark.check || mark.take || mark.answer || mark.note);
  };

  function refresh() {
    for (const button of document.querySelectorAll('button[data-id]')) {
      const { id, field, value } = button.dataset;
      button.setAttribute('aria-pressed', marks[id]?.[field] === value);
    }
    for (const box of document.querySelectorAll('.item')) {
      box.classList.toggle('good', marks[box.id]?.check === 'работает');
      box.classList.toggle('bad', marks[box.id]?.check === 'не так');
    }
    for (const note of document.querySelectorAll('textarea')) {
      if (note !== document.activeElement) note.value = marks[note.dataset.id]?.note || '';
    }
    for (const group of document.querySelectorAll('details')) {
      const own = items.filter(item => item.group === group.dataset.name);
      group.querySelector('summary span').textContent = own.filter(isMarked).length + ' из ' + own.length;
    }
    const bad = items.filter(item => marks[item.id]?.check === 'не так').length;
    document.getElementById('count').textContent =
      `отмечено ${items.filter(isMarked).length} из ${items.length}` + (bad ? `, не так: ${bad}` : '');
  }

  // Один файл со всеми пунктами: читается без самой страницы.
  function exportFile() {
    const data = {
      release,
      saved: new Date().toLocaleString('sv-SE'),
      items: items.map(({ id, group, title }) => ({ id, group, title, check: '', take: '', answer: '', note: '', ...marks[id] })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    element('a', { href: url, download: `hudini-check-${release}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.release !== release) throw new Error('это файл другого релиза: ' + data.release);
      for (const { id, check, take, answer, note } of data.items) {
        if (check || take || answer || note) marks[id] = { check, take, answer, note };
      }
      save();
    } catch (error) {
      alert('Не получилось загрузить: ' + error.message);
    }
    event.target.value = '';
  }

  for (const group of groups) {
    const box = element('details', { open: !group.closed },
      element('summary', {}, group.name, element('span')),
      ...group.items.map(card));
    box.dataset.name = group.name;
    document.querySelector('main').append(box);
  }
  document.getElementById('export').onclick = exportFile;
  document.getElementById('import').onchange = importFile;
  refresh();
}

const escapeHtml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inScript = value => JSON.stringify(value).replace(/</g, '\\u003c');

function html(data) {
  return `<!doctype html>
<html lang="ru">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(data.title)}</title>
<style>
${colours()}${style}</style>
<header>
<h1>${escapeHtml(data.title)}</h1>
<span id="count"></span>
<label class="file">Загрузить файл<input id="import" type="file" accept=".json" hidden></label>
<button id="export" type="button" class="primary">Выгрузить файл</button>
</header>
<main><p class="intro">${escapeHtml(data.intro || '')}</p></main>
<script>
(${page})(${inScript(data.release)}, ${inScript(allGroups(data))});
</script>
</html>
`;
}

const source = process.argv[2];
if (!source) {
  console.error('Нужен файл данных: node tools/checklist.js notes/checks/rc3.json');
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(source, 'utf8'));
const target = path.join(root, 'temp/checklist', data.release + '.html');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, html(data));
console.log(target);
