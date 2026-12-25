'use strict';
// A fresh terminal in the user's folder: PowerShell (in Windows Terminal when it is installed), or Terminal on a Mac.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cleanEnv } = require('./child');

function open() {
  const go = (f, a, more) => spawn(f, a, { cwd: os.homedir(), env: cleanEnv(), stdio: 'ignore', ...more }).on('error', () => {});
  if (process.platform === 'darwin') return go('open', ['-a', 'Terminal', os.homedir()]);
  if (process.platform !== 'win32') return go('x-terminal-emulator', []);
  const wt = fs.readdirSync(path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps'), { withFileTypes: true }).some(f => f.name === 'wt.exe');
  return go('cmd.exe', ['/d', '/c', wt ? `start "" wt.exe -d "${os.homedir()}" powershell.exe` : 'start "" powershell.exe'], { windowsVerbatimArguments: true, windowsHide: true });
}
module.exports = { open };
