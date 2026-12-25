'use strict';
// Claude Code hook -> widget. Reads the event on stdin, never blocks and never prints anything.
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('./store');
const { short, question, yesno, isReply } = require('./question');
const git = require('./git');
const { commandSort } = require('./commands');

const NAMES = { Read: 'อ่านไฟล์', Write: 'เขียนไฟล์', Edit: 'แก้ไฟล์', Bash: 'รันคำสั่ง', PowerShell: 'รันคำสั่ง', Grep: 'ค้นหาในไฟล์', Glob: 'ค้นหาไฟล์', WebSearch: 'ค้นเว็บ', WebFetch: 'เปิดหน้าเว็บ', Agent: 'ส่งงานให้ผู้ช่วย', Skill: 'โหลดทักษะ', ToolSearch: 'หาเครื่องมือ' };
const SHELLS = ['Bash', 'PowerShell'];
const EXT = 'mp4|mov|webm|mp3|wav|png|jpe?g|gif|webp|svg|pdf|pptx|docx|xlsx|csv|html|zip';

// the files named in the answer that were made since then, in the order they are named
function results(msg, since) {
  const out = [];
  for (const [f] of String(msg).matchAll(new RegExp('(?:[A-Za-z]:[\\\\/]|~/|/(?:Users|home|Volumes|tmp|private|var|opt)/)[^`"*<>|\\n]*?\\.(?:' + EXT + ')\\b', 'gi'))) {
    const p = path.resolve(f.replace(/^~/, os.homedir()));
    try { if (fs.statSync(p).mtimeMs / 1000 >= since - 5 && !out.some(x => x.toLowerCase() === p.toLowerCase())) out.push(p); } catch { /* not a file here */ }
  }
  return out.slice(0, 6);
}

const KINDS = [['music', 'เพลง'], ['sfx', 'เสียงประกอบ'], ['tts', 'เสียงพูด'], ['audio', 'เสียง'], ['models3d', 'โมเดล 3D'], ['video', 'วิดีโอ'], ['image', 'ภาพ']];
// cloud generation: a card per result, closed when a later status check says it ended
function generated(e, tool, input, project) {
  const found = JSON.stringify(e.tool_response ?? '').replace(/\\/g, '').matchAll(/"identifier":\s*"([\w-]+)",\s*"status":\s*"(\w+)"/g);
  const starts = /(generate|_tts|_upscale)$/.test(tool);
  for (const [, id, st] of found) {
    const done = st === 'completed';
    if (starts) S.save('gen-' + id, { title: `สร้าง${KINDS.find(k => tool.includes(k[0]))?.[1] || 'งาน'}: ${short(input.prompt || input.text || '', 60)}`, detail: 'ส่งคำสั่งแล้ว กำลังรอผลลัพธ์', kind: 'gen', project, status: done ? 'done' : 'run' });
    else if (S.load('gen-' + id).status === 'run' && ['completed', 'failed', 'error', 'cancelled'].includes(st)) S.save('gen-' + id, { status: done ? 'done' : 'fail', detail: done ? 'ผลงานพร้อมแล้ว' : 'สร้างไม่สำเร็จ' });
  }
}

const team = job => S.list(S.teamDir()).filter(f => path.basename(f).startsWith(job + '-')).map(f => [f, S.readJson(f, null)]).filter(x => x[1]);
// ends agents and background watches; `keep` lists the ones still running
function endHelpers(job, { only, keep = [] } = {}) {
  for (const [, t] of team(job)) {
    const id = String(t.id).slice(6); // agent- and watch- are both 6 long
    if (['agent', 'watch'].includes(t.kind) && t.status === 'run' && !keep.includes(id) && (only === undefined || only === id)) S.mate(job, t.kind, id, { status: 'done' });
  }
}
function clearTeam(job, every) {
  for (const [f, t] of team(job)) {
    const live = ['agent', 'watch'].includes(t.kind) ? t.status === 'run' : t.type === 'chrome' && t.status !== 'done' && S.now() - (t.updated || 0) < 1800;
    if (every || !live) fs.rmSync(f, { force: true });
  }
}
function server(tool) {
  let s = tool.split('__')[1];
  if (s === 'claude-in-chrome') return ['chrome', 'Chrome'];
  s = s.replace(/^claude_ai_/, '').replace(/^plugin_[^_]+_/, '').replace(/[_-]/g, ' ');
  return [s.toLowerCase(), s === s.toLowerCase() ? s.replace(/\b\w/g, c => c.toUpperCase()) : s];
}

