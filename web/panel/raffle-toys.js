// Вкладка «Розыгрыш»: моделька приза в объёмном виде. Кнопка с картинкой у приза, по ней под призом раскрываются плитки.
// Пока модельку не выбрали, она подбирается по названию приза и в элемент не пишется.

const VIEWS_3D=['reel','case','capsule'];   // у этих видов есть объёмная машина
const toysOn=G=>VIEWS_3D.includes(viewOf(G)) && G.d3;
let gToySheet=null;   // плитки; строка приза может пересобраться вместе с ними, поэтому ссылка здесь
let gToyFor='';   // у какого приза открыты плитки: '' закрыты, 'one' у «Одного приза», иначе номер в списке
const toyList=G=>G.type==='case' ? G.items : G.prizes;
const toyPrize=(G, i)=>i==='one' ? { n:G.prize, m:G.pm, img:G.pimg } : toyList(G)[i];

// Своя картинка приза на стриме стоит в рамке. Плитка OWN её загружает, а если картинка уже есть, возвращает вместо модельки.
const OWN='own';
const toyPressed=p=>p.m || (p.img ? OWN : '');

// картинка на кнопке: своя картинка приза, если модельку не выбрали, иначе моделька
function paintToy(b, p){
  const key=window.Giveaway3D.toyOf(p.m, p.n), src=!p.m && p.img && resolveSrc(p.img) || Giveaway3D.toyPicture(key);
  if(b._src!==src){ b._src=src; const im=gEl('img'); im.alt=''; im.src=src; b.replaceChildren(im); }
}
function toyTile(key, name, src){
  const b=gEl('button', 'k-tile', { type:'button', 'data-m':key }), text=gEl('span'); text.textContent=name;
  if(src){ const im=gEl('img'); im.alt=''; im.src=src; b.append(im); } else { const ico=gEl('span', 'k-ti'); ico.textContent='✨'; b.append(ico); }
  b.append(text); return b;
}
function renderToys(G){
  const on=toysOn(G), one=$('gToy'), sheet=gToySheet, rows=[...$('gPrizes').children];
  one.hidden=!on || !namesMode(G);
  if(on && !window.Giveaway?.toysReady()) window.Giveaway?.loadToys().then(renderGive);
  const ready=on && window.Giveaway?.toysReady();
  if(ready) for(const [b, p] of [[one, toyPrize(G, 'one')], ...rows.map((row, i)=>[row.querySelector('.g-toy'), toyList(G)[i]])]) if(b && p) paintToy(b, p);
  const open=ready && gToyFor!=='' && (gToyFor==='one')===namesMode(G) ? toyPrize(G, gToyFor) : null;
  if(!open) gToyFor='';
  one.setAttribute('aria-expanded', String(!!open && gToyFor==='one')); rows.forEach((row, i)=>row.querySelector('.g-toy')?.setAttribute('aria-expanded', String(!!open && gToyFor===i)));
  sheet.hidden=!open; if(!open) return;
  if(!sheet.children.length) sheet.append(toyTile('', 'По названию'), toyTile(OWN, 'Своя картинка', Giveaway3D.toyPicture('frame')), ...Object.entries(Giveaway3D.TOYS).map(([key, [name]])=>toyTile(key, name, Giveaway3D.toyPicture(key))));
  for(const b of sheet.children) b.setAttribute('aria-pressed', String(b.dataset.m===toyPressed(open)));
  if(gToyFor!=='one'){ if(sheet.parentElement!==rows[gToyFor]) rows[gToyFor].append(sheet); }
  else if(one.parentElement.nextElementSibling!==sheet) one.parentElement.after(sheet);
}
function pickToy(i, key){
  const G=giveCurrent(); if(!G) return;
  if(key===OWN && !toyPrize(G, i).img) return giveUpload(i==='one' ? { k:'pimg' } : { k:'item', i }, 'image/*');
  actG(G=>{
    const m=key===OWN ? '' : key;
    if(i==='one'){ G.pm=m; if(!key){ G.pimg=''; syncCard(G); } return; }
    const p=toyList(G)[i]; if(m) p.m=m; else delete p.m;
    if(!key) delete p.img;
  });
}
function initToys(){
  gToySheet=$('gToys');
  const toggle=i=>{ gToyFor=gToyFor===i ? '' : i; renderGive(); };
  $('gToy').onclick=()=>toggle('one');
  $('gPrizes').addEventListener('click', e=>{ const b=e.target.closest('.g-toy'); if(b) toggle(+b.closest('.g-prize').dataset.i); });
  gToySheet.addEventListener('click', e=>{
    const b=e.target.closest('[data-m]'), i=gToyFor; if(!b || i==='') return;
    toggle(i); pickToy(i, b.dataset.m);
  });
}
