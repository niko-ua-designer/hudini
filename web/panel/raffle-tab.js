// Вкладка «Розыгрыш»: четыре строки настроек «что: значение». Низ с кнопками: raffle-run.js, участники и победители:
// raffle-people.js, призы: raffle-prizes.js.

function giveName(el){
  const v=viewOf(el), t=el[titleKey(el)];
  let s=GIVE_VIEW[v].name+(t ? ' · '+t : '');
  if(el.type==='raffle'){
    const state_={ idle:'', collect:'сбор', closed:'сбор закрыт', spin:rafPrizeSpin(el) ? el.segs[el.win].n : el.winner||'крутим' }[el.phase];
    if(state_) s+=' · '+state_;
    if(el.source==='chat') s+=' · 👥 '+el.n;
  } else if(giveBusy(el)) s+=el.type==='case' ? ' · открывается' : ' · крутится';
  return s;
}
// текст и значения меняем, только когда они другие: перевод и значки переписывают узел после этого
function rafText(n, t){ if(n._t!==t){ n._t=t; n.textContent=t; } }
const press=(box, v)=>{ for(const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v===v)); };
const hhmm=t=>new Date(t).toLocaleTimeString(uiLocale(),{ hour:'2-digit', minute:'2-digit' });
const mmss=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;

