// App de computador (Windows): abre a mesma interface do app, em janela própria.
const { app, BrowserWindow, shell, Menu } = require("electron");
const path = require("path");

function criar() {
  const win = new BrowserWindow({
    width: 1100, height: 800, minWidth: 380, minHeight: 500,
    title: "Legislação PPCI RS", backgroundColor: "#0e0e11",
    icon: path.join(__dirname, "web", "icon-512.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true }
  });
  Menu.setApplicationMenu(null);
  // links de PDF abrem no navegador padrão
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); } });
  win.loadFile(path.join(__dirname, "web", "index.html"));
}

app.whenReady().then(criar);
app.on("window-all-closed", () => app.quit());
