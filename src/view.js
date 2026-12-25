'use strict';
// Turns the job files into what the window draws. No window code here, so it can be tested on its own.
const fs = require('fs');
const path = require('path');
const S = require('./store');
const { short } = require('./question');

const OPENS = ['.mp4', '.mov', '.webm', '.mp3', '.wav', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.pdf', '.pptx', '.docx', '.xlsx', '.csv', '.txt', '.md', '.html', '.zip'];
// only documents and media are opened, never programs or scripts
function openable(f) { try { return !!f && OPENS.includes(path.extname(f).toLowerCase()) && fs.statSync(f).isFile(); } catch { return false; } }

const LABEL = { run: 'กำลังดำเนินการ', wait: 'รอคุณตอบ', done: 'เสร็จเรียบร้อย', fail: 'ไม่สำเร็จ', stale: 'ไม่มีการอัปเดต' };
function span(s) {
  s = Math.max(0, s);
  if (s < 60) return `${Math.floor(s)} วินาที`;
  if (s < 3600) return `${Math.floor(s / 60)} นาที`;
  return `${Math.floor(s / 3600)} ชม. ${Math.floor(s % 3600 / 60)} นาที`;
}
const size = b => (b >= 1e9 ? `${(b / 2 ** 30).toFixed(1)} GB` : b >= 1e6 ? `${Math.round(b / 2 ** 20)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

// each file named by the part of its name that differs from the others
function fileTiles(files) {
  const names = files.map(f => path.basename(f));
  let n = 0;
  if (names.length > 1) while (n < names[0].length && names.every(x => x[n] === names[0][n])) n++;
  const cut = Math.max(...['_', '-', ' '].map(c => names[0]?.slice(0, n).lastIndexOf(c) ?? -1)) + 1;
  return files.map((f, i) => {
    const ext = path.extname(f).slice(1), stem = path.basename(names[i], path.extname(f));
    return { path: f, name: stem.slice(cut) || stem, info: `${ext.toUpperCase()} · ${size(fs.statSync(f).size)}`, type: /^(mp4|mov|webm|mp3|wav)$/i.test(ext) ? 'media' : /^(png|jpe?g|gif|webp|svg)$/i.test(ext) ? 'image' : 'doc' };
  });
}

function helpers(id, now) {
  return S.list(S.teamDir()).filter(f => path.basename(f).startsWith(id + '-')).map(f => S.readJson(f, null)).filter(Boolean).map(t => {
    const age = now - (t.updated || 0), silent = t.kind !== 'watch' && t.status === 'run' && age > 900; // a watch is silent until it ends
    const st = silent ? 'done' : t.status;
    return { id: t.id, kind: t.kind, count: t.count || 0, step: String(t.step || ''), type: String(t.type || ''), name: short(t.name || (t.kind === 'agent' ? 'ผู้ช่วย' : t.type) || '', 40), status: st, gone: ['done', 'fail'].includes(st) && age > 6, started: t.started };
  }).sort((a, b) => a.kind.localeCompare(b.kind) || a.started - b.started);
}

function job(file, now) {
  const t = S.readJson(file, null);
  if (!t?.status) return null;
  const id = path.basename(file, '.json'), age = now - t.updated;
  if ((['done', 'fail'].includes(t.status) && age > (t.file ? 43200 : 1800)) || age > 43201) { fs.rmSync(file, { force: true }); return null; }
  const team = helpers(id, now), live = team.filter(m => m.status === 'run' && ['agent', 'watch'].includes(m.kind));
  let st = LABEL[t.status] ? t.status : 'run', detail = String(t.detail || '');
  if (st === 'run' && age > (t.kind === 'claude' ? 1200 : t.kind === 'cmd' ? 60 : t.total > 0 ? 180 : 1800)) st = 'stale';
  // the answer was sent but agents or watches still run in the background: the job is not over
  if (st === 'done' && live.length) {
    st = 'run';
    const agents = live.filter(m => m.kind === 'agent').length;
    detail = agents ? `ผู้ช่วย ${agents} ตัวยังทำงานอยู่` : `กำลังเฝ้า: ${live.at(-1).name}`;
  }
  const group = t.kind === 'claude' ? 'ai' : t.kind === 'cmd' ? 'cmd' : 'gen';
  const part = t.total > 0 ? Math.min(1, Math.max(0, t.done / t.total || 0)) : null;
  const spent = (t.ended && st !== 'run' ? t.ended : now) - t.started;
  let time = `ใช้เวลา ${span(spent)}`;
  if (st === 'run' && part !== null) {
    const eta = t.eta != null ? t.eta - age : part > 0.02 ? spent * (1 - part) / part : null;
    if (eta !== null) time += ` · เหลืออีกประมาณ ${span(eta)}`;
  }
  const files = ['done', 'wait'].includes(st) ? [...new Set([...(Array.isArray(t.files) ? t.files : []), t.file])].filter(openable) : [];
  return { id, group, st, title: String(t.title || id), detail, label: st === 'run' ? { ai: LABEL.run, gen: 'กำลังสร้าง', cmd: 'กำลังรันคำสั่ง' }[group] : LABEL[st], project: short(t.project || '', 18), time, part: st === 'done' && part !== null ? 1 : part, files: fileTiles(files), git: t.git?.kind ? t.git : null, ask: st === 'wait' ? String(t.ask || '') : '', team, started: t.started, sort: t.sort || '' };
}

const ORDER = { wait: 0, run: 1, stale: 2, fail: 3, done: 4 };
function view(now = S.now()) {
  const jobs = S.list(S.tasksDir()).map(f => job(f, now)).filter(Boolean).sort((a, b) => ORDER[a.st] - ORDER[b.st] || b.started - a.started);
  const wait = jobs.filter(j => j.st === 'wait').length, run = jobs.filter(j => j.st === 'run').length;
  return { jobs, mood: wait ? 'wait' : run ? 'run' : jobs.length ? 'done' : 'idle', sum: wait ? `รอคำตอบ ${wait} งาน` : run ? `กำลังทำ ${run} งาน` : jobs.length ? 'เสร็จทุกงาน' : 'ผู้ช่วย AI' };
}
// takes every job that is over off the list; running and waiting ones stay, and no result file is touched
const OVER = ['done', 'fail', 'stale'];
function clear(now = S.now()) {
  for (const j of view(now).jobs.filter(x => OVER.includes(x.st))) {
    S.remove(j.id);
    for (const f of S.list(S.teamDir())) if (path.basename(f).startsWith(j.id + '-')) fs.rmSync(f, { force: true });
  }
}
module.exports = { clear, view, openable, fileTiles, span };
