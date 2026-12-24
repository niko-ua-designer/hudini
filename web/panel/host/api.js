// The streamer's panel controls Hudini Host on this computer: GET /api/status every two seconds and the actions of the same API.
// Access is the password of this panel's session (streamer.js); a moderator's panel has none, so HostApi stays off there.
window.HostApi = (() => {
  'use strict';
  const POLL_MS = 2000, subs = new Set();
  let status = null, asked = 0, answered = 0, writes = 0, timer = 0;   // writes: an answer asked for before a change is stale
  const link = () => window.hudiniStreamer?.api() || null;

  async function call(path, body, signal){
    const at = link(); if(!at) throw new Error('Hudini Host на этом компьютере не отвечает.');
    const headers = { authorization:'Bearer ' + at.pass, 'x-hudini-lang':window.HudiniI18n?.lang || 'ru' };
    const file = body instanceof Blob;
    if(body) headers['content-type'] = file ? 'application/octet-stream' : 'application/json';
    const r = await fetch(at.base + path, { method:body ? 'POST' : 'GET', headers, body:file || !body ? body : JSON.stringify(body), cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', signal })
      .catch(() => { throw new Error('Hudini Host на этом компьютере не отвечает.'); });
    if(r.ok && !/json/.test(r.headers.get('content-type') || '')) return r;
    const j = await r.json().catch(() => ({}));
    if(!r.ok || j.ok === false){ const e = new Error(j.error || 'HTTP ' + r.status); if(j.code === 'confirm') e.ask = j; throw e; }
    return j;
  }
  async function refresh(){
    if(!link()) return;
    clearTimeout(timer);
    const my = ++asked, before = writes;
    const next = await call('/api/status').catch(() => null);
    if(my === asked) timer = setTimeout(refresh, POLL_MS);
    if(my < answered || before !== writes) return;
    answered = my; status = next;
    for(const fn of subs) try{ fn(status); }catch(e){ console.error(e); }
  }
  // POST that throws; the page is brought up to date afterwards in any case
  async function change(path, body = {}){ writes++; try{ return await call(path, body); } finally{ writes++; refresh(); } }
  // POST for a button: says what went wrong, or `done`
  async function send(path, body, done){
    try{ const answer = await change(path, body); if(done) toast(done, 3500); return answer; }
    catch(e){ toast('⚠ ' + (window.HudiniI18n?.t(e.message) || e.message), 6000); return null; }
  }
  return {
    on:() => !!link(), get:() => status, call, change, send, refresh,
    control:(action, more, done) => send('/api/control', { action, ...more }, done),
    onChange(fn){ subs.add(fn); },
    base:() => link()?.base || '',
  };
})();
