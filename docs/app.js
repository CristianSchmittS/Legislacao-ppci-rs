const CORES = {
  "Leis": "#b388ff", "Decretos": "#64b5f6", "Resoluções Técnicas": "#ff5252",
  "Instruções Normativas": "#ffab40", "Portarias": "#4db6ac", "Pareceres Técnicos": "#f06292",
  "Anexos e Formulários": "#aed581", "Minutas e Consultas Públicas": "#a1a1aa",
  "ITs CBPMESP (referência)": "#90a4ae", "Outros": "#8d8d99"
};
const ORDEM_TIPOS = Object.keys(CORES);
const $ = s => document.querySelector(s);
const semAcento = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const mesAno = p => p ? p.split("-").reverse().join("/") : "";

let docs = [], filtro = "Todos";
let favs = new Set();
try { favs = new Set(JSON.parse(localStorage.getItem("favs") || "[]")); } catch (e) {}
const salvarFavs = () => { try { localStorage.setItem("favs", JSON.stringify([...favs])); } catch (e) {} };

// sinônimos comuns para a busca
const SIN = { "rt": "resolucao tecnica rtcbmrs", "in": "instrucao normativa", "lc": "lei complementar",
              "glp": "glp gas liquefeito", "saida": "saidas de emergencia", "hidrante": "hidrantes mangotinhos" };

function pontua(d, termos) {
  const alvo = semAcento(`${d.titulo} ${d.tipo} ${d.arquivo} ${d.publicado}`);
  let p = 0;
  for (const t of termos) {
    const alts = [t, ...(SIN[t] ? [SIN[t]] : [])];
    const ok = alts.some(a => a.split(" ").every(w => alvo.includes(w)));
    if (!ok) {
      // número: "11" casa com "nº 11" / "n 11"
      if (/^\d+$/.test(t) && new RegExp(`\\b0*${t}\\b`).test(alvo)) { p += 2; continue; }
      return -1;
    }
    p += 1;
  }
  return p;
}

function realce(txt, termos) {
  let h = txt.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  for (const t of termos.filter(t => t.length > 2)) {
    const re = new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig");
    h = h.replace(re, "<mark>$1</mark>");
  }
  return h;
}

function render() {
  const q = semAcento($("#busca").value.trim());
  const termos = q ? q.split(/\s+/) : [];
  let lst = docs
    .filter(d => filtro === "Todos" || d.tipo === filtro)
    .filter(d => !$("#favs").checked || favs.has(d.url))
    .map(d => ({ d, p: termos.length ? pontua(d, termos) : 0 }))
    .filter(x => x.p >= 0);
  const o = $("#ordem").value;
  lst.sort((a, b) =>
    (termos.length ? b.p - a.p : 0) ||
    (o === "recentes" ? (b.d.publicado || "").localeCompare(a.d.publicado || "") :
     o === "az" ? a.d.titulo.localeCompare(b.d.titulo, "pt") :
     ORDEM_TIPOS.indexOf(a.d.tipo) - ORDEM_TIPOS.indexOf(b.d.tipo) || a.d.numero - b.d.numero ||
     (b.d.publicado || "").localeCompare(a.d.publicado || "")));

  const limiteNovo = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const ul = $("#lista");
  ul.innerHTML = "";
  for (const { d } of lst) {
    const li = document.createElement("li");
    li.style.setProperty("--c", CORES[d.tipo] || "#999");
    const novo = d.encontrado_em >= limiteNovo && d.encontrado_em > (window.__primeira || "");
    li.innerHTML = `
      <a class="doc" href="${d.url}" target="_blank" rel="noopener" data-arq="${d.arquivo}">
        <div class="t">${realce(d.titulo, termos)}</div>
        <div class="meta"><span class="tag">${d.tipo}</span>
          ${d.publicado ? `<span>publicado ${mesAno(d.publicado)}</span>` : ""}
          ${novo ? `<span class="novo">NOVO</span>` : ""}
          ${Offline.tem(d.arquivo) ? `<span class="off">✓ offline</span>` : `<span>PDF ↗</span>`}</div>
      </a>
      <div class="lado">
        <button class="estrela ${favs.has(d.url) ? "on" : ""}" title="Favorito">★</button>
        ${Offline.modo ? `<button class="salvar ${Offline.tem(d.arquivo) ? "on" : ""}" title="${Offline.tem(d.arquivo) ? "Salvo no aparelho (toque para remover)" : "Salvar para usar sem internet"}">${Offline.tem(d.arquivo) ? "✓" : "⬇"}</button>` : ""}
      </div>`;
    li.querySelector(".estrela").onclick = async e => {
      const ligou = !favs.has(d.url);
      ligou ? favs.add(d.url) : favs.delete(d.url);
      salvarFavs(); e.target.classList.toggle("on");
      if (ligou && autoFavs() && !Offline.tem(d.arquivo)) await salvarDoc(d);
      if ($("#favs").checked) render();
    };
    const bs = li.querySelector(".salvar");
    if (bs) bs.onclick = async () => {
      if (Offline.tem(d.arquivo)) { await Offline.remover(d); aviso("Removido do aparelho."); }
      else await salvarDoc(d);
      render(); atualizarPainel();
    };
    ul.appendChild(li);
  }
  $("#contagem").textContent = `${lst.length} de ${docs.length} documentos`;
  $("#vazio").hidden = lst.length > 0;
}

