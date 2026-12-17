# Legislação PPCI RS

App web com toda a legislação de **segurança, prevenção e proteção contra incêndio** publicada pelo
Corpo de Bombeiros Militar do Rio Grande do Sul (CBMRS): leis, decretos, Resoluções Técnicas (RTCBMRS),
Instruções Normativas, portarias e minutas em consulta pública.

- 🔎 Busca por número ou assunto (`RT 11`, `IN 067`, `saídas de emergência`, `GLP`…)
- 🏷️ Filtros por tipo de documento e ordenação por número, data ou A–Z
- ⭐ Favoritos (ficam salvos no aparelho)
- 🆕 Etiqueta **NOVO** nos documentos que apareceram no site nos últimos 30 dias
- 📱 Instala como app no celular e no computador (PWA) e abre mesmo sem internet
- 🔄 Atualiza sozinho todo dia, buscando no site oficial do CBMRS

Os PDFs abrem direto do site oficial (`bombeiros.rs.gov.br`), então sempre é o arquivo publicado pelo CBMRS.

## Instalar

| Onde | Como |
|---|---|
| **Android** | Em **Releases**, baixe `Legislacao-PPCI-RS.apk` no celular e abra (permita "instalar apps desconhecidos"). |
| **Windows** | Em **Releases**, baixe `Legislacao-PPCI-RS-Instalador.exe` (ou o `Portatil.exe`, que roda sem instalar). |
| **iPhone** | Abra o link do GitHub Pages no **Safari** → Compartilhar → **Adicionar à Tela de Início**. |

Os instaladores são gerados automaticamente pelo GitHub (workflow *Gerar apps*). A lista de documentos
não depende de reinstalar: o app baixa a lista mais recente toda vez que abre.

## Como funciona

```
coletor/coletar.py        → percorre o site do CBMRS e gera docs/legislacao.json
docs/                     → o app (HTML/CSS/JS puro), publicado pelo GitHub Pages
desktop/                  → empacota o app para Windows (Electron)
mobile/                   → empacota o app para Android (Capacitor)
.github/workflows/        → coleta diária da legislação + geração dos instaladores
```

## Publicar o app (uma vez só)

1. **Settings → Pages** → em *Build and deployment* escolha **Deploy from a branch**,
   branch `main`, pasta **`/docs`** → *Save*.
2. **Actions → Atualizar legislação → Run workflow** para fazer a primeira coleta completa.
3. Em 1–2 minutos o app fica em `https://SEU-USUARIO.github.io/legislacao-ppci-rs/`.

Para instalar no celular: abra o link no Chrome → menu ⋮ → **Instalar app** / *Adicionar à tela inicial*.

## Usar no computador (baixar os PDFs)

Precisa do Python 3.8 ou mais novo (sem bibliotecas extras).

```bash
python coletor/coletar.py                         # só atualiza a lista
python coletor/coletar.py --baixar Legislacao_CBMRS   # baixa todos os PDFs, separados por tipo
```

No Windows dá para dar dois cliques em `BAIXAR_PDFS_NO_PC.bat`. Rodando de novo, só baixa o que for novo.

## Ajustes

Os filtros do que é ou não legislação de prevenção ficam no começo de `coletor/coletar.py`
(`CHAVES_PAGINA`, `CHAVES_PDF`, `IGNORAR`). Se o site do CBMRS mudar de estrutura,
basta ajustar `INICIO` com os novos endereços das páginas de legislação.

## Aviso

Projeto independente, sem vínculo com o CBMRS. Confira sempre a versão vigente no site oficial
e no Diário Oficial do Estado antes de usar em projetos.

---
Desenvolvido por **Cristian Schmitt** · Projetista
