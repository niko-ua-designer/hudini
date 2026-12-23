// Звук выбранных программ для показа экрана (крейт app/appsound). Только для страницы пульта из пакета приложения.
// Сессия живёт, пока страница подаёт признак жизни: перезагрузка, уход на другую страницу, закрытое окно и упавшая
// страница закрывают захват сами. Названия программ в журнал не пишутся.
use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{mpsc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use hudini_appsound::{App, Capture, Event, Mode};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Manager};

use crate::{applog, is_panel_page, MAIN, PANEL};

const BEAT_TIMEOUT: Duration = Duration::from_secs(10);
// слой экрана и отдельно запущенный фон
const MAX_SESSIONS: usize = 2;

struct Session {
    // None, пока захват открывается
    capture: Option<Capture>,
    beat: Instant,
}

#[derive(Default)]
pub struct Sessions {
    next: AtomicU32,
    map: Mutex<HashMap<u32, Session>>,
}

impl Sessions {
    fn lock(&self) -> MutexGuard<'_, HashMap<u32, Session>> {
        self.map.lock().unwrap_or_else(|e| e.into_inner())
    }

    // захват останавливается уже без замка: остановка ждёт свои потоки
    fn end(&self, id: u32, why: &str) {
        let gone = self.lock().remove(&id);
        if gone.is_some() {
            applog(&format!("app sound {id}: ended: {why}"));
        }
    }

    // Выход из программы: ждём остановки недолго, зависшая звуковая служба не должна держать программу открытой
    pub fn clear(&self) {
        let all = std::mem::take(&mut *self.lock());
        let (done, stopped) = mpsc::channel();
        std::thread::spawn(move || {
            drop(all);
            let _ = done.send(());
        });
        let _ = stopped.recv_timeout(Duration::from_secs(1));
    }
}

fn allowed(webview: &tauri::Webview) -> Result<(), String> {
    let label = webview.label() == MAIN || webview.label() == PANEL;
    if label && webview.url().map(|u| is_panel_page(&u)).unwrap_or(false) {
        Ok(())
    } else {
        Err("not allowed".into())
    }
}

// Процесс браузера WebView2: звук Hudini идёт из него. Обычно это наш потомок, но после быстрого перезапуска программы
// страница может попасть в ещё живой процесс прошлого запуска, а он уже не наш потомок.
#[cfg(windows)]
fn web_process(webview: &tauri::Webview) -> Option<u32> {
    let (tx, rx) = mpsc::channel();
    let asked = webview.with_webview(move |w| {
        let mut pid = 0;
        let known = unsafe { w.controller().CoreWebView2().and_then(|v| v.BrowserProcessId(&mut pid)) };
        let _ = tx.send(known.is_ok().then_some(pid));
    });
    asked.ok()?;
    rx.recv_timeout(Duration::from_secs(2)).ok()?.filter(|&pid| pid != 0)
}

// WebKitGTK запускает свои процессы заново вместе с программой: они всегда наши потомки
#[cfg(not(windows))]
fn web_process(_: &tauri::Webview) -> Option<u32> {
    None
}

#[tauri::command]
pub async fn appsound_list(webview: tauri::Webview) -> Result<Vec<App>, String> {
    allowed(&webview)?;
    let res = tauri::async_runtime::spawn_blocking(move || hudini_appsound::list(web_process(&webview))).await.map_err(|e| e.to_string())?;
    if let Err(e) = &res {
        applog(&format!("app sound list: {e}"));
    }
    res
}

#[tauri::command]
pub async fn appsound_start(webview: tauri::Webview, app: AppHandle, mode: Mode, ids: Vec<String>, on: Channel<InvokeResponseBody>) -> Result<u32, String> {
    allowed(&webview)?;
    if ids.len() > 64 || ids.iter().any(|i| i.chars().count() > 200) {
        return Err("too many applications".into());
    }
    tauri::async_runtime::spawn_blocking(move || start(app, mode, ids, web_process(&webview), on)).await.map_err(|e| e.to_string())?
}

fn start(app: AppHandle, mode: Mode, ids: Vec<String>, web: Option<u32>, on: Channel<InvokeResponseBody>) -> Result<u32, String> {
    let sessions = app.state::<Sessions>();
    let id = sessions.next.fetch_add(1, Ordering::SeqCst) + 1;
    {
        let mut map = sessions.lock();
        if map.len() >= MAX_SESSIONS {
            return Err("busy".into());
        }
        map.insert(id, Session { capture: None, beat: Instant::now() });
    }
    let count = ids.len();
    let handle = app.clone();
    let res = hudini_appsound::start(mode, ids, web, move |event| {
        let sessions = handle.state::<Sessions>();
        let (body, end) = match event {
            Event::Pcm(chunk) => (InvokeResponseBody::Raw(chunk), None),
            Event::Skipped(apps) => (InvokeResponseBody::Json(serde_json::json!({ "t": "skipped", "apps": apps }).to_string()), None),
            Event::End(why) => (InvokeResponseBody::Json(serde_json::json!({ "t": "end", "why": why }).to_string()), Some(why)),
        };
        let silent = sessions.lock().get(&id).is_some_and(|s| s.beat.elapsed() > BEAT_TIMEOUT);
        if silent {
            // компьютер спал, а страница жива: она узнает, что звука больше нет
            let _ = on.send(InvokeResponseBody::Json(serde_json::json!({ "t": "end", "why": "no beat" }).to_string()));
            return sessions.end(id, "the page is gone");
        }
        let sent = on.send(body);
        if let Some(why) = end {
            sessions.end(id, &why);
        } else if sent.is_err() {
            sessions.end(id, "the channel is closed");
        }
    });
    match res {
        Ok(capture) => {
            if let Some(s) = sessions.lock().get_mut(&id) {
                s.capture = Some(capture);
                s.beat = Instant::now();
            }
            applog(&format!("app sound {id}: start, mode {mode:?}, {count} apps"));
            Ok(id)
        }
        Err(e) => {
            sessions.lock().remove(&id);
            applog(&format!("app sound: {e}"));
            Err(e)
        }
    }
}

#[tauri::command]
pub fn appsound_beat(webview: tauri::Webview, app: AppHandle, id: u32) -> Result<(), String> {
    allowed(&webview)?;
    if let Some(s) = app.state::<Sessions>().lock().get_mut(&id) {
        s.beat = Instant::now();
    }
    Ok(())
}

#[tauri::command]
pub async fn appsound_stop(webview: tauri::Webview, app: AppHandle, id: u32) -> Result<(), String> {
    allowed(&webview)?;
    tauri::async_runtime::spawn_blocking(move || app.state::<Sessions>().end(id, "stopped")).await.map_err(|e| e.to_string())
}
