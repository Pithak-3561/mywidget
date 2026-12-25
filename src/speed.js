'use strict';
// Internet speed, measured against Cloudflare's public test server. Only empty data is sent. It runs only when asked, and stops at a limit of time and data.
const HOST = 'https://speed.cloudflare.com', MB = 1e6, STREAMS = 4;
const LIMIT = { seconds: 7, down: 300 * MB, up: 120 * MB, warm: 1.2 };
const mid = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const mbps = (bytes, s) => (s > 0 ? bytes * 8 / s / MB : 0);

// round trip in ms: what the server itself measured, or else the quickest answer
const roundTrip = (h, ms) => { const m = /\bmin_rtt=(\d+)/.exec(h || ''); return m && +m[1] > 0 ? +m[1] / 1000 : ms; };

// bytes counted by several streams at once; the slow start is left out of the result
async function flow(work, most, signal, tell, limit = LIMIT) {
  const t0 = performance.now(), sec = () => (performance.now() - t0) / 1000, marks = [[0, 0]];
  let bytes = 0, fault = null;
  const stop = new AbortController(), both = AbortSignal.any([signal, stop.signal]), timer = setTimeout(() => stop.abort(), limit.seconds * 1000);
  // from the end of one burst to the end of another: pieces of several streams often arrive together
  const rate = () => {
    const end = marks.at(-1);
    let i = marks.findIndex(m => m[0] >= limit.warm);
    while (i > 0 && i < marks.length - 1 && marks[i + 1][0] - marks[i][0] < 0.1 && marks[i][0] < limit.warm + 0.5) i++;
    const from = i > 0 && marks[i][0] < end[0] - 0.5 ? marks[i] : marks[0];
    return mbps(end[1] - from[1], end[0] - from[0]);
  };
  const add = n => { bytes += n; marks.push([sec(), bytes]); if (bytes >= most) stop.abort(); };
  const tick = setInterval(() => tell(rate(), Math.min(1, Math.max(sec() / limit.seconds, bytes / most))), 150);
  await Promise.all(Array.from({ length: STREAMS }, async () => { try { while (!both.aborted) await work(add, both); } catch (e) { if (!both.aborted) { fault = e; stop.abort(); } } }));
  clearTimeout(timer); clearInterval(tick);
  signal.throwIfAborted();
  if (!bytes) throw fault || new Error('no data');
  return { rate: rate(), bytes };
}

async function test(fetch, { signal, tell, limit = LIMIT }) {
  const ask = async (url, o) => { const r = await fetch(HOST + url, { credentials: 'omit', cache: 'no-store', ...o }); if (!r.ok) throw new Error(String(r.status)); return r; };
  const out = { ping: 0, down: 0, up: 0, used: 0, place: '' }, trips = [];
  tell({ phase: 'ping', part: 0 });
  for (let i = 0; i < 7; i++) {
    const t = performance.now(), r = await ask('/__down?bytes=0', { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) });
    await r.arrayBuffer();
    if (i) trips.push(roundTrip(r.headers.get('server-timing'), performance.now() - t)); // the first one also opens the connection
    out.place = r.headers.get('colo') || /-([A-Z]{3})$/.exec(r.headers.get('cf-ray') || '')?.[1] || out.place;
  }
  out.ping = mid(trips);
  tell({ ...out, phase: 'down', part: 0 });
  const down = await flow(async (add, s) => { const r = await ask('/__down?bytes=25000000', { signal: s }); for await (const c of r.body) add(c.length); }, limit.down, signal, (now, part) => tell({ phase: 'down', now, part }), limit);
  out.down = down.rate; out.used = down.bytes;
  tell({ ...out, phase: 'up', part: 0 });
  let size = 16e3, up = { rate: 0, bytes: 0 };
  try { up = await flow(async (add, s) => { // sizes grow until one piece takes about a third of a second
    const n = size, t = performance.now(), r = await ask('/__up', { method: 'POST', body: Buffer.alloc(n), headers: { 'content-type': 'application/octet-stream' }, signal: s });
    await r.arrayBuffer(); add(n);
    if (performance.now() - t < 300) size = Math.min(8 * MB, Math.max(size, n * 2));
  }, limit.up, signal, (now, part) => tell({ phase: 'up', now, part }), limit); } catch (e) { if (signal.aborted) throw e; /* the other two results still count */ }
  out.up = up.rate; out.used += up.bytes;
  return out;
}
module.exports = { test, roundTrip };
