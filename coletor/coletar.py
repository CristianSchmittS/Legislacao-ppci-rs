# -*- coding: utf-8 -*-
"""
Coletor da legislação de segurança, prevenção e proteção contra incêndio
publicada no site do Corpo de Bombeiros Militar do RS (bombeiros.rs.gov.br).

Uso:
    python coletor/coletar.py                 -> atualiza docs/legislacao.json
    python coletor/coletar.py --baixar PASTA  -> também baixa os PDFs para PASTA

Só usa bibliotecas que já vêm com o Python 3.8+.
Desenvolvido por Cristian Schmitt.
"""
import argparse, json, os, re, ssl, sys, time, unicodedata
from datetime import date
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse, unquote, urldefrag
from urllib.request import Request, urlopen

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA_JSON = os.path.join(RAIZ, "docs", "legislacao.json")

INICIO = [
    "https://www.bombeiros.rs.gov.br/",
    "https://www.bombeiros.rs.gov.br/legislacao",
    "https://www.bombeiros.rs.gov.br/seguranca-contra-incendio",
    "https://www.bombeiros.rs.gov.br/resolucoes-tecnicas",
    "https://www.bombeiros.rs.gov.br/instrucoes-normativas",
]
DOMINIOS = ("bombeiros.rs.gov.br", "www.bombeiros.rs.gov.br")
PROF_MAX = 4
PAUSA = 0.5
MAX_PAGINAS = 600

CHAVES_PAGINA = ["legisla", "resolu", "instru", "portaria", "decreto", "lei", "norma",
                 "prevenc", "incendio", "seguranca", "ppci", "pspci", "rtcbmrs", "minuta",
                 "consulta-publica", "tecnic", "dspci", "licenciamento", "sol-cbmrs"]
CHAVES_PDF = ["rtcbmrs", "rt-", "-rt", "resolu", "instru", "portaria", "decreto", "dec-", "lei",
              "lec", "norma", "minuta", "incendio", "ppci", "pspci", "appci", "seguranca",
              "14-376", "14376", "51-803", "51803", "14-924", "14924", "dspci", "nbr", "tabela",
              "anexo", "sol-cbm"]
IGNORAR = ["carta-de-servico", "carta de servi", "regimento-interno", "edital", "concurso",
           "licitac", "pregao", "balanco", "relatorio-de-gestao", "scab", "it-0", "noticia"]

TIPOS = ["Leis", "Decretos", "Resoluções Técnicas", "Instruções Normativas", "Portarias",
         "Pareceres Técnicos", "Anexos e Formulários", "Minutas e Consultas Públicas",
         "ITs CBPMESP (referência)", "Outros"]

UA = "Mozilla/5.0 (compatible; legislacao-ppci-rs; +https://github.com)"
CTX = ssl.create_default_context()
CTX_INSEGURO = ssl._create_unverified_context()


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s or "") if not unicodedata.combining(c)).lower()


def baixar(url, tentativas=3):
    ultimo = None
    for i in range(tentativas):
        for ctx in (CTX, CTX_INSEGURO):  # alguns sites do governo têm cadeia de certificado incompleta
            try:
                with urlopen(Request(url, headers={"User-Agent": UA}), timeout=60, context=ctx) as r:
                    return r.read(), r.headers.get("Content-Type", ""), r.geturl()
            except ssl.SSLError as e:
                ultimo = e
                continue
            except Exception as e:
                ultimo = e
                break
        time.sleep(1.5 * (i + 1))
    raise ultimo


