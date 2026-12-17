// Guarda os PDFs no aparelho para abrir sem internet.
// Android: pasta do app (Capacitor Filesystem) · Windows: pasta do app (Electron) · navegador/iPhone: Cache do navegador.
const REPO = "CristianSchmittS/Legislacao-ppci-rs";
const ESPELHO = n => `https://raw.githubusercontent.com/${REPO}/pdfs/${encodeURIComponent(n)}`;

const Offline = (() => {
  const C = window.Capacitor;
  const FS = C && C.Plugins && C.Plugins.Filesystem;
  const FO = C && C.Plugins && C.Plugins.FileOpener;
  const PC = window.appPC;
  let salvos = new Set();
  try { salvos = new Set(JSON.parse(localStorage.getItem("offline") || "[]")); } catch (e) {}
  let tam = {};
  try { tam = JSON.parse(localStorage.getItem("offlineTam") || "{}"); } catch (e) {}
  const guardar = () => { try { localStorage.setItem("offline", JSON.stringify([...salvos])); localStorage.setItem("offlineTam", JSON.stringify(tam)); } catch (e) {} };

  const modo = FS ? "android" : PC && PC.baixar ? "pc" : ("caches" in window ? "web" : null);

  async function baixarUm(d) {
    const fontes = [ESPELHO(d.arquivo), d.url];
    for (const url of fontes) {
      try {
        if (modo === "android") {
          await FS.downloadFile({ url, path: `pdfs/${d.arquivo}`, directory: "DATA", recursive: true });
          try { tam[d.arquivo] = (await FS.stat({ path: `pdfs/${d.arquivo}`, directory: "DATA" })).size; } catch (e) {}
        } else if (modo === "pc") {
          tam[d.arquivo] = await PC.baixar(url, d.arquivo);
        } else {
          const r = await fetch(url, { mode: "cors" });
          if (!r.ok) throw new Error(r.status);
          const c = await caches.open("pdfs"); const blob = await r.blob(); tam[d.arquivo] = blob.size;
          await c.put("/pdf/" + d.arquivo, new Response(blob, { headers: { "Content-Type": "application/pdf" } }));
        }
        salvos.add(d.arquivo); guardar();
        return true;
      } catch (e) { /* tenta a próxima fonte */ }
    }
    return false;
  }

  async function abrir(d) {
    if (!salvos.has(d.arquivo)) return false;
    try {
      if (modo === "android") {
        const { uri } = await FS.getUri({ path: `pdfs/${d.arquivo}`, directory: "DATA" });
        await FO.open({ filePath: uri, contentType: "application/pdf", openWithDefault: true });
      } else if (modo === "pc") {
        await PC.abrirLocal(d.arquivo);
      } else {
        const c = await caches.open("pdfs"); const r = await c.match("/pdf/" + d.arquivo);
        if (!r) throw 0;
        const url = URL.createObjectURL(await r.blob());
        window.open(url, "_blank") || (location.href = url);
      }
      return true;
    } catch (e) {
      salvos.delete(d.arquivo); guardar();   // arquivo sumiu: marca como não baixado
      return false;
    }
  }

  async function conferir() {   // confere no início se os arquivos ainda existem
    try {
      if (modo === "android") {
        const r = await FS.readdir({ path: "pdfs", directory: "DATA" });
        salvos = new Set(r.files.map(f => typeof f === "string" ? f : f.name));
      } else if (modo === "pc") {
        salvos = new Set(await PC.listar());
      } else if (modo === "web") {
        const c = await caches.open("pdfs");
        salvos = new Set((await c.keys()).map(k => decodeURIComponent(new URL(k.url).pathname.replace("/pdf/", ""))));
      }
      guardar();
    } catch (e) {}
  }

  async function remover(d) {
    try {
      if (modo === "android") await FS.deleteFile({ path: `pdfs/${d.arquivo}`, directory: "DATA" });
      else if (modo === "pc") await PC.apagar(d.arquivo);
      else await (await caches.open("pdfs")).delete("/pdf/" + d.arquivo);
    } catch (e) {}
    salvos.delete(d.arquivo); delete tam[d.arquivo]; guardar();
  }

  async function apagar() {
    try {
      if (modo === "android") await FS.rmdir({ path: "pdfs", directory: "DATA", recursive: true });
      else if (modo === "pc") await PC.apagarTudo();
      else await caches.delete("pdfs");
    } catch (e) {}
    salvos = new Set(); tam = {}; guardar();
  }

  const usado = () => [...salvos].reduce((t, n) => t + (tam[n] || 0), 0);
  return { modo, tem: n => salvos.has(n), qtd: () => salvos.size, usado, baixarUm, abrir, conferir, apagar, remover };
})();
