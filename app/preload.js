'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const send = name => (...a) => ipcRenderer.send(name, ...a);
contextBridge.exposeInMainWorld('widget', {
  mac: process.platform === 'darwin',
  onState: f => ipcRenderer.on('state', (_, s) => f(s)),
  size: send('size'), hit: send('hit'), drag: send('drag'), fold: send('fold'), hide: send('hide'), open: send('open'), folder: send('folder'), remove: send('remove'), clear: send('clear'), answer: send('answer'), update: send('update'), side: send('side'), closeSide: send('close-side'), again: send('again'), tasks: send('tasks'), speed: send('speed'), speedStop: send('speed-stop'), shell: send('shell'), web: send('web'), webMenu: send('web-menu'), change: send('switch'), addons: send('addons'), takeOut: send('take-out'), manage: send('manage'), corner: send('corner'), look: send('look'), seeAdded: send('see-added'),
});
