'use strict';
// A picture for each MCP server, plugin and skill: a known logo, else an icon file in its own folder, else the icon of the service's own web site.
// logos.json comes from Simple Icons (simpleicons.org). The marks belong to their owners and only point out which service a row is.
const fs = require('fs');
const F = fs.promises; // a folder on a lost network drive must not hold up the windows
const path = require('path');
const S = require('./store');

let marks;
const all = () => (marks ??= require('./logos.json'));
const ALSO = [[/premiere/, 'adobepremierepro'], [/after-?effects/, 'adobeaftereffects'], [/^(fb-|facebook|instagram)/, 'meta'], [/^(microsoft|m365)\b/, 'microsoft'], [/^docx$/, 'microsoftword'], [/^xlsx$/, 'microsoftexcel'], [/^pptx$/, 'microsoftpowerpoint'], [/^pdf$/, 'adobeacrobatreader'], [/^google-?workspace$/, 'googledrive'], [/^mongo/, 'mongodb'], [/^postgres/, 'postgresql'], [/^aws\b/, 'amazonaws']];
// words that are also everyday words count only as the whole name
const PLAIN = new Set(['box', 'line', 'make', 'render', 'segment', 'square', 'x', 'ghost', 'framer', 'react', 'python', 'typescript', 'git', 'linear', 'neon', 'cursor', 'brave', 'clerk', 'jest', 'resend', 'meta']);
function known(name) {
  const low = String(name).toLowerCase(), L = all(), has = k => Object.hasOwn(L, k);
  for (const n of [low, low.replace(/\b(mcp|server|plugin|skills?|official)\b/g, '')]) { const k = n.replace(/[^a-z0-9]/g, ''); if (has(k)) return k; }
  const other = ALSO.find(a => a[0].test(low) && has(a[1]));
  if (other) return other[1];
  return low.split(/[^a-z0-9]+/).find(w => has(w) && !PLAIN.has(w)) || '';
}

// an icon the plugin or skill brings along
const owned = new Map(); // folder -> its icon
async function own(dir) {
  for (const d of ['', 'assets', '.claude-plugin', 'images']) {
    const names = await F.readdir(path.join(dir, d)).catch(() => []);
    const n = names.filter(x => /^(app-?)?(icon|logo)\.(svg|png|jpe?g)$/i.test(x)).sort()[0];
    if (n) return path.join(dir, d, n);
  }
  return '';
}

// the web sites that may belong to a server's address; none for this computer, private networks and shared hosting
const SHARED = /(^|\.)(workers\.dev|pages\.dev|vercel\.app|netlify\.app|herokuapp\.com|azurewebsites\.net|run\.app|fly\.dev|onrender\.com|ngrok[\w.-]*|trycloudflare\.com|github\.io|amazonaws\.com|googleapis\.com)$/;
function sites(host) {
  const h = String(host || '').toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(h) || SHARED.test(h) || /\.(local|localhost|internal|intranet|lan|home|corp|test|example|invalid)$/.test(h)) return [];
  const p = h.split('.'), keep = p.length > 2 && p.at(-1).length === 2 && p.at(-2).length <= 3 ? 3 : 2;
  while (p.length > keep && /^(mcp|api|www|app|server|sse)\d*$/.test(p[0])) p.shift();
  return [...new Set([p.join('.'), p.slice(-keep).join('.')])];
}

