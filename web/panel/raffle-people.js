// Вкладка «Розыгрыш», карточка «Участники / Победители»

let gTab='winners', gTabStep='';   // выбранная вкладка и шаг розыгрыша, при котором её выбирали
const MAX_ROWS=300;

// сбор открывает участников, итог победителей; дальше вкладку меняет только модератор
function followStep(G, step){
  const now=G.id+':'+step;
  if(now===gTabStep) return;
  gTabStep=now;
  if(step==='collect') gTab='people';
  if(step==='done') gTab='winners';
}
function renderPeopleCard(G){
  const step=giveStep(G);
  followStep(G, step);
  press($('gTabs'), gTab);
  const people=gTab==='people';
  $('gWinners').hidden=people; $('gPool').hidden=!people; $('gCopy').hidden=people;
  // пока крутится, список не меняется: иначе победитель виден раньше, чем на стриме
  if(step!=='spin'){ renderWinners(G); renderEntrants(G); }
  const empty=people ? !$('gPool').children.length : !$('gWinners').children.length;
  $('gNoPeople').hidden=!empty;
  rafText($('gNoPeople'), !people ? 'Победителей пока нет.' : G.source==='one' ? 'Крутим для одного ника.' : G.source==='list' ? 'Добавь участников в список' : 'Появятся здесь, когда начнётся сбор.');
}

// ---------- участники ----------
function entrantsOf(G){
  if(G.source==='list') return G.people.map(p=>({ name:p.n, tag:p.w>1 ? 'x'+p.w : '' }));
  const c=raf(); if(G.source!=='chat' || !c) return [];
  const won=new Set(c.winners.map(w=>w.toLowerCase()));
  // новые сверху
  return [...rafEntries(c.id)].reverse().map(([login, e])=>({ login, name:e.user, tag:won.has(e.user.toLowerCase()) ? 'победитель' : e.sub ? 'саб' : '' }));
}
function renderEntrants(G){
  const all=entrantsOf(G), box=$('gPool'), sig=JSON.stringify([all.length, all.slice(0, MAX_ROWS)]);
  if(box._sig===sig) return;
  box._sig=sig;
  box.replaceChildren(...all.slice(0, MAX_ROWS).map(p=>{
    const row=gEl('div', 'g-who'), name=gEl('span', '', { 'data-i18n-skip':'' });
    name.textContent=p.name; row.appendChild(name);
    if(p.tag){ const t=gEl('em', 'k-tag'); t.textContent=p.tag; row.appendChild(t); }
    if(p.login){   // участника из чата можно убрать; список правится в строке «Участники»
      row.dataset.login=p.login;
      const x=gEl('button', 'k-x', { type:'button', title:'Убрать участника' }); x.textContent='✕'; row.appendChild(x);
    }
    return row;
  }));
}

// ---------- победители ----------
// прокрутки этого пульта, затем победители из чата, которых крутил другой модератор (у них нет приза и времени)
function winnerRows(G){
  const rows=[
    ...lsGet('hudini.caseHist', []).map(x=>({ t:x.t, who:x.d, what:x.n })),
    ...lsGet('hudini.rouHist', []).map(x=>({ t:x.t, who:x.v, what:x.n })),
    ...lsGet('hudini.rafHist', []).map(x=>({ t:x.t, who:x.v, what:x.n||'' })),
  ].sort((a, b)=>b.t-a.t).slice(0, 40);
  const c=raf();
  if(c && (G===c || G.source==='chat')){
    const known=new Set(rows.map(r=>String(r.who).toLowerCase()));
    for(const who of [...c.winners].reverse()) if(!known.has(who.toLowerCase())) rows.push({ t:0, who, what:'' });
  }
  return rows;
}
// сегодня только время, раньше ещё и дата
function when(t){
  if(!t) return '';
  const d=new Date(t);
  return d.toDateString()===new Date().toDateString() ? hhmm(t) : d.toLocaleDateString(uiLocale(), { day:'2-digit', month:'2-digit' })+' '+hhmm(t);
}
function renderWinners(G){
  const rows=winnerRows(G), box=$('gWinners'), sig=JSON.stringify(rows)+uiLocale();
  if(box._sig===sig) return;
  box._sig=sig;
  box.replaceChildren(...rows.map(r=>{
    const row=gEl('div', 'g-who g-winner', { 'data-i18n-skip':'' });
    const who=gEl('span'), what=gEl('span', 'g-to'), time=gEl('time');
    who.textContent=r.who||'—'; what.textContent=r.what; what.title=r.what; time.textContent=when(r.t);
    row.append(who, what, time);
    return row;
  }));
}
const winnersText=G=>winnerRows(G).map(r=>[when(r.t), r.what ? `${r.who||'—'} — ${r.what}` : r.who].filter(Boolean).join(' ')).join('\n');
// буфер обмена недоступен в старых окнах и по http: тогда копируем через скрытое поле
async function copyText(text){
  try{ await navigator.clipboard.writeText(text); return true; }catch{}
  const area=document.createElement('textarea'); area.value=text; document.body.appendChild(area); area.select();
  let ok=false; try{ ok=document.execCommand('copy'); }catch{}
  area.remove();
  return ok;
}
function initPeople(){
  $('gTabs').addEventListener('click', e=>{ const b=e.target.closest('button[data-v]'); if(b){ gTab=b.dataset.v; renderGive(); } });
  $('gCopy').onclick=async ()=>{
    const G=giveCurrent(), text=G && winnersText(G);
    if(!text) return toast('Победителей пока нет.');
    toast(await copyText(text) ? 'Победители скопированы' : 'Не получилось скопировать');
  };
  $('gPool').addEventListener('click', e=>{
    const row=e.target.closest('.g-who'), c=raf(); if(!row?.dataset.login || !c || !e.target.closest('button')) return;
    const m=rafEntries(c.id); m.delete(row.dataset.login); rafSave(c.id);
    beginChange(); c.n=m.size; c.last=[...m.values()].slice(-RAFFLE_LAST).map(v=>v.user); commit();
  });
}
