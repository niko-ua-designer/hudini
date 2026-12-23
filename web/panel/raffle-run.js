// Вкладка «Розыгрыш», низ: что происходит сейчас и кнопка «что делать дальше»

// ---------- что сейчас с розыгрышем ----------
const chatEntries=()=>{ const c=raf(); return c ? rafEntries(c.id).size : 0; };
// идёт ли сбор из чата для вида G: на экране его карточка
const collecting=G=>{ const c=raf(); return G.source==='chat' && !!c && stageOf(G)===c && c.phase==='collect'; };
// шаг розыгрыша: крутится, идёт сбор, есть итог, участники собраны, ждёт начала
function giveStep(G){
  if(giveBusy(G)) return 'spin';
  if(collecting(G)) return 'collect';
  if(prizePending(G)) return 'prize';
  if(hasResult(G) || pickOf(G)) return 'done';
  return G.source==='chat' && chatEntries() ? 'people' : 'idle';
}
// состояние розыгрыша одним словом: [метка, цвет]
function giveStatus(G){
  const c=raf(), S=stageOf(G);
  if(giveBusy(G)) return ['крутится', 'k-ok'];
  if(collecting(G)) return ['идёт сбор', 'k-ok'];
  if(S===c && c.phase==='closed') return ['сбор закрыт', 'k-warn'];
  if(S.hidden && G.type!=='case') return ['скрыт', 'k-dot'];
  if(prizePending(G)) return ['ждёт приз', 'k-warn'];
  if(hasResult(G) || pickOf(G)) return ['есть итог', 'k-ok'];
  return ['готов', 'k-dot'];
}
function giveInfo(G){
  const pick=pickOf(G);
  if(pick && giveBusy(G)) return 'Крутится на стриме…';
  if(prizePending(G)) return `Выбран: ${pick.winner}`;
  if(pick && pick!==G) return `Победитель: ${pick.winner}`;
  if(G.type==='case') return G.openAt ? (giveBusy(G) ? 'Кейс открывается на стриме…' : namesMode(G) ? `Победитель: ${caseItems(G)[caseWinIdx(G)]?.n || '—'}` : `Выпало: ${G.items[caseWinIdx(G)]?.n || '—'}${G.donor ? ' · '+G.donor : ''}`) : '';
  if(G.type==='roulette') return giveBusy(G) ? 'Крутится на стриме…' : !hasResult(G) ? '' : namesMode(G) ? `Победитель: ${G.segs[G.win]?.n || '—'}` : `Выпало: ${G.segs[G.win]?.n || '—'}${G.viewer ? ' · '+G.viewer : ''}`;
  if(G.phase!=='spin') return '';
  if(giveBusy(G)) return 'Крутится на стриме…';
  if(rafPrizeSpin(G)) return `Выпало: ${G.segs[G.win].n}${G.winner ? ' · '+G.winner : ''}`;
  if(G.cUntil && !G.ok) return `Победитель: ${G.winner} · ждём ответ в чате`;
  return `Победитель: ${G.winner}`;
}
// почему «Крутить» сейчас не сработает; пусто: можно
function giveWhy(G){
  if(!namesMode(G)){
    if(!hasPrizes(G)) return prizesOf(G).some(p=>p.out) ? 'Все призы разыграны' : 'Добавь призы с шансом больше 0';
    if(prizePending(G)) return '';
    // колесо и капсулы без ника берут его из списка
    if(G.source==='one') return $('gNick').value.trim() || G.type==='roulette' && G.people.length ? '' : 'Впиши ник зрителя';
  }
  if(G.source==='list' && !G.people.length) return 'Добавь участников в список';
  if(G.source==='list' && !namesMode(G) || rafPick(G)) return '';
  return giveList(G).length ? 'Все участники уже выиграли или не ответили' : 'Участников пока нет';
}

