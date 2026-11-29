// Эмоуты 7TV, BetterTTV и FrankerFaceZ через Hudini Host: у модератора (а бывает и у стримера в браузере OBS) эти
// серверы заблокированы, поэтому наборы и картинки скачивает программа и раздаёт со своего адреса (/emotes/…).
// Качаем только с шести адресов ниже (перенаправления проверяются так же), с общим временем ожидания, пределом размера
// и числа, кэш на диске на сутки. Всё, что приходит в запросе (провайдер, id, канал), проверяется по строгим шаблонам:
// имя файла на диске собирается только из проверенных значений.
// Сюда же ручная загрузка эмоутов стримером: картинки или zip, тип по содержимому, имя файла = код эмоута,
// на диске файл называется хэшем кода.
import fs from 'node:fs';
import path from 'node:path';
import nodeCrypto from 'node:crypto';

export const EMOTE_HOSTS = new Set(['7tv.io', 'cdn.7tv.app', 'api.betterttv.net', 'cdn.betterttv.net', 'api.frankerfacez.com', 'cdn.frankerfacez.com']);
const PROV = {
  stv:{ id:/^[0-9A-Za-z]{10,40}$/, name:'name', g:'https://7tv.io/v3/emote-sets/global', c:id=>`https://7tv.io/v3/users/twitch/${id}`,
    list:(j, g)=>g ? j?.emotes : j?.emote_set?.emotes, img:id=>`https://cdn.7tv.app/emote/${id}/2x.webp` },
  bttv:{ id:/^[0-9a-f]{24}$/, name:'code', g:'https://api.betterttv.net/3/cached/emotes/global', c:id=>`https://api.betterttv.net/3/cached/users/twitch/${id}`,
    list:(j, g)=>g ? j : [...(Array.isArray(j?.channelEmotes) ? j.channelEmotes : []), ...(Array.isArray(j?.sharedEmotes) ? j.sharedEmotes : [])], img:id=>`https://cdn.betterttv.net/emote/${id}/2x` },
  ffz:{ id:/^[0-9]{1,10}$/, name:'name', g:'https://api.frankerfacez.com/v1/set/global', c:id=>`https://api.frankerfacez.com/v1/room/id/${id}`,
    list:(j, g)=>{ const ids = g ? j?.default_sets : [j?.room?.set]; return (Array.isArray(ids) ? ids : []).slice(0, 20).flatMap(n => { const e = j?.sets?.[String(n)]?.emoticons; return Array.isArray(e) ? e : []; }); }, img:id=>`https://cdn.frankerfacez.com/emote/${id}/2` },
};
const ROOM_ID = /^[0-9]{1,20}$/, MY_ID = /^[0-9a-f]{24}$/;
const KB = 1024, MB = 1024*1024;
export const LIMITS = {
  ttl:24*3600e3, fetchMs:8000, redirects:3,
  setBytes:8e6, setNames:5000, sets:60, imgBytes:2*MB, imgFiles:4000, imgTotal:200*MB,
  atOnce:8, queued:600,
  myCacheBytes:64*MB,   // столько ручных эмоутов держим в памяти
  // ручная загрузка
  myBytes:MB, myCount:500, mySide:1024, zipBytes:64*MB, zipEntries:1000, zipTotal:128*MB,
};

// Тип картинки по первым байтам (имя и заголовки не в счёт). SVG и всё остальное: null
export function sniff(b){
  if(b.length >= 24 && b.readUInt32BE(0)===0x89504e47 && b.readUInt32BE(4)===0x0d0a1a0a && b.toString('latin1', 12, 16)==='IHDR')
    return { type:'image/png', w:b.readUInt32BE(16), h:b.readUInt32BE(20) };
  if(b.length >= 14 && /^GIF8[79]a$/.test(b.toString('latin1', 0, 6))) return { type:'image/gif', w:b.readUInt16LE(6), h:b.readUInt16LE(8) };
  if(b.length >= 30 && b.toString('latin1', 0, 4)==='RIFF' && b.toString('latin1', 8, 12)==='WEBP'){
    const chunk = b.toString('latin1', 12, 16);
    if(chunk==='VP8X') return { type:'image/webp', w:b.readUIntLE(24, 3) + 1, h:b.readUIntLE(27, 3) + 1 };
    if(chunk==='VP8L' && b[20]===0x2f){ const v = b.readUInt32LE(21); return { type:'image/webp', w:(v & 0x3fff) + 1, h:((v >>> 14) & 0x3fff) + 1 }; }
    if(chunk==='VP8 ' && b[23]===0x9d && b[24]===0x01 && b[25]===0x2a) return { type:'image/webp', w:b.readUInt16LE(26) & 0x3fff, h:b.readUInt16LE(28) & 0x3fff };
    return null;
  }
  if(b.length >= 4 && b[0]===0xff && b[1]===0xd8 && b[2]===0xff) return { type:'image/jpeg', w:0, h:0 };
  return null;
}

