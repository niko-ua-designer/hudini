// Вкладка «Розыгрыш», строка «Что разыгрываем»: список призов и шансов (у кейса ещё редкость и «Перекрут»).

// приз выбыл. Пока он крутится, список об этом молчит: иначе итог виден раньше, чем на стриме
function prizeGone(G, p){ return !!p.out && !(giveBusy(G) && p.n===(pickOf(G)?.prize || wonName(G))); }
function returnPrizes(G){ for(const p of G.type==='case' ? G.items : G.prizes) delete p.out; }
// сумма шансов тех призов, что участвуют
function prizeTotal(G){ return prizesOf(G).reduce((a,p)=>a+(p.sp && G.kind!=='second' || prizeGone(G, p) ? 0 : p.w), 0); }
const gEl=(tag, cls, attrs)=>{ const n=document.createElement(tag); if(cls) n.className=cls; if(attrs) for(const [k,v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
function prizeRow(G, i){
  const p=prizesOf(G)[i], isCase=G.type==='case';
  const row=gEl('div', 'g-prize'+(isCase ? ' g-case' : ''), { 'data-i':i });
  const c=isCase ? gEl('i', 'g-gem') : gEl('input', 'k-swatch', { type:'color', 'data-f':'c', title:'Цвет' });
  const n=gEl('input', 'k-inp', { type:'text', maxlength:40, 'data-f':'n', placeholder:trp(p.sp ? 'Перекрут' : 'Приз'), 'data-i18n-skip':'' });   // название пишет модератор: его не переводим
  if(p.sp) n.title=trp('Карточка «Перекрут»: выпала — лента крутится ещё раз');
  const box=gEl('label', 'k-inp g-pct'), w=gEl('input', '', { type:'number', min:0, max:isCase ? 100 : 1000, step:'any', 'data-f':'w', title:'Шанс, %' }), suf=gEl('em', 'k-suf'); suf.textContent='%'; box.append(w, suf);
  const del=gEl('button', 'k-x k-del', { type:'button', 'data-act':'del', title:'Убрать приз' }); del.textContent='✕';
  row.append(c, n, box);
  if(G.type!=='roulette') row.appendChild(gEl('button', 'k-x g-img', { type:'button', 'data-act':'img', title:'Картинка приза' }));
  else if(toysOn(G)) row.appendChild(gEl('button', 'k-x g-img g-toy', { type:'button', title:'Моделька приза' }));
  row.appendChild(del);
  if(isCase && !p.sp){
    const r=gEl('select', 'k-inp g-rar', { 'data-f':'r', title:'Редкость' });
    RARITY_NAME.forEach((name,k)=>{ const o=new Option(name, k); o.style.color=RARITY7[k]; r.appendChild(o); });
    row.appendChild(r);
  }
  row.appendChild(gEl('em', 'g-real'));
  return row;
}
function renderPrizes(G){
  const list=prizesOf(G), total=prizeTotal(G), off=Math.abs(total-100)>=0.01, box=$('gPrizes');
  const sig=[G.id, G.type, toysOn(G), list.length, list.map(p=>p.sp?1:0).join('')].join('|');
  if(box._sig!==sig && !(box.contains(document.activeElement) && box._el===G.id)){
    box._sig=sig; box._el=G.id; box.replaceChildren(...list.map((_, i)=>prizeRow(G, i)));
  }
  [...box.children].forEach((row, i)=>{
    const p=list[i]; if(!p) return;
    const unused=!!p.sp && G.kind!=='second' || prizeGone(G, p);
    row.classList.toggle('unused', unused);
    const c=row.querySelector('.k-swatch'); if(c) setField(c, p.c);
    const gem=row.querySelector('.g-gem'); if(gem) gem.style.background=p.sp ? '#35d0ff' : RARITY7[p.r];
    const name=row.querySelector('[data-f=n]'); setField(name, p.n); if(!p.sp) name.title=p.n;   // длинное название в поле не помещается
    setField(row.querySelector('[data-f=w]'), String(p.w));
    const r=row.querySelector('[data-f=r]'); if(r) setField(r, String(p.r));
    const img=row.querySelector('.g-img:not(.g-toy)');
    if(img){
      const url=p.img ? resolveSrc(p.img) : '';
      if(img.dataset.src!==(url||'')){ img.dataset.src=url||''; img.replaceChildren(); if(url){ const im=gEl('img'); im.alt=''; im.src=url; img.appendChild(im); } else img.textContent='🖼'; }
      else if(!url && !img.firstChild) img.textContent='🖼';
    }
    const real=row.querySelector('.g-real'), pct=off && total>0 && p.w>0 && !unused ? p.w/total*100 : null;
    rafText(real, pct==null ? '' : `выпадет: ${pct.toFixed(pct<10 ? 1 : 0)}%`); real.hidden=pct==null;
  });
  const sum=$('gSum'); rafText(sum, `Всего: ${+total.toFixed(2)}%`); sum.classList.toggle('warn', off);
  $('gFix').hidden=!off || !total;
  $('gSumNote').hidden=!off || !total;
}

function initPrizes(){
  const click=(id, fn)=>{ $(id).onclick=fn; };
  const listOf=G=>G.type==='case' ? G.items : G.prizes;
  click('gAdd', ()=>actG(G=>{
    if(G.type==='case'){ if(G.items.length<40) G.items.push({ n:sT('Предмет'), r:2, p:0, img:'' }); }
    else if(G.prizes.length<ROU_MAX) G.prizes.push({ n:sT('Приз')+' '+(G.prizes.length+1), w:10, c:ROU_COLORS[G.prizes.length%ROU_COLORS.length], note:'' });
  }));
  const spread=(G, share)=>{ const key=G.type==='case' ? 'p' : 'w', used=listOf(G).filter(it=>(!it.sp || G.kind==='second') && !prizeGone(G, it)); for(const it of used) it[key]=Math.min(100, Math.round(share(it, used, key)*100)/100); };
  click('gEven', ()=>actG(G=>spread(G, (it, used)=>100/used.length)));
  click('gFix', ()=>actG(G=>{ const total=prizeTotal(G); if(total>0) spread(G, (it, used, key)=>it[key]/total*100); }));
  $('gPrizes').addEventListener('change', e=>{
    const row=e.target.closest('.g-prize'), f=e.target.dataset.f; if(!row || !f) return; const i=+row.dataset.i, val=e.target.value;
    actG(G=>{
      const it=listOf(G)[i]; if(!it) return;
      if(f==='n') it.n=val.slice(0,40);
      else if(f==='r') it.r=Math.round(num(val,2,0,6));
      else if(f==='c') it.c=hex(val, it.c);
      else if(G.type==='case') it.p=num(val,0,0,100); else it.w=num(val,1,0,1000);
    });
    e.target.blur?.(); renderGive();
  });
  $('gPrizes').addEventListener('click', e=>{
    const b=e.target.closest('button[data-act]'), row=e.target.closest('.g-prize'); if(!b || !row) return; const i=+row.dataset.i;
    if(b.dataset.act==='del') actG(G=>{ listOf(G).splice(i,1); });
    else giveUpload({ k:'item', i }, 'image/*');
  });
  const imageDrop=e=>giveCurrent() && (giveCurrent().type!=='roulette' || toysOn(giveCurrent())) ? e.target.closest('.g-prize') : null;
  $('gPrizes').addEventListener('dragover', e=>{ if(imageDrop(e)) e.preventDefault(); });
  $('gPrizes').addEventListener('drop', e=>{ const row=imageDrop(e), f=e.dataTransfer?.files?.[0], G=giveCurrent(); if(!row || !G || !f || !f.type.startsWith('image/')) return; e.preventDefault(); giveSetFile(f, { k:'item', i:+row.dataset.i, id:G.id }); });
  bindG('gKind', (el,f)=>{ el.kind=f.value; if(el.kind==='second') addRespin(el); }, 'change');
  click('gSp', ()=>actG(addRespin));
  bindG('gPrize', (el,f)=>{ if(el.keep) el.keep.prize=f.value.slice(0,120); else el.prize=f.value.slice(0,120); syncCard(el); });
  click('gPimg', ()=>giveUpload({ k:'pimg' }, 'image/*'));
  click('gPimgDel', ()=>actG(el=>{ unPrize(el); el.pimg=''; syncCard(el); }));
}
function addRespin(el){ if(el.items.length<40 && !el.items.some(it=>it.sp)) el.items.push({ n:sT('Перекрут'), r:2, p:10, img:'', sp:1 }); }
