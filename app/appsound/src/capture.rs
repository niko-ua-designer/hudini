//! A running capture: the control thread follows the applications, the mixer thread hands out the sound.
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use crate::mix::mix;
use crate::{lock, os, own, supported, Mode, Shared};

/// Length of one chunk
const TICK: Duration = Duration::from_millis(40);
/// How often the sources are listed again
const POLL: Duration = Duration::from_millis(500);
/// Listing the sources may fail this many times in a row before the capture gives up
const MAX_FAILS: u32 = 6;
const START_TIMEOUT: Duration = Duration::from_secs(10);

pub enum Event {
    Pcm(Vec<u8>),
    /// Applications whose sound cannot be separated and is left out
    Skipped(Vec<String>),
    /// The capture stopped by itself; nothing follows
    End(String),
}

/// Dropping it stops the capture and waits for its threads
pub struct Capture {
    stop: Arc<AtomicBool>,
    threads: Vec<JoinHandle<()>>,
}

impl Drop for Capture {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        for t in self.threads.drain(..) {
            // dropped from inside the callback: that thread leaves by itself
            if t.thread().id() != thread::current().id() {
                let _ = t.join();
            }
        }
    }
}

/// What the control thread tells the mixer
#[derive(Default)]
struct State {
    buffers: Vec<Shared>,
    skipped: Vec<String>,
    end: Option<String>,
}

/// Starts capturing. `ids` are application ids (`App::id`), `web` is as in `list`; `on` is called from the mixer thread.
pub fn start(mode: Mode, ids: Vec<String>, web: Option<u32>, on: impl FnMut(Event) + Send + 'static) -> Result<Capture, String> {
    if mode == Mode::Only && ids.is_empty() {
        return Err("no applications chosen".into());
    }
    let mode = if mode == Mode::Except && ids.is_empty() { Mode::All } else { mode };
    if !supported() {
        return Err("not supported".into());
    }
    let stop = Arc::new(AtomicBool::new(false));
    let state = Arc::new(Mutex::new(State::default()));
    let mut capture = Capture { stop: stop.clone(), threads: Vec::new() };

    let (ready, started) = mpsc::channel();
    let (st, sh) = (stop.clone(), state.clone());
    let control_thread = thread::Builder::new().name("appsound".into()).spawn(move || control(mode, ids, own(web), &st, &sh, ready));
    capture.threads.push(control_thread.map_err(|e| e.to_string())?);
    match started.recv_timeout(START_TIMEOUT) {
        Ok(result) => result?,
        Err(_) => {
            capture.threads.clear(); // it hangs in a system call: joining it would hang too
            return Err("the sound system does not answer".into());
        }
    }

    let mixer_thread = thread::Builder::new().name("appsound-mix".into()).spawn(move || mixer(&stop, &state, on));
    capture.threads.push(mixer_thread.map_err(|e| e.to_string())?);
    Ok(capture)
}

/// Opens and closes the captures of the system. `ready` gets the result of the first round.
/// On Linux the recorders die with the thread that started them, so this thread lives as long as the capture.
fn control(mode: Mode, ids: Vec<String>, own: Vec<u32>, stop: &AtomicBool, state: &Mutex<State>, ready: mpsc::Sender<Result<(), String>>) {
    let mut engine = match os::Engine::new(mode, ids, own) {
        Ok(e) => e,
        Err(e) => return drop(ready.send(Err(e))),
    };
    let mut told = HashSet::new();
    let mut fails = 0;
    let mut ready = Some(ready);
    while !stop.load(Ordering::SeqCst) {
        match engine.poll() {
            Ok(skipped) => {
                fails = 0;
                let mut s = lock(state);
                s.buffers = engine.buffers();
                s.skipped.extend(skipped.into_iter().filter(|a| told.insert(a.clone())));
                drop(s);
                if let Some(r) = ready.take() {
                    let _ = r.send(Ok(()));
                }
            }
            Err(e) => {
                if let Some(r) = ready.take() {
                    let _ = r.send(Err(e));
                    return;
                }
                fails += 1;
                if fails >= MAX_FAILS {
                    lock(state).end = Some(e);
                    return;
                }
            }
        }
        wait(POLL, stop);
    }
}

fn wait(time: Duration, stop: &AtomicBool) {
    let until = Instant::now() + time;
    while Instant::now() < until && !stop.load(Ordering::SeqCst) {
        thread::sleep(Duration::from_millis(20));
    }
}

/// One chunk per tick by the clock, silence too: the recorder on the page needs a steady track
fn mixer(stop: &AtomicBool, state: &Mutex<State>, mut on: impl FnMut(Event)) {
    let mut next = Instant::now() + TICK;
    loop {
        let now = Instant::now();
        if next > now {
            thread::sleep(next - now);
        } else if now - next > Duration::from_secs(1) {
            next = now; // the computer slept
        }
        next += TICK;
        let (buffers, skipped, end) = {
            let mut s = lock(state);
            (s.buffers.clone(), std::mem::take(&mut s.skipped), s.end.take())
        };
        if stop.load(Ordering::SeqCst) {
            return;
        }
        if let Some(why) = end {
            return on(Event::End(why));
        }
        if !skipped.is_empty() {
            on(Event::Skipped(skipped));
        }
        on(Event::Pcm(mix(&buffers)));
    }
}