const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});

function handle(e, env = process.env) {
  const ev = e.hook_event_name, id = 'claude-' + String(e.session_id || 'x').slice(0, 12);
  const t = S.load(id), project = path.basename(env.CLAUDE_PROJECT_DIR || e.cwd || '');
  if (ev === 'SessionStart') return require('./launch').open({ quiet: true });
  if (ev === 'SessionEnd') {
    clearTeam(id, true);
    if (!t.file) S.remove(id);
    else if (t.status === 'wait') S.save(id, { ask: '', status: 'done', detail: `ไฟล์พร้อมแล้ว: ${path.basename(t.file)}` });
    return;
  }
  if (ev === 'UserPromptSubmit') {
    const p = String(e.prompt || '').trim();
    if (p.startsWith('<')) {
      if (/<status>\w+<\/status>/.test(p)) for (const [, k] of p.matchAll(/<task-id>([\w-]+)<\/task-id>/g)) endHelpers(id, { only: k });
      return;
    }
    clearTeam(id);
    const answer = t.title && isReply(p);
    S.save(id, { ask: '', git: answer ? undefined : {}, title: answer ? t.title : short(p, 90) || 'งานใหม่', detail: 'กำลังอ่านคำสั่งของคุณ', file: '', files: [], status: 'run', started: S.now(), steps: 0, kind: 'claude', project, session: String(e.session_id || '') });
    return;
  }
  if (ev === 'SubagentStart' || ev === 'SubagentStop') {
    if (e.agent_id && (e.agent_type || ev === 'SubagentStart')) S.mate(id, 'agent', e.agent_id, { type: e.agent_type || 'claude', status: ev === 'SubagentStart' ? 'run' : 'done' });
    return;
  }
  if (ev === 'PreToolUse' || ev === 'PostToolUse') return tool(e, id, t, project, ev === 'PreToolUse');
  if (ev === 'PostToolUseFailure') {
    const k = commandSort(obj(e.tool_input).command);
    if (k && e.tool_use_id) S.mate(id, 'cmd', e.tool_use_id, { type: k[0], name: short(k[1], 60), status: 'fail' });
    return;
  }
  if (ev === 'Notification') {
    if (t.status === 'run' && !['auth_success', 'agent_completed'].includes(e.notification_type)) S.save(id, { ask: '', status: 'wait', detail: e.notification_type === 'permission_prompt' ? 'รอคุณอนุญาต: ' + String(t.detail || '').replace(/^กำลัง/, '') : 'มีคำถามหรือรอการอนุญาต' });
    return;
  }
  if (ev === 'Stop' && t.status) {
    // agents closed by hand and finished watches send no event: whatever Claude no longer lists has ended
    for (const [, c] of team(id)) if (c.kind === 'cmd' && c.status === 'run') S.mate(id, 'cmd', String(c.id).slice(4), { status: 'done' });
    const b = e.background_tasks;
    if (Array.isArray(b) && b.every(x => x?.id)) endHelpers(id, { keep: b.map(x => x.id) });
    const m = e.last_assistant_message || '', q = question(m);
    const files = results(m, q ? 0 : t.started ?? S.now()); // a choice may include files made earlier
    const ask = yesno(q) && q.length <= 300 ? q : ''; // longer than the card can show: answer in the terminal
    const goes = /\bpush\b|pull request|merge request|\b[PM]R\b/i.test(q) ? git.target(q, [t.repo, git.gitRoot(e.cwd)]) : undefined;
    S.save(id, { git: goes, ask, session: String(e.session_id || ''), status: q ? 'wait' : 'done', detail: ask || (q ? short(q, 160) : files.length > 1 ? `ไฟล์พร้อมแล้ว ${files.length} ไฟล์` : files.length ? `ไฟล์พร้อมแล้ว: ${path.basename(files[0])}` : 'ส่งคำตอบให้คุณแล้ว'), file: files[0] || '', files });
  }
}