// the largest picture inside an .ico file: PNG bytes, or { raw, width, height } for the older 32-bit kind
function fromIco(b) {
  if (b.length < 22 || b.readUInt32LE(0) !== 0x10000) return null;
  let best = null;
  for (let i = 0; i < Math.min(b.readUInt16LE(4), 20) && 22 + i * 16 <= b.length; i++) {
    const size = b.readUInt32LE(14 + i * 16), at = b.readUInt32LE(18 + i * 16), png = b.subarray(at, at + size);
    if (png.length > 24 && png.readUInt32BE(0) === 0x89504E47) { if (!best || best.raw || png.length > best.length) best = png; continue; }
    const w = png.length > 40 && png.readUInt32LE(0) === 40 ? png.readInt32LE(4) : 0, len = w * w * 4;
    if (w < 16 || w > 256 || png.readUInt16LE(14) !== 32 || png.length < 40 + len || (best && !best.raw) || (best && best.width >= w)) continue;
    const raw = Buffer.alloc(len);
    for (let y = 0; y < w; y++) for (let x = 0; x < w * 4; x += 4) { // rows are stored from the bottom up; colours have to be multiplied by their opacity
      const from = 40 + (w - 1 - y) * w * 4 + x, a = png[from + 3];
      for (let c = 0; c < 3; c++) raw[y * w * 4 + x + c] = png[from + c] * a / 255;
      raw[y * w * 4 + x + 3] = a;
    }
    best = { raw, width: w, height: w };
  }
  return best;
}
const MAX = 1e6;
// `load(url, { allowed, max })` gives { b, url } or null; it asks `allowed` again before it follows a redirect
const allowed = url => { try { const u = new URL(url); return u.protocol === 'https:' && !u.port && sites(u.hostname).length > 0; } catch { return false; } };
const get = async (load, url) => (allowed(url) ? load(url, { allowed, max: MAX }) : null);
// `picture` turns bytes into a small data: address, or '' when they are not a picture
async function fromSite(host, load, picture) {
  for (const h of sites(host)) {
    const tries = [];
    try {
      const page = await get(load, `https://${h}/`), html = page ? page.b.toString('utf8') : '';
      for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
        const at = n => new RegExp(`\\b${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(1).find(Boolean) || '';
        if (/(^|\s)(apple-touch-icon|icon)(\s|$)/i.test(at('rel'))) tries.push([/apple/i.test(at('rel')) ? 0 : 1, new URL(at('href').replace(/&amp;/g, '&'), page.url).href]);
      }
    } catch { /* the usual addresses may still work */ }
    tries.sort((a, b) => a[0] - b[0]);
    for (const url of [...new Set([...tries.map(t => t[1]).slice(0, 4), `https://${h}/apple-touch-icon.png`, `https://${h}/favicon.ico`])]) {
      let f; try { f = await get(load, url); } catch { continue; }
      const p = f && picture(fromIco(f.b) || f.b);
      if (p) return p;
    }
  }
  return '';
}

const cacheFile = () => path.join(S.home(), 'logos.json');
const DAY = 864e5;
// Adds `mark` or `img` to each row. `later` is called once more when icons from web sites have arrived.
async function dress(items, { load, picture, later }) {
  const cache = S.readJson(cacheFile()), ask = new Set();
  for (const x of items) if (x.root && !owned.has(x.root) && !known(x.name)) {
    const f = await own(x.root); let img = '';
    if (f) { try { if ((await F.stat(f)).size < MAX) img = picture(await F.readFile(f)); } catch { /* left without */ } }
    owned.set(x.root, img);
  }
  for (const x of items) {
    const k = known(x.name) || (x.pkg && known(x.pkg)) || '';
    if (k) { x.mark = all()[k]; continue; }
    if (owned.get(x.root)) { x.img = owned.get(x.root); continue; }
    if (!sites(x.site).length) continue;
    const c = cache[x.site];
    if (c?.img) x.img = c.img;
    if (!c || Date.now() - c.at > (c.img ? 90 : 3) * DAY) ask.add(x.site);
  }
  if (ask.size && load) Promise.all([...ask].map(async h => [h, { img: await fromSite(h, load, picture), at: Date.now() }])).then(got => {
    S.writeJson(cacheFile(), { ...S.readJson(cacheFile()), ...Object.fromEntries(got) });
    if (got.some(g => g[1].img)) later?.();
  }).catch(e => { try { fs.writeFileSync(path.join(S.home(), 'widget-error.log'), String(e.stack)); } catch { /* nothing more to do */ } });
  return items;
}
module.exports = { known, own, sites, fromIco, fromSite, dress };