// Только https и только эти шесть имён, без логина и своего порта
export function allowedUrl(u){
  try{
    const x = new URL(u);
    return x.protocol==='https:' && !x.username && !x.password && !x.port && EMOTE_HOSTS.has(x.hostname) ? x : null;
  }catch{ return null; }
}

// Код эмоута из имени файла: без пути и расширения; без пробелов, управляющих и невидимых символов
export function codeOfFile(name){
  const base = String(name ?? '').split(/[\\/]/).pop().normalize('NFC').replace(/\.(png|gif|webp)$/i, '');
  if(!base || base.length > 100 || base.startsWith('.') || /[\s\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\\/]/.test(base) || !base.isWellFormed()) return '';
  return base;
}

// dir: папка кэша; manualDir(): папка ручных эмоутов текущей комнаты ('' пока комнаты нет); unzip: разбор zip из server.js;
// upstream: только тесты (подмена адресов провайдеров на локальный сервер) или 'off'; log: строка в журнал Host
export function createEmotes({ dir, manualDir, unzip, upstream = '', log = () => {} }){
  // ---------- скачивание ----------
  let active = 0;
  const waiting = [];
  async function slot(fn){
    if(active >= LIMITS.atOnce){
      if(waiting.length >= LIMITS.queued) throw new Error('busy');
      await new Promise(r => waiting.push(r));
    } else active++;
    try{ return await fn(); }
    finally{ const next = waiting.shift(); if(next) next(); else active--; }
  }
  async function download(url, max){
    if(upstream==='off') throw new Error('switched off');
    const signal = AbortSignal.timeout(LIMITS.fetchMs);
    let u = url;
    for(let hop = 0; hop <= LIMITS.redirects; hop++){
      const x = allowedUrl(u);
      if(!x) throw new Error('address not allowed');
      const r = await fetch(upstream ? `${upstream}/${x.hostname}${x.pathname}${x.search}` : x.href, { redirect:'manual', signal, headers:{ 'user-agent':'HudiniHost' } });
      if(r.status >= 300 && r.status < 400){
        const to = r.headers.get('location');
        r.body?.cancel().catch(() => {});
        if(!to) throw new Error('HTTP ' + r.status);
        u = new URL(to, x).href; continue;
      }
      if(!r.ok){ r.body?.cancel().catch(() => {}); throw Object.assign(new Error('HTTP ' + r.status), { status:r.status }); }
      if(Number(r.headers.get('content-length')) > max){ r.body?.cancel().catch(() => {}); throw new Error('too large'); }
      const parts = []; let n = 0;
      for await(const c of r.body || []){ if((n += c.length) > max) throw new Error('too large'); parts.push(c); }   // выход из цикла обрывает загрузку
      return Buffer.concat(parts);
    }
    throw new Error('too many redirects');
  }
  const said = new Map();
  function complain(url, e){
    const host = allowedUrl(url)?.hostname || '?';
    if(upstream==='off' || Date.now() - (said.get(host) || 0) < 600e3) return;
    said.set(host, Date.now()); log(`⚠ Emotes: could not download from ${host} (${String(e?.message || e).slice(0, 120)})`);
  }

  // ---------- кэш на диске ----------
  const read = f => { try{ const st = fs.statSync(f); return { buf:fs.readFileSync(f), at:st.mtimeMs }; }catch{ return null; } };
  function write(f, buf){
    try{ fs.mkdirSync(path.dirname(f), { recursive:true }); fs.writeFileSync(f + '.tmp', buf); fs.renameSync(f + '.tmp', f); return true; }
    catch{ try{ fs.rmSync(f + '.tmp', { force:true }); }catch{} return false; }
  }
  // имя → { size, at } файлов кэша: пределы числа и места, выбывают самые старые
  let index = null;
  function indexed(){
    if(index) return index;
    index = new Map();
    try{ for(const f of fs.readdirSync(dir)){ if(!/^(set|img)-/.test(f)) continue; try{ const st = fs.statSync(path.join(dir, f)); index.set(f, { size:st.size, at:st.mtimeMs }); }catch{} } }catch{}
    return index;
  }
  function keep(name, buf){
    if(!write(path.join(dir, name), buf)) return;
    const m = indexed(); m.set(name, { size:buf.length, at:Date.now() });
    const kind = name.slice(0, 4), [maxN, maxBytes] = kind==='img-' ? [LIMITS.imgFiles, LIMITS.imgTotal] : [LIMITS.sets, Infinity];
    const same = [...m].filter(([f]) => f.startsWith(kind)).sort((a, b) => a[1].at - b[1].at);
    let n = same.length, total = same.reduce((s, [, x]) => s + x.size, 0);
    for(const [f, x] of same){
      if(n <= maxN && total <= maxBytes) break;
      if(f===name) continue;
      try{ fs.rmSync(path.join(dir, f), { force:true }); }catch{}
      m.delete(f); n--; total -= x.size;
    }
  }
  const flying = new Map(), failed = new Map();   // один запрос на файл; неудачу помним, чтобы не долбить сервер
  function once(key, quiet, fn){
    if(flying.has(key)) return flying.get(key);
    const f = failed.get(key);
    if(f && Date.now() - f < quiet) return Promise.resolve(null);
    const p = slot(fn).then(v => { failed.delete(key); return v; }, e => {
      if(e.message!=='busy'){ failed.set(key, Date.now()); if(failed.size > 2000) failed.delete(failed.keys().next().value); }
      return null;
    }).finally(() => flying.delete(key));
    flying.set(key, p);
    return p;
  }

  // ---------- наборы и картинки провайдеров ----------
  function cleanSet(p, j, global){
    const list = PROV[p].list(j, global);
    if(!Array.isArray(list)) return [];
    const out = [], seen = new Set();
    for(const e of list){
      if(out.length >= LIMITS.setNames) break;
      const name = e?.[PROV[p].name], id = e?.id==null ? '' : String(e.id);
      if(typeof name==='string' && name.length <= 100 && /^\S+$/.test(name) && PROV[p].id.test(id) && !seen.has(name)){ seen.add(name); out.push([name, id]); }
    }
    return out;
  }
  // [[код, id], …] или null (не получилось и сохранённого нет). key: 'g' или id канала Twitch
  async function set(p, key){
    if(!Object.hasOwn(PROV, p) || (key!=='g' && !ROOM_ID.test(key))) return null;
    const name = `set-${p}-${key}.json`, saved = read(path.join(dir, name));
    let old = null;
    if(saved){ try{ const j = JSON.parse(saved.buf.toString('utf8')); if(Array.isArray(j)) old = j; }catch{} }
    if(old && Date.now() - saved.at < LIMITS.ttl) return old;
    const url = key==='g' ? PROV[p].g : PROV[p].c(key);
    const fresh = await once(name, 60e3, async () => {
      let list;
      try{ list = cleanSet(p, JSON.parse((await download(url, LIMITS.setBytes)).toString('utf8')), key==='g'); }
      catch(e){
        if(e.status!==404){ complain(url, e); throw e; }
        list = [];   // у канала нет набора этого сервиса: это тоже ответ
      }
      keep(name, Buffer.from(JSON.stringify(list)));
      return list;
    });
    return fresh || old;   // сервер не отвечает: вчерашний набор лучше пустого
  }
  // { buf, type } или null
  async function image(p, id){
    if(p==='my') return mineImage(id);
    if(!Object.hasOwn(PROV, p) || !PROV[p].id.test(id)) return null;
    const name = `img-${p}-${id}`, saved = read(path.join(dir, name)), old = saved && sniff(saved.buf);
    if(old && Date.now() - saved.at < LIMITS.ttl) return { buf:saved.buf, type:old.type };
    const url = PROV[p].img(id);
    const fresh = await once(name, 300e3, async () => {
      let buf;
      try{ buf = await download(url, LIMITS.imgBytes); }catch(e){ if(e.status!==404) complain(url, e); throw e; }
      const kind = sniff(buf);
      if(!kind) throw new Error('not an image');
      keep(name, buf);
      return { buf, type:kind.type };
    });
    return fresh || (old ? { buf:saved.buf, type:old.type } : null);
  }

  // ---------- эмоуты, загруженные стримером ----------
  // <папка комнаты>/index.json { v:1, rev, list:[{ id, code, type, size }] } и файлы с именем id
  let mine = null, mineDir = '';
  // id → байты: картинку просят все пульты и виджет, и каждый запрос не должен читать с диска до 1 МБ
  const held = new Map();
  let heldBytes = 0;
  const forget = () => { held.clear(); heldBytes = 0; };
  function manual(){
    const d = manualDir();
    if(mine && d===mineDir) return mine;
    forget(); mineDir = d; mine = { v:1, rev:0, list:[] };
    if(!d) return mine;
    try{
      const j = JSON.parse(fs.readFileSync(path.join(d, 'index.json'), 'utf8'));
      if(j?.v===1 && Array.isArray(j.list)){
        mine.rev = Number.isSafeInteger(j.rev) ? j.rev : 0;
        mine.list = j.list.filter(x => x && typeof x.code==='string' && codeOfFile(x.code + '.png') && MY_ID.test(x.id) && /^image\/(png|gif|webp)$/.test(x.type))
          .slice(0, LIMITS.myCount).map(x => ({ id:x.id, code:x.code, type:x.type, size:Number(x.size) || 0 }));
      }
    }catch{}
    return mine;
  }
  function saveManual(){
    const m = manual();
    forget();
    m.rev = Math.max(m.rev + 1, Date.now());
    if(!write(path.join(mineDir, 'index.json'), Buffer.from(JSON.stringify(m)))) throw new Error('write');
  }
  const myId = code => nodeCrypto.createHash('sha256').update(code).digest('hex').slice(0, 24);
  const rev = () => { const m = manual(); return m.list.length ? m.rev : 0; };
  function mineImage(id){
    if(!MY_ID.test(id)) return null;
    const e = manual().list.find(x => x.id===id);
    if(!e) return null;
    let buf = held.get(e.id);
    if(buf) held.delete(e.id);   // в конец очереди: выбывают те, что не просили дольше всех
    else{
      buf = read(path.join(mineDir, e.id))?.buf;
      if(!buf) return null;
      heldBytes += buf.length;
    }
    held.set(e.id, buf);
    for(const [k, b] of held){ if(heldBytes <= LIMITS.myCacheBytes || k===e.id) break; held.delete(k); heldBytes -= b.length; }
    return { buf, type:e.type };
  }
  // одна картинка: '' — принята, иначе причина отказа
  function addOne(name, buf, res){
    const m = manual(), code = codeOfFile(name);
    if(!code) return 'name';
    if(buf.length > LIMITS.myBytes) return 'size';
    const kind = sniff(buf);
    if(!kind || kind.type==='image/jpeg') return 'type';
    if(!(kind.w >= 1 && kind.h >= 1 && kind.w <= LIMITS.mySide && kind.h <= LIMITS.mySide)) return 'dims';
    const id = myId(code), at = m.list.findIndex(x => x.id===id);
    if(at < 0 && m.list.length >= LIMITS.myCount) return 'count';
    if(!write(path.join(mineDir, id), buf)) return 'write';
    const entry = { id, code, type:kind.type, size:buf.length };
    if(at < 0){ m.list.push(entry); res.added++; } else { m.list[at] = entry; res.replaced++; }
    return '';
  }
  // Файл от стримера: картинка или zip с картинками. { added, replaced, skipped:[{ name, why }], total }
  function add(filename, buf){
    if(!manualDir()) throw new Error('no room');
    const res = { added:0, replaced:0, skipped:[] };
    const skip = (name, why) => { if(res.skipped.length < 100) res.skipped.push({ name:String(name).slice(-120), why }); };
    if(buf.length >= 4 && buf.readUInt32LE(0)===0x04034b50){
      let entries = null;
      try{ if(buf.length <= LIMITS.zipBytes) entries = unzip(buf); }catch{}
      if(!entries || entries.length > LIMITS.zipEntries) skip(filename, 'zip');
      else{
        let total = 0;
        for(const e of entries){
          const parts = e.name.split('/'), base = parts.at(-1);
          if(e.dir || !base || base.startsWith('.') || parts[0]==='__MACOSX') continue;
          // имя на диске всё равно хэш, но архив с «..» или абсолютными путями не обычный: такие записи не берём
          if(e.name.startsWith('/') || /^[a-z]:/i.test(e.name) || parts.includes('..')){ skip(e.name, 'path'); continue; }
          if(!(e.size <= LIMITS.myBytes)){ skip(base, 'size'); continue; }
          if((total += e.size) > LIMITS.zipTotal){ skip(filename, 'zip'); break; }
          let data;
          try{ data = e.data(LIMITS.myBytes); }catch{ skip(base, 'zip'); continue; }
          const why = addOne(base, data, res); if(why) skip(base, why);
        }
      }
    } else { const why = addOne(filename, buf, res); if(why) skip(filename, why); }
    if(res.added || res.replaced) saveManual();
    res.total = manual().list.length;
    return res;
  }
  function remove(id){
    const m = manual(), gone = id===true ? m.list : m.list.filter(x => x.id===id);
    if(!gone.length) return 0;
    for(const e of gone) try{ fs.rmSync(path.join(mineDir, e.id), { force:true }); }catch{}
    m.list = id===true ? [] : m.list.filter(x => x.id!==id);
    saveManual();
    return gone.length;
  }
  // Новая комната: загруженные эмоуты переезжают в неё
  function moveManual(from, to){
    try{
      if(from && to && from!==to && fs.existsSync(from) && !fs.existsSync(to)){ fs.mkdirSync(path.dirname(to), { recursive:true }); fs.renameSync(from, to); }
    }catch(e){ log('⚠ Emotes: could not move the uploaded emotes to the new room: ' + (e?.code || e?.message || e)); }
    mine = null; forget();
  }
  return { set, image, add, remove, rev, moveManual, list:() => manual().list };
}
