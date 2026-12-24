// Эффекты и звуки стрима в пульте: что видит и слышит зритель, то видит и слышит модератор.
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
function stageVfx(el){ if(stageFxOk()) StageFx.vfx(el, stage, { muted:!StageSnd.ok(), volume:num(el.vol*masterVol(),1,0,1) }); }

// ---------- «Звуки оверлея»: модератор слышит то же, что стрим. Стример слышит оверлей из OBS, в его пульте этого нет ----------
const overlaySound = {
  shown:() => !document.body.classList.contains('streamer-panel'),
  get:() => num(HudiniStore.get('overlay.hearVol', 1), 1, 0, 1),
  muted:() => HudiniStore.get('overlay.hear', true) === false,
  set(volume, on){
    if(on && volume == null && this.get() < 0.005) volume = 0.8;
    if(volume != null) HudiniStore.set('overlay.hearVol', volume);
    if(on != null) HudiniStore.set('overlay.hear', on);
    setHearVolume(this.get()); stageSoundCheck(); renderAll();
  },
};
// до первого нажатия на странице браузер звук не пускает: до него всё остаётся без звука
StageSnd.ok = () => overlaySound.shown() && !overlaySound.muted() && navigator.userActivation?.hasBeenActive !== false
  && !hostCtl?.hidden && !hostCtl?.off?.sound && window.hudiniSoundOk?.() !== false;
const stageHears = el => StageSnd.ok() && state.visible && stageShows(el);
// звук запретили или выключили: замолчать сразу
function stageSoundCheck(){ if(!StageSnd.ok()){ StageSnd.stop(); StageSnd.forget(); } }
let hostStops = null;   // счётчик «Остановить звуки» у стримера
function stageHostStop(count){ if(hostStops != null && count > hostStops) StageSnd.stop(); hostStops = Number(count) || 0; }
for(const type of ['pointerdown', 'keydown']) addEventListener(type, () => setTimeout(() => { if(StageSnd.ok()) renderAll(); }), { once:true });
setHearVolume(overlaySound.get());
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
  sound: f => { const src = safeSrc(f.src); if(src) StageSnd.play(src, num(f.vol,0.7,0,1)*fxVol()); },
  stopsounds: () => StageSnd.stop(),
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
// конец таймера: звук и конфетти в тот же момент, что и в OBS
function stageTimerEnd(node, el, s){
  if(el.type !== 'timer' || !s) return;
  if(node._ended === false && s.ended && state.visible && stageShows(el)){
    if(el.endSound) StageSnd.play(el.endSound, el.vol);
    if(el.endConfetti) stageConfetti();
  }
  node._ended = s.ended;
}
GiveFx.hears = stageHears;
GiveFx.tick = el => { if(stageHears(el)) StageSnd.tick(el); };
GiveFx.win = el => {
  if(!state.visible || !stageShows(el)) return;
  if(StageSnd.ok()) StageSnd.win(el);
  if(el.fxc) stageConfetti();
  if(el.vfx) stageVfx(el);
};
