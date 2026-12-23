// Несколько призов: сначала лента выбирает зрителя, потом выбранный вид крутит ему приз.
// Зрителя показывает лента, та же, что собирает участников. У вида «Лента» это он сам, у остальных она встаёт вместо вида
// (поле to), пока приз не начал крутиться.

// ---------- что сейчас ----------
// лента с выбранным зрителем вида G: null, если такой нет
function pickOf(G){
  const c=raf(); if(!G || !c || c.phase!=='spin') return null;
  if(c===G) return G.st>0 && G.st===G.spinAt ? G : null;
  return c.to===G.id ? c : null;
}
// зритель выбран, приз ещё не крутили
function prizePending(G){ const c=pickOf(G); return !!c && c.st>0 && c.st===c.spinAt; }
const reelEnd=el=>el.spinAt+rafOpen(el)+RAFFLE_SPIN+700;
// когда закончилась последняя прокрутка вида G
function resultEnd(G){
  const c=pickOf(G);
  if(c) return reelEnd(c);
  return G.type==='case' ? G.openAt+caseT(G).reveal : G.type==='roulette' ? G.spinAt+rouDur(G) : reelEnd(G);
}
const leftPrizes=G=>prizesOf(G).filter(p=>p.w>0 && !p.sp && !p.out);
const wonName=G=>(G.type==='case' ? G.items[caseWinIdx(G)] : G.segs[G.win])?.n;
function markOut(G, name){
  if(!G.pOnce) return;
  const p=(G.type==='case' ? G.items : G.prizes).find(p=>p.n===name && !p.out);
  if(p) p.out=1;
}
function addWinner(nick){ const c=raf(); if(c && !c.winners.includes(nick)) c.winners=[...c.winners, nick].slice(-50); }

// ---------- прокрутки ----------
// лента на экране занята другим розыгрышем: зритель из списка сразу получает приз, без ленты
const reelTaken=G=>{ const c=raf(); return G.source==='list' && !!c && c!==G && !(G.gw && c.gw===G.gw); };
// первый этап: лента выбирает зрителя. Если приз остался один, она сразу называет и его
function spinViewer(G, amount){
  const got=rafPick(G);
  if(!got) return toast(giveList(G).length ? 'Все участники уже выиграли или не ответили' : G.source==='list' ? 'Добавь участников в список' : 'Участников пока нет'), false;
  const nick=got.win[1].user, left=leftPrizes(G), last=left.length===1 ? left[0] : null, series=G.flow==='all' && G.pOnce;
  if(reelTaken(G)){ if(!spinPrize(G, nick, amount, false)) return false; G.run=series; return true; }
  removeResult(G);   // прежний итог был про другого зрителя
  const C=ensureCollector(G);
  if(C!==G){
    giveLink(G, C);
    C.source=G.source; C.mode=G.mode; C.title=ownTitle(G) || C.title; C.hideAfter=G.hideAfter; C.to=G.id;
    if(G.type!=='case'){ C.x=G.x; C.y=G.y; }
  }
  stopCollect(C);
  nameReel(C, got, false);
  unpark(C, true);
  for(const e of giveSibs(C)) park(e);
  // пока это сбор или выбранный зритель, в prize не приз ленты: свой лежит в keep
  C.keep={ prize:C.prize, pimg:C.pimg };
  C.prize=last ? last.n : ''; C.pimg=last?.img || '';
  C.st=last ? 0 : C.spinAt; C.cUntil=0;
  delete C.ttl;
  G.run=series;
  if(!last) return true;
  rafHold(C);
  takeFromList(G, nick);
  if(G.source==='chat') addWinner(nick);
  markOut(G, last.n);
  giveHist('hudini.rafHist', { v:nick, n:last.n });
  return true;
}
// приз зрителю nick в виде G
function spinPrize(G, nick, amount, test){
  const ok=G.type==='case' ? caseOpen(G, nick, amount, test) : G.type==='roulette' ? rouSpin(G, nick, test) : reelPrize(G, nick, test);
  if(ok && !test){ takeFromList(G, nick); markOut(G, wonName(G)); }
  return ok;
}
// второй этап: приз тому, кого выбрала лента
function spinPickedPrize(G, amount){
  const nick=pickOf(G).winner;
  dropPick(G);
  if(!spinPrize(G, nick, amount, false)) return false;
  if(G.source==='chat') addWinner(nick);
  return true;
}
// убрать ленту с выбранным зрителем: на экране снова вид G
function dropPick(G){
  const c=pickOf(G); if(!c || c===G) return;
  const visible=!c.hidden;
  removeResult(c); c.to=''; park(c);
  unpark(G, visible && G.type!=='case');
}

// ---------- что ведётся само ----------
const FLOW_WAIT=3000;   // зритель успевает увидеть свой ник до того, как крутится приз
const RUN_WAIT=5000;    // пауза серии, когда итог «пока не скрою»
const FLOW_LATE=120000; // экран вернулся спустя время (перезапуск, сцена, отмена): само ничего не крутится
// заявка та же, что у кнопки «Крутить»: нажатие и серия не прокрутят одно и то же дважды
function claimFlow(G, still){
  const key=spinKey(G);
  claimOnce(key, ()=>{
    const g=byId(G.id);
    if(g && spinKey(g)===key && still(g) && giveSpin(g)){ renderAll(); publishNow(1); }
  });
}
function stopSeries(G){ G.run=false; renderAll(); publishNow(1); }
// участники из чата лежат в пульте: пульт без них не решает, что крутить некого
const canJudge=G=>!hasPrizes(G) || G.source==='list' || !!raf() && rafEntries(raf().id).size>0;
function flowTick(){
  const now=nowMs();
  for(const G of new Set(giveEls().filter(e=>!isParked(e)).map(giveTarget))){
    if(G.mode!=='prize' || giveBusy(G, now)) continue;
    const pending=prizePending(G);
    if(!pending && !G.run) continue;
    const due=resultEnd(G)+(pending ? FLOW_WAIT : G.hideAfter*1000 || RUN_WAIT);
    if(now>due+FLOW_LATE){ if(G.run) stopSeries(G); continue; }
    if(pending){ if(G.flow!=='hand' && now>=due) claimFlow(G, prizePending); }
    else if(!giveCanSpin(G)){ if(canJudge(G)) stopSeries(G); }
    else if(now>=due) claimFlow(G, g=>g.run);
  }
}
