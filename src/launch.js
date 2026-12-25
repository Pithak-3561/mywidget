'use strict';
const { spawn } = require('child_process');
const path = require('path');

// Opens the widget, or reaches the one that is already open: Electron passes the words on to it.
function open({ quiet, quit, args = [] } = {}) {
  const env = { ...process.env, MYWIDGET_NODE: process.execPath }; // used by the update button
  delete env.ELECTRON_RUN_AS_NODE; // set inside VS Code's own terminals
  const p = spawn(require('electron'), [path.join(__dirname, '..'), ...(quiet ? ['--quiet'] : []), ...(quit ? ['--quit'] : []), ...args], { detached: true, stdio: 'ignore', env, windowsHide: false });
  p.on('error', () => {});
  p.unref();
  return p;
}
module.exports = { open };
