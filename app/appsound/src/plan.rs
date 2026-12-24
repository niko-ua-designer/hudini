//! Which sources to capture. No system calls: the lists of sound sources and processes come in as values.
use std::collections::{HashMap, HashSet};

use crate::{app_of, App, Mode};

/// A sound stream (Linux) or a process with a sound session (Windows)
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Source {
    /// What a capture is opened on: the stream index on Linux, the process id on Windows
    pub key: u32,
    pub pid: u32,
    pub app: App,
}

#[derive(Clone, Debug, Default)]
pub(crate) struct Process {
    pub parent: u32,
    pub name: String,
    /// When it started, in the units of the system (Windows); 0: not known
    pub born: u64,
}

pub(crate) type Processes = HashMap<u32, Process>;

const WEB_VIEW: &str = "msedgewebview2";

/// The processes above `pid`, the nearest first. Windows keeps the number of a parent that has ended and may give it to a new
/// process: a parent younger than its child is not its parent.
fn above(processes: &Processes, pid: u32) -> Vec<u32> {
    let mut out = Vec::new();
    let mut p = pid;
    while let Some(x) = processes.get(&p) {
        let born = processes.get(&x.parent).map_or(0, |parent| parent.born);
        if x.parent == 0 || x.parent == pid || out.contains(&x.parent) || (x.born != 0 && born > x.born) {
            break;
        }
        out.push(x.parent);
        p = x.parent;
    }
    out
}

/// Is `pid` a descendant of `root` (not `root` itself)
fn below(processes: &Processes, pid: u32, root: u32) -> bool {
    above(processes, pid).contains(&root)
}

/// The program a process belongs to. The sound of a program built on WebView2 comes from msedgewebview2.exe: the program is above it.
pub(crate) fn program_of(processes: &Processes, pid: u32) -> App {
    let app = |p: u32| processes.get(&p).map_or_else(|| app_of(""), |x| app_of(&x.name));
    let own = app(pid);
    if own.id != WEB_VIEW {
        return own;
    }
    above(processes, pid).into_iter().map(app).find(|a| a.id != WEB_VIEW && !a.id.is_empty()).unwrap_or(own)
}

/// What to capture: the keys of the sources to open and the names of the applications left out.
/// `own` is Hudini, as in `own_tree`: neither this process nor anything in that tree is ever opened.
/// `trees`: a capture takes the whole process tree (Windows), so a tree that holds Hudini or an unwanted application
/// is not opened at all, and a tree inside another opened tree is not opened twice.
pub(crate) fn plan(sources: &[Source], processes: &Processes, mode: Mode, ids: &[String], own: &[u32], trees: bool) -> (Vec<u32>, Vec<String>) {
    let root = own_tree(own);
    let ours = |pid: u32| pid != 0 && (own.contains(&pid) || below(processes, pid, root));
    let picked = |id: &str| ids.iter().any(|x| x == id);
    let wanted = |id: &str| match mode {
        Mode::All => true,
        Mode::Only => picked(id),
        Mode::Except => !picked(id),
    };
    let want: Vec<&Source> = sources.iter().filter(|s| !ours(s.pid) && wanted(&s.app.id)).collect();
    if !trees {
        return (want.iter().map(|s| s.key).collect(), Vec::new());
    }
    // processes that must not be heard
    let mut unwanted: HashSet<u32> = processes.keys().copied().filter(|&p| ours(p)).collect();
    unwanted.extend(own);
    match mode {
        Mode::Except => unwanted.extend(processes.keys().copied().filter(|&p| picked(&program_of(processes, p).id))),
        Mode::Only => unwanted.extend(sources.iter().filter(|s| !picked(&s.app.id)).map(|s| s.pid)),
        Mode::All => {}
    }
    open_trees(&want, processes, &unwanted)
}

/// The process tree Hudini's sound comes from: the browser process of its web view, where it is known (the second of `own`).
/// Then a program that Hudini started, such as a browser opened by a link, is heard like any other.
pub(crate) fn own_tree(own: &[u32]) -> u32 {
    own[own.len() - 1]
}

