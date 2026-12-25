// Вкладка «Розыгрыш»: один розыгрыш, четыре вида. «Лента» (элемент raffle, лежит в state.raffle), «Кейс» (case),
// «Колесо» и «Капсулы» (roulette, поле view). У каждого вида свой элемент; виды одного розыгрыша связаны общим gw, и на
// экране из них только один: остальные отложены (parked), скрыты и не показываются в слоях. Участники из чата всегда
// копятся в ленте: пока идёт сбор для другого вида, на экране её карточка (поле to называет, что крутить потом).
// Здесь сам розыгрыш, его вкладка в пульте: raffle-tab.js и соседние raffle-*.js.
// Загружается перед moderator.js (boot.js): всё из moderator.js берётся только при вызове, привязки — в giveInit().

// Пульты старше этой версии не знают новых полей розыгрыша и выбрасывают их
const GIVE_WV=27;
// Пульты до 1.2.0-rc.3 не знают, что разыгрывают кейс, колесо и капсулы и что сначала выбирается зритель, а «держать итог: 0»
// у них превращается в 3 секунды
const GIVE_HOLD_WV=32, GIVE_VER='1.2.0-rc.3';
// Виджет старее этого разгоняет ленту дольше: пока такой на связи, прокрутки идут по его времени, иначе он спрятал бы итог
// раньше, чем показал, и отсчёт ответа победителя у него был бы короче
const RAF_SHORT_WV=30;
const rafShort=at=>[...widgets.values()].some(h=>Date.now()-h.at<=9000 && (h.ver||0)<RAF_SHORT_WV) ? 0 : at;
const GIVE_VIEW={ reel:{ type:'raffle', ico:'📼', name:'Лента' }, case:{ type:'case', ico:'📦', name:'Кейс' }, wheel:{ type:'roulette', ico:'🎡', name:'Колесо' }, capsule:{ type:'roulette', ico:'🔮', name:'Капсулы' } };
const viewOf=el=>el.type==='raffle' ? 'reel' : el.type==='case' ? 'case' : el.view==='wheel' ? 'wheel' : 'capsule';
const cryptoUnit=()=>{ const r=new Uint32Array(1); crypto.getRandomValues(r); return r[0]/2**32; };
const trp=t=>window.HudiniI18n ? window.HudiniI18n.t(t) : t;

// ---------- пульт старой версии в комнате ----------
// Пульт до 1.2.0-rc.3 даёт приз не тому, кого выбрала лента, а кейс, колесо и капсулы с одним призом крутит как с несколькими.
// Hudini Host называет такие пульты среди модераторов (до 1.2.0-rc.2 без номера версии). Со старым Host их видно только по экрану,
// который они присылают: помним об этом OLD_PANEL_MS.
const OLD_PANEL_MS=10*60e3, oldPanelAt=new Map();   // комната → когда старый пульт присылал экран
const noteOldPanel=()=>oldPanelAt.set(room, Date.now());
function oldPanelHere(){
  const mods=window.HostInfo?.mods?.();
  return mods ? mods.some(m=>m.old && (!m.ver || cmpVer(m.ver, GIVE_VER)<0)) : Date.now()-(oldPanelAt.get(room) ?? -Infinity)<OLD_PANEL_MS;
}
const oldPanelBreaks=G=>G.type==='raffle' ? G.mode==='prize' : G.source!=='one' || namesMode(G);

// ---------- виды одного розыгрыша ----------
// Розыгрыш в виде «Лента» один на экран: state.raffle
const raf=()=>state.raffle||null;
const giveEls=()=>drawList(state).filter(isGive);
const giveSibs=el=>el?.gw ? giveEls().filter(x=>x.id!==el.id && x.gw===el.gw) : [];
// Отложен: скрыт, помечен и рядом есть другой вид того же розыгрыша. Остался один (остальные удалили) — обычный скрытый элемент
const isParked=el=>!!(el?.parked && el.hidden) && giveSibs(el).some(x=>!(x.parked && x.hidden));
const shownList=()=>drawList(state).filter(e=>!isParked(e));
// Общий gw берётся из id первого вида: два пульта, одновременно меняющие вид одного розыгрыша, связывают его одинаково
const giveLink=(a, b)=>{ if(!a.gw){ const own=a.id.replace(/[^a-z0-9]/gi,'').slice(0,12); a.gw=own && !giveEls().some(x=>x.gw===own) ? own : rid(8); } b.gw=a.gw; };
const park=el=>{ el.hidden=true; el.parked=true; delete el.ttl; };
const unpark=(el, visible)=>{ el.parked=false; el.hidden=!visible; delete el.ttl; };
// карточка сбора стоит вместо вида, для которого собирает
function giveTarget(el){
  if(el?.type==='raffle' && el.to){ const t=byId(el.to); if(t && t!==el && isGive(t)) return t; }
  return el;
}
// что от розыгрыша G сейчас на экране
const stageOf=G=>{ const c=raf(); return c && c!==G && c.to===G.id ? c : G; };
// тот вид розыгрыша, что на экране вместо отложенного el; сам el, если он не отложен
const giveFront=el=>isParked(el) ? giveSibs(el).find(x=>!isParked(x)) || el : el;
// В каждом розыгрыше на экране один вид. Одновременные правки двух пультов, слияние после работы без связи, отмена и пульт
// старой версии могут оставить два: один остаётся, остальные откладываются. Выбор зависит только от самого экрана, поэтому
// все пульты выбирают одно и то же. true: экран изменён.
function giveNormalize(s){
  const groups=new Map(), now=nowMs(); let did=false;
  for(const e of drawList(s)) if(isGive(e) && e.gw && !(e.parked && e.hidden)){ if(!groups.has(e.gw)) groups.set(e.gw, []); groups.get(e.gw).push(e); }
  // parked, но не скрыт: отложенный вид открыл пульт, который не знает об отложенных, это самое новое решение
  const rank=e=>[e.parked, giveBusy(e, now), e.type==='raffle' && !e.hidden && (e.phase==='collect' || !!e.to), !e.hidden].reduce((a, x)=>a*2+(x ? 1 : 0), 0);
  for(const list of groups.values()){
    list.sort((a, b)=>rank(b)-rank(a) || (a.id<b.id ? -1 : 1));
    const [front, ...rest]=list;
    if(front.parked){ front.parked=false; did=true; }
    for(const e of rest){
      if(e.type==='raffle'){ stopCollect(e); e.to=''; e.run=false; }   // карточка уходит с экрана вместе со своим сбором
      park(e); did=true;
    }
  }
  return did;
}
let givePick=null;   // { id, view }: что в этом пульте выбрали во вкладке
function setPick(el){ givePick={ id:el.id, view:viewOf(el) }; lsSet('hudini.gpick', givePick); }
// С каким розыгрышем работает вкладка: выделенный на холсте, иначе выбранный раньше, иначе первый на экране
function giveCurrent(){
  const sel=byId(selectedId);
  if(sel && isGive(sel)) return giveTarget(sel);
  const p=givePick || lsGet('hudini.gpick', null);
  let el=p && (byId(p.id) || giveEls().find(e=>viewOf(e)===p.view && !isParked(e)));
  if(el && !isGive(el)) el=null;
  if(el && isParked(el) && raf()?.to!==el.id) el=giveSibs(el).find(x=>!isParked(x)) || null;   // вид сменил другой модератор
  el=el || giveEls().find(e=>!isParked(e)) || null;
  return el && giveTarget(el);
}

