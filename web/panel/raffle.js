// Вкладка «Розыгрыш»: один розыгрыш, четыре вида. «Лента» (элемент raffle, лежит в state.raffle), «Кейс» (case),
// «Колесо» и «Капсулы» (roulette, поле view). У каждого вида свой элемент; виды одного розыгрыша связаны общим gw, и на
// экране из них только один: остальные отложены (parked), скрыты и не показываются в слоях. Участники из чата всегда
// копятся в ленте: пока идёт сбор для другого вида, на экране её карточка (поле to называет, что крутить потом).
// Загружается перед moderator.js (boot.js): всё из moderator.js берётся только при вызове, привязки — в giveInit().

// Пульты старше этой версии не знают новых полей розыгрыша и выбрасывают их
const GIVE_WV=27;
// Пульты до 1.2.0-rc.3 не знают, что разыгрывают кейс, колесо и капсулы, а «держать итог: 0» у них превращается в 3 секунды
const GIVE_HOLD_WV=32;
// Виджет старее этого разгоняет ленту дольше: пока такой на связи, прокрутки идут по его времени, иначе он спрятал бы итог
// раньше, чем показал, и отсчёт ответа победителя у него был бы короче
const RAF_SHORT_WV=30;
const rafShort=at=>[...widgets.values()].some(h=>Date.now()-h.at<=9000 && (h.ver||0)<RAF_SHORT_WV) ? 0 : at;
const GIVE_VIEW={ reel:{ type:'raffle', ico:'📼', name:'Лента' }, case:{ type:'case', ico:'📦', name:'Кейс' }, wheel:{ type:'roulette', ico:'🎡', name:'Колесо' }, capsule:{ type:'roulette', ico:'🔮', name:'Капсулы' } };
const viewOf=el=>el.type==='raffle' ? 'reel' : el.type==='case' ? 'case' : el.view==='wheel' ? 'wheel' : 'capsule';
const cryptoUnit=()=>{ const r=new Uint32Array(1); crypto.getRandomValues(r); return r[0]/2**32; };
const trp=t=>window.HudiniI18n ? window.HudiniI18n.t(t) : t;

