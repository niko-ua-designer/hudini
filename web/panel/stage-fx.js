// Эффекты стрима на холсте пульта: то, что видит зритель, видит и модератор. Звук эффектов идёт только на стрим.
const stageFxOk = () => !hostCtl?.hidden && !hostCtl?.off?.fx && state.visible;
function stageConfetti(){
  if(!stageFxOk()) return;
  let cv = $('fxStage');
  if(!cv){ cv = document.createElement('canvas'); cv.id = 'fxStage'; stage.appendChild(cv); }
  StageFx.confetti(cv);
}
function stageShake(){ if(stageFxOk()) StageFx.shake($('elLayer')); }
function stageVfx(el){ if(stageFxOk()) StageFx.vfx(el, stage, { muted:true }); }

// команды с пульта (свои и других модераторов) приходят тем же путём, что и на стрим
const stageFxSeen = new Set();
async function onStageFx(payload, packet){
  if(packet.retain) return;
  const f = await unsealJSON(KEYS, payload, true);
  if(!f || Math.abs(nowMs() - Number(f.t)) > 20000 || stageFxSeen.has(f.n)) return;
  stageFxSeen.add(f.n); if(stageFxSeen.size > 200) stageFxSeen.delete(stageFxSeen.values().next().value);
  if(f.type === 'confetti') stageConfetti();
  else if(f.type === 'shake') stageShake();
}
// конфетти по окончании таймера: тот же момент, что и в OBS
function stageTimerEnd(node, el, s){
  if(el.type !== 'timer' || !s) return;
  if(node._ended === false && s.ended && !el.hidden && el.endConfetti) stageConfetti();
  node._ended = s.ended;
}
GiveFx.win = el => {
  if(el.hidden) return;
  if(el.fxc) stageConfetti();
  if(el.vfx) stageVfx(el);
};