// ---------- новые элементы ----------
function caseDefaults(){
  const items=[['Наклейка',2,50],['Скин на пистолет',3,25],['Скин на винтовку',4,15],['AK-47 | Redline',5,8],['Нож',6,2]].map(([n,r,p])=>({ n:sT(n), r, p, img:'' }));
  return { type:'case', x:50, y:50, fs:4, font:'montserrat', color:'#ffffff', name:'HUDINI CASE', cc:'#7c5cff', items, hideAfter:0, vol:0.8, kind:'normal', source:'one' };
}
function defaultPrizes(){ return [['Скин на пистолет',5],['Заказ песни',30],['Привет в чате',35],['Бан в чате на 10 минут',15],['Ещё одна попытка',15]].map(([n,w],i)=>({ n:sT(n), w, c:ROU_COLORS[i], note:'' })); }
function rouDefaults(view){
  return { type:'roulette', view:view==='wheel' ? 'wheel' : 'capsule', x:50, y:46, fs:4, font:'montserrat', color:'#ffffff', accent:'#a970ff', title:'', prizes:defaultPrizes(), people:[], hideAfter:0, vol:0.8, cWord:cmdWord('!крутить', streamLang()), source:'list' };
}
const raffleDefaults=()=>({ type:'raffle', x:50, y:45, fs:3, font:'montserrat', color:'#ffffff', card:'#141824', accent:'#7c5cff', rot:0, op:1, anim:'none',
  title:sT('Розыгрыш'), prize:'', kw:cmdWord('!участвую', streamLang()), entry:'word', subx2:true, auto:true, phase:'idle', hidden:false });
// Розыгрыш, убранный вместе с экраном («Очистить всё», сцена), может вернуться отменой, поэтому его участники остаются
// в хранилище. Новый розыгрыш тогда берёт другой id и начинает без участников.
let rafStash='';
const rafHasPeople=()=>{ const r=raf(); return !!r && (r.n>0 || rafEntries(r.id).size>0); };
function stashRaffle(){ if(!state.raffle) return; rafFlush(); rafStash=state.raffle.id; state.raffle=null; }
// розыгрыш вернулся отменой: сроки, истёкшие пока его не было, сами не срабатывают
function rafResume(r){
  const now=Date.now();
  if(r.phase==='collect' && r.closeAt && r.closeAt<=now){ r.phase='closed'; r.closeAt=0; }   // сбор кончился: крутит модератор
  if(r.phase==='spin' && r.confirm && !r.ok && r.cUntil && r.cUntil<=now) r.cUntil=now+r.confirm*1000;   // у победителя снова есть время ответить
}
function makeRaffle(){
  const id=rafStash==='raffle' ? 'raffle2' : 'raffle';
  const el=sanitizeEl({ ...raffleDefaults(), id });
  el.jit=(Math.random()-0.5)*0.8;   // id у нового тот же: по jit его заявка на прокрутку не совпадёт с заявкой прежнего
  // новый розыгрыш пуст: под этим id мог остаться список прежнего. Без связи не трогаем: розыгрыш комнаты мог ещё не прийти
  if(online()){ rafFlush(); rafReset(el); }
  return el;
}
function addRaffle(){
  if(state.raffle) return null;
  const el=makeRaffle();
  el.hidden=$('addHidden').checked;
  beginChange(); state.raffle=el; commit();
  if(canvasHidden()) HudiniUI.toCanvas();
  if(!chatWs) toast('Для розыгрыша подключи чат Twitch слева', 4000);
  else if(el.hidden) toast('Добавлено скрытым: покажи кнопкой 👁 или ⚡');
  return state.raffle;
}
// лента-сборщик участников для вида G: есть своя или создаётся отложенной
function ensureCollector(G){
  if(G.type==='raffle') return G;
  if(!state.raffle){ const c=makeRaffle(); giveLink(G, c); park(c); state.raffle=c; }
  return state.raffle;
}

// ---------- призы: один список для всех видов ----------
function prizesOf(el){
  if(el.type!=='case') return el.prizes||[];
  return el.items.map(it=>({ n:it.n, w:it.p, c:RARITY7[it.r], img:it.img, r:it.r, sp:it.sp, ...(it.out ? { out:1 } : {}), ...(it.m ? { m:it.m } : {}) }));
}
const rankOf=ch=>ch>=0.3 ? 2 : ch>=0.15 ? 3 : ch>=0.06 ? 4 : ch>=0.02 ? 5 : 6;
// записать общий список в элемент другого вида; то, чего у источника нет, берётся у приза с тем же названием
function setPrizes(el, list){
  const old=new Map(prizesOf(el).map(p=>[p.n, p]));
  if(el.type==='case'){
    const plain=list.filter(p=>!p.sp), total=plain.reduce((a,p)=>a+p.w,0), as100=Math.abs(total-100)<0.5 || !total;
    const items=list.map(p=>{
      const was=old.get(p.n)||{}, pct=as100 || p.sp ? p.w : Math.round(p.w/total*10000)/100;
      return { n:p.n, r:p.r ?? was.r ?? rankOf(total ? p.w/total : 0), p:Math.min(100, pct), img:p.img || was.img || '', sp:p.sp ? 1 : 0, ...(p.out ? { out:1 } : {}), ...(p.m ? { m:p.m } : {}) };
    });
    if(!list.some(p=>p.sp)) for(const it of el.items) if(it.sp) items.push(it);   // карточка «Перекрут» есть только у кейса
    el.items=items.slice(0,40);
  } else el.prizes=list.filter(p=>!p.sp).slice(0,ROU_MAX).map(p=>{
    const was=old.get(p.n)||{};
    return { ...p, c:p.c || was.c, note:p.note ?? was.note ?? '', img:p.img || was.img, r:p.r ?? was.r };
  });
}

