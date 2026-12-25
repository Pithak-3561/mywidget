'use strict';
// Claude: its own /usage command. Magnific: a hook calls account_balance, then the prompt is blocked. Neither uses tokens, and no keys are read here.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { read } = require('./child');
const { claudeDir } = require('./store');
const { span } = require('./view');

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function reset(raw, now = new Date()) {
  const m = /^(?:([a-z]{3})[a-z]* (\d+)(?:,| at)? )?(\d+)(?::(\d+))?\s*([ap]m)$/i.exec(raw.trim());
  if (!m || (m[1] && !MONTHS.includes(m[1].toLowerCase()))) return `เริ่มนับใหม่ ${raw}`;
  const d = new Date(now);
  if (m[1]) d.setMonth(MONTHS.indexOf(m[1].toLowerCase()), +m[2]);
  d.setHours(m[3] % 12 + (/pm/i.test(m[5]) ? 12 : 0), +(m[4] || 0), 0, 0);
  if (d < now - 600e3) { if (m[1]) d.setFullYear(d.getFullYear() + 1); else d.setDate(d.getDate() + 1); }
  const left = (d - now) / 1000, day = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5);
  const when = day === 0 ? 'วันนี้' : day === 1 ? 'พรุ่งนี้' : ' ' + d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
  return `เริ่มนับใหม่${when} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} น. (อีก ${left >= 86400 ? `${Math.floor(left / 86400)} วัน ${Math.floor(left % 86400 / 3600)} ชม.` : span(left)})`;
}
function usage(text, now) {
  return [...String(text).matchAll(/^Current (session|week)(?: \(([^)]*)\))?: (\d+(?:\.\d+)?)% used(?:.*?resets (.+?)(?: \([^)]*\))?)?\s*$/gm)].map(([, kind, who, used, at]) => ({
    name: kind === 'session' ? 'รอบ 5 ชั่วโมง' : !who || who === 'all models' ? 'รายสัปดาห์ (ทุกโมเดล)' : `รายสัปดาห์ (${who.replace(/ only$/, '')})`, used: +used, note: at ? reset(at, now) : '',
  }));
}
function credit(text) {
  for (const l of String(text).split('\n')) {
    if (!l.includes('hook_response') || !l.includes('available')) continue;
    try {
      const j = JSON.parse(JSON.parse(l).stdout), c = j.credits, f = v => Math.round(v).toLocaleString('en-US'), used = c.totalPlan > 0 ? 100 * c.spent / c.totalPlan : 0;
      return { tag: j.plan?.productName ? `แพ็กเกจ ${j.plan.productName}` : '', rows: [{ name: 'เครดิตคงเหลือ', used, value: f(c.available), note: c.totalPlan > 0 ? `ใช้ไป ${f(c.spent)} จาก ${f(c.totalPlan)} (${Math.round(used)}%)` : '' }] };
    } catch { /* another line may hold it */ }
  }
  return { rows: [] };
}
function claude() {
  const f = path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
  return fs.existsSync(f) ? f : 'claude';
}
const QUIET = ['--strict-mcp-config', '--no-session-persistence', '--setting-sources', 'local'];
async function askClaude() {
  const out = await read(claude(), ['-p', '/usage', '--output-format', 'json', ...QUIET], { timeout: 60000, cwd: os.tmpdir() });
  try { return { rows: usage(JSON.parse(out).result) }; } catch { return { rows: [] }; }
}
const hasMagnific = () => [path.join(os.homedir(), '.claude.json'), path.join(claudeDir(), '.claude.json')].some(f => { try { return fs.readFileSync(f, 'utf8').includes('mcp.magnific.com'); } catch { return false; } });
async function askMagnific() {
  const hooks = { hooks: { UserPromptSubmit: [{ hooks: [{ type: 'mcp_tool', server: 'magnific', tool: 'account_balance', input: {}, timeout: 30 }, { type: 'command', command: 'echo balance-only >&2; exit 2', timeout: 10 }] }] } };
  const mcp = { mcpServers: { magnific: { type: 'http', url: 'https://mcp.magnific.com' } } };
  // a dead address for the model: if the block ever failed, still no tokens could be used
  const out = await read(claude(), ['-p', 'balance', '--model', 'haiku', '--tools', '', '--mcp-config', JSON.stringify(mcp), '--settings', JSON.stringify(hooks), '--output-format', 'stream-json', '--verbose', '--include-hook-events', ...QUIET], { timeout: 60000, cwd: os.tmpdir(), env: { ANTHROPIC_BASE_URL: 'http://127.0.0.1:9', CLAUDE_CODE_MAX_RETRIES: '0' }, any: true });
  return credit(out);
}
module.exports = { claude, reset, usage, credit, askClaude, askMagnific, hasMagnific };
