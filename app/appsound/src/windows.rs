//! Windows 11: WASAPI process loopback. «All» is one capture that excludes Hudini's process tree; `Only` and `Except`
//! are one capture per wanted process tree.
use std::collections::{HashMap, VecDeque};
use std::marker::PhantomData;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use wasapi::{deinitialize, initialize_mta, AudioCaptureClient, AudioClient, DeviceEnumerator, Direction, Handle, SampleType, SessionState, StreamMode, WaveFormat};
use windows_sys::Win32::Foundation::{CloseHandle, FILETIME, INVALID_HANDLE_VALUE};
use windows_sys::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
use windows_sys::Win32::System::Threading::{GetProcessTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};

use crate::plan::{own_tree, program_of};
use crate::{lock, plan, unique, App, Mode, Process, Processes, Shared, Source};

pub fn supported() -> bool {
    windows_version::OsVersion::current().build >= 22000
}

/// COM on the current thread for as long as this value lives. Made first, so it goes last, after every COM object.
struct Com(PhantomData<*const ()>); // the pointer keeps it on its thread

impl Com {
    fn new() -> Result<Com, String> {
        initialize_mta().ok().map_err(|e| e.to_string())?;
        Ok(Com(PhantomData))
    }
}

impl Drop for Com {
    fn drop(&mut self) {
        // Safety: balances the successful call in `new` on the same thread
        unsafe { deinitialize() }
    }
}

/// When a process started; 0 when Windows does not tell
fn born(pid: u32) -> u64 {
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return 0;
        }
        let mut times: [FILETIME; 4] = std::mem::zeroed();
        let [start, end, kernel, user] = &mut times;
        let known = GetProcessTimes(process, start, end, kernel, user) != 0;
        CloseHandle(process);
        if known { (times[0].dwHighDateTime as u64) << 32 | times[0].dwLowDateTime as u64 } else { 0 }
    }
}

fn processes() -> Result<Processes, String> {
    let mut out = Processes::new();
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE {
            return Err("no process list".into());
        }
        let mut e: PROCESSENTRY32W = std::mem::zeroed();
        e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut more = Process32FirstW(snap, &mut e);
        while more != 0 {
            let len = e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len());
            out.insert(e.th32ProcessID, Process { parent: e.th32ParentProcessID, name: String::from_utf16_lossy(&e.szExeFile[..len]), born: born(e.th32ProcessID) });
            more = Process32NextW(snap, &mut e);
        }
        CloseHandle(snap);
    }
    Ok(out)
}

/// Every process with a sound session on any output device. The calling thread has COM.
fn sessions(processes: &Processes) -> Result<Vec<Source>, String> {
    let err = |e: wasapi::WasapiError| e.to_string();
    let devices = DeviceEnumerator::new().map_err(err)?.get_device_collection(Direction::Render).map_err(err)?;
    let mut out: Vec<Source> = Vec::new();
    for i in 0..devices.get_nbr_devices().map_err(err)? {
        // a device may vanish while we look at it
        let Ok(sessions) = devices.get_device_at_index(i).and_then(|d| d.get_iaudiosessionmanager()).and_then(|m| m.get_audiosessionenumerator()) else { continue };
        for n in 0..sessions.get_count().unwrap_or(0) {
            let Ok(session) = sessions.get_session(n) else { continue };
            if matches!(session.get_state(), Ok(SessionState::Expired)) {
                continue;
            }
            let pid = session.get_process_id().unwrap_or(0);
            if pid == 0 || out.iter().any(|s| s.pid == pid) {
                continue;
            }
            if processes.contains_key(&pid) {
                out.push(Source { key: pid, pid, app: program_of(processes, pid) });
            }
        }
    }
    Ok(out)
}

pub fn list(own: Vec<u32>) -> Result<Vec<App>, String> {
    // an own thread: the caller's may already have another COM model
    thread::spawn(move || {
        let _com = Com::new()?;
        let procs = processes()?;
        let all = sessions(&procs)?;
        // Hudini and everything it started (the web view) are left out
        let ours = plan(&all, &procs, Mode::All, &[], &own, false).0;
        Ok(unique(all.into_iter().filter(|s| ours.contains(&s.key)).map(|s| s.app)))
    })
    .join()
    .map_err(|_| "the list failed".to_string())?
}

/// One loopback client on its own thread
struct Loopback {
    buffer: Shared,
    stop: Arc<AtomicBool>,
    done: Arc<AtomicBool>,
    thread: Option<JoinHandle<Result<(), String>>>,
}

/// Why a loopback client did not start
enum Failed {
    /// Windows refused this one
    Refused(String),
    /// No answer at all: the audio service hangs, another try would only leave one more thread behind
    Hangs,
}