// ---------- смена вида ----------
const titleKey=el=>el.type==='case' ? 'name' : 'title';
const accentKey=el=>el.type==='case' ? 'cc' : 'accent';
const winSound=el=>el.type==='raffle' ? el.snd : el.type==='roulette' ? el.wsnd : el.snd.win||'';
function setWinSound(el, src){ if(el.type==='raffle') el.snd=src; else if(el.type==='roulette') el.wsnd=src; else { el.snd={ ...el.snd }; if(src) el.snd.win=src; else delete el.snd.win; } }
const ownTitle=el=>{ const t=el[titleKey(el)]||''; return el.type==='case' ? (t==='HUDINI CASE' ? '' : t) : t===sT('Розыгрыш') || t==='Розыгрыш' ? '' : t; };
const SHARED_KEYS=['source','people','used','once','vcnt','cOn','cWord','cWho','cMode','cCd','cLim','rOn','rId','rOne','rWord','rMode','rCd','rLim','mode','flow','pOnce'];
const LOOK_KEYS=['font','color','vol','vfx','key','kc','ksim','fxc','who','odds','hideAfter','d3'];
// вид и звук розыгрыша G переезжают в T
function copyLook(G, T){
  for(const k of LOOK_KEYS) if(G[k]!==undefined) T[k]=cloneJ(G[k]);
  T[accentKey(T)]=G[accentKey(G)];
  setWinSound(T, winSound(G));
}
// общие настройки вида G переезжают в вид T
function copyCommon(G, T){
  const o={ ...T };
  if(o.mode!==G.mode && hasResult(o)) removeResult(o);   // прежний итог этого вида разыгрывал другое
  if(o.type==='raffle') unPrize(o);
  o.run=false;   // серия шла в прежнем виде
  for(const k of SHARED_KEYS) if(G[k]!==undefined) o[k]=cloneJ(G[k]);
  if(G.type!=='case'){ o.x=G.x; o.y=G.y; }   // кейс всегда на весь экран, своего места у него нет
  const title=ownTitle(G); if(title) o[titleKey(o)]=title;
  copyLook(G, o);
  const list=prizesOf(G); if(list.length) setPrizes(o, cloneJ(list));
  const own=G.type==='raffle' && G.keep ? G.keep : G;
  if(namesMode(G) || own.prize || own.pimg){ o.prize=own.prize||''; o.pimg=own.pimg||''; o.pm=G.pm; }
  if(o.source==='one') o.mode='prize';   // одному нику выбирать не из кого: только приз
  if(o.type==='raffle' && o.mode==='prize' && !o.prizes.length) o.prizes=defaultPrizes();
  return sanitizeEl(o);
}
function putGive(el){
  if(el.type==='raffle'){ state.raffle=el; return el; }
  const i=state.els.findIndex(e=>e.id===el.id);
  if(i>=0) state.els[i]=el; else state.els.push(el);
  return el;
}
// кто из видов одного розыгрыша на экране: T, а пока для него идёт сбор из чата — карточка сбора
function arrange(T, visible){
  const c=raf(), mine=c && c.gw===T.gw;
  const pending=mine && (T.source==='chat' && (c.phase==='collect' || c.phase==='closed' && !!c.to) || c.phase==='spin' && (!!c.to || prizePending(c)));
  const S=pending && T!==c ? c : T;
  if(c && mine){ c.to=S===c && T!==c ? T.id : ''; if(c.to) syncCard(T); }
  for(const e of [T, ...giveSibs(T)]){ if(e.id===S.id) unpark(e, visible); else park(e); }
}
// выбрать другой розыгрыш или вид во вкладке: выделение на холсте идёт следом
function giveShow(el){
  setPick(el);
  const sel=byId(selectedId);
  if(sel && isGive(sel)) select(stageOf(el).id); else renderAll();
}
function createGive(view){
  let el;
  if(view==='reel') el=raf() || addRaffle();
  else el=addEl(view==='case' ? caseDefaults() : rouDefaults(view));
  if(el){ setPick(el); select(el.id); }
}
function switchView(view){
  const G=giveCurrent(); if(!G) return createGive(view);
  if(viewOf(G)===view) return;
  if(giveBusy(G)) return toast('Сначала дождись конца прокрутки');
  const type=GIVE_VIEW[view].type;
  if(type===G.type){ beginChange(); G.view=view; commit(); setPick(G); renderAll(); return; }
  let T=giveSibs(G).find(e=>e.type===type) || (type==='raffle' ? raf() : giveEls().find(e=>e.type===type && !isParked(e)));
  const linked=!!(T && G.gw && T.gw===G.gw);
  if(T && !linked && !isParked(T)) return giveShow(T);   // самостоятельный розыгрыш (старый экран держал все рядом): просто переходим к нему
  if(!T && type!=='raffle' && state.els.length>=MAX_ELS) return toast('Слишком много элементов');
  const wasSelected=isGive(byId(selectedId)), shown=stageOf(G), visible=G.type==='case' || !shown.hidden;
  beginChange();
  const fresh=!T;
  if(fresh) T=sanitizeEl(type==='raffle' ? makeRaffle() : { ...(type==='case' ? caseDefaults() : rouDefaults(view)), id:rid(10), rot:0, op:1, anim:'none' });
  if(type==='roulette') T.view=view;
  giveLink(G, T);
  const collecting=G.type==='raffle' && (G.phase==='collect' || G.phase==='closed' && !!G.to);
  T=copyCommon(G, T);
  if(collecting) T.source='chat';
  putGive(T);
  // то, что уже на стриме, от смены вида не пропадает; у кейса своей видимости нет: новый вид по общей настройке
  arrange(T, G.type==='case' ? !(fresh && $('addHidden').checked) : visible);
  commit();
  setPick(T);
  if(wasSelected) select(stageOf(T).id); else renderAll();
}
// копия, экран другой комнаты, библиотека: элемент становится самостоятельным
function giveLoose(el){ if(isGive(el)){ el.gw=''; el.parked=false; el.run=false; } return el; }

// ---------- участники из чата ----------
// Участники живут в пульте (и в хранилище, чтобы пережить перезагрузку пульта)
// Участники у каждой комнаты свои: при смене комнаты карты очищаются, в хранилище ключ с кодом комнаты
const rafPool=new Map();     // id ленты → Map(login → { user, color, sub })
const rafSkip=new Map();     // id → Set(login) не ответивших победителей
const rafKey=id=>`hudini.raf.${room}.${id}`;
function rafEntries(id){
  if(!rafPool.has(id)){
    let list=lsGet(rafKey(id), null);
    // раньше ключ был без комнаты: участников забирает комната, которая первой откроет розыгрыш
    if(list==null){ list=lsGet('hudini.raf.'+id, null); if(list!=null){ HudiniStore.remove('hudini.raf.'+id); lsSet(rafKey(id), list); } }
    let m; try{ m=new Map((Array.isArray(list) ? list : []).filter(p=>Array.isArray(p) && typeof p[0]==='string' && p[1] && typeof p[1]==='object' && typeof p[1].user==='string')); }catch{ m=new Map(); }
    rafPool.set(id, m);
  }
  return rafPool.get(id);
}
let rafSaveT=null, rafSaveFn=null;
function rafSave(id){
  const k=rafKey(id), m=rafEntries(id);
  clearTimeout(rafSaveT); rafSaveFn=()=>{ rafSaveT=rafSaveFn=null; lsSet(k, [...m].slice(-20000)); }; rafSaveT=setTimeout(rafSaveFn, 800);
}
function rafFlush(){ if(rafSaveFn){ clearTimeout(rafSaveT); rafSaveFn(); } }
function rafWanted(el, text, msg){
  if(el.subs && !(msg?.sub || msg?.badge==='broadcaster')) return false;
  if(el.entry==='any') return true;
  const kw=el.kw.toLowerCase(), low=text.trim().toLowerCase();
  return low===kw || low.startsWith(kw+' ');
}
function rafOnChat(user, text, msg){
  let any=false;
  for(const el of [raf()].filter(Boolean)){
    if(el.phase==='collect' && !(el.closeAt && Date.now()>=el.closeAt) && rafWanted(el, text, msg)){
      const m=rafEntries(el.id); if(m.has(user)) continue;
      m.set(user, { user:msg?.user||user, color:msg?.color||'#ffffff', sub:!!(msg?.sub || msg?.badge==='broadcaster') });
      el.n=m.size; el.last=[...el.last, m.get(user).user].slice(-RAFFLE_LAST); rafSave(el.id); any=true;
    }
    // победитель отвечает в чат
    if(el.phase==='spin' && el.confirm && !el.ok && user===el.wlogin && nowMs() > el.spinAt+rafOpen(el)+RAFFLE_SPIN && Date.now() < el.cUntil){
      el.ok=true; if(!el.winners.includes(el.winner)) el.winners.push(el.winner); giveHist('hudini.rafHist', { v:el.winner, n:el.prize }); any=true; toast(`✅ ${el.winner} на связи`);
    }
  }
  return any;
}
function startCollect(G, ms){
  if(reelTaken(G) && raf().phase==='collect') return toast('Лента уже собирает участников для другого розыгрыша', 4000);
  const C=ensureCollector(G);
  G.source='chat'; G.run=false;
  unPrize(C);
  if(C!==G){
    removeResult(G);
    giveLink(G, C);
    C.source='chat'; C.title=ownTitle(G) || C.title; if(G.type!=='case'){ C.x=G.x; C.y=G.y; }
    C.to=G.id;
    syncCard(G);
  }
  C.phase='collect'; C.closeAt=ms ? Date.now()+ms : 0;
  unpark(C, true);
  for(const e of giveSibs(C)) park(e);   // на экране только карточка сбора
  if(!chatWs) toast('Подключи чат Twitch слева, иначе участники не придут', 4000);
}
// карточка сбора, стоящая вместо вида G, говорит о том же: что разыгрываем и какой приз
function syncCard(G){
  const c=raf(); if(!c || c===G || c.to!==G.id) return;
  c.d3=G.d3; c.tv={ capsule:'caps', case:'case', wheel:'wheel' }[viewOf(G)] || ''; c.tl=c.tv==='wheel' && !namesMode(G) ? G.prizes : [];
  c.mode=G.mode; if(namesMode(G)){ unPrize(c); c.prize=G.prize; c.pimg=G.pimg; }
}
function stopCollect(C){ if(C?.phase==='collect'){ C.phase='closed'; C.closeAt=0; } }

