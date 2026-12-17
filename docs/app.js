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
      <a class="doc" href="${d.url}" target="_blank" rel="noopener">
        <div class="t">${realce(d.titulo, termos)}</div>
        <div class="meta"><span class="tag">${d.tipo}</span>
          ${d.publicado ? `<span>publicado ${mesAno(d.publicado)}</span>` : ""}
          ${novo ? `<span class="novo">NOVO</span>` : ""}<span>PDF ↗</span></div>
      </a>
      <button class="estrela ${favs.has(d.url) ? "on" : ""}" title="Favorito">★</button>`;
    li.querySelector(".estrela").onclick = e => {
      favs.has(d.url) ? favs.delete(d.url) : favs.add(d.url);
      salvarFavs(); e.target.classList.toggle("on");
      if ($("#favs").checked) render();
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
const REMOTO = "https://raw.githubusercontent.com/CristianSchmittS/legislacao-ppci-rs/main/docs/legislacao.json";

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
  filtros(); render();
}

// abrir PDF: no app de celular/PC abre no navegador do aparelho
document.addEventListener("click", e => {
  const a = e.target.closest("a[target=_blank]");
  if (!a) return;
  if (window.Capacitor) {
    e.preventDefault();
    const B = window.Capacitor.Plugins && window.Capacitor.Plugins.Browser;
    if (B) B.open({ url: a.href }).catch(() => { location.href = a.href; }); else location.href = a.href;
  }
  else if (window.appPC?.abrir) { e.preventDefault(); window.appPC.abrir(a.href); }
});

$("#busca").addEventListener("input", render);
$("#ordem").addEventListener("change", render);
$("#favs").addEventListener("change", render);

// instalar como app
let pedido;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedido = e; $("#instalar").hidden = false; });
$("#instalar").onclick = async () => { if (pedido) { pedido.prompt(); pedido = null; $("#instalar").hidden = true; } };
if ("serviceWorker" in navigator && location.protocol === "https:" && !window.Capacitor) navigator.serviceWorker.register("sw.js").catch(() => {});

carregar();