function filtros() {
  const nav = $("#filtros");
  const cont = t => t === "Todos" ? docs.length : docs.filter(d => d.tipo === t).length;
  nav.innerHTML = "";
  for (const t of ["Todos", ...ORDEM_TIPOS].filter(t => cont(t))) {
    const b = document.createElement("button");
    b.textContent = `${t} (${cont(t)})`;
    b.className = t === filtro ? "on" : "";
    b.onclick = () => { filtro = t; filtros(); render(); };
    nav.appendChild(b);
  }
}

// lista sempre atualizada (o GitHub atualiza todo dia); se estiver sem internet usa a última guardada
const REMOTO = "https://raw.githubusercontent.com/CristianSchmittS/Legislacao-ppci-rs/main/docs/legislacao.json";

async function buscar(url, ms) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { cache: "no-cache", signal: c.signal }); if (!r.ok) throw 0; return await r.json(); }
  finally { clearTimeout(t); }
}

async function carregar() {
  let j = null, offline = false;
  try { j = await buscar(REMOTO, 8000); } catch (e) {}
  if (j) { try { localStorage.setItem("lista", JSON.stringify(j)); } catch (e) {} }
  if (!j) { try { j = JSON.parse(localStorage.getItem("lista") || "null"); offline = !!j; } catch (e) {} }
  if (!j) { try { j = await buscar("legislacao.json", 5000); offline = true; } catch (e) {} }
  if (j) {
    docs = j.documentos || [];
    window.__primeira = docs.reduce((m, d) => d.encontrado_em < m ? d.encontrado_em : m, "9999");
    $("#sub").textContent = `${docs.length} documentos · atualizado em ${j.atualizado_em.split("-").reverse().join("/")}` + (offline ? " · sem internet" : "");
  } else {
    $("#sub").textContent = "Não foi possível carregar a lista (sem internet?)";
  }
  await Offline.conferir();
  filtros(); render(); painelOffline();
}

// abrir PDF: se estiver salvo no aparelho abre offline; senão abre do site (precisa de internet)
function aviso(txt) {
  const t = $("#toast"); t.textContent = txt; t.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => t.hidden = true, 3500);
}
function abrirOnline(url) {
  if (window.Capacitor) {
    const B = window.Capacitor.Plugins && window.Capacitor.Plugins.Browser;
    if (B) B.open({ url }).catch(() => { location.href = url; }); else location.href = url;
  } else if (window.appPC?.abrir) window.appPC.abrir(url);
  else window.open(url, "_blank", "noopener");
}
document.addEventListener("click", async e => {
  const a = e.target.closest("a.doc");
  if (!a) return;
  e.preventDefault();
  const d = docs.find(x => x.arquivo === a.dataset.arq);
  if (d && Offline.tem(d.arquivo) && await Offline.abrir(d)) return;
  if (!navigator.onLine) { aviso("Sem internet — este documento ainda não foi baixado para uso offline."); return; }
  abrirOnline(a.href);
});