// ---------- кто участвует ----------
// участники для следующей прокрутки: [логин, { user, sub, w }]
function giveList(el){
  if(el.source==='list') return el.people.map(p=>[p.n.toLowerCase(), { user:p.n, w:p.w }]);
  const c=el.type==='raffle' ? el : raf();
  return el.source==='chat' && c ? [...rafEntries(c.id)] : [];
}
// взвешенный выбор участника: выигравшие из чата и не ответившие не участвуют
function rafPick(el){
  const c=el.type==='raffle' ? el : raf(), chat=el.source!=='list';
  const skip=rafSkip.get(c?.id)||new Set(), won=new Set(chat ? (c?.winners||[]).map(w=>w.toLowerCase()) : []);
  const pool=giveList(el).filter(([login, e])=>!(chat && skip.has(login)) && !won.has(String(e?.user||'').toLowerCase()));
  if(!pool.length) return null;
  const weight=e=>e.w ?? (c?.subx2 && e.sub ? 2 : 1);
  const total=pool.reduce((a,[,e])=>a+weight(e),0);
  let x=cryptoUnit()*total;
  for(const p of pool){ x-=weight(p[1]); if(x<0) return { pool, win:p, weight }; }
  return { pool, win:pool[pool.length-1], weight };
}
function takeFromList(el, nick){
  if(!el.once) return;
  const i=el.people.findIndex(p=>p.n.toLowerCase()===nick.toLowerCase());
  if(i>=0){ const [p]=el.people.splice(i, 1); el.used=[...(el.used||[]), p].slice(-ROU_PEOPLE); }
}
const peopleText=list=>list.map(p=>p.w>1 ? `${p.n} x${p.w}` : p.n).join('\n');
// строки «ник» или «ник x3», без повторов; не больше ROU_PEOPLE, сколько не поместилось — в over
function parsePeople(text){
  const seen=new Set(), out=[]; let over=0;
  for(const raw of String(text).split('\n')){
    const m=/^(.*?)\s*[x×*]\s*(\d{1,3})$/i.exec(raw.trim()), n=(m ? m[1] : raw).trim().slice(0,40), key=n.toLowerCase();
    if(!n || seen.has(key)) continue; seen.add(key);
    if(out.length>=ROU_PEOPLE) over++; else out.push({ n, w:m ? Math.min(100, Math.max(1, +m[2])) : 1 });
  }
  Object.defineProperty(out, 'over', { value:over });
  return out;
}