// ---------- строки «что: значение» ----------
// значение строки: надписи переводим сами, чтобы ник, приз и слово остались как есть
const summary=(id, parts)=>{ const s=parts.filter(Boolean).join(' · '); rafText($(id), s.charAt(0).toUpperCase()+s.slice(1)); };
function renderSummaries(G, S, C){
  summary('gSumWhat', namesMode(G) ? [(G.keep||G).prize || trp('Приз не указан')] : [`${trp('Призов:')} ${prizesOf(G).length}`]);
  summary('gSumWho', G.source==='chat' ? [trp('Из чата'), C.entry==='any' ? trp('любое сообщение') : C.kw, `${C.secs||120} ${trp('сек')}`]
    : G.source==='list' ? [trp('Список'), `${trp('Участников:')} ${G.people.length}`]
    : [trp('Один ник'), $('gNick').value.trim() || trp('не указан')]);
  summary('gSumView', [trp(GIVE_VIEW[viewOf(G)].name), S.hidden && G.type!=='case' ? trp('скрыт') : '']);
  const ownSound=winSound(G) || G.type==='case' && Object.keys(G.snd).length;
  summary('gSumFin', [G.hideAfter ? `${trp('Держать')} ${G.hideAfter} ${trp('сек')}` : trp('Пока не скрою'),
    G.fxc ? trp('конфетти') : '', ownSound ? trp('свой звук') : '', G.vfx ? trp('видео') : '']);
}
function renderWhat(G){
  press($('gMode'), G.mode);
  const own=G.keep || G; setField($('gPrize'), own.prize); $('gPimgDel').hidden=!own.pimg;
  if(!namesMode(G)) renderPrizes(G);
  if(!namesMode(G)){
    $('gPOnce').checked=G.pOnce; setField($('gFlow'), G.flow==='all' && !G.pOnce ? 'prize' : G.flow);
    $('gFlow').querySelector('[value=all]').disabled=!G.pOnce;
  }
  $('gPBack').hidden=namesMode(G) || !prizesOf(G).some(p=>p.out);
  $('gSp').hidden=namesMode(G) || G.type!=='case' || G.kind!=='second' || G.items.some(it=>it.sp);
}
function renderWho(G, C){
  press($('gSrc'), G.source);
  rafText($('gMore1Sum'), G.source==='chat' ? 'подписчики, шанс x2, автокрутка' : 'запуск зрителями');
  if(G.source==='chat'){
    setField($('gKw'), C.kw); $('gKw').placeholder=cmdWord('!участвую', streamLang()); $('gKwRow').hidden=C.entry!=='word';
    setField($('gSecs'), String(C.secs||120));
    press($('gEntry'), C.entry); $('gSubs').checked=C.subs; $('gSubx2').checked=C.subx2; $('gAuto').checked=C.auto;
    $('gResume').hidden=giveBusy(G) || collecting(G) || !chatEntries();
    return;
  }
  if(G.source==='list'){
    setField($('gPeople'), peopleText(G.people));
    rafText($('gPeopleN'), `Участников: ${G.people.length} / ${ROU_PEOPLE}`+(G.used.length ? ` · выбыло: ${G.used.length}` : ''));
    $('gFull').hidden=G.people.length<ROU_PEOPLE;
    $('gOnce').checked=G.once; $('gBack').hidden=!G.used.length;
  }
  press($('gVwTab'), gVwTab);
  $('gCOn').checked=G.cOn; $('gCWord').placeholder=cmdWord('!крутить', streamLang()); setField($('gCWord'), G.cWord); setField($('gCWho'), G.cWho); setField($('gCMode'), G.cMode); setField($('gCCd'), String(G.cCd)); setField($('gCLim'), String(G.cLim));
  $('gROn').checked=G.rOn; setField($('gRId'), G.rId); $('gRClear').hidden=!G.rId; $('gROne').checked=G.rOne; setField($('gRWord'), G.rWord);
  setField($('gRMode'), G.rMode); setField($('gRCd'), String(G.rCd)); setField($('gRLim'), String(G.rLim));
  renderSkip();
}
function renderView(G, S){
  $('gShown').checked=!S.hidden;
  press($('gViews'), viewOf(G));
  const title=$('gTitle'); title.maxLength=G.type==='case' ? 40 : G.type==='roulette' ? 30 : 80;
  setField(title, G[titleKey(G)]||'');
  if(G.type==='case'){
    setField($('gKind'), G.kind);
    setField($('gCaseColor'), G.cc); $('gLogoDel').hidden=!G.logo;
    setField($('gUhh'), G.uhhText); setField($('gUp'), G.upText);
    renderCaseSounds(G);
  } else setField($('gAccent'), G.accent);
  $('g3d').checked=G.d3;
  if(G.type==='raffle'){ setField($('gCard'), G.card); $('gTicks').checked=G.ticks; }
  setField($('gFont'), G.font); setField($('gColor'), G.color); setField($('gVol'), String(G.vol)); HudiniKit.fill($('gVol'));
  rafText($('gMore3Sum'), G.type==='case' ? 'шрифт, цвета, громкость, звуки кейса' : 'шрифт, цвета, громкость');
}
// «держать итог»: сохранённое время не из списка остаётся своим пунктом
function setHold(sec){
  const box=$('gHide'), v=String(sec);
  if(![...box.options].some(o=>o.value===v)) box.add(new Option(`${v} сек`, v));
  setField(box, v);
}
function renderResult(G, C){
  setHold(G.hideAfter);
  $('gFxc').checked=G.fxc;
  const snd=winSound(G);
  rafText($('gSnd'), snd ? '✓ Свой звук выбран' : '📁 Выбрать файл'); $('gSndDel').hidden=!snd; $('gSndPlay').hidden=!snd;
  rafText($('gVfx'), G.vfx ? '✓ Видео выбрано' : '🎞 Выбрать файл'); $('gVfxDel').hidden=!G.vfx;
  $('gKeyBox').hidden=!G.vfx; $('gKey').checked=G.key; $('gKeyRow').hidden=!G.key; setField($('gKc'), G.kc); setField($('gKsim'), String(G.ksim)); HudiniKit.fill($('gKsim'));
  setField($('gConfirm'), String(C.confirm));
  if(G.type!=='case'){ $('gWho').checked=G.who; $('gOdds').checked=G.odds; }
}

