'use strict';
// Dev servers and containers that can be opened in a browser, and the Restart and Close of their icons.
const { spawn } = require('child_process');
const os = require('os');
const { read, cleanEnv } = require('./child');
const P = require('./programs');

class Web {
  constructor(changed) { this.changed = changed; this.state = { procs: new Map(), ports: [], docker: false }; this.docker = []; this.busy = new Map(); this.next = 0; }
  find(port) { return P.servers(this.state).find(s => s.port === port) || this.docker.find(s => s.port === port); }
  list() {
    const all = new Map([...this.docker, ...P.servers(this.state)].map(s => [s.port, s]));
    for (const [port, b] of this.busy) if (b.act === 'restart' && !all.has(port)) all.set(port, b.was);
    const rank = { vite: 1, docker: 2 };
    return [...all.values()].map(s => ({ port: s.port, kind: s.kind, project: s.project, busy: this.busy.get(s.port)?.act || '' })).sort((a, b) => (rank[a.kind] || 0) - (rank[b.kind] || 0) || a.port - b.port);
  }
  update(state) { this.state = state; if (!state.docker) this.docker = []; }
  async look(force) {
    if (!this.state.docker || (!force && Date.now() < this.next)) return;
    this.next = Date.now() + 8000;
    this.docker = P.containers(await read('docker', ['ps', '--format', '{{.Names}}|{{.Ports}}']));
  }
  can(port) { const s = this.find(port); return !!s && (s.kind === 'docker' || !!P.again(s)); }
  async act(port, act) {
    const was = this.find(port);
    if (!was || this.busy.has(port) || !['restart', 'close'].includes(act)) return;
    const cmd = was.kind === 'docker' ? '' : P.again(was);
    if (act === 'restart' && was.kind !== 'docker' && !cmd) return;
    this.busy.set(port, { act, was }); this.changed();
    try {
      if (was.kind === 'docker') { await read('docker', [act === 'close' ? 'stop' : 'restart', was.name], { timeout: 40000 }); await this.look(true); return; }
      const up = () => this.state.ports.some(x => x[0] === port), until = async (f, s) => { for (let i = 0; i < s * 4 && !f(); i++) await new Promise(r => setTimeout(r, 250)); return f(); };
      if (this.state.procs.get(was.root)?.born !== was.born) return; // it has ended by itself
      stop(was.root, this.state.procs);
      if (!await until(() => !up(), 15)) return;
      if (act === 'restart') { start(was, cmd); await until(up, 40); }
    } finally { this.busy.delete(port); this.changed(); }
  }
}
function stop(pid, procs) {
  if (process.platform === 'win32') { spawn('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {}); return; }
  const all = [pid];
  for (const id of all) for (const p of procs.values()) if (p.ppid === id && !all.includes(p.pid)) all.push(p.pid);
  for (const id of all.reverse()) try { process.kill(id, 'SIGTERM'); } catch { /* already gone */ }
}
function start(s, cmd) {
  if (process.platform !== 'win32') { spawn('/bin/sh', ['-c', cmd], { cwd: s.dir, env: cleanEnv(), detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); return; }
  // a small minimised window keeps the server's messages; it stays open only when the server fails
  const title = s.project.replace(/["&|<>^%]/g, ' ');
  spawn('cmd.exe', ['/d', '/c', `start "${title}" /min /d "${s.dir}" cmd /d /c "set MYWIDGET=1& ${cmd} || pause"`], { cwd: os.homedir(), env: cleanEnv(), windowsVerbatimArguments: true, windowsHide: true, stdio: 'ignore' }).on('error', () => {});
}
module.exports = { Web };