// ---------- прокрутка ----------
function giveHist(key, item){ const h=lsGet(key, []); h.unshift({ t:Date.now(), ...item }); lsSet(key, h.slice(0,100)); }
// итог ленты прячется сам через hideAfter секунд (0: остаётся)
function rafHold(el){
  if(el.hideAfter>0) el.ttl=Math.max(el.spinAt+rafOpen(el)+RAFFLE_SPIN+700, el.cUntil)+el.hideAfter*1000; else delete el.ttl;
}
function unPrize(el){ if(el?.type==='raffle' && el.keep){ el.prize=el.keep.prize; el.pimg=el.keep.pimg; el.keep=null; } }
// «Кто выиграет»: победитель из участников; проверке без участников хватает выдуманных
function pickName(el, test){
  let got=rafPick(el);
  if(!got && test){ const pool=Array.from({ length:8 }, (_, i)=>['', { user:sT('Зритель')+' '+(i+1) }]); got={ pool, win:pool[Math.floor(cryptoUnit()*pool.length)], weight:()=>1 }; }
  if(!got) toast(giveList(el).length ? 'Все участники уже выиграли или не ответили' : el.source==='list' ? 'Добавь участников в список' : 'Участников пока нет');
  return got;
}
// Победитель выбран из всех, а в кейс и на колесо помещается не больше max ников: он и случайные соседи, в прежнем порядке
function shownPool(pool, win, max){
  if(pool.length<=max) return pool;
  const rest=pool.filter(p=>p!==win), keep=new Set([win]);
  while(keep.size<max) keep.add(rest.splice(Math.random()*rest.length|0, 1)[0]);
  return pool.filter(p=>keep.has(p));
}
// кейс, колесо и капсулы «Кто выиграет»: крутятся ники участников. Возвращает ник победителя или false
function namesSpin(el, test){
  if(el.type==='roulette' && rouBusy(el, nowMs())) return toast('Розыгрыш ещё крутится'), false;
  const got=pickName(el, test); if(!got) return false;
  const nick=got.win[1].user;
  if(!(el.type==='case' ? openNamesCase(el, got, test) : spinNamesWheel(el, got, test))) return false;
  if(!test && el.source==='list') takeFromList(el, nick);
  return nick;
}
function openNamesCase(el, { pool, win, weight }, test){
  const shown=shownPool(pool, win, CASE_NAMES);
  // редкость здесь только цвет карточки; победителю достаётся яркий
  const color=p=>p===win ? (Math.random()<0.5 ? 4 : 3) : Math.random()*4|0;
  el.names=shown.map(p=>({ n:p[1].user, img:'', r:color(p), p:weight(p[1]), sp:0 }));
  return caseOpen(el, test ? '' : win[1].user, '', test, shown.indexOf(win));
}
function spinNamesWheel(el, { pool, win, weight }, test){
  const shown=shownPool(pool, win, ROU_MAX);
  const list=shown.map((p, i)=>({ n:p[1].user, w:weight(p[1]), c:ROU_COLORS[i%ROU_COLORS.length] }));
  return rouSpin(el, win[1].user, test, { list, win:shown.indexOf(win) });
}
// лента «Кто выиграет»
// лента ников, которая останавливается на выбранном
function nameReel(el, { pool, win }, test){
  const rar=()=>{ const x=Math.random(); return x<.6?0:x<.82?1:x<.92?2:x<.98?3:4; };
  el.reel=Array.from({ length:RAFFLE_REEL }, (_, i)=>{
    if(i===RAFFLE_WIN) return [win[1].user, Math.random()<.5?4:3];
    const p=pool[Math.random()*pool.length|0][1]; return [p.user, rar()];
  });
  unPrize(el);
  el.phase='spin'; el.closeAt=0; el.spinAt=Date.now()+400; el.ro=rafShort(el.spinAt); el.jit=(Math.random()-0.5)*0.8; el.pz=0; el.tst=test ? el.spinAt : 0;
  el.winner=win[1].user; el.wlogin=test ? '' : win[0]; el.ok=false; el.st=0;
  el.hidden=false; el.parked=false;
}
function rafSpin(el, test){
  const got=pickName(el, test); if(!got) return false;
  const { win } = got;
  nameReel(el, got, test);
  el.cUntil = el.confirm && el.source==='chat' && !test ? el.spinAt+rafOpen(el)+RAFFLE_SPIN+700+el.confirm*1000 : 0;
  if(!test){
    if(!el.cUntil && !el.winners.includes(el.winner)) el.winners=[...el.winners, el.winner].slice(-50);
    if(el.source==='list') takeFromList(el, el.winner);
    if(!el.cUntil) giveHist('hudini.rafHist', { v:el.winner, n:el.prize });   // с ожиданием ответа: когда ответит
  }
  rafHold(el);
  return true;
}
// лента «Приз зрителю»: приз по шансам для выбранного ника
function reelPrize(el, nick, test){
  const list=el.prizes.filter(x=>!x.out), win=rouPickIdx(list, cryptoUnit(), x=>x.w>0 ? x.w : 0);
  if(win<0){ toast('Добавь призы с шансом больше 0'); return false; }
  el.segs=list.map(x=>({ ...x })); el.win=win;
  const rnd=()=>el.segs[rouPickIdx(el.segs, Math.random(), x=>x.w>0 ? x.w : 0)].n;
  const any=()=>{ const pool=el.segs.filter(x=>x.w>0); return pool[Math.random()*pool.length|0].n; };
  el.reel=Array.from({ length:RAFFLE_REEL }, (_, i)=>[i===RAFFLE_WIN ? el.segs[win].n : Math.random()<0.2 ? any() : rnd(), Math.random()*5|0]);
  if(!el.keep) el.keep={ prize:el.prize, pimg:el.pimg };
  el.prize=el.segs[win].n; el.pimg=el.segs[win].img||'';   // старый виджет показывает выпавший приз под именем
  el.phase='spin'; el.closeAt=0; el.spinAt=Date.now()+400; el.ro=rafShort(el.spinAt); el.pz=el.spinAt; el.tst=test ? el.spinAt : 0; el.jit=(Math.random()-0.5)*0.8;
  el.winner=nick; el.wlogin=''; el.ok=false; el.cUntil=0;
  if(!test) giveHist('hudini.rafHist', { v:nick, n:el.segs[win].n });
  el.hidden=false; el.parked=false;
  rafHold(el);
  return true;
}
// кейс
const CASE_SND=[['in','Подлёт и посадка'],['tense','Нарастание'],['lock','Защёлки'],['open','Открытие'],['tick','Щелчок ленты'],['win','Выпадение']];
function casePick(el, spOk){
  const pool=el.items.map((it,i)=>[i,it.p]).filter(([i,p])=>p>0 && !el.items[i].out && (spOk || !el.items[i].sp)); if(!pool.length) return -1;
  const total=pool.reduce((a,[,p])=>a+p,0);
  let x=cryptoUnit()*total; for(const [i,p] of pool){ x-=p; if(x<0) return i; } return pool[pool.length-1][0];
}
// forced: победитель «Кто выиграет», уже выбранный из участников
function caseOpen(el, donor, amount, test, forced){
  const names=forced!=null, items=names ? el.names : el.items;
  if(!items.some(it=>it.p>0 && !it.sp && !it.out)) return toast('Добавь призы с шансом больше 0'), false;
  if(!names) el.names=[];
  // вид этого открытия: у случайного решается здесь, сильной случайностью, и зрители про него не знают
  const kind = el.kind==='random' ? (cryptoUnit()<0.5 ? 'bait' : 'normal') : el.kind;
  el.kindNow = el.kind==='random' ? kind : '';
  const spOk = kind==='second';   // карточка «Перекрут» выпадает только во втором шансе
  const win=names ? forced : casePick(el, spOk);
  const all=items.map((_, i)=>i).filter(i=>!items[i].out && (spOk || !items[i].sp));
  const rndFrom=idxs=>{ const pool=idxs.map(i=>[i,items[i].p]).filter(([,p])=>p>0); const tot=pool.reduce((a,[,p])=>a+p,0); let x=Math.random()*tot; for(const [i,p] of pool){ x-=p; if(x<0) return i; } return pool[0][0]; };
  const rnd=()=>rndFrom(all);
  const reel=Array.from({ length:CASE_REEL }, ()=> Math.random()<0.18 ? all[Math.random()*all.length|0] : rnd());
  reel[CASE_WIN]=win; reel[CASE_WIN-1]=rnd(); reel[CASE_WIN+1]=rnd();
  el.bmode='under';
  if(kind==='bait'){
    // «почти-почти»: рядом с выигрышем стоит самый редкий предмет (если выпало не самое редкое). Лента недокручивает и дотягивает
    // или проскакивает на него и откатывается назад
    const rarest=all.reduce((b,i)=> items[i].r>items[b].r ? i : b, all[0]);
    const near = items[win].r < items[rarest].r ? rarest : rnd();
    el.bmode = cryptoUnit()<0.5 ? 'over' : 'under';
    reel[el.bmode==='over' ? CASE_WIN+1 : CASE_WIN-1] = near;
    el.jit=(Math.random()-0.5)*0.6;
  } else el.jit=(Math.random()-0.5)*0.8;
  el.reel=reel; el.win=win;
  // второй шанс: выпала карточка «Перекрут» — вторая лента из обычных предметов по их шансам
  el.reel2=[]; el.win2=-1; el.jit2=0;
  if(kind==='second' && items[win].sp){
    const plain=all.filter(i=>!items[i].sp && items[i].p>0);
    if(plain.length){
      const w2=rndFrom(plain);
      el.reel2=Array.from({ length:CASE_REEL }, ()=>rndFrom(plain)); el.reel2[CASE_WIN]=w2; el.win2=w2; el.jit2=(Math.random()-0.5)*0.8;
    }
  }
  const fin=caseWinIdx(el);
  el.donor=String(donor||'').slice(0,40); el.amount=String(amount||'').slice(0,24);
  el.openAt=Date.now()+500; el.hidden=false; el.parked=false; if(el.hideAfter>0) el.ttl=el.openAt+caseT(el).reveal+el.hideAfter*1000; else delete el.ttl;
  if(!test) giveHist('hudini.caseHist', { d:el.donor, n:names ? el.prize : items[fin].n, r:items[fin].r, c:el.name });
  return true;
}
// колесо и капсулы. Крутить: приз по весам, ник из поля или из списка участников. Всё решается здесь, на стриме только показ
// drawn: ники и победитель «Кто выиграет» вместо призов
function rouSpin(el, who, test, drawn){
  if(rouBusy(el, nowMs())) return toast('Розыгрыш ещё крутится'), false;
  const list=drawn ? drawn.list : el.prizes.filter(x=>!x.out);
  const pi=drawn ? drawn.win : rouPickIdx(list, cryptoUnit(), x=>x.w>0 ? x.w : 0);
  if(pi<0) return toast('Добавь призы с шансом больше 0'), false;
  let viewer=String(who||'').trim().slice(0,40);
  if(!test && !drawn){
    if(!viewer){ const pj=roulettePerson(el, cryptoUnit()); if(pj>=0) viewer=el.people[pj].n; }
    if(!viewer) return toast('Впиши ник зрителя или добавь участников'), false;
    takeFromList(el, viewer);
  }
  const was = el.spinAt && el.win>=0 ? rouTarget(el).rest : 0;
  el.from=was; el.segs=list.map(x=>({ ...x })); el.win=pi; el.jit=(cryptoUnit()-0.5)*0.8; el.viewer=drawn && test ? '' : viewer;
  el.spinAt=Date.now()+400; el.hidden=false; el.parked=false; delete el.ttl;
  if(!test) giveHist('hudini.rouHist', { v:viewer, n:drawn ? el.prize : el.segs[pi].n });
  return true;
}
function rouReset(el){ if(el.spinAt && el.win>=0) el.from=rouTarget(el).rest; el.spinAt=0; el.win=-1; el.segs=[]; el.viewer=''; }

