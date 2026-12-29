# md-docs-site

Gerador local de site estático a partir de arquivos Markdown, com:

- **Seções colapsáveis** — cada heading (`#`, `##`, `###`...) vira um bloco
  `<details>`/`<summary>` que você pode expandir/colapsar clicando, ou usar os
  botões "Expandir tudo" / "Colapsar tudo".
- **Busca de termos** — client-side, sem backend e sem internet. Digite na
  caixa de busca (ou `Ctrl/Cmd+K`) e os resultados mostram página, seção e
  trecho com o termo destacado.
- **Navegação automática** — a árvore de pastas dentro de `docs/` se transforma
  no menu lateral.
- **100% estático e local** — não depende de nenhum serviço externo depois do
  build. Você pode subir a pasta `dist/` em qualquer lugar, ou só usar
  localmente.

## Como usar

```bash
npm install       # só na primeira vez
npm run build     # gera o site em dist/ a partir de docs/
npm run serve     # sobe um servidor local em http://localhost:5000
```

Ou tudo de uma vez:

```bash
npm start
```

> **Por que servir em vez de abrir o `.html` direto?** O navegador pode
> bloquear o `fetch()` do índice de busca (`search-index.json`) quando o
> arquivo é aberto via `file://`. Rodar `npm run serve` evita isso.

## Escrevendo sua documentação

Coloque arquivos `.md` dentro de `docs/`, em quantas subpastas quiser:

```
docs/
  index.md
  guia/
    inicio.md
    avancado.md
  api/
    referencia.md
```

- O título da página no menu vem do nome do arquivo (o `# Título` dentro do
  markdown é usado como `<title>` da aba e como cabeçalho principal).
- Um arquivo chamado `index.md` ou `readme.md` na raiz de `docs/` se torna a
  página inicial (`index.html`). Se não existir, uma página de índice simples
  é gerada automaticamente.
- Cada `#`/`##`/`###` cria uma seção colapsável aninhada dentro da anterior.

Depois de editar, rode `npm run build` de novo (não há watch mode nesta
versão MVP — veja "Possíveis próximos passos" abaixo).

## Estrutura do projeto

```
build.js       -> gera dist/ a partir de docs/ (parsing markdown + nesting + índice de busca)
serve.js       -> servidor HTTP estático mínimo, só para preview local
assets/        -> CSS e JS copiados para dist/assets/ no build
docs/          -> SEU conteúdo markdown (edite/expanda livremente)
dist/          -> gerado pelo build.js — pode apagar e regenerar sempre
```

## Como funciona por dentro (resumo técnico)

1. `build.js` percorre `docs/` recursivamente e lê cada `.md`.
2. `markdown-it` (+ `markdown-it-anchor`) renderiza cada arquivo em HTML,
   gerando `id` para cada heading.
3. `cheerio` reestrutura o HTML plano: em vez de `<h2>`, `<p>`, `<h3>`... soltos,
   agrupa tudo em `<details>` aninhados por nível de heading.
4. Para cada seção, extrai `{título, texto, url}` e grava tudo em
   `dist/search-index.json`.
5. `assets/site.js`, no navegador, carrega esse JSON uma vez e faz a busca
   inteira no cliente (comparação de substring por termo, sem servidor).
6. O menu lateral é gerado a partir da árvore de arquivos/pastas de `docs/`.

## Possíveis próximos passos (não incluídos neste MVP)

- Modo watch (`--watch`) para rebuild automático ao salvar um `.md`.
- Realce de sintaxe em blocos de código.
- Breadcrumbs completos e botão "página anterior/próxima".
- Suporte a front-matter (título/ordem customizados por YAML no topo do `.md`).

Essas coisas foram deixadas de fora de propósito para manter o MVP pequeno e
fácil de entender/modificar — mas o código é simples o bastante para você
adicionar qualquer uma delas.
