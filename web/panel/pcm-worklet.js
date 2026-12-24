// Plays the 48 kHz stereo s16 chunks sent by the program (appsound.js). The two clocks differ a little, so the ring
// starts at 120 ms, refills after running dry, and drops back to 120 ms when more than 360 ms have piled up.
const SIZE = 48000, START = 5760, MAX = 17280;   // frames

class HudiniPcm extends AudioWorkletProcessor{
  constructor(){
    super();
    this.ring = new Float32Array(SIZE * 2);
    this.at = 0; this.fill = 0; this.playing = false;
    this.port.onmessage = e => this.push(new Int16Array(e.data, 0, (e.data.byteLength >> 2) * 2));
  }
  push(pcm){
    for(let i = 0; i < pcm.length; i += 2){
      const w = (this.at + this.fill) % SIZE;
      this.ring[w * 2] = pcm[i] / 32768; this.ring[w * 2 + 1] = pcm[i + 1] / 32768;
      if(this.fill < SIZE) this.fill++; else this.at = (this.at + 1) % SIZE;
    }
    if(this.fill > MAX){ this.at = (this.at + this.fill - START) % SIZE; this.fill = START; }
  }
  process(inputs, outputs){
    const [left, right = left] = outputs[0];
    if(!this.playing && this.fill >= START) this.playing = true;
    for(let i = 0; i < left.length; i++){
      if(this.playing && this.fill){
        left[i] = this.ring[this.at * 2]; right[i] = this.ring[this.at * 2 + 1];
        this.at = (this.at + 1) % SIZE; this.fill--;
      }else{ left[i] = right[i] = 0; this.playing = false; }
    }
    return true;
  }
}
registerProcessor('hudini-pcm', HudiniPcm);