const namesMode=G=>G.mode==='names';   // «Кто выиграет»; иначе «Приз зрителю»
function giveBusy(G, now=nowMs()){
  const card=pickOf(G);
  if(card && card!==G && now<reelEnd(card)) return true;
  if(G.type==='case') return !!G.openAt && now<G.openAt+caseT(G).reveal;
  if(G.type==='roulette') return rouBusy(G, now);
  return G.phase==='spin' && now<reelEnd(G);
}
const hasResult=G=>G.type==='raffle' ? G.phase==='spin' : G.type==='case' ? !!G.openAt : !!G.spinAt && G.win>=0;
const hasPrizes=G=>prizesOf(G).some(p=>p.w>0 && !p.sp && !p.out);
// есть ли из чего крутить (без сообщений на экране)
function giveCanSpin(G){
  if(namesMode(G)) return !!rafPick(G);
  if(!hasPrizes(G)) return false;
  if(prizePending(G)) return true;
  return G.source==='chat' ? !!rafPick(G) : !!G.people.length;
}
// Крутить розыгрыш G. who: ник из поля «Один ник»; test: проверка, участники и победители не меняются
function giveSpin(G, { who='', amount='', test=false }={}){
  if(giveBusy(G)) return toast('Розыгрыш ещё крутится'), false;
  let ok, nick=String(who||'').trim().slice(0,40);
  // проверка закрыла бы сбор (или встала бы поверх его карточки), а участники и победители от неё меняться не должны
  const card=raf();
  if(test && card && (card===G && card.phase==='collect' || card.to===G.id)) return toast('«Тест» недоступен, пока на экране сбор участников'), false;
  if(namesMode(G)){
    if(G.source==='one') return toast('Для одного ника выбери «Несколько призов»'), false;
    if(G.type==='raffle') ok=rafSpin(G, test);
    else {
      const won=namesSpin(G, test); ok=!!won;
      const c=raf(); if(won && !test && G.source==='chat' && c && !c.winners.includes(won)) c.winners=[...c.winners, won].slice(-50);
    }
  } else {
    if(!hasPrizes(G)) return toast(prizesOf(G).some(p=>p.out) ? 'Все призы разыграны' : 'Добавь призы с шансом больше 0'), false;
    // из чата и списка сначала выбирается зритель, потом ему приз
    if(!test && !nick){
      if(prizePending(G)) return spinPickedPrize(G, amount);
      if(G.source!=='one') return spinViewer(G, amount);
      if(G.type==='roulette'){ const i=rouPickIdx(G.people, cryptoUnit(), x=>x.w); if(i>=0) nick=G.people[i].n; }   // колесо и капсулы без ника берут из списка
      if(!nick) return toast('Впиши ник зрителя'), false;
    }
    dropPick(G);
    ok=spinPrize(G, nick, amount, test);
  }
  if(!ok) return false;
  // сбор закончился: карточка уходит, на экране тот вид, что крутится
  const c=raf();
  if(c && c!==G && (c.to===G.id || c.gw && c.gw===G.gw)){
    if(c.to===G.id){ c.to=''; stopCollect(c); }
    if(G.gw===c.gw){ park(c); for(const e of giveSibs(G)) if(e!==c) park(e); }
  }
  return true;
}
function removeResult(G){
  dropPick(G);
  G.run=false;
  delete G.ttl;
  if(G.type==='roulette') rouReset(G);
  else if(G.type==='case') Object.assign(G, { names:[], openAt:0, reel:[], reel2:[], win:-1, win2:-1, donor:'', amount:'', kindNow:'', hidden:true });   // между открытиями кейс скрыт
  else {
    unPrize(G);
    if(G.phase==='spin') G.phase=rafEntries(G.id).size ? 'closed' : 'idle';
    Object.assign(G, { reel:[], winner:'', wlogin:'', ok:false, cUntil:0, spinAt:0, ro:0, pz:0, st:0, tst:0, segs:[], win:-1 });
  }
}
function rafReset(el){
  unPrize(el);
  Object.assign(el, { phase:'idle', closeAt:0, n:0, last:[], reel:[], winner:'', wlogin:'', winners:[], ok:false, cUntil:0, spinAt:0, ro:0, pz:0, st:0, tst:0, segs:[], win:-1, to:'', run:false });
  delete el.ttl;
  clearTimeout(rafSaveT); rafSaveT=rafSaveFn=null;
  rafPool.set(el.id, new Map()); rafSkip.delete(el.id); HudiniStore.remove(rafKey(el.id));
}
// новый розыгрыш: результат убран, участники из чата и победители обнулены
function newGive(G){
  removeResult(G);
  if(!namesMode(G)) returnPrizes(G);
  const c=raf(); if(!c || G.source!=='chat' && c!==G) return;
  const back=c!==G && c.to===G.id;
  rafReset(c);
  if(back) arrange(G, !c.hidden);
}