/// The trees of `want` that hold nothing unwanted, each only once
fn open_trees(want: &[&Source], processes: &Processes, unwanted: &HashSet<u32>) -> (Vec<u32>, Vec<String>) {
    let mut skipped: Vec<String> = Vec::new();
    let mut clean: Vec<&Source> = Vec::new();
    for &s in want {
        if s.pid == 0 || clean.iter().any(|c| c.pid == s.pid) {
            continue;
        }
        if unwanted.iter().any(|&u| u == s.pid || below(processes, u, s.pid)) {
            if !skipped.contains(&s.app.name) {
                skipped.push(s.app.name.clone());
            }
            continue;
        }
        clean.push(s);
    }
    let open = clean.iter().filter(|s| !clean.iter().any(|a| below(processes, s.pid, a.pid))).map(|s| s.key).collect();
    (open, skipped)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn src(pid: u32, name: &str) -> Source {
        Source { key: pid, pid, app: app_of(name) }
    }
    fn procs(list: &[(u32, u32, &str)]) -> Processes {
        list.iter().map(|&(pid, parent, name)| (pid, Process { parent, name: name.into(), born: 0 })).collect()
    }
    fn ids(l: &[&str]) -> Vec<String> {
        l.iter().map(|s| s.to_string()).collect()
    }

    // 1 explorer -> 10 Hudini -> 11 webview; 1 -> 20 steam -> 21 game; 1 -> 30 discord -> 31 discord (child)
    fn world() -> Processes {
        procs(&[
            (1, 0, "explorer.exe"),
            (10, 1, "HudiniHost.exe"),
            (11, 10, "msedgewebview2.exe"),
            (20, 1, "steam.exe"),
            (21, 20, "game.exe"),
            (30, 1, "Discord.exe"),
            (31, 30, "Discord.exe"),
        ])
    }
    fn sounds() -> Vec<Source> {
        vec![src(11, "msedgewebview2"), src(20, "steam"), src(21, "game"), src(30, "Discord"), src(31, "Discord")]
    }
    fn run(mode: Mode, picked: &[&str]) -> (Vec<u32>, Vec<String>) {
        plan(&sounds(), &world(), mode, &ids(picked), &[10], true)
    }

    #[test]
    fn hudini_is_never_opened() {
        for mode in [Mode::All, Mode::Only, Mode::Except] {
            for trees in [true, false] {
                let (open, _) = plan(&sounds(), &world(), mode, &ids(&["msedgewebview2"]), &[10], trees);
                assert!(!open.contains(&11) && !open.contains(&10), "{mode:?} {trees}");
            }
        }
    }

    #[test]
    fn a_web_view_outside_of_hudinis_tree_is_hudini_too() {
        // the browser process 41 was started by the previous run of Hudini (40, gone); its child 42 plays the sound
        let mut p = world();
        p.insert(41, Process { parent: 40, name: "msedgewebview2.exe".into(), born: 0 });
        p.insert(42, Process { parent: 41, name: "msedgewebview2.exe".into(), born: 0 });
        let s = [src(42, "msedgewebview2"), src(30, "Discord")];
        assert_eq!(plan(&s, &p, Mode::Except, &ids(&["steam"]), &[10, 41], true).0, [30]);
        assert_eq!(own_tree(&[10, 41]), 41);
        assert_eq!(own_tree(&[10]), 10);
    }

    #[test]
    fn a_browser_started_by_hudini_is_heard() {
        // a link opened from Hudini (10) started the browser 50; the web view of Hudini is 11, its sound comes from 12
        let mut p = world();
        p.extend(procs(&[(12, 11, "msedgewebview2.exe"), (50, 10, "chrome.exe"), (51, 50, "chrome.exe")]));
        let s = [src(12, "HudiniHost"), src(51, "chrome")];
        assert_eq!(plan(&s, &p, Mode::Only, &ids(&["chrome"]), &[10, 11], true), (vec![51], vec![]));
        assert_eq!(plan(&s, &p, Mode::All, &[], &[10, 11], false).0, [51], "and it is in the list");
        assert_eq!(plan(&s, &p, Mode::Only, &ids(&["chrome"]), &[10], true).0, Vec::<u32>::new(), "without the web view's number all below Hudini is Hudini");
    }

    #[test]
    fn a_program_on_web_view_goes_by_its_own_name() {
        let p = procs(&[(1, 0, "explorer.exe"), (60, 1, "ms-teams.exe"), (61, 60, "msedgewebview2.exe"), (62, 61, "msedgewebview2.exe"), (70, 99, "msedgewebview2.exe"), (80, 1, "WhatsApp.exe"), (81, 80, "msedgewebview2.exe")]);
        assert_eq!([62, 60, 70, 81].map(|x| program_of(&p, x).id), ["ms-teams", "ms-teams", "msedgewebview2", "whatsapp"]);
        let s: Vec<Source> = [62, 81].map(|x| Source { key: x, pid: x, app: program_of(&p, x) }).into();
        assert_eq!(plan(&s, &p, Mode::Only, &ids(&["ms-teams"]), &[10], true).0, [62]);
        assert_eq!(plan(&s, &p, Mode::Except, &ids(&["ms-teams"]), &[10], true).0, [81]);
    }

    #[test]
    fn a_reused_process_number_is_no_parent() {
        // the launcher that started the game is gone, and Hudini got its number later
        let mut p = procs(&[(10, 1, "HudiniHost.exe"), (21, 10, "game.exe"), (11, 10, "msedgewebview2.exe")]);
        for (pid, born) in [(10, 500), (21, 100), (11, 600)] {
            p.get_mut(&pid).unwrap().born = born;
        }
        let s = [src(21, "game"), src(11, "HudiniHost")];
        assert_eq!(plan(&s, &p, Mode::Except, &ids(&["x"]), &[10], true).0, [21]);
    }

    #[test]
    fn a_child_of_an_opened_tree_is_not_opened_twice() {
        assert_eq!(run(Mode::Only, &["discord"]), (vec![30], vec![]));
        assert_eq!(run(Mode::Only, &["steam", "game"]), (vec![20], vec![]));
    }

    #[test]
    fn a_tree_with_an_unwanted_app_is_not_opened() {
        // only Steam: the game it started is not picked, so Steam is left out
        assert_eq!(run(Mode::Only, &["steam"]), (vec![], vec!["steam".to_string()]));
        // only the game
        assert_eq!(run(Mode::Only, &["game"]), (vec![21], vec![]));
        // all except the game: the same for Steam, the game itself is not wanted
        assert_eq!(run(Mode::Except, &["game"]), (vec![30], vec!["steam".to_string()]));
        // except Steam: the game it started is heard on its own
        assert_eq!(run(Mode::Except, &["steam"]), (vec![21, 30], vec![]));
    }

    #[test]
    fn an_unwanted_process_without_sound_counts_for_except() {
        let mut p = world();
        p.insert(32, Process { parent: 21, name: "Discord.exe".into(), born: 0 });
        let (open, skipped) = plan(&sounds(), &p, Mode::Except, &ids(&["discord"]), &[10], true);
        assert_eq!(open, Vec::<u32>::new());
        assert_eq!(skipped, ["steam", "game"]);
    }

    #[test]
    fn an_ancestor_of_hudini_is_skipped_and_its_other_children_are_still_opened() {
        let mut s = sounds();
        s.push(src(1, "explorer"));
        let (open, skipped) = plan(&s, &world(), Mode::Except, &ids(&["nothing"]), &[10], true);
        assert_eq!(open, vec![20, 30]);
        assert_eq!(skipped, ["explorer"]);
    }

    #[test]
    fn streams_without_trees() {
        let s = vec![Source { key: 7, pid: 0, app: app_of("a") }, Source { key: 8, pid: 21, app: app_of("b") }];
        assert_eq!(plan(&s, &world(), Mode::All, &[], &[10], false).0, [7, 8]);
        assert_eq!(plan(&s, &world(), Mode::Only, &ids(&["b"]), &[10], false).0, [8]);
        assert_eq!(plan(&s, &world(), Mode::Except, &ids(&["b"]), &[10], false).0, [7]);
        assert_eq!(plan(&[], &world(), Mode::All, &[], &[10], false).0, Vec::<u32>::new());
    }

    #[test]
    fn a_parent_cycle_ends() {
        let p = procs(&[(5, 6, "a"), (6, 5, "b")]);
        assert!(!below(&p, 5, 10));
    }
}