// ---------- пульт старой версии в комнате ----------
// Пульт до 1.2.0-rc.2 сам крутит по команде чата и по концу сбора и не знает ни режима «Приз зрителю», ни вида, для которого идёт
// сбор. Hudini Host называет такие пульты среди модераторов (старые и без номера версии). Со старым Host их видно только по
// экрану, который они присылают: помним об этом OLD_PANEL_MS.
const OLD_PANEL_MS=10*60e3, oldPanelAt=new Map();   // комната → когда старый пульт присылал экран
const noteOldPanel=()=>oldPanelAt.set(room, Date.now());
function oldPanelHere(){
  const mods=window.HostInfo?.mods?.();
  return mods ? mods.some(m=>m.old && !m.ver) : Date.now()-(oldPanelAt.get(room) ?? -Infinity)<OLD_PANEL_MS;
}
const oldPanelBreaks=G=>G.type==='raffle' ? G.mode==='prize' : G.source==='chat' || namesMode(G);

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
      if(e.type==='raffle'){ stopCollect(e); e.to=''; }   // карточка уходит с экрана вместе со своим сбором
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
  if(client?.connected && !offlineWait){ rafFlush(); rafReset(el); }
  return el;
}
function addRaffle(){
  if(state.raffle) return null;
  const el=makeRaffle();
  el.hidden=$('addHidden').checked;
  beginChange(); state.raffle=el; commit();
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
  return el.items.map(it=>({ n:it.n, w:it.p, c:RARITY7[it.r], img:it.img, r:it.r, sp:it.sp }));
}
const rankOf=ch=>ch>=0.3 ? 2 : ch>=0.15 ? 3 : ch>=0.06 ? 4 : ch>=0.02 ? 5 : 6;
// записать общий список в элемент другого вида; то, чего у источника нет, берётся у приза с тем же названием
function setPrizes(el, list){
  const old=new Map(prizesOf(el).map(p=>[p.n, p]));
  if(el.type==='case'){
    const plain=list.filter(p=>!p.sp), total=plain.reduce((a,p)=>a+p.w,0), as100=Math.abs(total-100)<0.5 || !total;
    const items=list.map(p=>{
      const was=old.get(p.n)||{}, pct=as100 || p.sp ? p.w : Math.round(p.w/total*10000)/100;
      return { n:p.n, r:p.r ?? was.r ?? rankOf(total ? p.w/total : 0), p:Math.min(100, pct), img:p.img || was.img || '', sp:p.sp ? 1 : 0 };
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
const SHARED_KEYS=['source','people','used','once','vcnt','cOn','cWord','cWho','cMode','cCd','cLim','rOn','rId','rOne','rWord','rMode','rCd','rLim','font','color','vol','vfx','key','kc','ksim','fxc','who','odds','mode'];
// общие настройки вида G переезжают в вид T
function copyCommon(G, T){
  const o={ ...T };
  if(o.mode!==G.mode && hasResult(o)) removeResult(o);   // прежний итог этого вида разыгрывал другое
  if(o.type==='raffle') unPrize(o);
  for(const k of SHARED_KEYS) if(G[k]!==undefined) o[k]=cloneJ(G[k]);
  if(G.type!=='case'){ o.x=G.x; o.y=G.y; }   // кейс всегда на весь экран, своего места у него нет
  const title=ownTitle(G); if(title) o[titleKey(o)]=title;
  o[accentKey(o)]=G[accentKey(G)];
  o.hideAfter=G.hideAfter;
  setWinSound(o, winSound(G));
  const list=prizesOf(G); if(list.length) setPrizes(o, cloneJ(list));
  const own=G.type==='raffle' && G.keep ? G.keep : G;
  if(namesMode(G) || own.prize || own.pimg){ o.prize=own.prize||''; o.pimg=own.pimg||''; }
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
  const pending=mine && T.source==='chat' && (c.phase==='collect' || c.phase==='closed' && !!c.to);
  const S=pending && T!==c ? c : T;
  if(c && mine) c.to=S===c && T!==c ? T.id : '';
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
function giveLoose(el){ if(isGive(el)){ el.gw=''; el.parked=false; } return el; }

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
    if(el.phase==='collect' && rafWanted(el, text, msg)){
      const m=rafEntries(el.id); if(m.has(user)) continue;
      m.set(user, { user:msg?.user||user, color:msg?.color||'#ffffff', sub:!!(msg?.sub || msg?.badge==='broadcaster') });
      el.n=m.size; rafSave(el.id); any=true;
    }
    // победитель отвечает в чат
    if(el.phase==='spin' && el.confirm && !el.ok && user===el.wlogin && nowMs() > el.spinAt+rafOpen(el)+RAFFLE_SPIN && Date.now() < el.cUntil){
      el.ok=true; if(!el.winners.includes(el.winner)) el.winners.push(el.winner); any=true; toast(`✅ ${el.winner} на связи`);
    }
  }
  return any;
}
function startCollect(G, ms){
  const C=ensureCollector(G);
  G.source='chat';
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
function rafSpin(el, test){
  const got=pickName(el, test); if(!got) return false;
  const { pool, win } = got;
  const rar=()=>{ const x=Math.random(); return x<.6?0:x<.82?1:x<.92?2:x<.98?3:4; };
  el.reel=Array.from({ length:RAFFLE_REEL }, (_, i)=>{
    if(i===RAFFLE_WIN) return [win[1].user, Math.random()<.5?4:3];
    const p=pool[Math.random()*pool.length|0][1]; return [p.user, rar()];
  });
  unPrize(el);
  el.phase='spin'; el.closeAt=0; el.spinAt=Date.now()+400; el.ro=rafShort(el.spinAt); el.jit=(Math.random()-0.5)*0.8; el.pz=0; el.tst=test ? el.spinAt : 0;
  el.winner=win[1].user; el.wlogin=test ? '' : win[0]; el.ok=false;
  el.cUntil = el.confirm && el.source==='chat' && !test ? el.spinAt+rafOpen(el)+RAFFLE_SPIN+700+el.confirm*1000 : 0;
  if(!test){
    if(!el.cUntil && !el.winners.includes(el.winner)) el.winners=[...el.winners, el.winner].slice(-50);
    if(el.source==='list') takeFromList(el, el.winner);
    giveHist('hudini.rafHist', { v:el.winner });
  }
  el.hidden=false; el.parked=false;
  rafHold(el);
  return true;
}
// лента «Приз зрителю»: приз по шансам для выбранного ника
function reelPrize(el, nick, test){
  const win=rouPickIdx(el.prizes, cryptoUnit(), x=>x.w>0 ? x.w : 0);
  if(win<0){ toast('Добавь призы с шансом больше 0'); return false; }
  el.segs=el.prizes.map(x=>({ ...x })); el.win=win;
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
  const pool=el.items.map((it,i)=>[i,it.p]).filter(([i,p])=>p>0 && (spOk || !el.items[i].sp)); if(!pool.length) return -1;
  const total=pool.reduce((a,[,p])=>a+p,0);
  let x=cryptoUnit()*total; for(const [i,p] of pool){ x-=p; if(x<0) return i; } return pool[pool.length-1][0];
}
// forced: победитель «Кто выиграет», уже выбранный из участников
function caseOpen(el, donor, amount, test, forced){
  const names=forced!=null, items=names ? el.names : el.items;
  if(!items.some(it=>it.p>0 && !it.sp)) return toast('Добавь призы с шансом больше 0'), false;
  if(!names) el.names=[];
  // вид этого открытия: у случайного решается здесь, сильной случайностью, и зрители про него не знают
  const kind = el.kind==='random' ? (cryptoUnit()<0.5 ? 'bait' : 'normal') : el.kind;
  el.kindNow = el.kind==='random' ? kind : '';
  const spOk = kind==='second';   // карточка «Перекрут» выпадает только во втором шансе
  const win=names ? forced : casePick(el, spOk);
  const all=items.map((_, i)=>i).filter(i=>spOk || !items[i].sp);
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
  const pi=drawn ? drawn.win : roulettePrize(el, cryptoUnit());
  if(pi<0) return toast('Добавь призы с шансом больше 0'), false;
  let viewer=String(who||'').trim().slice(0,40);
  if(!test && !drawn){
    if(!viewer){ const pj=roulettePerson(el, cryptoUnit()); if(pj>=0) viewer=el.people[pj].n; }
    if(!viewer) return toast('Впиши ник зрителя или добавь участников'), false;
    takeFromList(el, viewer);
  }
  const was = el.spinAt && el.win>=0 ? rouTarget(el).rest : 0;
  el.from=was; el.segs=(drawn ? drawn.list : el.prizes).map(x=>({ ...x })); el.win=pi; el.jit=(cryptoUnit()-0.5)*0.8; el.viewer=drawn && test ? '' : viewer;
  el.spinAt=Date.now()+400; el.hidden=false; el.parked=false; delete el.ttl;
  if(!test) giveHist('hudini.rouHist', { v:viewer, n:drawn ? el.prize : el.segs[pi].n });
  return true;
}
function rouReset(el){ if(el.spinAt && el.win>=0) el.from=rouTarget(el).rest; el.spinAt=0; el.win=-1; el.segs=[]; el.viewer=''; }

const namesMode=G=>G.mode==='names';   // «Кто выиграет»; иначе «Приз зрителю»
function giveBusy(G, now=nowMs()){
  if(G.type==='case') return !!G.openAt && now<G.openAt+caseT(G).reveal;
  if(G.type==='roulette') return rouBusy(G, now);
  return G.phase==='spin' && now<G.spinAt+rafOpen(G)+RAFFLE_SPIN+700;
}
const hasResult=G=>G.type==='raffle' ? G.phase==='spin' : G.type==='case' ? !!G.openAt : !!G.spinAt && G.win>=0;
const hasPrizes=G=>prizesOf(G).some(p=>p.w>0 && !p.sp);
// есть ли из чего крутить (без сообщений на экране)
function giveCanSpin(G){
  if(namesMode(G)) return !!rafPick(G);
  if(!hasPrizes(G)) return false;
  return G.source==='chat' ? !!rafPick(G) : !!G.people.length;
}
// Крутить розыгрыш G. who: ник из поля «Один ник»; test: проверка, участники и победители не меняются
function giveSpin(G, { who='', amount='', test=false }={}){
  if(giveBusy(G)) return toast('Розыгрыш ещё крутится'), false;
  let ok, nick=String(who||'').trim().slice(0,40), fromChat=false;
  // проверка закрыла бы сбор (или встала бы поверх его карточки), а участники и победители от неё меняться не должны
  const card=raf();
  if(test && card && (card===G && card.phase==='collect' || card.to===G.id)) return toast('«Тест» недоступен, пока на экране сбор участников'), false;
  if(namesMode(G)){
    if(G.source==='one') return toast('Для одного ника выбери «Приз зрителю»'), false;
    if(G.type==='raffle') ok=rafSpin(G, test);
    else {
      const won=namesSpin(G, test); ok=!!won;
      const c=raf(); if(won && !test && G.source==='chat' && c && !c.winners.includes(won)) c.winners=[...c.winners, won].slice(-50);
    }
  } else {
    if(!hasPrizes(G)) return toast('Добавь призы с шансом больше 0'), false;
    if(!test && !nick){
      if(G.source==='chat'){
        const got=rafPick(G);
        if(!got) return toast(giveList(G).length ? 'Все участники уже выиграли или не ответили' : 'Участников пока нет'), false;
        nick=got.win[1].user; fromChat=true;
      } else if(G.source==='list' || G.type==='roulette'){   // колесо и капсулы без ника берут из списка
        const i=rouPickIdx(G.people, cryptoUnit(), x=>x.w); if(i>=0) nick=G.people[i].n;
      }
      if(!nick) return toast(G.source==='list' ? 'Добавь участников в список' : 'Впиши ник зрителя'), false;
    }
    ok=G.type==='case' ? caseOpen(G, nick, amount) : G.type==='roulette' ? rouSpin(G, nick, test) : reelPrize(G, nick, test);
    if(ok && !test){
      if(G.type!=='roulette') takeFromList(G, nick);
      const c=raf(); if(fromChat && c && !c.winners.includes(nick)) c.winners=[...c.winners, nick].slice(-50);
    }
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
  delete G.ttl;
  if(G.type==='roulette') rouReset(G);
  else if(G.type==='case') Object.assign(G, { names:[], openAt:0, reel:[], reel2:[], win:-1, win2:-1, donor:'', amount:'', kindNow:'', hidden:true });   // между открытиями кейс скрыт
  else {
    unPrize(G);
    if(G.phase==='spin') G.phase=rafEntries(G.id).size ? 'closed' : 'idle';
    Object.assign(G, { reel:[], winner:'', wlogin:'', ok:false, cUntil:0, spinAt:0, ro:0, pz:0, tst:0, segs:[], win:-1 });
  }
}
function rafReset(el){
  unPrize(el);
  Object.assign(el, { phase:'idle', closeAt:0, n:0, reel:[], winner:'', wlogin:'', winners:[], ok:false, cUntil:0, spinAt:0, ro:0, pz:0, tst:0, segs:[], win:-1, to:'' });
  delete el.ttl;
  clearTimeout(rafSaveT); rafSaveT=rafSaveFn=null;
  rafPool.set(el.id, new Map()); rafSkip.delete(el.id); HudiniStore.remove(rafKey(el.id));
}
// новый розыгрыш: результат убран, участники из чата и победители обнулены
function newGive(G){
  removeResult(G);
  const c=raf(); if(!c || G.source!=='chat' && c!==G) return;
  const back=c!==G && c.to===G.id;
  rafReset(c);
  if(back) arrange(G, !c.hidden);
}

// ---------- несколько пультов: по часам и по команде крутит один ----------
const claimKey=(kind, ...parts)=>parts.some(p=>!p) ? null : [kind, ...parts].join('-').replace(/[^A-Za-z0-9-]/g,'').slice(0,64);
const spunAt=G=>G.type==='case' ? G.openAt : G.spinAt;
const spunSince=(G, t)=>spunAt(G)>=t;
const rafClaimed=new Set();
function claimOnce(key, fn){ if(rafClaimed.has(key)) return; rafClaimed.add(key); if(rafClaimed.size>200) rafClaimed.delete(rafClaimed.values().next().value); claimChat(key, fn); }
// У кнопки нет общего номера сообщения: заявку называет сам розыгрыш, каким он был до прокрутки. spinAt после сброса снова 0,
// а jit каждая прокрутка берёт заново
const spinKey=G=>claimKey('b', G.id, String(spunAt(G)||0), String(Math.round((G.jit||0)*1e9)));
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
    const el=raf(); if(!el) return;
    if(el.phase==='collect' && el.closeAt && now>=el.closeAt){
      const at=el.closeAt, to=el.to, id=el.id;
      el.closeAt=0; el.phase='closed'; any=true;
      if(el.auto){
        const target=giveTarget(el);
        // заявку шлёт только пульт, которому есть из чего крутить: у пульта без чата список участников пуст
        if(giveCanSpin(target)) claimOnce(claimKey('a', id, String(at)), ()=>{
          const c=raf(); if(!c || c.id!==id || c.phase!=='closed' || c.to!==to) return;   // другой пульт уже крутит
          const t=giveTarget(c); if(giveSpin(t)){ renderAll(); publishNow(1); }
        });
        else if(chatWs) toast('Участников пока нет');
      }
    }
    // победитель не ответил: крутим снова без него
    if(el.phase==='spin' && !rafPrizeSpin(el) && el.confirm && !el.ok && el.cUntil && now>=el.cUntil+1500){
      const at=el.cUntil, id=el.id, login=el.wlogin;
      let sk=rafSkip.get(id); if(!sk){ sk=new Set(); rafSkip.set(id, sk); } sk.add(login);
      if(rafEntries(id).size) claimOnce(claimKey('r', id, String(at)), ()=>{
        const c=raf(); if(!c || c.id!==id || c.phase!=='spin' || c.ok || c.cUntil!==at) return;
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
// первый розыгрыш на экране, который ждёт это сообщение: [элемент, сторона]
function giveListener(text, msg){
  for(const el of giveEls()){ if(isParked(el)) continue; const k=rouKind(el, text, msg); if(k) return [el, k]; }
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
    if(giveBusy(el)) return skip('розыгрыш занят');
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
// Менять их он не может, поэтому они берутся из своей копии элемента. true: что-то вернулось, экран надо отправить.
const GIVE_NEW=['gw','parked','source','people','used','once','cOn','cWord','cWho','cMode','cCd','cLim','rOn','rId','rOne','rWord','rMode','rCd','rLim','vcnt','vfx','key','kc','ksim','fxc'];
const GIVE_NEW_OF={ raffle:['mode','prizes','segs','win','pz','tst','ro','keep','secs','hideAfter','to','odds','who'], case:[], roulette:['wsnd'] };
const GIVE_OLD_ROULETTE=new Set(['people','used','once','cOn','cWord','cWho','cMode','cCd','cLim','rOn','rId','rOne','rWord','rMode','rCd','rLim','vcnt']);   // это старый пульт знает сам
function giveKeep(s, wv){
  if(wv>=GIVE_HOLD_WV) return false;
  let did=false;
  for(const r of drawList(s)){
    if(!isGive(r)) continue;
    const l=byId(r.id); if(!l || l.type!==r.type) continue;
    if(r.type!=='raffle'){
      if(l.hideAfter===0 && r.hideAfter===3){ r.hideAfter=0; did=true; }
      for(const k of ['mode','prize','pimg',...(r.type==='case' ? ['names'] : [])]) if(l[k]!==undefined && canonJSON(l[k])!==canonJSON(r[k])){ r[k]=cloneJ(l[k]); did=true; }
    }
    if(wv>=GIVE_WV) continue;
    for(const k of [...GIVE_NEW, ...GIVE_NEW_OF[r.type]]){
      if(r.type==='roulette' && GIVE_OLD_ROULETTE.has(k) || k==='to' && r.phase==='spin') continue;   // старый пульт уже прокрутил ленту сам
      if(l[k]!==undefined && canonJSON(l[k])!==canonJSON(r[k])){ r[k]=cloneJ(l[k]); did=true; }
    }
    if(r.type==='roulette') for(const k of ['prizes','segs']) r[k].forEach((p, i)=>{
      const was=l[k]?.[i]; if(was?.n!==p.n) return;
      for(const f of ['img','r','sp']) if(was[f]!==undefined && p[f]===undefined){ p[f]=was[f]; did=true; }
    });
  }
  return did;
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

// ================== ВКЛАДКА ==================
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
let gPoolAll=false, gVwTab='c';
// состояние розыгрыша одним словом: [метка, цвет]
function giveStatus(G){
  const c=raf(), S=stageOf(G);
  if(giveBusy(G)) return ['крутится', 'k-ok'];
  if(S===c && c.source==='chat' && c.phase==='collect') return ['идёт сбор', 'k-ok'];
  if(S===c && c.phase==='closed') return ['сбор закрыт', 'k-warn'];
  if(S.hidden && G.type!=='case') return ['скрыт', 'k-dot'];
  if(hasResult(G)) return ['есть итог', 'k-ok'];
  return ['готов', 'k-dot'];
}
function giveInfo(G){
  if(G.type==='case') return G.openAt ? (giveBusy(G) ? 'Кейс открывается на стриме…' : namesMode(G) ? `Победитель: ${caseItems(G)[caseWinIdx(G)]?.n || '—'}` : `Выпало: ${G.items[caseWinIdx(G)]?.n || '—'}${G.donor ? ' · '+G.donor : ''}`) : '';
  if(G.type==='roulette') return giveBusy(G) ? 'Крутится на стриме…' : !hasResult(G) ? '' : namesMode(G) ? `Победитель: ${G.segs[G.win]?.n || '—'}` : `Выпало: ${G.segs[G.win]?.n || '—'}${G.viewer ? ' · '+G.viewer : ''}`;
  if(G.phase!=='spin') return '';
  if(giveBusy(G)) return 'Крутится на стриме…';
  if(rafPrizeSpin(G)) return `Выпало: ${G.segs[G.win].n}${G.winner ? ' · '+G.winner : ''}`;
  if(G.cUntil && !G.ok) return `Победитель: ${G.winner} · ждём ответ в чате`;
  return `Победитель: ${G.winner}`;
}
function renderHead(G){
  const st_=$('gStatus'), [label, cls]=giveStatus(G);
  rafText(st_, label); const want='k-tag '+cls; if(st_.className!==want) st_.className=want;
  const busy=giveBusy(G), again=G.type==='raffle' && namesMode(G) && G.phase==='spin';
  rafText($('gSpin'), again ? '🎰 Ещё победитель' : '🎰 Крутить');
  $('gSpin').disabled=$('gTest').disabled=busy;
  const c=raf(), people=c && (G===c || G.source==='chat') && (rafEntries(c.id).size>0 || c.winners.length>0 || c.phase!=='idle');
  $('gReset').disabled=!hasResult(G) && !people;
  const tip=hasResult(G) ? 'Убрать результат' : 'Новый розыгрыш';
  if($('gReset').dataset.tipNow!==tip){ $('gReset').dataset.tipNow=tip; $('gReset').title=tip; $('gReset').setAttribute('aria-label', tip); }
  const info=giveInfo(G); rafText($('gInfo'), info); $('gInfo').hidden=!info;
}
function renderPeople(G, C){
  const chat=G.source==='chat';
  if(chat){
    const m=state.raffle ? rafEntries(state.raffle.id) : new Map();
    rafText($('gN'), String(m.size));
    const left=C.phase==='collect' && C.closeAt ? Math.max(0, Math.ceil((C.closeAt-nowMs())/1000)) : 0;
    $('gLeftRow').hidden=!left; if(left) rafText($('gLeft'), mmss(left));
    rafText($('gCollect'), C.phase==='collect' ? '⏹ Закрыть сбор' : '▶ Начать сбор');
    $('gChatOff').hidden=!!chatWs;
    const all=[...m].reverse(), shown=gPoolAll ? all.slice(0,300) : all.slice(0,4), box=$('gPool');
    const sig=shown.map(([l])=>l).join()+'|'+gPoolAll;
    if(box._sig!==sig){
      box._sig=sig;
      box.replaceChildren(...shown.map(([login, e])=>{
        const r=document.createElement('div'); r.className='g-who'; r.dataset.login=login;
        const n=document.createElement('span'); n.textContent=e.user; n.dataset.i18nSkip=''; r.appendChild(n);
        if(e.sub){ const t=document.createElement('em'); t.className='k-tag'; t.textContent='саб'; r.appendChild(t); }
        const x=document.createElement('button'); x.type='button'; x.className='k-x'; x.textContent='✕'; x.title='Убрать участника'; r.appendChild(x);
        return r;
      }));
    }
    $('gPoolAll').hidden=all.length<=4;
    rafText($('gPoolAll'), gPoolAll ? 'Свернуть список' : `Показать всех: ${all.length}`);
    setField($('gKw'), C.kw); $('gKw').placeholder=cmdWord('!участвую', streamLang()); $('gKwRow').hidden=C.entry!=='word';
    setField($('gSecs'), String(C.secs||120));
    press($('gEntry'), C.entry); $('gSubs').checked=C.subs; $('gSubx2').checked=C.subx2; $('gAuto').checked=C.auto;
  }
  if(G.source==='list'){
    setField($('gPeople'), peopleText(G.people));
    rafText($('gPeopleN'), `Участников: ${G.people.length} / ${ROU_PEOPLE}`+(G.used.length ? ` · выбыло: ${G.used.length}` : ''));
    $('gFull').hidden=G.people.length<ROU_PEOPLE;
    $('gOnce').checked=G.once; $('gBack').hidden=!G.used.length;
  }
  if(G.source!=='chat'){
    press($('gVwTab'), gVwTab);
    $('gCOn').checked=G.cOn; $('gCWord').placeholder=cmdWord('!крутить', streamLang()); setField($('gCWord'), G.cWord); setField($('gCWho'), G.cWho); setField($('gCMode'), G.cMode); setField($('gCCd'), String(G.cCd)); setField($('gCLim'), String(G.cLim));
    $('gROn').checked=G.rOn; setField($('gRId'), G.rId); $('gRClear').hidden=!G.rId; $('gROne').checked=G.rOne; setField($('gRWord'), G.rWord);
    setField($('gRMode'), G.rMode); setField($('gRCd'), String(G.rCd)); setField($('gRLim'), String(G.rLim));
    renderSkip();
  }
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
// сумма шансов тех призов, что участвуют
function prizeTotal(G){ return prizesOf(G).reduce((a,p)=>a+(p.sp && G.kind!=='second' ? 0 : p.w), 0); }
const gEl=(tag, cls, attrs)=>{ const n=document.createElement(tag); if(cls) n.className=cls; if(attrs) for(const [k,v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
function prizeRow(G, i){
  const p=prizesOf(G)[i], isCase=G.type==='case';
  const row=gEl('div', 'g-prize'+(isCase ? ' g-case' : ''), { 'data-i':i });
  const c=isCase ? gEl('i', 'g-gem') : gEl('input', 'k-swatch', { type:'color', 'data-f':'c', title:'Цвет' });
  const n=gEl('input', 'k-inp', { type:'text', maxlength:40, 'data-f':'n', placeholder:p.sp ? 'Перекрут' : 'Приз' });
  if(p.sp) n.title='Карточка «Перекрут»: выпала — лента крутится ещё раз';
  const box=gEl('label', 'k-inp g-pct'), w=gEl('input', '', { type:'number', min:0, max:isCase ? 100 : 1000, step:'any', 'data-f':'w', title:'Шанс, %' }), suf=gEl('em', 'k-suf'); suf.textContent='%'; box.append(w, suf);
  const del=gEl('button', 'k-x k-del', { type:'button', 'data-act':'del', title:'Убрать приз' }); del.textContent='✕';
  row.append(c, n, box);
  if(G.type!=='roulette') row.appendChild(gEl('button', 'k-x g-img', { type:'button', 'data-act':'img', title:'Картинка приза' }));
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
  const sig=[G.id, G.type, list.length, list.map(p=>p.sp?1:0).join('')].join('|');
  if(box._sig!==sig && !(box.contains(document.activeElement) && box._el===G.id)){
    box._sig=sig; box._el=G.id; box.replaceChildren(...list.map((_, i)=>prizeRow(G, i)));
  }
  [...box.children].forEach((row, i)=>{
    const p=list[i]; if(!p) return;
    const unused=!!p.sp && G.kind!=='second';
    row.classList.toggle('unused', unused);
    const c=row.querySelector('.k-swatch'); if(c) setField(c, p.c);
    const gem=row.querySelector('.g-gem'); if(gem) gem.style.background=p.sp ? '#35d0ff' : RARITY7[p.r];
    setField(row.querySelector('[data-f=n]'), p.n); setField(row.querySelector('[data-f=w]'), String(p.w));
    const r=row.querySelector('[data-f=r]'); if(r) setField(r, String(p.r));
    const img=row.querySelector('.g-img');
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
function renderHistory(G){
  const c=raf();
  const all=[...lsGet('hudini.caseHist', []).map(x=>({ t:x.t, s:`${x.d||trp('тест')} → ${x.n}` })),
    ...lsGet('hudini.rouHist', []).map(x=>({ t:x.t, s:`${x.v||trp('тест')} → ${x.n}` })),
    ...lsGet('hudini.rafHist', []).map(x=>({ t:x.t, s:x.n ? `${x.v||trp('тест')} → ${x.n}` : String(x.v) }))].sort((a,b)=>b.t-a.t).slice(0,40);
  const winners=c && (G===c || G.source==='chat') && c.winners.length ? `${trp('Победители')}: ${c.winners.join(', ')}\n` : '';
  const t=winners+(all.length ? all.map(x=>`${hhmm(x.t)} ${x.s}`).join('\n') : (winners ? '' : '—'));
  const b=$('gHist'); b.dataset.i18nSkip=''; if(b.textContent!==t) b.textContent=t;
}
// «сводка» закрытого раздела: части переводятся по отдельности
const sumText=(id, parts)=>{ const s=parts.filter(Boolean).map(trp).join(' · '); rafText($(id), s.charAt(0).toUpperCase()+s.slice(1)); };
function renderGive(){
  if(!$('gRoot') || $('gRoot').hidden) return;   // вкладка закрыта: нарисуется, когда её откроют
  const G=giveCurrent();
  $('gEmpty').hidden=!!G; $('gBody').hidden=!G; $('gActs').hidden=!G; $('gStatus').hidden=!G;
  $('gOld').hidden=!G || !oldPanelBreaks(G) || !oldPanelHere();
  if(!G){ $('gInfo').hidden=true; $('gWhich').hidden=true; return; }
  fillFonts();
  const v=viewOf(G), names=namesMode(G), c=raf(), S=stageOf(G);
  const C=c || sanitizeEl({ ...raffleDefaults(), id:'raffle' });   // настройки сбора, пока ленты ещё нет
  const tags=new Set(['v-'+v, 'src-'+G.source, names ? 'names' : 'prize']);
  for(const n of $('gRoot').querySelectorAll('[data-gshow]')) n.hidden=!n.dataset.gshow.split(' ').every(g=>g.split(',').some(t=>tags.has(t)));
  // несколько самостоятельных розыгрышей на экране: какой настраивается
  const mine=[...new Map(giveEls().filter(e=>!isParked(e)).map(giveTarget).map(e=>[e.id, e])).values()];
  $('gWhich').hidden=mine.length<2;
  if(mine.length>1){
    const sel=$('gWhichSel'), sig=mine.map(e=>e.id+giveName(e)).join();
    if(sel._sig!==sig){ sel._sig=sig; sel.replaceChildren(...mine.map(e=>new Option(giveName(e), e.id))); }
    setField(sel, G.id);
  }
  renderHead(G);
  // 1. участники
  press($('gSrc'), G.source);
  renderPeople(G, C);
  rafText($('gMore1Sum'), G.source==='chat' ? 'подписчики, шанс x2, автокрутка' : 'запуск зрителями');
  const nPeople=G.source==='chat' ? (c ? rafEntries(c.id).size : 0) : G.source==='list' ? G.people.length : 0;
  sumText('gSum1', G.source==='chat' ? ['Из чата', String(nPeople), c?.phase==='collect' ? 'идёт сбор' : ''] : G.source==='list' ? ['Список', String(nPeople)] : ['Один ник']);
  // 2. как выбрать
  press($('gViews'), v);
  // пока крутится, не меняется ничего, что убрало бы прокрутку со стрима: вид, режим, откуда участники
  for(const [box, cur] of [['gViews', v], ['gSrc', G.source], ['gMode', G.mode]]) for(const b of $(box).children) b.disabled=giveBusy(G) && b.dataset.v!==cur;
  press($('gMode'), G.mode);
  const own=G.keep || G; setField($('gPrize'), own.prize); $('gPimgDel').hidden=!own.pimg;
  if(!names) renderPrizes(G);
  if(G.type==='case'){
    setField($('gKind'), G.kind); $('gSp').hidden=G.kind!=='second' || G.items.some(it=>it.sp);
    setField($('gCaseColor'), G.cc); $('gLogoDel').hidden=!G.logo; $('gLow').checked=G.q==='low';
    setField($('gUhh'), G.uhhText); setField($('gUp'), G.upText);
    renderCaseSounds(G);
  } else setField($('gAccent'), G.accent);
  if(G.type==='raffle') setField($('gCard'), G.card);
  setField($('gFont'), G.font); setField($('gColor'), G.color); setField($('gVol'), String(G.vol)); HudiniKit.fill($('gVol'));
  sumText('gSum2', [GIVE_VIEW[v].name, names ? 'кто выиграет' : 'приз зрителю', names ? '' : `призов: ${prizesOf(G).length}`]);
  // 3. эффект победы
  const snd=winSound(G);
  rafText($('gSnd'), snd ? '✓ Свой звук выбран' : '📁 Выбрать файл'); $('gSndDel').hidden=!snd; $('gSndPlay').hidden=!snd;
  rafText($('gVfx'), G.vfx ? '✓ Видео выбрано' : '🎞 Выбрать файл'); $('gVfxDel').hidden=!G.vfx;
  $('gFxc').checked=G.fxc;
  setField($('gConfirm'), String(C.confirm));
  $('gKeyBox').hidden=!G.vfx; $('gKey').checked=G.key; $('gKeyRow').hidden=!G.key; setField($('gKc'), G.kc); setField($('gKsim'), String(G.ksim)); HudiniKit.fill($('gKsim'));
  if(G.type==='raffle') $('gTicks').checked=G.ticks;
  $('gMore3').hidden=!G.vfx && G.type==='roulette';
  rafText($('gMore3Sum'), G.type==='case' ? 'свои звуки и надписи' : G.type==='raffle' ? 'гринскрин, щелчки ленты' : 'гринскрин');
  const fx=[snd || G.type==='case' && Object.keys(G.snd).length ? 'свой звук' : '', G.vfx ? 'видео' : '', G.fxc ? 'конфетти' : ''].filter(Boolean);
  sumText('gSum3', fx.length ? fx : ['обычный']);
  // 4. на экране
  $('gShown').checked=!S.hidden;
  const title=$('gTitle'); title.maxLength=G.type==='case' ? 40 : G.type==='roulette' ? 30 : 80;
  setField(title, G[titleKey(G)]||'');
  setField($('gHide'), String(G.hideAfter));
  if(G.type!=='case'){ $('gWho').checked=G.who; $('gOdds').checked=G.odds; }
  sumText('gSum4', [S.hidden ? 'скрыт' : 'на стриме', G.hideAfter ? `итог ${G.hideAfter} сек` : 'итог остаётся']);
  renderHistory(G);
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
      else if(target.k==='item'){ const list=el.type==='case' ? el.items : el.prizes; if(list[target.i]) list[target.i].img=src; }
      else if(target.k==='pimg'){ unPrize(el); el.pimg=src; syncCard(el); }
      else if(target.k==='vfx') el.vfx=src;
      else setWinSound(el, src);
      commit();
    }
  }catch(err){ if(!err.shown) toast('Не загрузилось: '+(err.message||err)); }
  hideUpload();
}
function uiSpin(test){
  const G=giveCurrent(); if(!G) return;
  const one=G.source==='one' && !namesMode(G);
  if(!test && one && !$('gNick').value.trim() && !(G.type==='roulette' && G.people.length)) return toast('Впиши ник зрителя');
  const who=!test && one ? $('gNick').value : '', amount=!test && one && G.type==='case' ? $('gAmount').value.trim() : '';
  const run=g=>{
    beginChange();
    const ok=giveSpin(g, { test, who, amount });
    commit();
    if(ok){ setPick(g); if(!test && one){ $('gNick').value=''; $('gAmount').value=''; } }
  };
  // проверка, и когда крутить не из чего (останется только сказать почему): заявка не нужна
  if(test || giveBusy(G) || !(who.trim() ? hasPrizes(G) : giveCanSpin(G))) return run(G);
  const id=G.id, base=spinKey(G);
  const key=freeKey(base), at=Date.now(), asked=room;
  claimChat(key, ()=>{
    const g=byId(id); if(!g || spinKey(g)!==base) return;   // уже прокрутили
    run(g); renderAll(); publishNow(1);
  });
  // заявка у другого пульта, а прокрутки всё нет: сказать, и со следующего нажатия взять новую
  setTimeout(()=>{
    const g=byId(id), c=(state.claims||[]).find(x=>x.m===key);
    if(room!==asked || !g || spinKey(g)!==base || !c || c.o===clientId) return;
    if(!spinLost.has(key)) spinLost.set(key, at);
    toast('Не прокрутилось: нажми «Крутить» ещё раз', 4000);
  }, SPIN_WAIT+100);
}
async function uiReset(){
  const G=giveCurrent(); if(!G) return;
  if(hasResult(G)) return actG(removeResult);
  const c=raf();
  if(c && (c===G || G.source==='chat') && (rafEntries(c.id).size || c.winners.length)){
    const asked=room, id=G.id, spun=spunAt(G);
    if(!await kitConfirm('Участники из чата и победители обнулятся.', { title:'Начать новый розыгрыш?', ok:'Начать заново', danger:true })) return;
    // пока был открыт вопрос, другой пульт мог крутить, сменить вид или удалить розыгрыш, а этот перейти в другую комнату
    const g=giveCurrent();
    if(room!==asked || g?.id!==id || giveBusy(g) || spunAt(g)!==spun) return toast('Пока был открыт вопрос, розыгрыш изменился: ничего не сброшено', 5000);
  }
  actG(newGive);
}
// что разыгрываем: прежний итог был о другом и убирается
function setMode(G, v){
  removeResult(G); G.mode=v;
  if(G.type==='raffle' && v==='prize' && !G.prizes.length) G.prizes=defaultPrizes();
  syncCard(G);
}
function giveInit(){
  const click=(id, fn)=>{ $(id).onclick=fn; };
  const clickV=(id, fn)=>{ $(id).addEventListener('click', e=>{ const b=e.target.closest('button[data-v]'); if(b && !b.disabled) fn(b.dataset.v); }); };
  // открытые разделы запоминаются
  const open=lsGet('hudini.gsteps', null) || { 1:true };
  for(const d of $('gRoot').querySelectorAll('details[data-step]')){
    d.open=!!open[d.dataset.step];
    d.addEventListener('toggle', ()=>{ const s=lsGet('hudini.gsteps', null) || { 1:true }; s[d.dataset.step]=d.open; lsSet('hudini.gsteps', s); });
  }
  clickV('gNew', v=>createGive(v));
  clickV('gViews', v=>switchView(v));
  $('gWhichSel').onchange=e=>{ const el=byId(e.target.value); if(el) giveShow(el); };
  click('gSpin', ()=>uiSpin(false)); click('gTest', ()=>uiSpin(true)); click('gReset', uiReset);
  clickV('gSrc', v=>actG(G=>{
    if(giveBusy(G)) return toast('Сначала дождись конца прокрутки');
    G.source=v;
    if(v==='one' && namesMode(G)){ setMode(G, 'prize'); toast('Одному нику выбирать не из кого: включён «Приз зрителю»', 4000); }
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
  click('gCollect', ()=>actG(G=>{ const c=G.type==='raffle' ? G : raf(); if(c?.phase==='collect' && (c===G || c.to===G.id)) stopCollect(c); else startCollect(G, num($('gSecs').value, 120, 10, 7200)*1000); }));
  bindG('gKw', (c,f)=>c.kw=f.value.slice(0,30), 'input', true);
  bindG('gSecs', (c,f)=>c.secs=Math.round(num(f.value,120,10,7200)), 'change', true);
  clickV('gEntry', v=>actG(G=>{ ensureCollector(G).entry=v; }));
  bindG('gSubs', (c,f)=>c.subs=f.checked, 'change', true);
  bindG('gSubx2', (c,f)=>c.subx2=f.checked, 'change', true);
  bindG('gAuto', (c,f)=>c.auto=f.checked, 'change', true);
  bindG('gConfirm', (c,f)=>c.confirm=Math.round(num(f.value,0,0,600)), 'input', true);
  click('gPoolAll', ()=>{ gPoolAll=!gPoolAll; renderGive(); });
  $('gPool').addEventListener('click', e=>{
    const row=e.target.closest('.g-who'), c=raf(); if(!row || !c || !e.target.closest('button')) return;
    const m=rafEntries(c.id); m.delete(row.dataset.login); rafSave(c.id);
    beginChange(); c.n=m.size; commit();
  });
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
  // призы
  const listOf=G=>G.type==='case' ? G.items : G.prizes;
  click('gAdd', ()=>actG(G=>{
    if(G.type==='case'){ if(G.items.length<40) G.items.push({ n:sT('Предмет'), r:2, p:0, img:'' }); }
    else if(G.prizes.length<ROU_MAX) G.prizes.push({ n:sT('Приз')+' '+(G.prizes.length+1), w:10, c:ROU_COLORS[G.prizes.length%ROU_COLORS.length], note:'' });
  }));
  const spread=(G, share)=>{ const key=G.type==='case' ? 'p' : 'w', used=listOf(G).filter(it=>!it.sp || G.kind==='second'); for(const it of used) it[key]=Math.min(100, Math.round(share(it, used, key)*100)/100); };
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
  const imageDrop=e=>giveCurrent() && giveCurrent().type!=='roulette' ? e.target.closest('.g-prize') : null;
  $('gPrizes').addEventListener('dragover', e=>{ if(imageDrop(e)) e.preventDefault(); });
  $('gPrizes').addEventListener('drop', e=>{ const row=imageDrop(e), f=e.dataTransfer?.files?.[0], G=giveCurrent(); if(!row || !G || !f || !f.type.startsWith('image/')) return; e.preventDefault(); giveSetFile(f, { k:'item', i:+row.dataset.i, id:G.id }); });
  bindG('gKind', (el,f)=>{ el.kind=f.value; if(el.kind==='second') addRespin(el); }, 'change');
  click('gSp', ()=>actG(addRespin));
  bindG('gPrize', (el,f)=>{ if(el.keep) el.keep.prize=f.value.slice(0,120); else el.prize=f.value.slice(0,120); syncCard(el); });
  click('gPimg', ()=>giveUpload({ k:'pimg' }, 'image/*'));
  click('gPimgDel', ()=>actG(el=>{ unPrize(el); el.pimg=''; syncCard(el); }));
  // вид и звук
  bindG('gFont', (el,f)=>el.font=f.value, 'change');
  bindG('gColor', (el,f)=>el.color=f.value);
  bindG('gAccent', (el,f)=>el.accent=f.value);
  bindG('gCard', (el,f)=>el.card=f.value);
  bindG('gCaseColor', (el,f)=>el.cc=f.value);
  bindG('gVol', (el,f)=>el.vol=Number(f.value));
  bindG('gLow', (el,f)=>el.q=f.checked ? 'low' : 'high', 'change');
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
  // на экране
  bindG('gShown', (G,f)=>{ const S=stageOf(G); S.hidden=!f.checked; delete S.ttl; if(f.checked) S.parked=false; }, 'change');
  bindG('gTitle', (el,f)=>{ const k=titleKey(el); el[k]=f.value.slice(0,f.maxLength) || (k==='name' ? 'HUDINI CASE' : ''); });
  bindG('gHide', (el,f)=>el.hideAfter=num(f.value,0,0,120), 'change');
  bindG('gWho', (el,f)=>el.who=f.checked, 'change');
  bindG('gOdds', (el,f)=>el.odds=f.checked, 'change');
  click('gDelete', ()=>{ const G=giveCurrent(); if(G) removeIds([...new Set([G.id, stageOf(G).id])]); });
  $('gFile').onchange=e=>{ const f=e.target.files[0]; e.target.value=''; giveSetFile(f, gFileFor); };
  new MutationObserver(()=>renderGive()).observe($('gRoot'), { attributes:true, attributeFilter:['hidden'] });
  setInterval(renderGive, 500);   // отсчёт сбора и конец прокрутки
}
function addRespin(el){ if(el.items.length<40 && !el.items.some(it=>it.sp)) el.items.push({ n:sT('Перекрут'), r:2, p:10, img:'', sp:1 }); }
