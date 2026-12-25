'use strict';
// Which development programs run, where, and on which ports: { procs: Map, ports: [[port, pid]], over: Map(pid -> exit code), docker }
const { read, script } = require('./child');

const portList = s => String(s || '').split(' ').filter(Boolean).map(x => x.split(':').map(Number));

function parsePs(text) {
  const out = new Map();
  for (const l of String(text).split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\w{3}\s+\w{3}\s+\d+\s+[\d:]+\s+\d{4})\s+(.*)$/.exec(l);
    if (m) out.set(+m[1], { pid: +m[1], ppid: +m[2], born: Date.parse(m[3]) / 1000, cmd: m[4], name: m[4].split(' ')[0].replace(/:$/, '').split('/').pop() });
  }
  return out;
}
// lsof -F output: a "p" line for each process, then "n" lines
function parseLsof(text) {
  const out = []; let pid = 0;
  for (const l of String(text || '').split('\n')) { if (l[0] === 'p') pid = +l.slice(1); else if (l[0] === 'n') out.push([pid, l.slice(1)]); }
  return out;
}

function watch(tell) {
  const s = { procs: new Map(), ports: [], over: new Map(), docker: false };
  const send = () => { tell(s); s.over = new Map(); };
  if (process.platform === 'win32') {
    return script('probe-win.ps1', v => {
      if (v.procs) s.procs = new Map(v.procs.map(p => [p.pid, p]));
      for (const [id, code] of v.over || []) { s.over.set(id, code); s.procs.delete(id); }
      if (v.ports !== undefined) s.ports = portList(v.ports);
      if (v.docker !== undefined) s.docker = v.docker;
      send();
    });
  }
  let stop = false;
  const cwd = new Map();
  (async () => {
    while (!stop) {
      const ps = await read('ps', ['-axww', '-o', 'pid=,ppid=,lstart=,command='], { env: { LC_ALL: 'C' } });
      if (ps) {
        const was = s.procs;
        s.procs = parsePs(ps);
        for (const id of was.keys()) if (!s.procs.has(id)) { s.over.set(id, null); cwd.delete(id); }
        s.docker = [...s.procs.values()].some(p => /com\.docker\.backend|dockerd\b|colima|OrbStack/.test(p.cmd));
        const listen = parseLsof(await read('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-Fpn']));
        s.ports = [...new Set(listen.map(([p, n]) => `${n.split(':').pop()}:${p}`))].map(x => x.split(':').map(Number)).filter(x => x[0]);
        const { TOOLS } = require('./programs'), ask = [...s.procs.values()].filter(p => TOOLS.has(p.name) && !cwd.has(p.pid)).map(p => p.pid);
        if (ask.length) for (const [p, n] of parseLsof(await read('lsof', ['-a', '-d', 'cwd', '-p', ask.join(','), '-Fpn']))) cwd.set(p, n);
        for (const [id, dir] of cwd) if (s.procs.has(id)) s.procs.get(id).cwd = dir;
        send();
      }
      await new Promise(r => setTimeout(r, 2000));
    }
  })();
  return () => { stop = true; };
}
module.exports = { watch, parsePs, parseLsof, portList };
