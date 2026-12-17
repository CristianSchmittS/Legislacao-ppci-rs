const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("appPC", {
  abrir: url => ipcRenderer.invoke("abrir", url),
  baixar: (url, nome) => ipcRenderer.invoke("baixar", url, nome),
  abrirLocal: nome => ipcRenderer.invoke("abrirLocal", nome),
  listar: () => ipcRenderer.invoke("listar"),
  apagar: nome => ipcRenderer.invoke("apagar", nome),
  apagarTudo: () => ipcRenderer.invoke("apagarTudo")
});
