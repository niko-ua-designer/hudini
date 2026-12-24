// Hears what a page plays: everything that reaches the speakers through Web Audio and every <audio>/<video> that plays.
// Nothing is heard in the room: headless Chromium is muted after this point.
'use strict';

// Init script, before the page's own code. window.__ears.take() → the loudest moment since the last call (0–1)
function installEars(){
  const taps = new Map();   // AudioContext → analyser that hears all that goes to its speakers
  let peak = 0;
  const connect = AudioNode.prototype.connect;
  const analyserOf = ctx => {
    if(!taps.has(ctx)){ const a = ctx.createAnalyser(); a.fftSize = 8192; taps.set(ctx, a); }
    return taps.get(ctx);
  };
  AudioNode.prototype.connect = function(to, ...rest){
    if(to instanceof AudioDestinationNode && this.context instanceof AudioContext) connect.call(this, analyserOf(this.context));
    return connect.call(this, to, ...rest);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function(){
    if(!this.muted && this.volume > 0 && this instanceof HTMLAudioElement) window.__ears.files++;
    return play.call(this);
  };
  const samples = new Float32Array(8192);
  setInterval(() => { for(const a of taps.values()){ a.getFloatTimeDomainData(samples); for(const x of samples) peak = Math.max(peak, Math.abs(x)); } }, 80);
  window.__ears = { files: 0, take(){ const r = { peak, files: this.files }; peak = 0; this.files = 0; return r; } };
}
const hear = page => page.evaluate(() => window.__ears.take());

module.exports = { installEars, hear };
