// O anel só ouve: não pede nada à FAY.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('anel', {
  aoEstado: (f) => { ipcRenderer.on('anel:estado', (_e, m) => f(m)); },
  aoNivel: (f) => { ipcRenderer.on('anel:nivel', (_e, n) => f(n)); },
});
