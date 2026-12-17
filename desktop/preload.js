const { contextBridge, shell } = require("electron");
contextBridge.exposeInMainWorld("appPC", { abrir: url => shell.openExternal(url) });
