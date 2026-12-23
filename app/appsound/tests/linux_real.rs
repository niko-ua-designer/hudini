//! Real capture against the running sound server. Silent: every tone goes into a null sink and its players may not
//! fall back to the speakers. Run by hand: cargo test --test linux_real -- --ignored
#![cfg(target_os = "linux")]
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use hudini_appsound::{list, start, supported, Event, Mode};

const SINK: &str = "hudini_probe";
const A: f64 = 440.0;
const B: f64 = 1000.0;
const C: f64 = 1900.0;
const OWN: f64 = 3100.0;

fn run(cmd: &str, args: &[&str]) -> String {
    let out = Command::new(cmd).args(args).env("LC_ALL", "C").output().unwrap();
    String::from_utf8_lossy(&out.stdout).into_owned()
}

/// Kills the players first and only then removes the sink
struct World {
    dir: PathBuf,
    module: String,
    pids: Vec<String>,
    own: Vec<Child>,
}

impl Drop for World {
    fn drop(&mut self) {
        for c in &mut self.own {
            let _ = c.kill();
            let _ = c.wait();
        }
        for p in &self.pids {
            let _ = Command::new("kill").arg(p).stderr(Stdio::null()).status();
        }
        std::thread::sleep(Duration::from_millis(300));
        let _ = Command::new("pactl").args(["unload-module", &self.module]).status();
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

impl World {
    fn new() -> World {
        let dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("appsound-real");
        std::fs::create_dir_all(&dir).unwrap();
        let module = run("pactl", &["load-module", "module-null-sink", &format!("sink_name={SINK}")]).trim().to_string();
        assert!(module.parse::<u32>().is_ok(), "no null sink");
        World { dir, module, pids: Vec::new(), own: Vec::new() }
    }

    /// A copy of the player under its own name plays a tone into the null sink
    fn command(&self, name: &str, freq: f64) -> (PathBuf, Vec<String>) {
        let bin = self.dir.join(name);
        std::fs::copy("/usr/bin/pacat", &bin).unwrap();
        let tone: Vec<u8> = (0..48_000 * 60)
            .flat_map(|i| {
                let v = ((i as f64 * freq * std::f64::consts::TAU / 48_000.0).sin() * 8000.0) as i16;
                [v, v]
            })
            .flat_map(i16::to_le_bytes)
            .collect();
        let file = self.dir.join(format!("{name}.raw"));
        std::fs::write(&file, tone).unwrap();
        let args = ["--playback", "--raw", "--rate=48000", "--channels=2", "--format=s16le", "--volume=65536", &format!("--device={SINK}"),
            "--property=node.dont-reconnect=true", "--property=node.dont-fallback=true", file.to_str().unwrap()];
        (bin, args.iter().map(|s| s.to_string()).collect())
    }

    /// Not a descendant of the test: another application
    fn player(&mut self, name: &str, freq: f64) -> String {
        let (bin, args) = self.command(name, freq);
        let pidfile = self.dir.join(format!("{name}.pid"));
        let _ = std::fs::remove_file(&pidfile);
        Command::new("setsid").arg("-f").args(["sh", "-c", "echo $$ > \"$0\"; exec \"$@\""]).arg(&pidfile).arg(bin).args(args)
            .stdout(Stdio::null()).stderr(Stdio::null()).status().unwrap();
        for _ in 0..100 {
            if let Ok(p) = std::fs::read_to_string(&pidfile) {
                if !p.trim().is_empty() {
                    self.pids.push(p.trim().to_string());
                    return p.trim().to_string();
                }
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        panic!("the player did not start");
    }

    /// A child of the test, as Hudini's own sound is a child of Hudini
    fn own_player(&mut self, name: &str, freq: f64) {
        let (bin, args) = self.command(name, freq);
        self.own.push(Command::new(bin).args(args).stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap());
    }
}

/// Left channel of what arrives during `time`; kept in memory only
fn hear(rx: &mpsc::Receiver<Vec<u8>>, time: Duration) -> Vec<f64> {
    while rx.try_recv().is_ok() {}
    let end = Instant::now() + time;
    let mut out = Vec::new();
    while Instant::now() < end {
        if let Ok(c) = rx.recv_timeout(Duration::from_millis(200)) {
            assert_eq!(c.len(), 7680);
            out.extend(c.chunks_exact(4).map(|f| i16::from_le_bytes([f[0], f[1]]) as f64));
        }
    }
    out
}

/// Loudness of one frequency, the best of the 100 ms pieces (gaps between pieces do not matter)
fn level(x: &[f64], freq: f64) -> f64 {
    x.chunks_exact(4800)
        .map(|w| {
            let (mut s, mut c) = (0.0, 0.0);
            for (i, v) in w.iter().enumerate() {
                let p = i as f64 * freq * std::f64::consts::TAU / 48_000.0;
                s += v * p.sin();
                c += v * p.cos();
            }
            2.0 * (s * s + c * c).sqrt() / w.len() as f64
        })
        .fold(0.0, f64::max)
}

fn capture(mode: Mode, ids: &[&str]) -> (hudini_appsound::Capture, mpsc::Receiver<Vec<u8>>) {
    let (tx, rx) = mpsc::channel();
    let cap = start(mode, ids.iter().map(|s| s.to_string()).collect(), None, move |e| match e {
        Event::Pcm(p) => drop(tx.send(p)),
        Event::Skipped(a) => panic!("skipped {a:?}"),
        Event::End(why) => panic!("ended: {why}"),
    })
    .unwrap();
    (cap, rx)
}

/// What the recorders are linked to, one "port link" line each
fn recorder_links() -> Vec<String> {
    let all = run("pw-link", &["-l"]);
    let mut port = "";
    let mut out = Vec::new();
    for l in all.lines() {
        if !l.starts_with(char::is_whitespace) {
            port = l;
        } else if port.starts_with("parec:") {
            out.push(format!("{port} {}", l.trim()));
        }
    }
    out
}

/// Links of a recorder to a microphone: a device's "capture" ports (a monitor's ports are "monitor_…")
fn links_to_microphone() -> Vec<String> {
    recorder_links().into_iter().filter(|l| l.contains(":capture_")).collect()
}

fn recorders() -> usize {
    run("pgrep", &["-c", "-P", &std::process::id().to_string(), "-x", "parec"]).trim().parse().unwrap_or(0)
}

#[test]
#[ignore]
fn captures_chosen_applications_only() {
    assert!(supported(), "no pactl or parec");
    let default = run("pactl", &["get-default-sink"]);
    let mut w = World::new();
    assert_eq!(run("pactl", &["get-default-sink"]), default, "the null sink must not become the default");
    let a = w.player("hp_a_play", A);
    w.player("hp_b_play", B);
    w.own_player("hp_own_play", OWN);
    std::thread::sleep(Duration::from_millis(700));

    let apps: Vec<String> = list(None).unwrap().into_iter().map(|a| a.id).collect();
    let probes: Vec<&String> = apps.iter().filter(|a| a.starts_with("hp_")).collect();
    println!("listed probes: {probes:?}");
    assert_eq!(probes, ["hp_a_play", "hp_b_play"], "Hudini's own child is not listed");

    let (cap, rx) = capture(Mode::Only, &["hp_a_play"]);
    std::thread::sleep(Duration::from_millis(400));
    let x = hear(&rx, Duration::from_secs(2));
    let (la, lb, lo) = (level(&x, A), level(&x, B), level(&x, OWN));
    println!("only a: {} samples, a={la:.0} b={lb:.0} own={lo:.0}", x.len());
    assert!(x.len() > 80_000 && la > 2000.0 && lb < 100.0 && lo < 100.0);
    let links = recorder_links();
    println!("only a: recorder links {links:?}");
    assert!(!links.is_empty() && links.iter().all(|l| l.contains("hp_a_play:")));
    assert_eq!(links_to_microphone(), Vec::<String>::new());
    assert_eq!(recorders(), 1);
    drop(cap);
    assert_eq!(recorders(), 0, "no recorder is left after stop");

    // Except also hears the real applications of this computer: only the test frequencies are looked at, nothing is stored
    let (cap, rx) = capture(Mode::Except, &["hp_b_play"]);
    std::thread::sleep(Duration::from_millis(600));
    let x = hear(&rx, Duration::from_secs(2));
    let (la, lb, lo) = (level(&x, A), level(&x, B), level(&x, OWN));
    println!("except b: a={la:.0} b={lb:.0} own={lo:.0}");
    assert!(la > 2000.0 && lb < 400.0 && lo < 400.0);
    assert_eq!(links_to_microphone(), Vec::<String>::new());
    drop(cap);

    let (cap, rx) = capture(Mode::Only, &["hp_own_play"]);
    let x = hear(&rx, Duration::from_secs(1));
    println!("only own child: peak={}", x.iter().fold(0.0f64, |m, v| m.max(v.abs())));
    assert!(x.iter().all(|&v| v == 0.0));
    drop(cap);

    // an application that starts later joins
    let (cap, rx) = capture(Mode::Only, &["hp_c_play", "hp_a_play"]);
    w.player("hp_c_play", C);
    let started = Instant::now();
    let mut joined = None;
    while joined.is_none() && started.elapsed() < Duration::from_secs(3) {
        if level(&hear(&rx, Duration::from_millis(150)), C) > 2000.0 {
            joined = Some(started.elapsed());
        }
    }
    println!("late player joined after {joined:?}");
    assert!(joined.is_some_and(|t| t < Duration::from_millis(1200)));

    // an application that ends: its recorder goes, nothing is moved to the microphone
    let _ = Command::new("kill").arg(&a).status();
    for _ in 0..10 {
        std::thread::sleep(Duration::from_millis(100));
        assert_eq!(links_to_microphone(), Vec::<String>::new());
    }
    let x = hear(&rx, Duration::from_secs(1));
    println!("after a ended: a={:.0} c={:.0}, recorders {}", level(&x, A), level(&x, C), recorders());
    assert!(level(&x, A) < 100.0 && level(&x, C) > 2000.0);
    assert_eq!(recorders(), 1);
    drop(cap);
    assert_eq!(recorders(), 0);
}
