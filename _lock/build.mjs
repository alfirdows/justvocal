// Locks the app: encrypts everything in _app/ and writes the files the website serves.
//   node _lock/build.mjs <path to a clone of alfirdows.github.io>
// The key and the owner's code are in _lock/key.json. NEVER put that file in a public repository.
//   --new-code   makes a new code and a new key (every device is asked for the new code)
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto as wc, randomBytes, createHmac, createHash, randomInt } from 'node:crypto';

const here = path.dirname(new URL(import.meta.url).pathname), repo = path.dirname(here), app = path.join(repo, '_app');
const hub = process.argv[2];
if (!hub || !fs.existsSync(path.join(hub, 'bar.js'))) throw new Error('Give the path to a clone of alfirdows.github.io');
const keyFile = path.join(here, 'key.json'), b64 = (b) => Buffer.from(b).toString('base64');
const ROUNDS = 600000, TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json', md: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8' };

let K;
if (process.argv.includes('--new-code') || !fs.existsSync(keyFile)) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alike letters
  const code = Array.from({ length: 3 }, () => Array.from({ length: 5 }, () => abc[randomInt(abc.length)]).join('')).join('-');
  K = { code, data: b64(randomBytes(32)), names: b64(randomBytes(32)), salt: b64(randomBytes(16)), iv: b64(randomBytes(12)) };
  fs.writeFileSync(keyFile, JSON.stringify(K, null, 2) + '\n', { mode: 0o600 });
} else K = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
const buf = (s) => Buffer.from(s, 'base64');
const data = await wc.subtle.importKey('raw', buf(K.data), 'AES-GCM', false, ['encrypt']);
const seal = async (bytes) => { const iv = randomBytes(12); return Buffer.concat([iv, Buffer.from(await wc.subtle.encrypt({ name: 'AES-GCM', iv }, data, bytes))]); };

// 1. The encrypted files. Unchanged files keep their name and are not written again.
const out = path.join(hub, 'jv'), map = {}, keep = new Set(['map']);
fs.mkdirSync(out, { recursive: true });
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const file of walk(app).sort()) {
  const rel = path.relative(app, file).split(path.sep).join('/'), bytes = fs.readFileSync(file);
  const id = createHmac('sha256', buf(K.names)).update(rel + '\0').update(bytes).digest('hex').slice(0, 32);
  map[rel] = { id, type: TYPES[rel.split('.').pop()] || 'application/octet-stream' };
  if (/\.onnx|\.wasm/.test(rel)) map[rel].big = 1;
  keep.add(id);
  if (!fs.existsSync(path.join(out, id))) fs.writeFileSync(path.join(out, id), await seal(bytes));
}
for (const f of fs.readdirSync(out)) if (!keep.has(f)) fs.unlinkSync(path.join(out, f));
fs.writeFileSync(path.join(out, 'map'), await seal(Buffer.from(JSON.stringify(map))));

// 2. The locked page, in the main site's repository and here.
const base = await wc.subtle.importKey('raw', Buffer.from(K.code.toLowerCase().replace(/[^a-z0-9]/g, '')), 'PBKDF2', false, ['deriveKey']);
const wrap = await wc.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: buf(K.salt), iterations: ROUNDS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const lock = JSON.stringify({ salt: K.salt, rounds: ROUNDS, iv: K.iv, key: b64(await wc.subtle.encrypt({ name: 'AES-GCM', iv: buf(K.iv) }, wrap, buf(K.data))) }) + '\n';
const gate = fs.readFileSync(path.join(here, 'gate.html'), 'utf8'), sw = fs.readFileSync(path.join(here, 'sw.js'), 'utf8');
const build = createHash('sha256').update(gate).update(sw).update(lock).digest('hex').slice(0, 10);
const manifest = JSON.parse(fs.readFileSync(path.join(app, 'manifest.webmanifest'), 'utf8')); delete manifest.description;
for (const dir of [path.join(hub, 'justvocal'), repo]) {
  fs.mkdirSync(path.join(dir, 'icons'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), gate.replaceAll('__BUILD__', build));
  fs.writeFileSync(path.join(dir, 'sw.js'), sw.replaceAll('__BUILD__', build));
  fs.writeFileSync(path.join(dir, 'lock.json'), lock);
  fs.writeFileSync(path.join(dir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');
  fs.cpSync(path.join(app, 'icons'), path.join(dir, 'icons'), { recursive: true });
}
console.log('Locked', Object.keys(map).length, 'files, build', build);
