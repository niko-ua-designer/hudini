//! Sound of chosen applications for the screen share: 48 kHz stereo s16le in 40 ms chunks.
//! Windows 11 captures by WASAPI process loopback, Linux records the streams of the sound server with `parec`.
//! Hudini's own sound is never captured.
//!
//! `plan.rs` decides what to capture, `mix.rs` turns many sources into one, `capture.rs` runs the two threads,
//! `windows.rs` and `linux.rs` talk to the system.

// on systems without capture by application only the refusals of `none.rs` are used
#![cfg_attr(not(any(windows, target_os = "linux")), allow(dead_code, unused_imports))]

use std::sync::OnceLock;

mod capture;
mod mix;
mod plan;

#[cfg(target_os = "linux")]
#[path = "linux.rs"]
mod os;
#[cfg(windows)]
#[path = "windows.rs"]
mod os;
#[cfg(not(any(windows, target_os = "linux")))]
#[path = "none.rs"]
mod os;

pub use capture::{start, Capture, Event};
pub(crate) use mix::{lock, Shared};
pub(crate) use plan::{plan, Process, Processes, Source};

pub const RATE: u32 = 48_000;
/// Bytes of one sample frame: two channels of 16 bits
pub const FRAME: usize = 4;
/// One chunk is 40 ms of sound
pub const CHUNK: usize = (RATE as usize / 25) * FRAME;

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct App {
    /// Lower-cased program name without ".exe"
    pub id: String,
    /// The same in its original case
    pub name: String,
}

#[derive(Clone, Copy, Debug, PartialEq, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    All,
    Only,
    Except,
}

/// True when this system can capture by application. Only a yes is remembered: the sound system may start later than the program.
pub fn supported() -> bool {
    static YES: OnceLock<()> = OnceLock::new();
    if YES.get().is_none() && os::supported() {
        let _ = YES.set(());
    }
    YES.get().is_some()
}

/// Applications that have a sound stream now: sorted, unique by id, without Hudini.
/// `web`: the browser process of Hudini's web view, where it is known.
pub fn list(web: Option<u32>) -> Result<Vec<App>, String> {
    os::list(own(web))
}

/// Hudini's processes: this one, then the browser process of its web view
pub(crate) fn own(web: Option<u32>) -> Vec<u32> {
    std::iter::once(std::process::id()).chain(web).collect()
}

/// A program name as (id, name)
pub(crate) fn app_of(program: &str) -> App {
    let t = program.trim();
    let base = t.len().checked_sub(4).filter(|&i| t.is_char_boundary(i) && t[i..].eq_ignore_ascii_case(".exe"));
    let name = base.map_or(t, |i| &t[..i]).to_string();
    App { id: name.to_lowercase(), name }
}

/// One application per id, sorted
pub(crate) fn unique(apps: impl IntoIterator<Item = App>) -> Vec<App> {
    let mut v: Vec<App> = apps.into_iter().filter(|a| !a.id.is_empty()).collect();
    v.sort_by(|a, b| a.id.cmp(&b.id));
    v.dedup_by(|a, b| a.id == b.id);
    v
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        assert_eq!(app_of("Discord.EXE"), App { id: "discord".into(), name: "Discord".into() });
        assert_eq!(app_of(" Музыка "), App { id: "музыка".into(), name: "Музыка".into() });
        assert_eq!(app_of("ы.ex").id, "ы.ex");
        assert_eq!(unique([app_of("b"), app_of("A"), app_of("a.exe"), app_of("")]).iter().map(|a| a.id.clone()).collect::<Vec<_>>(), ["a", "b"]);
    }
}