// ---------- кнопки ----------
let testRun='';   // id и время последней проверки кейса или колеса из этого пульта
const testKey=G=>G.id+':'+spunAt(G);
const isTestResult=G=>pickOf(G) ? G.type==='raffle' && G.tst===G.spinAt && !!G.tst : G.type==='raffle' ? !!G.tst && G.tst===G.spinAt : testRun===testKey(G);
// есть что обнулить кнопкой «Новый розыгрыш»: участники из чата или прошлые победители
function hasRound(G){
  if(!namesMode(G) && prizesOf(G).some(p=>p.out)) return true;
  const c=raf();
  return !!c && (G===c || G.source==='chat') && (chatEntries()>0 || c.winners.length>0 || c.phase!=='idle');
}
// кнопки для каждого шага; первая главная
function giveButtons(G, step){
  const chat=G.source==='chat';
  const start=chat && !chatEntries() ? 'gCollect' : 'gSpin';
  if(step==='spin') return G.run ? ['gSpin', 'gStop'] : ['gSpin'];
  if(G.run) return ['gSpin', 'gStop', 'gHideResult'];
  if(step==='prize') return ['gSpin', 'gHideResult'];
  if(step==='collect') return ['gSpin', 'gCollect'];
  if(step==='done') return [isTestResult(G) ? start : 'gSpin', 'gHideResult'];
  // пока на экране стоит карточка сбора для другого вида, проверка открыла бы его поверх неё
  const list=raf()?.to===G.id ? [start] : [start, 'gTest'];
  if(hasRound(G)) list.push('gNewRound');
  return list;
}
function renderRun(G){
  const step=giveStep(G), shown=giveButtons(G, step);
  const [label, cls]=giveStatus(G), status=$('gStatus'), want='k-tag '+cls;
  rafText(status, label); if(status.className!==want) status.className=want;
  rafText($('gSpin'), step==='spin' ? '🎰 Крутится' : step==='prize' ? '🎰 Крутить приз' : step==='done' && namesMode(G) && !isTestResult(G) ? '🎰 Ещё победитель' : '🎰 Крутить');
  rafText($('gCollect'), step==='collect' ? '⏹ Закрыть сбор' : '▶ Начать сбор');
  for(const b of $('gActs').children){
    b.hidden=!shown.includes(b.id);
    b.classList.toggle('k-primary', b.id===shown[0]);
  }
  $('gActs').classList.toggle('g-stacked', shown.length>2);
  const why=step==='spin' || !shown.includes('gSpin') ? '' : giveWhy(G);
  $('gSpin').disabled=step==='spin' || !!why;
  $('gTest').disabled=step==='spin';
  rafText($('gWhy'), why); $('gWhy').hidden=!why;
  const info=giveInfo(G); rafText($('gInfo'), info); $('gInfo').hidden=!info;
  renderCount(G, step);
}
function renderCount(G, step){
  const c=raf(), show=G.source==='chat' && step!=='spin' && (step==='collect' || chatEntries()>0);
  $('gCount').hidden=!show;
  rafText($('gN'), String(chatEntries()));
  const left=step==='collect' && c.closeAt ? Math.max(0, Math.ceil((c.closeAt-nowMs())/1000)) : 0;
  $('gLeftRow').hidden=!left; if(left) rafText($('gLeft'), mmss(left));
}

// ---------- действия ----------
function uiSpin(test){
  const G=giveCurrent(); if(!G) return;
  const one=G.source==='one' && !namesMode(G);
  if(!test && one && !$('gNick').value.trim() && !(G.type==='roulette' && G.people.length)) return toast('Впиши ник зрителя');
  const who=!test && one ? $('gNick').value : '', amount=!test && one && G.type==='case' ? $('gAmount').value.trim() : '';
  const run=g=>{
    beginChange();
    const ok=giveSpin(g, { test, who, amount });
    commit();
    if(!ok) return;
    setPick(g);
    testRun=test ? testKey(g) : '';
    if(!test && one){ $('gNick').value=''; $('gAmount').value=''; }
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
// начать сбор из чата (или продолжить с теми же участниками)
const uiCollect=()=>actG(G=>startCollect(G, num($('gSecs').value, 120, 10, 7200)*1000));
const uiCloseOrCollect=()=>{ const G=giveCurrent(); if(G && collecting(G)) actG(()=>stopCollect(raf())); else uiCollect(); };
const uiHideResult=()=>actG(removeResult);
async function uiNewRound(){
  const G=giveCurrent(); if(!G) return;
  if(chatEntries() || raf()?.winners.length){
    const asked=room, id=G.id, spun=spunAt(G);
    if(!await kitConfirm('Участники из чата и победители обнулятся.', { title:'Начать новый розыгрыш?', ok:'Начать заново', danger:true })) return;
    // пока был открыт вопрос, другой пульт мог крутить, сменить вид или удалить розыгрыш, а этот перейти в другую комнату
    const g=giveCurrent();
    if(room!==asked || g?.id!==id || giveBusy(g) || spunAt(g)!==spun) return toast('Пока был открыт вопрос, розыгрыш изменился: ничего не сброшено', 5000);
  }
  actG(newGive);
}
function initRun(){
  $('gSpin').onclick=()=>uiSpin(false);
  $('gTest').onclick=()=>uiSpin(true);
  $('gCollect').onclick=uiCloseOrCollect;
  $('gResume').onclick=uiCollect;
  $('gHideResult').onclick=uiHideResult;
  $('gStop').onclick=()=>actG(G=>{ G.run=false; });
  $('gNewRound').onclick=uiNewRound;
  $('gNick').addEventListener('input', ()=>renderGive());
}
