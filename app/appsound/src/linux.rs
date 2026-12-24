//! PulseAudio and PipeWire through `pactl` and `parec`: one recorder per wanted playback stream. Nothing is rerouted.
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::os::unix::process::CommandExt;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::{self, JoinHandle};

use crate::{app_of, lock, plan, unique, App, Mode, Process, Processes, Shared, Source};

/// `Source:` of a recorder that is linked to a stream and not to a device
const NO_SOURCE: u32 = u32::MAX;

/// `timeout`: a sound server that hangs must not hold up the capture, its stop or the exit of the program
fn pactl(args: &[&str]) -> Result<String, String> {
    let out = Command::new("timeout").args(["-k", "1", "3", "pactl"]).args(args).env("LC_ALL", "C").stdin(Stdio::null()).output().map_err(|e| format!("pactl: {e}"))?;
    if !out.status.success() {
        return Err(format!("pactl {} failed", args.join(" ")));
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

pub fn supported() -> bool {
    let parec = Command::new("parec").arg("--version").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status();
    pactl(&["info"]).is_ok() && parec.is_ok_and(|s| s.success())
}

/// One block of `pactl list sink-inputs` or `source-outputs`
#[derive(Debug, Default, PartialEq)]
pub struct Stream {
    pub index: u32,
    pub pid: u32,
    pub binary: String,
    pub name: String,
    /// part of an effect or a loopback: its sound is already in another stream
    pub link_group: bool,
    /// source-outputs only: what is recorded
    pub source: Option<u32>,
}

/// The value of a `key = "value"` property line, with the escapes undone
fn unquote(v: &str) -> String {
    let v = v.strip_prefix('"').and_then(|v| v.strip_suffix('"')).unwrap_or(v);
    let mut out = String::with_capacity(v.len());
    let mut chars = v.chars();
    while let Some(c) = chars.next() {
        out.push(if c == '\\' { chars.next().unwrap_or(c) } else { c });
    }
    out
}

pub fn parse_pactl(text: &str) -> Vec<Stream> {
    let mut out: Vec<Stream> = Vec::new();
    let mut skip = false;
    for line in text.lines() {
        if !line.starts_with(char::is_whitespace) {
            if line.is_empty() {
                continue;
            }
            // "Sink Input #12", "Source Output #12"
            let index = line.rsplit_once('#').and_then(|(_, n)| n.trim().parse().ok());
            skip = index.is_none();
            if let Some(index) = index {
                out.push(Stream { index, ..Stream::default() });
            }
            continue;
        }
        let Some(s) = out.last_mut().filter(|_| !skip) else { continue };
        let t = line.trim();
        if let Some(v) = t.strip_prefix("Source: ") {
            s.source = v.trim().parse().ok();
        } else if let Some((k, v)) = t.split_once(" = ") {
            match k {
                "application.process.id" => s.pid = unquote(v).parse().unwrap_or(0),
                "application.process.binary" => s.binary = unquote(v),
                "application.name" => s.name = unquote(v),
                "node.link-group" => s.link_group = true,
                _ => {}
            }
        }
    }
    out
}

/// The application a stream belongs to: its program, or for Wine the name the program gave
fn app_of_stream(s: &Stream) -> App {
    let wine = s.binary.to_ascii_lowercase().starts_with("wine");
    app_of(if (s.binary.is_empty() || wine) && !s.name.is_empty() { &s.name } else { &s.binary })
}

fn sources() -> Result<Vec<Source>, String> {
    Ok(parse_pactl(&pactl(&["list", "sink-inputs"])?)
        .into_iter()
        .filter(|s| !s.link_group)
        .map(|s| Source { key: s.index, pid: s.pid, app: app_of_stream(&s) })
        .filter(|s| !s.app.id.is_empty())
        .collect())
}

/// pid, parent and name of every process
fn processes() -> Processes {
    let mut out = HashMap::new();
    for entry in std::fs::read_dir("/proc").into_iter().flatten().flatten() {
        let Some(pid) = entry.file_name().to_str().and_then(|n| n.parse::<u32>().ok()) else { continue };
        let Ok(stat) = std::fs::read_to_string(entry.path().join("stat")) else { continue };
        // "pid (name) state ppid …", the name may hold spaces and brackets
        let (Some(a), Some(b)) = (stat.find('('), stat.rfind(')')) else { continue };
        let parent = stat[b + 1..].split_whitespace().nth(1).and_then(|p| p.parse().ok()).unwrap_or(0);
        out.insert(pid, Process { parent, name: stat[a + 1..b].to_string(), born: 0 });
    }
    out
}

fn wanted(mode: Mode, ids: &[String], own: &[u32]) -> Result<Vec<u32>, String> {
    Ok(plan(&sources()?, &processes(), mode, ids, own, false).0)
}

pub fn list(own: Vec<u32>) -> Result<Vec<App>, String> {
    let (all, procs) = (sources()?, processes());
    let mine: HashSet<u32> = plan(&all, &procs, Mode::All, &[], &own, false).0.into_iter().collect();
    Ok(unique(all.into_iter().filter(|s| mine.contains(&s.key)).map(|s| s.app)))
}

struct Recorder {
    child: Child,
    buffer: Shared,
    /// linked to a stream (never to a microphone), so its samples may be used
    linked: Arc<AtomicBool>,
    done: Arc<AtomicBool>,
    reader: Option<JoinHandle<()>>,
}

impl Recorder {
    fn new(index: u32) -> Result<Recorder, String> {
        let mut cmd = Command::new("parec");
        cmd.arg(format!("--monitor-stream={index}"))
            .args(["--raw", "--format=s16le", "--rate=48000", "--channels=2", "--latency-msec=20"])
            // without both, PipeWire moves the recorder to the default source, the microphone, when the stream ends or is gone
            .args(["--property=node.dont-reconnect=true", "--property=node.dont-fallback=true"])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        // a crash of the program leaves no recorders behind
        unsafe {
            cmd.pre_exec(|| {
                libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGKILL);
                Ok(())
            });
        }
        let mut child = cmd.spawn().map_err(|e| format!("parec: {e}"))?;
        let mut pipe = child.stdout.take().ok_or("parec: no output")?;
        let (buffer, linked, done) = (Shared::default(), Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false)));
        let (b, l, d) = (buffer.clone(), linked.clone(), done.clone());
        let reader = thread::spawn(move || {
            let mut chunk = [0u8; 4096];
            // an odd read must not shift the channels: whole frames go on, the rest waits
            let mut have = 0;
            loop {
                match pipe.read(&mut chunk[have..]) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => have += n,
                }
                let whole = have / crate::FRAME * crate::FRAME;
                if l.load(Ordering::SeqCst) {
                    lock(&b).push(&chunk[..whole]);
                }
                chunk.copy_within(whole..have, 0);
                have -= whole;
            }
            d.store(true, Ordering::SeqCst);
        });
        Ok(Recorder { child, buffer, linked, done, reader: Some(reader) })
    }
}