// ---------- вся вкладка ----------
function renderGive(){
  if(!$('gRoot') || $('gRoot').hidden) return;   // вкладка закрыта: нарисуется, когда её откроют
  const G=giveCurrent();
  $('gEmpty').hidden=!!G; $('gBody').hidden=!G; $('gFoot').hidden=!G; $('gStatus').hidden=!G;
  $('gOld').hidden=!G || !oldPanelBreaks(G) || !oldPanelHere();
  if(!G) return;
  fillFonts();
  const c=raf(), S=stageOf(G);
  const C=c || sanitizeEl({ ...raffleDefaults(), id:'raffle' });   // настройки сбора, пока ленты ещё нет
  // data-gshow: что показывать при этом виде, источнике и режиме
  const tags=new Set(['v-'+viewOf(G), 'src-'+G.source, namesMode(G) ? 'names' : 'prize']);
  for(const n of $('gRoot').querySelectorAll('[data-gshow]')) n.hidden=!n.dataset.gshow.split(' ').every(g=>g.split(',').some(t=>tags.has(t)));
  // несколько самостоятельных розыгрышей на экране: какой настраивается
  const mine=[...new Map(giveEls().filter(e=>!isParked(e)).map(giveTarget).map(e=>[e.id, e])).values()];
  $('gWhich').hidden=mine.length<2;
  if(mine.length>1){
    const sel=$('gWhichSel'), sig=mine.map(e=>e.id+giveName(e)).join();
    if(sel._sig!==sig){ sel._sig=sig; sel.replaceChildren(...mine.map(e=>new Option(giveName(e), e.id))); }
    setField(sel, G.id);
  }
  // пока крутится, не меняется ничего, что убрало бы прокрутку со стрима: вид, режим, откуда участники
  for(const [box, cur] of [['gViews', viewOf(G)], ['gSrc', G.source], ['gMode', G.mode]]) for(const b of $(box).children) b.disabled=giveBusy(G) && b.dataset.v!==cur;
  $('gChatOff').hidden=G.source!=='chat' || !!chatWs;
  renderWhat(G);
  renderToys(G);
  renderWho(G, C);
  renderView(G, S);
  renderResult(G, C);
  renderSummaries(G, S, C);
  renderRun(G);
  renderPeopleCard(G);
}
function renderSkip(){
  const b=$('gSkip'); if(!b) return;
  b.dataset.i18nSkip='';
  const t=rouSkipped.length ? rouSkipped.map(x=>`${new Date(x.t).toLocaleTimeString(uiLocale(),{hour:'2-digit',minute:'2-digit',second:'2-digit'})} ${x.u}: «${x.x}» — ${trp(x.why)}`).join('\n') : '—';
  if(b.textContent!==t) b.textContent=t;
}
function renderSeen(){
  const box=$('gRSeen'); box.dataset.i18nSkip=''; box.replaceChildren();
  if(!rouSeenRw.size){ const d=document.createElement('p'); d.className='k-hint'; d.textContent=trp('Пока ни одной награды с вводом текста не было. Получи её сам (или попроси друга), потом нажми кнопку снова.'); box.appendChild(d); return; }
  for(const [id, v] of [...rouSeenRw].reverse()){
    const b=document.createElement('button'); b.type='button'; b.className='k-btn k-multi'; b.dataset.rw=id;
    b.textContent=`${v.u}: «${v.x}» · ${id.slice(0,8)}…`; box.appendChild(b);
  }
}
function renderCaseSounds(G){
  const box=$('gSnds');
  if(!box.children.length) box.append(...CASE_SND.map(([k,n])=>{
    const r=gEl('div', 'k-row', { 'data-k':k }), l=gEl('span', 'k-grow'); l.textContent=n;
    const b=gEl('button', 'k-btn k-sm', { type:'button', 'data-act':'snd', title:'Выбрать файл' }), d=gEl('button', 'k-x k-del', { type:'button', 'data-act':'sdel', title:'Вернуть встроенный звук' }); d.textContent='🗑';
    r.append(l,b,d); return r;
  }));
  for(const r of box.children){ const k=r.dataset.k; rafText(r.querySelector('[data-act=snd]'), G.snd[k] ? '✓' : '📁'); r.querySelector('[data-act=sdel]').hidden=!G.snd[k]; }
}

