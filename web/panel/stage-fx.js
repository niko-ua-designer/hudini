// Эффекты стрима на холсте пульта: то, что видит зритель, видит и модератор. Звук эффектов идёт только на стрим.
// Те же запреты, что в виджете: спрятанный стримером оверлей, право и выключатель «эффекты», спрятанный или выключенный элемент.
const stageFxAllowed = () => !hostCtl?.hidden && !hostCtl?.off?.fx && window.hudiniFxOk?.() !== false;
const stageFxOk = () => stageFxAllowed() && state.visible;
const stageShows = el => !el.hidden && window.hudiniShown?.(el) !== false;
function stageConfetti(){
  if(!stageFxOk()) return;
  let cv = $('fxStage');
  if(!cv){ cv = document.createElement('canvas'); cv.id = 'fxStage'; stage.appendChild(cv); }
  StageFx.confetti(cv);
}
// трясётся всё, что на стриме: элементы и CS2-таб
function stageShake(){ if(stageFxOk()) for(const n of [elLayer, $('taStage')]) StageFx.shake(n); }
function stageVfx(el){ if(stageFxOk()) StageFx.vfx(el, stage, { muted:true }); }
// эффект-видео, которое на стриме уже убрано (или от другой комнаты), убираем и с холста
function stageVfxStop(always){
  if(always || !stageFxAllowed()) stage.querySelectorAll(':scope>.vfx').forEach(l => l._done?.());
}
function stageStreak(ev){
  for(const node of nodes.values()){
    const el = node._el;
    if(el?.type === 'cs2' && el.view === 'streak' && stageShows(el)){ const c = node.querySelector('.cs2'); if(c) cs2Popup(c, ev); }
  }
}

// команды с пульта (свои и других модераторов) приходят тем же путём, что и на стрим
const STAGE_FX = {
  confetti: stageConfetti,
  shake: stageShake,
  cs2tab: f => taShowNow(['timeout','half','end'].includes(f.m) ? f.m : 'timeout', num(f.ms, 8000, 1000, 30000)),
  cs2test: f => stageStreak({ n:Math.round(num(f.n,3,2,5)), name:str(f.name,40), weapon:str(f.weapon,40), hs:Math.round(num(f.hs,0,0,5)) }),
  seek: f => { const node = nodes.get(str(f.id,40)); if(node?._el) playerSeek(node, node._el, num(f.d,0,-3600,3600)); },
};
const stageFxSeen = new Set();
async function onStageFx(payload, packet){
  if(packet.retain) return;
  const f = await unsealJSON(KEYS, payload, true);
  // часы другого модератора могут расходиться с нашими: запас тот же, что у экрана
  if(!f || Math.abs(nowMs() - Number(f.t)) > 5*60e3 || stageFxSeen.has(f.n)) return;
  stageFxSeen.add(f.n); if(stageFxSeen.size > 200) stageFxSeen.delete(stageFxSeen.values().next().value);
  if(Object.hasOwn(STAGE_FX, f.type)) STAGE_FX[f.type](f);
}
// конфетти по окончании таймера: тот же момент, что и в OBS
function stageTimerEnd(node, el, s){
  if(el.type !== 'timer' || !s) return;
  if(node._ended === false && s.ended && stageShows(el) && el.endConfetti) stageConfetti();
  node._ended = s.ended;
}
GiveFx.win = el => {
  if(!stageShows(el)) return;
  if(el.fxc) stageConfetti();
  if(el.vfx) stageVfx(el);
};