impl From<Failed> for String {
    fn from(f: Failed) -> String {
        match f {
            Failed::Refused(why) => why,
            Failed::Hangs => "the audio service does not answer".into(),
        }
    }
}

fn record(pid: u32, include: bool, buffer: &Shared, stop: &AtomicBool, ready: &mpsc::Sender<()>) -> Result<(), String> {
    let _com = Com::new()?;
    let err = |e: wasapi::WasapiError| e.to_string();
    let format = WaveFormat::new(16, 16, SampleType::Int, crate::RATE as usize, 2, None);
    let mut client = AudioClient::new_application_loopback_client(pid, include).map_err(err)?;
    // no get_mixformat, get_buffer_size or get_device_period: they do not work on a process loopback client
    let mode = StreamMode::EventsShared { autoconvert: true, buffer_duration_hns: 0 };
    client.initialize_client(&format, Direction::Capture, mode, None).map_err(err)?;
    let event = client.set_get_eventhandle().map_err(err)?;
    let capture = client.get_audiocaptureclient().map_err(err)?;
    client.start_stream().map_err(err)?;
    let _ = ready.send(());
    let result = read_packets(&capture, &event, buffer, stop).map_err(err);
    // after an error too: the stream must not signal an event that is already closed
    let _ = client.stop_stream();
    result
}

fn read_packets(capture: &AudioCaptureClient, event: &Handle, buffer: &Shared, stop: &AtomicBool) -> Result<(), wasapi::WasapiError> {
    let mut queue = VecDeque::new();
    while !stop.load(Ordering::SeqCst) {
        // a silent application sends no events: a timeout is normal
        let _ = event.wait_for_event(100);
        while capture.get_next_packet_size()?.unwrap_or(0) > 0 {
            capture.read_from_device_to_deque(&mut queue)?;
        }
        if !queue.is_empty() {
            lock(buffer).push(queue.make_contiguous());
            queue.clear();
        }
    }
    Ok(())
}

impl Loopback {
    fn new(pid: u32, include: bool) -> Result<Loopback, Failed> {
        let (buffer, stop, done) = (Shared::default(), Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false)));
        let (ready, started) = mpsc::channel();
        let (b, s, d) = (buffer.clone(), stop.clone(), done.clone());
        // `ready` goes away with the thread's work, so a failure is seen at once and not after the timeout
        let thread = thread::spawn(move || {
            let result = record(pid, include, &b, &s, &ready);
            d.store(true, Ordering::SeqCst);
            result
        });
        match started.recv_timeout(Duration::from_secs(3)) {
            Ok(()) => Ok(Loopback { buffer, stop, done, thread: Some(thread) }),
            Err(mpsc::RecvTimeoutError::Disconnected) => {
                let why = thread.join().ok().and_then(Result::err);
                Err(Failed::Refused(why.unwrap_or_else(|| "capture failed".into())))
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                stop.store(true, Ordering::SeqCst); // left behind: it ends by itself if the activation ever returns
                Err(Failed::Hangs)
            }
        }
    }
}

impl Drop for Loopback {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}

pub struct Engine {
    mode: Mode,
    ids: Vec<String>,
    own: Vec<u32>,
    /// By process id; «All» has the only one, under 0
    open: HashMap<u32, Loopback>,
    _com: Com,
}

impl Engine {
    pub fn new(mode: Mode, ids: Vec<String>, own: Vec<u32>) -> Result<Engine, String> {
        Ok(Engine { mode, ids, own, open: HashMap::new(), _com: Com::new()? })
    }

    /// Follows the applications. A capture that ended by itself (the audio service restarted) is opened again.
    pub fn poll(&mut self) -> Result<Vec<String>, String> {
        self.open.retain(|_, l| !l.done.load(Ordering::SeqCst));
        if self.mode == Mode::All {
            if self.open.is_empty() {
                // everything but our own tree; system sounds are in it
                self.open.insert(0, Loopback::new(own_tree(&self.own), false)?);
            }
            return Ok(Vec::new());
        }
        let procs = processes()?;
        let sources = sessions(&procs)?;
        let (wanted, mut skipped) = plan(&sources, &procs, self.mode, &self.ids, &self.own, true);
        self.open.retain(|pid, _| wanted.contains(pid));
        for pid in wanted {
            if self.open.contains_key(&pid) {
                continue;
            }
            match Loopback::new(pid, true) {
                Ok(l) => drop(self.open.insert(pid, l)),
                // one application that cannot be opened does not stop the others; it is tried again at the next poll
                Err(Failed::Refused(_)) => skipped.extend(sources.iter().filter(|s| s.pid == pid).map(|s| s.app.name.clone())),
                Err(hangs) => return Err(hangs.into()),
            }
        }
        Ok(skipped)
    }

    pub fn buffers(&self) -> Vec<Shared> {
        self.open.values().map(|l| l.buffer.clone()).collect()
    }
}