class Links(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self._href, self._txt = [], None, []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            a = dict(attrs)
            self._href = a.get("href")
            self._txt = [a.get("title") or ""]

    def handle_data(self, data):
        if self._href is not None:
            self._txt.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self._href is not None:
            self.links.append((self._href, " ".join(" ".join(self._txt).split())))
            self._href = None


def tipo_do_doc(nome, texto):
    s = sem_acento(nome + " " + texto)
    if "cbpmesp" in s or "cbpm-sp" in s or re.search(r"\bit[- ]?sp\b", s):
        return "ITs CBPMESP (referência)"
    if "parecer" in s:
        return "Pareceres Técnicos"
    n = sem_acento(nome)
    if re.search(r"instrucao-normativa|\bin-n?-?\d", n):
        return "Instruções Normativas"
    if re.search(r"rtcbmrs|resolucao-tecnica", n) and "minuta" not in n:
        return "Resoluções Técnicas"
    if re.search(r"anexo|formulario|editavel|nota de atualizacao|modelo de|laudo", s):
        return "Anexos e Formulários"
    if "minuta" in s or "consulta publica" in s or "consulta-publica" in s:
        return "Minutas e Consultas Públicas"
    if re.search(r"\b(lec|lei[- ]complementar|lei)\b|14[-. ]?376|14[-. ]?924", s):
        return "Leis"
    if re.search(r"\bdec(reto)?\b|51[-. ]?803", s):
        return "Decretos"
    if re.search(r"instruc\w* normativa|instrucao-normativa|\bin[- ]n?\d", s):
        return "Instruções Normativas"
    if re.search(r"rtcbmrs|resoluc\w* tecnica|resolucao-tecnica|\brt[- ]", s):
        return "Resoluções Técnicas"
    if "portaria" in s:
        return "Portarias"
    return "Outros"


def nome_arquivo(url):
    n = unquote(os.path.basename(urlparse(url).path))
    return re.sub(r'[<>:"/\\|?*]', "_", n)[:180] or "arquivo.pdf"


def publicado(url):
    m = re.search(r"/arquivos/(\d{4})(\d{2})/", url)
    return f"{m.group(1)}-{m.group(2)}" if m else ""


def titulo(nome, texto):
    texto = re.sub(r"\s*\(\.?pdf[^)]*\)\s*$", "", texto or "", flags=re.I).strip()
    texto = re.sub(r"^clique aqui( para)?( realizar)?( o)? download d[aoe]s?\s+", "", texto, flags=re.I).strip()
    texto = re.sub(r"\s*clique aqui.*$", "", texto, flags=re.I).strip()
    if texto:
        texto = texto[:1].upper() + texto[1:]
    if texto and len(texto) > 8 and not texto.lower().endswith(".pdf"):
        return texto
    t = re.sub(r"^\d{6,}-", "", nome[:-4] if nome.lower().endswith(".pdf") else nome)
    t = t.replace("-", " ").strip()
    t = re.sub(r"\brtcbmrs\b", "RTCBMRS", t, flags=re.I)
    t = re.sub(r"\bcbmrs\b", "CBMRS", t, flags=re.I)
    t = re.sub(r"\bdspci\b", "DSPCI", t, flags=re.I)
    t = re.sub(r"\bn (\d)", r"nº \1", t)
    return t[:1].upper() + t[1:]


def numero(t):
    """Número principal do documento (ex.: RT 05, IN 067) para ordenar."""
    m = re.search(r"n[ºo°.]*\s*(\d{1,3})", sem_acento(t))
    return int(m.group(1)) if m else 999


def interessa_pagina(url, texto):
    s = sem_acento(url + " " + texto)
    return any(k in s for k in CHAVES_PAGINA) and not any(k in s for k in IGNORAR)


def interessa_pdf(url, texto):
    s = sem_acento(unquote(url) + " " + texto)
    return not any(k in s for k in IGNORAR) and any(k in s for k in CHAVES_PDF)


def rastrear(log=print):
    fila = [(u, 0) for u in INICIO]
    vistos, pdfs = set(), {}
    while fila and len(vistos) < MAX_PAGINAS:
        url, prof = fila.pop(0)
        url = urldefrag(url)[0]
        if url in vistos:
            continue
        vistos.add(url)
        try:
            corpo, ctype, final = baixar(url)
        except Exception as e:
            if prof == 0:
                log(f"  (página inicial indisponível: {url} - {e})")
            continue
        if "html" not in ctype.lower():
            continue
        log(f"[{len(vistos):>3}] {final}")
        p = Links()
        try:
            p.feed(corpo.decode("utf-8", errors="replace"))
        except Exception:
            continue
        for href, texto in p.links:
            if not href or href.startswith(("mailto:", "javascript:", "tel:")):
                continue
            abs_ = urldefrag(urljoin(final, href))[0]
            if urlparse(abs_).netloc.lower() not in DOMINIOS:
                continue
            if abs_.lower().split("?")[0].endswith(".pdf"):
                if interessa_pdf(abs_, texto) and (abs_ not in pdfs or len(texto) > len(pdfs[abs_])):
                    pdfs[abs_] = texto
            elif prof < PROF_MAX and abs_ not in vistos and interessa_pagina(abs_, texto):
                if not re.search(r"\.(jpg|jpeg|png|gif|zip|docx?|xlsx?|mp4)$", abs_.lower()):
                    fila.append((abs_, prof + 1))
        time.sleep(PAUSA)
    return pdfs, len(vistos)


def main():
    ap = argparse.ArgumentParser(description="Coleta a legislação de prevenção contra incêndio do CBMRS")
    ap.add_argument("--baixar", metavar="PASTA", help="também baixa os PDFs para esta pasta")
    ap.add_argument("--saida", default=SAIDA_JSON, help="arquivo JSON de saída")
    ap.add_argument("--espelho", metavar="PASTA", help="copia os PDFs (todos numa pasta) para o espelho do app offline")
    a = ap.parse_args()

    if a.espelho:      # só espelha a partir do JSON já gerado
        espelhar(a.saida, a.espelho)
        return

    pdfs, n_paginas = rastrear()
    print(f"\n{len(pdfs)} documentos encontrados em {n_paginas} páginas.")
    if not pdfs:
        print("Nada encontrado: o site pode estar fora do ar. JSON anterior mantido.")
        sys.exit(1)

    anterior = {}
    if os.path.exists(a.saida):
        try:
            with open(a.saida, encoding="utf-8") as f:
                anterior = {d["url"]: d for d in json.load(f).get("documentos", [])}
        except Exception:
            pass

    hoje = date.today().isoformat()
    docs = []
    for url, texto in pdfs.items():
        nome = nome_arquivo(url)
        t = titulo(nome, texto)
        docs.append({
            "titulo": t,
            "tipo": tipo_do_doc(nome, texto),
            "numero": numero(t),
            "publicado": publicado(url),
            "url": url,
            "arquivo": nome,
            "encontrado_em": anterior.get(url, {}).get("encontrado_em", hoje),
        })
    from collections import Counter
    for d in docs:
        if re.match(r"(?i)nota de (retifica|atualiza)", d["titulo"]):
            d["titulo"] = f'{d["titulo"]} – {titulo(d["arquivo"], "")}'
    rep = Counter(d["titulo"] for d in docs)
    for d in docs:
        if rep[d["titulo"]] > 1:
            extra = titulo(d["arquivo"], "")
            if extra.lower() != d["titulo"].lower():
                d["titulo"] = f'{d["titulo"]} – {extra}'
    docs.sort(key=lambda d: (TIPOS.index(d["tipo"]), d["numero"], [-ord(c) for c in d["publicado"]]))

    novos = [d for d in docs if d["url"] not in anterior]
    removidos = [d for u, d in anterior.items() if u not in pdfs]
    os.makedirs(os.path.dirname(a.saida), exist_ok=True)
    with open(a.saida, "w", encoding="utf-8") as f:
        json.dump({"atualizado_em": hoje, "fonte": "https://www.bombeiros.rs.gov.br",
                   "total": len(docs), "documentos": docs}, f, ensure_ascii=False, indent=1)
    print(f"JSON salvo: {a.saida} ({len(novos)} novos, {len(removidos)} saíram do site)")
    for d in novos[:50]:
        print("  + NOVO:", d["tipo"], "-", d["titulo"])

    if a.baixar:
        for d in docs:
            pasta = os.path.join(a.baixar, d["tipo"])
            os.makedirs(pasta, exist_ok=True)
            destino = os.path.join(pasta, d["arquivo"])
            if os.path.exists(destino) and os.path.getsize(destino) > 0:
                continue
            try:
                dados, _, _ = baixar(d["url"])
                with open(destino, "wb") as f:
                    f.write(dados)
                print("  baixado:", destino)
                time.sleep(PAUSA)
            except Exception as e:
                print("  ! erro:", d["url"], e)


def espelhar(json_path, pasta):
    with open(json_path, encoding="utf-8") as f:
        docs = json.load(f)["documentos"]
    os.makedirs(pasta, exist_ok=True)
    novos = erros = 0
    for d in docs:
        destino = os.path.join(pasta, d["arquivo"])
        if os.path.exists(destino) and os.path.getsize(destino) > 0:
            continue
        try:
            dados, _, _ = baixar(d["url"])
            if not dados.startswith(b"%PDF"):
                raise ValueError("não é PDF")
            if len(dados) > 95 * 1024 * 1024:
                raise ValueError("arquivo grande demais para o GitHub")
            with open(destino, "wb") as f:
                f.write(dados)
            novos += 1
            time.sleep(PAUSA)
        except Exception as e:
            erros += 1
            print("  ! erro:", d["url"], e)
    total = sum(os.path.getsize(os.path.join(pasta, x)) for x in os.listdir(pasta) if x.endswith(".pdf"))
    print(f"Espelho: {novos} novos, {erros} erros, {total/1e6:.0f} MB no total.")


if __name__ == "__main__":
    main()