// ---------- несколько пультов: по часам и по команде крутит один ----------
const claimKey=(kind, ...parts)=>parts.some(p=>!p) ? null : [kind, ...parts].join('-').replace(/[^A-Za-z0-9-]/g,'').slice(0,64);
const spunAt=G=>G.type==='case' ? G.openAt : G.spinAt;
const spunSince=(G, t)=>spunAt(G)>=t || (pickOf(G)?.spinAt||0)>=t;
const rafClaimed=new Set();
function claimOnce(key, fn){ if(rafClaimed.has(key)) return; rafClaimed.add(key); if(rafClaimed.size>200) rafClaimed.delete(rafClaimed.values().next().value); claimChat(key, fn); }
// У кнопки нет общего номера сообщения: заявку называет сам розыгрыш, каким он был до прокрутки. spinAt после сброса снова 0,
// а jit каждая прокрутка берёт заново
const jitKey=el=>String(Math.round((el?.jit||0)*1e9));
const spinKey=G=>claimKey('b', G.id, String(spunAt(G)||0), jitKey(G), ...(G.type==='raffle' || !raf() ? [] : [jitKey(raf())]));
const spinLost=new Map();   // заявка другого пульта → когда здесь впервые нажали поверх неё
// пульт с заявкой мог закрыться и не крутить: через SPIN_WAIT кнопка берёт следующую
const SPIN_WAIT=3000;
function freeKey(base){
  let k=base;
  for(let i=1;i<10;i++){
    const c=(state.claims||[]).find(x=>x.m===k); if(!c || c.o===clientId) break;
    const t=spinLost.get(k); if(!t) spinLost.set(k, Date.now()); if(!t || Date.now()-t<SPIN_WAIT) break;
    k=base+'-'+i;
  }
  return k;
}
function rafTick(){
  let any=false; const now=Date.now();
  try{
    const el=raf(); if(!el || !online()) return;
    if(el.phase==='collect' && el.closeAt && now>=el.closeAt){
      const at=el.closeAt, to=el.to, id=el.id;
      el.closeAt=0; el.phase='closed'; any=true;
      if(el.auto && now<at+FLOW_LATE){
        const target=giveTarget(el);
        // заявку шлёт только пульт, которому есть из чего крутить: у пульта без чата список участников пуст
        if(giveCanSpin(target)) claimOnce(claimKey('a', id, String(at)), ()=>{
          const c=raf(); if(!online() || !c || c.id!==id || c.phase!=='closed' || c.to!==to) return;   // другой пульт уже крутит
          const t=giveTarget(c); if(giveSpin(t)){ renderAll(); publishNow(1); }
        });
        else if(chatWs) toast('Участников пока нет');
      }
    }
    // победитель не ответил: крутим снова без него
    if(el.phase==='spin' && !rafPrizeSpin(el) && el.confirm && !el.ok && el.cUntil && now>=el.cUntil+1500){
      const at=el.cUntil, id=el.id, login=el.wlogin;
      let sk=rafSkip.get(id); if(!sk){ sk=new Set(); rafSkip.set(id, sk); } sk.add(login);
      if(now<at+FLOW_LATE && rafEntries(id).size) claimOnce(claimKey('r', id, String(at)), ()=>{
        const c=raf(); if(!online() || !c || c.id!==id || c.phase!=='spin' || c.ok || c.cUntil!==at) return;
        toast(`⌛ ${c.winner} не ответил, перекручиваем`);
        if(!rafSpin(c)){ c.phase='closed'; c.cUntil=0; }
        renderAll(); publishNow(1);
      });
      else if(now>=at+8000){ el.phase='closed'; el.cUntil=0; any=true; }
    }
  }catch(e){ console.warn('raffle tick', e); return; }
  if(any){ renderAll(); publishNow(1); }
}

// ---------- команды в чате: !розыгрыш старт / стоп / крути / сброс / время ----------
// розыгрыш, которым управляет чат: лента на экране, иначе тот вид, что берёт участников из чата
function chatGive(){
  const c=raf();
  if(c && !isParked(c)) return giveTarget(c);
  return giveEls().find(e=>e.type!=='raffle' && !isParked(e) && e.source==='chat') || null;
}
function giveCommand(arg, msg){
  const G=chatGive(); if(!G) return true;
  if(/^(стоп|stop|конец|end)$/.test(arg)) stopCollect(G.type==='raffle' ? G : raf());
  else if(/^(крути|крутить|spin|roll)$/.test(arg)){
    if(!giveCanSpin(G)){
      if(chatWs) toast(!namesMode(G) && !hasPrizes(G) ? 'Добавь призы с шансом больше 0' : G.source==='one' ? 'Для одного ника впиши ник в пульте' : giveList(G).length ? 'Все участники уже выиграли или не ответили' : 'Участников пока нет');
      return true;
    }
    // одну команду видят все пульты с чатом: крутит один, а если это уже сделал пульт старой версии — никто
    const seen=Date.now(), id=G.id;
    claimChat(claimKey('c', msg?.id), ()=>{
      const g=byId(id); if(!g || spunSince(g, seen-3000)) return;
      if(giveSpin(g)){ renderAll(); publishNow(1); }
    });
    return true;
  }
  else if(/^(сброс|reset)$/.test(arg)) newGive(G);
  else if(/^(старт|start|go)?$/.test(arg)) startCollect(G, 0);
  else { const d=parseDur(arg, 1000); if(d==null || d<10000 || d>7200000) return true; startCollect(G, d); }
  renderAll(); publishNow(1); return true;
}