// ---------- painel offline ----------
const autoFavs = () => localStorage.getItem("autoFavs") !== "0";   // padrão: favoritos ficam offline
async function salvarDoc(d) {
  if (!navigator.onLine) { aviso("Sem internet para baixar agora."); return; }
  aviso("Salvando no aparelho…");
  aviso(await Offline.baixarUm(d) ? "Salvo! Abre mesmo sem internet." : "Não consegui baixar, tente de novo.");
  render(); atualizarPainel();
}
const mb = b => b > 1e6 ? (b / 1e6).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(b / 1e3)) + " KB";
let baixando = false;
function atualizarPainel(msg) {
  const tot = docs.length, ok = docs.filter(d => Offline.tem(d.arquivo)).length;
  $("#offStatus").textContent = msg || `${ok} de ${tot} documentos salvos · ocupando ${mb(Offline.usado())}`;
  $("#offBarra").style.width = tot ? `${Math.round(ok / tot * 100)}%` : "0";
  $("#btnOffline").textContent = ok ? `⬇ Offline (${ok})` : "⬇ Offline";
}
async function baixarTodos(silencioso) {
  if (baixando || !navigator.onLine || !Offline.modo) return;
  baixando = true; $("#offBaixar").disabled = true;
  const falta = docs.filter(d => !Offline.tem(d.arquivo));
  let feitos = 0, erros = 0;
  const fila = falta.slice();
  async function trabalhador() {
    while (fila.length) {
      const d = fila.shift();
      if (!(await Offline.baixarUm(d))) erros++;
      feitos++;
      atualizarPainel(`Baixando ${feitos} de ${falta.length}…`);
    }
  }
  await Promise.all([trabalhador(), trabalhador(), trabalhador()]);
  baixando = false; $("#offBaixar").disabled = false;
  atualizarPainel(); render();
  if (!silencioso || falta.length) aviso(erros ? `Pronto, mas ${erros} não baixaram (tente de novo).` : falta.length ? `${falta.length} documentos salvos para uso offline.` : "Tudo já estava salvo.");
}
function painelOffline() {
  if (!Offline.modo) { $("#btnOffline").hidden = true; return; }
  $("#btnOffline").hidden = false;
  $("#btnOffline").onclick = () => { atualizarPainel(); $("#painel").showModal(); };
  $("#offFechar").onclick = () => $("#painel").close();
  $("#offBaixar").onclick = () => baixarTodos(false);
  $("#offApagar").onclick = async () => { if (confirm("Apagar os PDFs salvos no aparelho?")) { await Offline.apagar(); atualizarPainel(); render(); } };
  const af = $("#offFavs");
  af.checked = autoFavs();
  af.onchange = async () => {
    try { localStorage.setItem("autoFavs", af.checked ? "1" : "0"); } catch (e) {}
    if (af.checked) for (const d of docs.filter(d => favs.has(d.url) && !Offline.tem(d.arquivo))) await Offline.baixarUm(d);
    atualizarPainel(); render();
  };
  const auto = $("#offAuto");
  auto.checked = localStorage.getItem("autoOffline") === "1";
  auto.onchange = () => { try { localStorage.setItem("autoOffline", auto.checked ? "1" : "0"); } catch (e) {} if (auto.checked) baixarTodos(true); };
  atualizarPainel();
  if (auto.checked && navigator.onLine) baixarTodos(true);
  else if (autoFavs() && navigator.onLine) (async () => { for (const d of docs.filter(d => favs.has(d.url) && !Offline.tem(d.arquivo))) await Offline.baixarUm(d); atualizarPainel(); })();
}
addEventListener("online", () => { if (localStorage.getItem("autoOffline") === "1") baixarTodos(true); });

$("#busca").addEventListener("input", render);
$("#ordem").addEventListener("change", render);
$("#favs").addEventListener("change", render);

// instalar como app
let pedido;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedido = e; $("#instalar").hidden = false; });
$("#instalar").onclick = async () => { if (pedido) { pedido.prompt(); pedido = null; $("#instalar").hidden = true; } };
if ("serviceWorker" in navigator && location.protocol === "https:" && !window.Capacitor) navigator.serviceWorker.register("sw.js").catch(() => {});

carregar();
