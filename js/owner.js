import * as store from './store.js';

// Owner mode: talks to the owner's home helper (helper/justvocal-helper.py).
// Unlocked once per device with the owner code; nothing here is shown to anyone else.
const SALT = new TextEncoder().encode('justvocal-owner-v1');
const ITER = 210000;
const LS = 'jv.o';

const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
async function derive(code) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.trim()), 'PBKDF2', false, ['deriveBits']);
  const k = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: SALT, iterations: ITER }, base, 256));
  const lab = (s) => hmac(k, new TextEncoder().encode(s));
  return { auth: hex(await lab('auth')), enc: await lab('enc'), mac: await lab('mac') };
}
async function open(sealed, keys) {
  const raw = b64u(sealed.trim().replace(/^jv1\./, ''));
  const nonce = raw.slice(0, 16), ct = raw.slice(16, -32), tag = raw.slice(-32);
  const want = await hmac(keys.mac, new Uint8Array([...nonce, ...ct]));
  if (want.length !== tag.length || want.some((v, i) => v !== tag[i])) return null;
  const out = new Uint8Array(ct.length);
  for (let i = 0; i < ct.length; i += 32) {
    const ctr = new Uint8Array(4); new DataView(ctr.buffer).setUint32(0, i / 32);
    const ks = await hmac(keys.enc, new Uint8Array([...nonce, ...ctr]));
    for (let j = 0; j < 32 && i + j < ct.length; j++) out[i + j] = ct[i + j] ^ ks[j];
  }
  try { return JSON.parse(new TextDecoder().decode(out)); } catch { return null; }
}

export const looksSealed = (s) => /^jv1\.[\w-]{40,}$/.test(s.trim());
export function get() { try { return JSON.parse(localStorage.getItem(LS)) || null; } catch { return null; } }
export const isOwner = () => !!get();
export const hasHelper = () => !!(get() || {}).u;
export function lock() { localStorage.removeItem(LS); }

// The sealed helper address lives in the site (cfg.txt) once the owner sends it to Claude.
// A sealed line pasted on this device also works (kept on this device only).
export async function unlock(code, pastedSealed) {
  const keys = await derive(code);
  const candidates = [];
  let found = false;
  if (pastedSealed) candidates.push(pastedSealed);
  const local = localStorage.getItem(LS + '.s'); if (local) candidates.push(local);
  try { const r = await fetch('cfg.txt', { cache: 'no-store' }); if (r.ok) candidates.push(...(await r.text()).split(/\s+/).filter(looksSealed)); } catch {}
  // Phone-only setup: the site keeps a check value of the code (no home helper needed).
  try {
    const r = await fetch('cfg.txt', { cache: 'no-store' });
    if (r.ok) {
      const want = hex(await hmac(keys.mac, new TextEncoder().encode('check')));
      if ((await r.text()).split(/\s+/).includes('jvc.' + want)) {
        localStorage.setItem(LS, JSON.stringify({ u: null, k: keys.auth }));
        found = true;
      }
    }
  } catch {}
  for (const s of candidates) {
    const cfg = await open(s, keys);
    if (cfg && cfg.u) {
      if (pastedSealed) localStorage.setItem(LS + '.s', pastedSealed.trim());
      localStorage.setItem(LS, JSON.stringify({ u: cfg.u.replace(/\/+$/, ''), k: keys.auth }));
      return { ok: true, found: true };
    }
  }
  return found ? { ok: true, found } : { ok: false, found: candidates.length > 0 };
}

// The command the iPhone's free a-Shell app runs (yt-dlp on the phone's own connection).
export function phoneCommand(url) {
  const q = "'" + url.replace(/'/g, "'\\''") + "'";
  return `pip install -q -U yt-dlp; yt-dlp -f "bv*+ba/b" -S "vcodec:h264,res,acodec:m4a" --merge-output-format mp4 --no-playlist -P ~/Documents/JustVocal -o "%(title).70B.%(ext)s" ${q} && echo "Done. Go back to JustVocal."`;
}
export const PHONE_SETUP = 'pip install yt-dlp; pkg install ffmpeg';

async function call(path, opts = {}) {
  const o = get(); if (!o) throw new Error('locked');
  const r = await fetch(o.u + path, { ...opts, headers: { 'X-JV-Key': o.k, ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store' });
  if (r.status === 401) throw new Error('key');
  if (r.status === 429) throw new Error('wait');
  return r;
}
export async function ping() {
  try { const r = await call('/ping'); return r.ok; } catch { return false; }
}

// Fetch a link through the helper. onProgress({stage, p}) with p 0..1. Saved on this device under `key`; resolves to a File.
export async function fetchLink(url, mode, key, onProgress, signal) {
  const r = await call('/jobs', { method: 'POST', body: JSON.stringify({ url, mode }) });
  if (!r.ok) throw new Error('link');
  const { id } = await r.json();
  for (;;) {
    if (signal && signal.aborted) throw new Error('stopped');
    await new Promise((res) => setTimeout(res, 1200));
    const j = await (await call('/jobs/' + id)).json();
    if (j.state === 'error') throw new Error(j.error || 'failed');
    if (j.state === 'ready') { onProgress({ stage: 'receiving', p: 0, size: j.size }); break; }
    onProgress({ stage: j.state, p: (j.pct || 0) / 100 });
  }
  const f = await call('/jobs/' + id + '/file', { signal });
  if (!f.ok) throw new Error('failed');
  let name = 'Video.mp4';
  try { name = new TextDecoder().decode(b64u(f.headers.get('X-JV-Name') || '')) || name; } catch {}
  const total = +f.headers.get('Content-Length') || 0, type = f.headers.get('Content-Type') || '';
  let got = 0;
  await store.saveStream(key, f.body, (n) => { got += n; if (total) onProgress({ stage: 'receiving', p: got / total }); });
  const blob = await store.loadBlob(key);
  return new File([blob], name, { type: type === 'application/octet-stream' ? '' : type });
}