function tool(e, id, t, project, pre) {
  const n = e.tool_name || '', a = obj(e.tool_input), r = obj(e.tool_response), sub = e.agent_id;
  if (n.startsWith('mcp__')) {
    const [k, name] = server(n);
    S.mate(id, 'mcp', k, { type: k, name, status: pre ? 'run' : n.endsWith('__tabs_close_mcp') ? 'done' : 'idle' }, +pre);
  }
  if (SHELLS.includes(n) && e.tool_use_id) {
    const k = commandSort(a.command);
    if (k) S.mate(id, 'cmd', e.tool_use_id, { type: k[0], name: short(k[1], 60), status: pre ? 'run' : 'done' });
  }
  if (!pre) {
    if (n === 'TaskStop') endHelpers(id, { only: a.task_id || a.shell_id || '' });
    if ([...SHELLS, 'Monitor'].includes(n)) {
      const k = r.backgroundTaskId || (n === 'Monitor' && r.taskId);
      if (k) S.mate(id, 'watch', k, { type: 'watch', name: short(a.description || 'งานเบื้องหลัง', 60), status: 'run' });
    }
    if (n === 'Agent' && r.agentId) S.mate(id, 'agent', r.agentId, { type: a.subagent_type || 'claude', name: short(a.description || '', 60), status: r.status === 'completed' ? 'done' : '' });
    if (n.startsWith('mcp__magnific__')) generated(e, n, a, project);
  }
  const first = t.kind ? {} : { title: 'งานในโปรเจกต์ ' + project, kind: 'claude', project };
  if (!pre) {
    if (!sub && t.status !== 'run') S.save(id, { ask: '', status: 'run', detail: 'กำลังทำขั้นตอนถัดไป', ...first });
    return;
  }
  const ask = n === 'AskUserQuestion' || n === 'ExitPlanMode';
  let d = /[ก-๙]/.test(a.description || '') ? a.description : NAMES[n] ? 'กำลัง' + NAMES[n] : 'กำลังใช้เครื่องมือเสริม';
  if (['Read', 'Write', 'Edit'].includes(n) && a.file_path) d = `กำลัง${NAMES[n]} ${path.basename(a.file_path)}`;
  if (n === 'ExitPlanMode') d = 'แผนพร้อมแล้ว รอคุณอ่านและอนุมัติ';
  if (n === 'AskUserQuestion') {
    const q = (Array.isArray(a.questions) ? a.questions : []).map(x => x?.question).filter(Boolean);
    d = q.length ? q[0] + (q.length > 1 ? ` (และอีก ${q.length - 1} ข้อ)` : '') : 'มีคำถามรอคุณตอบ';
  }
  if (sub) return S.mate(id, 'agent', sub, { type: e.agent_type, step: short(d, 80) }, 1);
  const repo = git.touched(a), push = /\bgit\b[^;&|\n]*\spush\b[^;&|\n]*/.exec(String(a.command || ''));
  S.save(id, { ask: '', detail: short(d, ask ? 160 : 80), status: ask ? 'wait' : 'run', steps: (t.steps || 0) + 1, repo: repo || undefined, git: push ? git.target(push[0], [repo || git.gitRoot(e.cwd) || t.repo]) : undefined, ...first });
}

if (require.main === module) {
  try { handle(JSON.parse(fs.readFileSync(0, 'utf8'))); } catch (x) {
    try { fs.writeFileSync(path.join(S.home(), 'hook-error.log'), `${new Date().toISOString()} ${x.stack}\n`); } catch { /* nothing more to do */ }
  }
}
module.exports = { handle, results };
