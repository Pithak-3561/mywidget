'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { test: run, roundTrip } = require('../src/speed');

const limit = { seconds: 1.5, down: 40e6, up: 20e6, warm: 0.3 }, wait = ms => new Promise(r => setTimeout(r, ms));
// a made-up line: 1 MB about every 50 ms on each of 4 streams, 640 Mbps at best and less on a busy computer
const line = async (url, o = {}) => {
  const headers = new Headers({ 'cf-ray': 'abc-BKK', 'server-timing': 'cfL4;desc="?proto=TCP&rtt=4000&min_rtt=3900"' });
  if (/bytes=0$/.test(url)) return new Response('', { headers });
  if (o.method === 'POST') { await wait(o.body.length / 20e6 * 1000); o.signal.throwIfAborted(); return new Response('', { headers }); }
  return new Response(new ReadableStream({ async pull(c) { await wait(50); if (o.signal.aborted) c.error(o.signal.reason); else c.enqueue(new Uint8Array(1e6)); } }), { headers });
};
test('ping, download and upload of a known line, within the limits', async () => {
  const seen = new Set(), r = await run(line, { signal: new AbortController().signal, tell: d => seen.add(d.phase), limit });
  assert.equal(r.ping, 3.9); assert.equal(r.place, 'BKK'); for (const k of ['down', 'up']) assert.ok(r[k] > 40 && r[k] < 900, `${k} ${r[k]}`); // how exact it is, the slow lines below tell
  assert.ok(r.used < 75e6, String(r.used)); assert.deepEqual([...seen], ['ping', 'down', 'up']);
  assert.equal(roundTrip('', 12), 12);
});
test('it can be stopped, and tells when the server refuses', async () => {
  const stop = new AbortController(); setTimeout(() => stop.abort(), 300);
  await assert.rejects(run(line, { signal: stop.signal, tell() {}, limit })); assert.ok(stop.signal.aborted);
  await assert.rejects(run(async () => new Response('', { status: 429 }), { signal: new AbortController().signal, tell() {}, limit }), /429/);
});
test('slow uplinks are measured too', { timeout: 30000 }, async () => {
  await Promise.all([0.5, 1, 3, 5, 8].map(async speed => {
    let free = 0; // one shared line: pieces wait for one another
    const slow = async (url, o = {}) => {
      if (o.method !== 'POST') return line(url, o);
      const now = performance.now(); free = Math.max(free, now) + o.body.length * 8 / speed / 1000; await wait(free - now); o.signal.throwIfAborted(); return new Response('');
    };
    const r = await run(slow, { signal: new AbortController().signal, tell() {}, limit: { seconds: 5, down: 1e6, up: 120e6, warm: 1.2 } });
    assert.ok(Math.abs(r.up / speed - 1) < 0.3, `${speed}: ${r.up}`);
  }));
  const none = await run(async (u, o = {}) => (o.method === 'POST' ? new Response('', { status: 500 }) : line(u, o)), { signal: new AbortController().signal, tell() {}, limit });
  assert.equal(none.up, 0); assert.ok(none.down > 0);
});
