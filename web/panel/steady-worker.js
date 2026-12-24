// Repeats the last frame of a picture that stands still (recording.js). In a worker, because the timers of a hidden window are
// slowed down and a busy page would leave a pause in the recording. Gets { readable, writable } of video frames.
const STILL_MS = 80;   // a picture older than this is sent again; a longer pause looks like a break in the recording to a player

onmessage = async ({ data:{ readable, writable } }) => {
  const reader = readable.getReader(), writer = writable.getWriter();
  let last = null, at = 0;
  const write = frame => { at = performance.now(); writer.write(frame).catch(() => frame.close()); };
  const clock = setInterval(() => {
    const still = performance.now() - at;
    if(!last || still < STILL_MS) return;
    const again = new VideoFrame(last, { timestamp:last.timestamp + Math.round(still * 1000) });
    last.close(); last = again;
    write(again.clone());
  }, 25);
  for(;;){
    const { value, done } = await reader.read().catch(() => ({ done:true }));
    if(done) break;
    last?.close(); last = value;
    write(value.clone());
  }
  clearInterval(clock); last?.close();
  close();
};