impl Drop for Recorder {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
        if let Some(r) = self.reader.take() {
            let _ = r.join();
        }
    }
}

/// Indexes of the sources that are what a sound device plays, not what a microphone hears
fn monitors() -> Result<HashSet<u32>, String> {
    Ok(pactl(&["list", "short", "sources"])?
        .lines()
        .filter_map(|l| {
            let mut f = l.split('\t');
            let index = f.next()?.parse().ok()?;
            f.next()?.ends_with(".monitor").then_some(index)
        })
        .collect())
}

pub struct Engine {
    mode: Mode,
    ids: Vec<String>,
    own: Vec<u32>,
    recorders: HashMap<u32, Recorder>,
}

impl Engine {
    pub fn new(mode: Mode, ids: Vec<String>, own: Vec<u32>) -> Result<Engine, String> {
        Ok(Engine { mode, ids, own, recorders: HashMap::new() })
    }

    pub fn poll(&mut self) -> Result<Vec<String>, String> {
        let open = wanted(self.mode, &self.ids, &self.own)?;
        self.recorders.retain(|k, r| open.contains(k) && !r.done.load(Ordering::SeqCst));
        let mut fresh = false;
        for index in open {
            if let std::collections::hash_map::Entry::Vacant(e) = self.recorders.entry(index) {
                e.insert(Recorder::new(index)?);
                fresh = true;
            }
        }
        if fresh {
            // give the new recorders time to be linked, so their sound starts now and not at the next poll
            thread::sleep(std::time::Duration::from_millis(80));
        }
        self.guard();
        Ok(Vec::new())
    }