// ---------- привязки ----------
let gVwTab='c';   // вкладка «запуск зрителями»: команда или награда
function actG(fn){ const G=giveCurrent(); if(!G) return; beginChange(); fn(G); commit(); }
// поле, которое меняет текущий вид; collector: поле сбора из чата, лежит в ленте
function bindG(id, apply, evt='input', collector=false){
  const f=$(id), target=()=>{ const G=giveCurrent(); return G && (collector ? ensureCollector(G) : G); };
  f.addEventListener(evt, ()=>{ if(!giveCurrent()) return; beginChange(); apply(target(), f); changed(); });
  f.addEventListener('change', ()=>{ if(giveCurrent()) commit(); });
}
let gFileFor=null;
function giveUpload(target, accept){ const G=giveCurrent(); if(!G) return; gFileFor={ ...target, id:G.id }; $('gFile').accept=accept; $('gFile').click(); }
async function giveSetFile(f, target){
  if(!f || !target || !byId(target.id)) return;
  try{
    showUpload(`Загрузка ${f.name}…`, 0);
    const blob=f.type.startsWith('image/') ? await shrinkImage(f) : f, src=await uploadBlob(blob, f.name), el=byId(target.id);
    if(el){
      beginChange();
      if(target.k==='logo') el.logo=src;
      else if(target.k==='csnd') el.snd={ ...el.snd, [target.s]:src };
      else if(target.k==='item'){ const list=el.type==='case' ? el.items : el.prizes; if(list[target.i]){ list[target.i].img=src; delete list[target.i].m; } }
      else if(target.k==='pimg'){ unPrize(el); el.pimg=src; el.pm=''; syncCard(el); }
      else if(target.k==='vfx') el.vfx=src;
      else setWinSound(el, src);
      commit();
    }
  }catch(err){ if(!err.shown) toast('Не загрузилось: '+(err.message||err)); }
  hideUpload();
}
// что разыгрываем: прежний итог был о другом и убирается
function setMode(G, v){
  removeResult(G); G.mode=v;
  if(G.type==='raffle' && v==='prize' && !G.prizes.length) G.prizes=defaultPrizes();
  syncCard(G);
}
// открыта одна строка, она запоминается
function initLines(){
  const lines=[...$('gRoot').querySelectorAll('details[data-step]')], open=lsGet('hudini.gline', '');
  for(const d of lines){
    d.open=d.dataset.step===open;
    // щелчок приходит раньше, чем строка открылась или закрылась
    d.querySelector('summary').addEventListener('click', ()=>{
      if(!d.open) for(const other of lines) if(other!==d) other.open=false;
      lsSet('hudini.gline', d.open ? '' : d.dataset.step);
    });
  }
}
function giveInit(){
  const click=(id, fn)=>{ $(id).onclick=fn; };
  const clickV=(id, fn)=>{ $(id).addEventListener('click', e=>{ const b=e.target.closest('button[data-v]'); if(b && !b.disabled) fn(b.dataset.v); }); };
  initLines();
  initRun();
  initPeople();
  initPrizes();
  initToys();
  clickV('gNew', v=>createGive(v));
  clickV('gViews', v=>switchView(v));
  $('gWhichSel').onchange=e=>{ const el=byId(e.target.value); if(el) giveShow(el); };
  clickV('gSrc', v=>actG(G=>{
    if(giveBusy(G)) return toast('Сначала дождись конца прокрутки');
    G.source=v; G.run=false;
    if(v==='one' && namesMode(G)){ setMode(G, 'prize'); toast('Одному нику выбирать не из кого: включено «Несколько призов»', 4000); }
    const c=raf();
    if(v==='chat' || !c) return;
    if(c===G){ if(G.phase!=='spin'){ G.phase='idle'; G.closeAt=0; } }
    else if(c.to===G.id){ stopCollect(c); c.to=''; const visible=!c.hidden; park(c); unpark(G, visible); }
  }));
  clickV('gMode', v=>actG(G=>{
    if(G.mode===v) return;
    if(giveBusy(G)) return toast('Сначала дождись конца прокрутки');
    setMode(G, v);
    if(v==='names' && G.source==='one') G.source=G.people.length ? 'list' : 'chat';
  }));
  // участники из чата
  bindG('gKw', (c,f)=>c.kw=f.value.slice(0,30), 'input', true);
  bindG('gSecs', (c,f)=>c.secs=Math.round(num(f.value,120,10,7200)), 'change', true);
  clickV('gEntry', v=>actG(G=>{ ensureCollector(G).entry=v; }));
  bindG('gSubs', (c,f)=>c.subs=f.checked, 'change', true);
  bindG('gSubx2', (c,f)=>c.subx2=f.checked, 'change', true);
  bindG('gAuto', (c,f)=>c.auto=f.checked, 'change', true);
  bindG('gConfirm', (c,f)=>c.confirm=Math.round(num(f.value,0,0,600)), 'input', true);
  // список и запуск зрителями
  $('gPeople').addEventListener('change', e=>actG(G=>{
    const list=parsePeople(e.target.value);
    if(list.over) toast(trp('В списке помещается не больше 200 ников. Не вошли:')+' '+list.over, 6000);
    G.people=[...list];
  }));
  bindG('gOnce', (el,f)=>el.once=f.checked, 'change');
  click('gBack', ()=>actG(el=>{ el.people=[...el.people, ...(el.used||[])].slice(0,ROU_PEOPLE); el.used=[]; }));
  clickV('gVwTab', v=>{ gVwTab=v; for(const n of $('gRoot').querySelectorAll('[data-gvw]')) n.hidden=n.dataset.gvw!==v; press($('gVwTab'), v); });
  bindG('gCOn', (el,f)=>el.cOn=f.checked, 'change');
  bindG('gCWord', (el,f)=>el.cWord=f.value.replace(/\s+/g,'').slice(0,24) || cmdWord('!крутить', streamLang()), 'change');
  bindG('gCWho', (el,f)=>el.cWho=['all','subs','mods'].includes(f.value) ? f.value : 'mods', 'change');
  bindG('gCMode', (el,f)=>el.cMode=f.value==='spin' ? 'spin' : 'add', 'change');
  bindG('gCCd', (el,f)=>el.cCd=Math.round(num(f.value,10,0,3600)));
  bindG('gCLim', (el,f)=>el.cLim=Math.round(num(f.value,1,0,99)));
  bindG('gROn', (el,f)=>el.rOn=f.checked, 'change');
  bindG('gROne', (el,f)=>el.rOne=f.checked, 'change');
  bindG('gRWord', (el,f)=>el.rWord=f.value.replace(/\s+/g,'').slice(0,24), 'change');
  bindG('gRMode', (el,f)=>el.rMode=f.value==='spin' ? 'spin' : 'add', 'change');
  bindG('gRCd', (el,f)=>el.rCd=Math.round(num(f.value,5,0,3600)));
  bindG('gRLim', (el,f)=>el.rLim=Math.round(num(f.value,0,0,99)));
  click('gRDetect', ()=>{ const b=$('gRSeen'); b.hidden=!b.hidden; if(!b.hidden) renderSeen(); });
  $('gRSeen').addEventListener('click', e=>{ const id=e.target.closest('button')?.dataset.rw; if(!id || !REWARD_RE.test(id)) return; actG(el=>{ el.rId=id; el.rOn=true; }); $('gRSeen').hidden=true; });
  click('gRClear', ()=>actG(el=>{ el.rId=''; el.rOn=false; }));
  bindG('gPOnce', (el,f)=>{ el.pOnce=f.checked; if(!f.checked){ el.run=false; returnPrizes(el); } }, 'change');
  bindG('gFlow', (el,f)=>{ el.flow=f.value; el.run=false; }, 'change');
  click('gPBack', ()=>actG(returnPrizes));
  click('gChatGo', ()=>{ const ch=curRoom()?.chat; if(ch) chatConnect(ch); else { showTab('chat'); $('chatChan').focus(); } renderGive(); });
  // вид и звук
  bindG('gFont', (el,f)=>el.font=f.value, 'change');
  bindG('g3d', (el,f)=>{ el.d3=f.checked; syncCard(el); }, 'change');
  bindG('gColor', (el,f)=>el.color=f.value);
  bindG('gAccent', (el,f)=>el.accent=f.value);
  bindG('gCard', (el,f)=>el.card=f.value);
  bindG('gCaseColor', (el,f)=>el.cc=f.value);
  bindG('gVol', (el,f)=>el.vol=Number(f.value));
  click('gLogo', ()=>giveUpload({ k:'logo' }, 'image/*')); click('gLogoDel', ()=>actG(el=>el.logo=''));
  // эффект победы
  click('gSnd', ()=>giveUpload({ k:'snd' }, 'audio/*')); click('gSndDel', ()=>actG(el=>setWinSound(el, '')));
  click('gSndPlay', ()=>{ const G=giveCurrent(); const src=G && winSound(G), url=src && resolveSrc(src); if(url){ const a=new Audio(url); a.volume=num(G.vol*masterVol(),1,0,1); a.play().catch(()=>{}); } });
  click('gVfx', ()=>giveUpload({ k:'vfx' }, 'video/*')); click('gVfxDel', ()=>actG(el=>el.vfx=''));
  bindG('gFxc', (el,f)=>el.fxc=f.checked, 'change');
  bindG('gKey', (el,f)=>el.key=f.checked, 'change');
  bindG('gKc', (el,f)=>el.kc=f.value);
  bindG('gKsim', (el,f)=>el.ksim=Number(f.value));
  bindG('gTicks', (el,f)=>el.ticks=f.checked, 'change');
  bindG('gUhh', (el,f)=>el.uhhText=f.value.slice(0,24));
  bindG('gUp', (el,f)=>el.upText=f.value.slice(0,24));
  $('gSnds').addEventListener('click', e=>{
    const b=e.target.closest('button'), r=e.target.closest('[data-k]'); if(!b || !r) return; const k=r.dataset.k;
    if(b.dataset.act==='snd') giveUpload({ k:'csnd', s:k }, 'audio/*'); else actG(el=>{ const s={ ...el.snd }; delete s[k]; el.snd=s; });
  });
  click('gDelete', ()=>{ const G=giveCurrent(); if(G) removeIds([...new Set([G.id, stageOf(G).id])]); });
  // заголовок и итог
  bindG('gShown', (G,f)=>{ const S=stageOf(G); S.hidden=!f.checked; delete S.ttl; if(f.checked) S.parked=false; }, 'change');
  bindG('gTitle', (el,f)=>{ const k=titleKey(el); el[k]=f.value.slice(0,f.maxLength) || (k==='name' ? 'HUDINI CASE' : ''); });
  bindG('gHide', (el,f)=>el.hideAfter=num(f.value,0,0,120), 'change');
  bindG('gWho', (el,f)=>el.who=f.checked, 'change');
  bindG('gOdds', (el,f)=>el.odds=f.checked, 'change');
  $('gFile').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; giveSetFile(f, gFileFor); };
  new MutationObserver(()=>renderGive()).observe($('gRoot'), { attributes:true, attributeFilter:['hidden'] });
  setInterval(renderGive, 500);   // отсчёт сбора и конец прокрутки
}
