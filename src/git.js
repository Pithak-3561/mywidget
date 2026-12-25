'use strict';
// Where a push goes, read from the repository's own config. Never runs git and never keeps a user name or password.
const fs = require('fs');
const path = require('path');
const { config } = require('./store');

function gitRoot(p) {
  p = String(p || '').replace(/^["']|["']$/g, '');
  if (process.platform === 'win32') p = p.replace(/^\/([a-zA-Z])\//, (_, d) => d.toUpperCase() + ':/').replace(/^([a-z]):/, (_, d) => d.toUpperCase() + ':');
  if (!path.isAbsolute(p)) return '';
  for (let d = path.resolve(p); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.git'))) return d;
    if (d === path.dirname(d)) return '';
  }
}

// the repository a tool call works in, from the file it edits or the folder its command goes to
function touched(input) {
  const found = [input.file_path];
  for (const m of String(input.command || '').matchAll(/(?:\bcd|\bgit -C|Set-Location)\s+(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))/g)) found.push(m[1] || m[2] || m[3]);
  for (const p of found.reverse()) { const r = p && gitRoot(p); if (r) return r; }
  return '';
}

function remotes(root) {
  const out = {};
  try {
    let g = path.join(root, '.git');
    if (fs.statSync(g).isFile()) {
      g = path.resolve(root, fs.readFileSync(g, 'utf8').split('gitdir:')[1].trim());
      if (path.basename(path.dirname(g)) === 'worktrees') g = path.dirname(path.dirname(g));
    }
    for (const [, name, body] of fs.readFileSync(path.join(g, 'config'), 'utf8').matchAll(/\[remote "([^"]+)"\]([^[]*)/g)) {
      const u = /^\s*pushurl\s*=\s*(\S+)/m.exec(body) || /^\s*url\s*=\s*(\S+)/m.exec(body);
      const m = u && /^(?:\w+:\/\/)?(?:[^@/]*@)?([\w.-]+\.\w+)(?::\d+)?[:/]+(.+?)(?:\.git)?\/?$/.exec(u[1]);
      if (m) out[name] = { host: m[1].toLowerCase(), path: m[2] };
    }
  } catch { /* no readable repository */ }
  return out;
}

// a company's own server: { "gitHosts": { "git.example.com": { "kind": "gitlab-own", "name": "Example" } } } in config.json
function service(host) {
  const own = config().gitHosts?.[host];
  if (own) return { kind: own.kind || 'git', name: own.name || host };
  if (host === 'github.com') return { kind: 'github', name: 'GitHub' };
  if (host === 'gitlab.com') return { kind: 'gitlab', name: 'GitLab' };
  if (host === 'bitbucket.org') return { kind: 'bitbucket', name: 'Bitbucket' };
  if (host.includes('gitlab')) return { kind: 'gitlab-own', name: 'GitLab ภายใน' };
  if (host.includes('github')) return { kind: 'github', name: 'GitHub ภายใน' };
  return { kind: 'git', name: host };
}

// a service or remote named in the text wins; otherwise the repository's own origin
function target(text, roots) {
  text = String(text).toLowerCase();
  const all = [...new Set(roots.filter(Boolean))].flatMap(r => Object.entries(remotes(r)).map(([name, x]) => ({ name, ...x })));
  const words = text.split(/[^\w.-]+/);
  const named = all.filter(x => text.includes(x.host.split('.')[0]) || text.includes(service(x.host).name.toLowerCase()) || (/\bpush\b/.test(text) && words[words.indexOf('push') + 1] === x.name.toLowerCase()));
  if (!named.length && /github|gitlab|bitbucket/.test(text)) return {}; // it names a place these repositories do not point to
  const x = named[0] || all.find(r => r.name === 'origin') || all[0];
  return x ? { ...service(x.host), host: x.host, path: x.path } : {};
}

module.exports = { gitRoot, touched, remotes, service, target };