    /// The microphone guard: a recorder's samples are used only while the sound server shows it linked to a stream
    /// or to a monitor. Anything else ends that recorder.
    fn guard(&mut self) {
        if self.recorders.is_empty() {
            return;
        }
        let outputs = pactl(&["list", "source-outputs"]).map(|t| parse_pactl(&t));
        let monitors = monitors();
        let (Ok(outputs), Ok(monitors)) = (outputs, monitors) else {
            // nothing can be checked: nothing is passed on
            self.recorders.clear();
            return;
        };
        self.recorders.retain(|_, r| {
            let pid = r.child.id();
            let mut sources = outputs.iter().filter(|o| o.pid == pid).map(|o| o.source).peekable();
            if sources.peek().is_none() {
                r.linked.store(false, Ordering::SeqCst);
                return true; // not there yet
            }
            let ok = sources.all(|s| s.is_some_and(|s| s == NO_SOURCE || monitors.contains(&s)));
            r.linked.store(ok, Ordering::SeqCst);
            ok
        });
    }

    pub fn buffers(&self) -> Vec<Shared> {
        self.recorders.values().map(|r| r.buffer.clone()).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Against the running sound server: cargo test -- --ignored
    #[test]
    #[ignore]
    fn a_recorder_of_a_stream_that_is_gone_ends_and_records_nothing() {
        let r = Recorder::new(u32::MAX - 7).unwrap();
        thread::sleep(std::time::Duration::from_millis(800));
        let links = Command::new("pw-link").arg("-l").output().unwrap();
        assert!(!String::from_utf8_lossy(&links.stdout).lines().any(|l| l.starts_with("parec")), "parec is linked");
        assert!(r.done.load(Ordering::SeqCst), "parec is still running");
        assert!(lock(&r.buffer).0.is_empty());
    }

    #[test]
    fn parsing() {
        let text = "Sink Input #7\n\tCorked: no\n\tProperties:\n\t\tapplication.name = \"Музыка \\\"new\\\"\"\n\t\tapplication.process.id = \"42\"\n\t\tapplication.process.binary = \"Spotify\"\n\nSink Input #8\n\tProperties:\n\t\tapplication.name = \"Game.exe\"\n\t\tapplication.process.binary = \"wine64-preloader\"\n\nSink Input #9\n\tProperties:\n\t\tnode.link-group = \"loopback-1\"\n\nSink Input #10\n\tProperties:\n\t\tapplication.name = \"no binary\"\n\nSource Output #11\n\tSource: 4294967295\n";
        let s = parse_pactl(text);
        assert_eq!(s.iter().map(|x| x.index).collect::<Vec<_>>(), [7, 8, 9, 10, 11]);
        assert_eq!((s[0].pid, s[0].name.as_str()), (42, "Музыка \"new\""));
        assert_eq!(app_of_stream(&s[0]), app_of("Spotify"));
        assert_eq!(app_of_stream(&s[1]).id, "game");
        assert!(s[2].link_group && app_of_stream(&s[2]).id.is_empty());
        assert_eq!(app_of_stream(&s[3]).name, "no binary");
        assert_eq!(s[4].source, Some(NO_SOURCE));
        assert!(parse_pactl("").is_empty());
    }
}
