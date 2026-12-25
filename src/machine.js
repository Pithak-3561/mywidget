'use strict';
// CPU, memory, graphics card, disks, network and the busiest programs, while the machine window is open.
const fs = require('fs');
const os = require('os');
const { read, script } = require('./child');

const cpu = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return [a[0] + c.times.idle, a[1] + t]; }, [0, 0]);
function macMemory(text) { // used = active + wired + compressed pages
  const page = +(/page size of (\d+)/.exec(text)?.[1] || 4096), n = k => +(new RegExp(k + ':\\s+(\\d+)').exec(text)?.[1] || 0);
  return page * (n('Pages active') + n('Pages wired down') + n('Pages occupied by compressor'));
}
function macNet(text) { // the first line of each real network card carries its totals
  const seen = new Set(); let down = 0, up = 0;
  for (const l of String(text || '').split('\n')) { const c = l.trim().split(/\s+/); if (!/^en\d+$/.test(c[0]) || seen.has(c[0]) || c.length < 10) continue; seen.add(c[0]); down += +c.at(-5) || 0; up += +c.at(-2) || 0; }
  return [down, up];
}
function top(text, cores) {
  const by = new Map();
  for (const l of String(text || '').split('\n')) {
    const m = /^\s*([\d.]+)\s+(\d+)\s+(.+)$/.exec(l);
    if (!m) continue;
    const b = by.get(m[3]) || { n: m[3], c: 0, m: 0, k: 0 }; b.c += m[1] / cores; b.m += m[2] * 1024; b.k++; by.set(m[3], b);
  }
  return [...by.values()].sort((a, b) => b.c - a.c || b.m - a.m).slice(0, 6);
}
function watch(got) {
  if (process.platform === 'win32') return script('machine-win.ps1', d => got({ ...d, cores: os.cpus().length }));
  let stop = false;
  (async () => {
    let c = cpu(), net = null, at = Date.now();
    while (!stop) {
      await new Promise(r => setTimeout(r, 1800));
      const [vm, nets, ps] = await Promise.all([process.platform === 'darwin' ? read('vm_stat', []) : null, read('netstat', ['-ibn']), read('ps', ['-Aceo', 'pcpu=,rss=,comm='], { env: { LC_ALL: 'C' } })]);
      const c1 = cpu(), n1 = macNet(nets), t = Date.now(), s = (t - at) / 1000, total = os.totalmem(), used = vm ? macMemory(vm) : total - os.freemem(), disk = fs.statfsSync('/');
      if (!stop) got({ cores: os.cpus().length, cpu: 100 * (1 - (c1[0] - c[0]) / Math.max(1, c1[1] - c[1])), ramUsed: used, ramTotal: total, ram: 100 * used / total, down: net ? Math.max(0, n1[0] - net[0]) / s : 0, up: net ? Math.max(0, n1[1] - net[1]) / s : 0, drives: [{ n: '/', free: disk.bavail * disk.bsize, total: disk.blocks * disk.bsize }], top: top(ps, os.cpus().length) });
      c = c1; net = n1; at = t;
    }
  })().catch(() => {});
  return () => { stop = true; };
}
module.exports = { watch, macMemory, macNet, top };