// ---------- запуск зрителями: чат-команда и награда за баллы (без входа в Twitch) ----------
const rouSkipped=[], rouSeenRw=new Map(), rouLastRun={ c:0, r:0 }, rouRate={ c:[], r:[] }, ROU_PER_MIN=20;
function rouSkip(msg, text, why){
  rouSkipped.unshift({ t:Date.now(), u:String(msg?.user||msg?.login||'?').slice(0,40), x:String(text||'').slice(0,60), why });
  rouSkipped.length=Math.min(rouSkipped.length, 30);
  renderSkip();
}
// какая сторона ждёт это сообщение: 'r' награда, 'c' команда, null ничего
function rouKind(el, text, msg){
  if(!el || !msg) return null;
  if(msg.reward) return el.rOn && el.rId && msg.reward===el.rId ? 'r' : null;
  if(!el.cOn) return null;
  const w=el.cWord.toLowerCase(), low=text.trim().toLowerCase();
  return w && (low===w || low.startsWith(w+' ')) ? 'c' : null;
}
// первый розыгрыш на экране, который ждёт это сообщение: [элемент, сторона]. Пока вместо вида стоит лента, слушает сам вид
function giveListener(text, msg){
  for(const el of giveEls()){
    if(isParked(el)) continue;
    const G=giveTarget(el);
    if(G!==el && G.source==='chat') continue;   // участники уже из чата, своего списка у вида нет
    const k=rouKind(G, text, msg); if(k) return [G, k];
  }
  return null;
}
const rouNick=(msg)=>String(msg.user||msg.login||'').replace(/[\p{C}\p{Z}<>]+/gu, ' ').trim().slice(0,40);
function rouFromChat(el, kind, text, msg){
  const c=kind==='c', who=c ? el.cWho : 'all', mode=namesMode(el) ? 'add' : c ? el.cMode : el.rMode, cd=(c ? el.cCd : el.rCd)*1000, lim=c ? el.cLim : el.rLim;
  const skip=why=>{ rouSkip(msg, text, why); return false; };
  if(who==='mods' && !msg.mod) return skip('нет прав');
  if(who==='subs' && !(msg.sub || msg.mod)) return skip('нет прав');
  if(!c){
    const words=text.trim().split(/\s+/).filter(Boolean);
    if(el.rOne && words.length!==1) return skip('в тексте не одно слово');
    if(el.rWord && (words[0]||'').toLowerCase()!==el.rWord.toLowerCase()) return skip('не то слово');
  }
  if(!el.vcnt) el.vcnt=Object.create(null);
  const login=String(msg.login||'').toLowerCase(), nick=rouNick(msg);
  if(!VOTER_RE.test(login) || !nick) return skip('странный ник');
  const now=Date.now(), rate=rouRate[kind];
  while(rate.length && now-rate[0]>=60000) rate.shift();
  if(now-rouLastRun[kind]<cd) return skip('пауза');
  if(rate.length>=ROU_PER_MIN) return skip('слишком часто');
  if(lim>0 && (el.vcnt[login]||0)>=lim) return skip('лимит на зрителя');
  if(mode==='add'){
    const low=nick.toLowerCase(), has=l=>(l||[]).some(p=>p.n.toLowerCase()===low);
    if(has(el.people) || has(el.used)) return skip('уже в списке');
    if(el.people.length>=ROU_PEOPLE) return skip('список участников полон');
    el.people=[...el.people, { n:nick, w:1 }]; el.source='list'; pendMark(el.id, 'p:'+nick);
  } else {
    if(giveBusy(el) || prizePending(el)) return skip('розыгрыш занят');   // приз ждёт выбранный зритель
    if(!hasPrizes(el)) return skip('нет призов');
    if(!giveSpin(el, { who:nick })) return skip('не получилось');
  }
  if(lim>0 || mode==='add') el.vcnt[login]=Math.min(999, (el.vcnt[login]||0)+1);
  rouLastRun[kind]=now; rate.push(now);
  return true;
}
function noteReward(msg, text){
  rouSeenRw.delete(msg.reward); rouSeenRw.set(msg.reward, { u:rouNick(msg), x:String(text||'').slice(0,40), t:Date.now() });
  while(rouSeenRw.size>8) rouSeenRw.delete(rouSeenRw.keys().next().value);
  if(!$('gRSeen').hidden) renderSeen();
}

// ---------- пульты разных версий в одной комнате ----------
// Старый пульт, получив экран, отбрасывает поля, которых не знает, и присылает его обратно уже без них.
// Менять их он не может, поэтому они берутся из своей копии элемента: той, что он видел, без наших правок mine, о которых он ещё
// не знает (их потом вернёт replayOwn). true: что-то вернулось, экран надо отправить.
const GIVE_NEW=['gw','parked','source','people','used','once','cOn','cWord','cWho','cMode','cCd','cLim','rOn','rId','rOne','rWord','rMode','rCd','rLim','vcnt','vfx','key','kc','ksim','fxc'];
const GIVE_NEW_OF={ raffle:['mode','prizes','segs','win','pz','tst','ro','keep','secs','hideAfter','to','odds','who'], case:[], roulette:['wsnd'] };
const GIVE_OLD_ROULETTE=new Set(['people','used','once','cOn','cWord','cWho','cMode','cCd','cLim','rOn','rId','rOne','rWord','rMode','rCd','rLim','vcnt']);   // это старый пульт знает сам
function giveKeep(s, wv, mine){
  if(wv>=GIVE_HOLD_WV) return false;
  let did=false;
  for(const r of drawList(s)){
    if(!isGive(r)) continue;
    const own=r.type==='raffle' ? mine?.top.get('raffle') : mine?.els.get(r.id);
    const l=own ? own.b : byId(r.id); if(!l || l.id!==r.id || l.type!==r.type) continue;
    if(r.type!=='raffle'){
      if(l.hideAfter===0 && r.hideAfter===3){ r.hideAfter=0; did=true; }
      for(const k of ['mode','prize','pimg',...(r.type==='case' ? ['names'] : [])]) if(l[k]!==undefined && canonJSON(l[k])!==canonJSON(r[k])){ r[k]=cloneJ(l[k]); did=true; }
    }
    for(const k of ['flow','pOnce','run','d3','pm', ...(r.type==='raffle' ? ['st','last'] : [])]) if(l[k]!==undefined && canonJSON(l[k])!==canonJSON(r[k])){ r[k]=cloneJ(l[k]); did=true; }
    for(const key of ['prizes','items', ...(r.spinAt===l.spinAt ? ['segs'] : [])]) if(r[key] && keepMarks(l[key]||[], r[key])) did=true;
    if(wv>=GIVE_WV) continue;
    for(const k of [...GIVE_NEW, ...GIVE_NEW_OF[r.type]]){
      if(r.type==='roulette' && GIVE_OLD_ROULETTE.has(k) || k==='to' && r.phase==='spin' && r.spinAt!==l.spinAt) continue;   // старый пульт уже прокрутил ленту сам
      if(l[k]!==undefined && canonJSON(l[k])!==canonJSON(r[k])){ r[k]=cloneJ(l[k]); did=true; }
    }
    if(r.type==='roulette') for(const k of ['prizes','segs']) r[k].forEach((p, i)=>{
      const was=l[k]?.[i]; if(was?.n!==p.n) return;
      for(const f of ['img','r','sp']) if(was[f]!==undefined && p[f]===undefined){ p[f]=was[f]; did=true; }
    });
  }
  return did;
}
// выбывшие призы и выбранные модельки старый пульт прислал без отметок, а список мог и подвинуть: приз ищется на своём месте, потом по названию
function keepMarks(was, list){
  let did=false;
  for(const mark of ['out','m']) was.forEach((p, i)=>{
    if(!p[mark]) return;
    const same=q=>q?.n===p.n, q=same(list[i]) ? list[i] : list.find(q=>same(q) && !q[mark]);
    if(q && !q[mark]){ q[mark]=p[mark]; did=true; }
  });
  return did;
}
// Ленту одновременно поменяли в двух пультах, и остаётся чужой вариант cur. Победитель, названный здесь (b → a), остаётся победителем
function keepWinners(b, a, cur){
  const own=a.winners.filter(w=>!b.winners.includes(w) && !cur.winners.includes(w));
  if(!own.length || !b.winners.every(w=>cur.winners.includes(w))) return cur;   // там победителей обнулили
  return { ...cur, winners:[...cur.winners, ...own].slice(-50) };
}

// ---------- удаление ----------
// Удаляя розыгрыш, убираем и его отложенные виды
function giveWithSibs(set){
  for(const id of [...set]){ const e=byId(id); if(e && isGive(e)) for(const s of giveSibs(e)) if(isParked(s)) set.add(s.id); }
  return set;
}
// один вопрос, одинаковый на всех путях удаления
function giveAskRemove(list){
  const one=new Set(list.map(e=>e.gw||e.id)).size===1 && list.every(isGive);
  return kitConfirm(one ? 'Призы и участники пропадут. Вернуть можно через Ctrl+Z.' : 'Призы и участники розыгрышей пропадут. Вернуть можно через Ctrl+Z.',
    { title:one ? 'Удалить розыгрыш?' : 'Удалить выбранное?', ok:one ? 'Удалить розыгрыш' : 'Удалить', danger:true });
}
